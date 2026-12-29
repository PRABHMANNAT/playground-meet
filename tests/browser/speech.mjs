// Evaluate the real workers on local recordings. Never submit evaluation audio to a room.
import { chromium } from 'playwright';
import { readFile } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import assert from 'node:assert/strict';
const manifest = process.argv[2];
assert(manifest, 'Provide a JSON file containing [{ file, text, language }]');
const clips = JSON.parse(await readFile(manifest, 'utf8'));
assert(clips.length);
const words = (text) =>
  text
    .normalize('NFC')
    .toLowerCase()
    .replace(/['’]/gu, '')
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
function distance(reference, actual) {
  let row = Array.from({ length: actual.length + 1 }, (_, i) => i);
  for (const token of reference) {
    const next = [row[0] + 1];
    actual.forEach((word, i) =>
      next.push(Math.min(next[i] + 1, row[i + 1] + 1, row[i] + Number(token !== word))),
    );
    row = next;
  }
  return row.at(-1);
}
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  await page.goto(
    new URL('/speech/LICENSE-Whisper.txt', process.env.TEST_BASE_URL || 'http://localhost:3000')
      .href,
  );
  for (const language of ['en', 'hi']) {
    const subset = clips.filter((clip) => clip.language === language);
    if (!subset.length) continue;
    for (const engine of language === 'en' ? ['parakeet', 'base', 'small'] : ['indic', 'small']) {
      if (process.argv[3] && engine !== process.argv[3]) continue;
      await page.evaluate(
        async ({ language, engine }) => {
          window.worker?.terminate();
          window.worker =
            engine === 'parakeet' || engine === 'indic'
              ? new Worker('/speech/parakeet-worker.js')
              : new Worker('/speech/whisper-worker.js', { type: 'module' });
          window.run = (data) =>
            new Promise((resolve, reject) => {
              const timer = setTimeout(() => reject(Error('Speech worker timeout')), 120000);
              window.worker.onerror = (e) => reject(Error(e.message));
              window.worker.onmessage = ({ data }) => {
                clearTimeout(timer);
                if (data.type === 'error') reject(Error(data.message));
                else resolve(data);
              };
              window.worker.postMessage(data);
            });
          await window.run({
            type: 'load',
            language: engine === 'small' || engine === 'indic' ? language : undefined,
          });
        },
        { language, engine },
      );
      let edits = 0,
        total = 0,
        seconds = 0,
        elapsed = 0;
      for (const clip of subset) {
        const buffer = await readFile(resolve(dirname(manifest), clip.file));
        const result = await page.evaluate(async (base64) => {
          const context = new OfflineAudioContext(1, 1, 16000);
          const sound = await context.decodeAudioData(
            Uint8Array.from(atob(base64), (c) => c.charCodeAt(0)).buffer,
          );
          const start = performance.now();
          const { text } = await window.run({ type: 'recognize', audio: sound.getChannelData(0) });
          return { text, duration: sound.duration, ms: performance.now() - start };
        }, buffer.toString('base64'));
        const reference = words(clip.text);
        edits += distance(reference, words(result.text));
        total += reference.length;
        seconds += result.duration;
        elapsed += result.ms;
        console.log(engine, clip.file, Math.round(result.ms), result.text);
      }
      assert(total > 0);
      console.log(language, engine, {
        edits,
        total,
        wer: edits / total,
        realTimeFactor: elapsed / (seconds * 1000),
      });
    }
  }
} finally {
  await browser.close();
}
