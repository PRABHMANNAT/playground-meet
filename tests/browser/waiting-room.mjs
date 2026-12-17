import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const base = process.env.TEST_BASE_URL || 'http://localhost:3000';
const browser = await chromium.launch();
const host = await browser.newContext(),
  guest = await browser.newContext();
const headers = { Origin: base };
async function post(path, data) {
  const response = await host.request.post(base + path, { headers, data });
  assert.ok(response.ok(), 'Host request failed: ' + response.status());
  return response.json();
}
let id;
try {
  await post('/api/session', { name: 'Test Host' });
  id = (await post('/api/meetings', { title: 'Waiting room check', lobby: true })).id;
  const a = await host.newPage(),
    b = await guest.newPage();
  // Observe the real Web Audio graph while keeping the People panel closed.
  await a.addInitScript(() => {
    window.notes = [];
    const original = OscillatorNode.prototype.start;
    OscillatorNode.prototype.start = function (...args) {
      window.chimeContext = this.context;
      window.notes.push(this.context.state);
      return original.apply(this, args);
    };
  });
  const page = base + '/playground-meet/' + id;
  await Promise.all([a.goto(page), b.goto(page)]);
  await b.getByPlaceholder('Enter your name').fill('Test Guest');
  const ask = async () => {
    await b.getByRole('button', { name: 'Ask to join' }).click();
    await b.getByRole('heading', { name: 'Waiting for the host' }).waitFor();
  };
  const checkNotes = async (n) => {
    await a.waitForFunction((n) => window.notes.length >= n, n);
    assert.deepEqual(await a.evaluate(() => window.notes), Array(n).fill('running'));
  };
  await ask();
  await a.getByRole('button', { name: 'Join meeting', exact: true }).click();
  await a.locator('.call-clock[data-connected="true"]').waitFor();
  await a.getByRole('button', { name: /Open People.*1 waiting/ }).waitFor();
  await checkNotes(8); // Two notes with four partials each, already waiting at connection.

  await a.evaluate(() => window.chimeContext.suspend());
  await b.getByRole('button', { name: 'Back to preview' }).click();
  const updated = a.waitForResponse((r) => r.url().endsWith('/state') && r.status() === 200);
  await ask();
  await updated;
  await a.waitForResponse((r) => r.url().endsWith('/state') && r.status() === 304);
  await checkNotes(8);
  await a.evaluate(() => window.chimeContext.resume());
  await checkNotes(16);

  await a.getByRole('button', { name: /Open People/ }).click();
  await a.getByRole('button', { name: 'Admit Test Guest' }).click();
  await b.locator('.call-clock[data-connected="true"]').waitFor();
  await checkNotes(28); // Join cue only, no stale waiting-room alert.
  await b.locator('.leave-call:visible').first().click();
  await b.locator('.leave-self').click();
  await checkNotes(36);
  console.log('PASS pending approval, repeat request, audio unlock, admission and leave');
} finally {
  try {
    if (id) await post('/api/meetings/' + id + '/actions', { type: 'end' });
    for (const context of [host, guest])
      await context.request.delete(base + '/api/session', { headers });
  } finally {
    await browser.close();
  }
}
