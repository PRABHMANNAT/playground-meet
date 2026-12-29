import { chromium } from 'playwright';
import { PDFDocument } from 'pdf-lib';
import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const base = process.env.TEST_BASE_URL;
assert(
  base && ['localhost', '127.0.0.1'].includes(new URL(base).hostname),
  'Set TEST_BASE_URL to a disposable local Meet server.',
);
const browser = await chromium.launch();
try {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  async function post(path, data) {
    const response = await context.request.post(base + path, {
      data,
      headers: { Origin: base },
      timeout: 60000,
    });
    assert.equal(response.status(), 200, await response.text());
    return response.json();
  }
  await post('/api/session', { name: 'Asha' });
  const { id } = await post('/api/meetings', { title: 'Caption export test', lobby: false });
  const path = '/api/meetings/' + id;
  const send = (action) => post(path + '/actions', action);
  for (let i = 0; i < 105; i++) {
    await send({
      type: 'transcript',
      language: i === 0 ? 'hi' : 'en',
      durationMs: 1500,
      segment: randomUUID(),
      text: i === 0 ? 'पहली पंक्ति' : 'Agenda item ' + i,
    });
  }
  await send({ type: 'end' });
  const last = { type: 'transcript', language: 'hi', segment: randomUUID(), text: 'अंतिम शब्द' };
  await send(last);
  await send(last);
  const unauthorized = await browser.newContext();
  assert.equal((await unauthorized.request.get(base + path + '/transcript')).status(), 401);
  await page.goto(base + '/playground-meet/' + id + '/recap');
  await page.getByText('Read saved transcript').click();
  await page.getByText('106 of 106', { exact: true }).waitFor();
  await page.getByRole('searchbox', { name: 'Search transcript' }).fill('पहली');
  await page.getByText('1 of 106', { exact: true }).waitFor();
  assert.ok(
    await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    'mobile overflow',
  );
  for (const format of ['TXT', 'SRT', 'VTT', 'PDF']) {
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Download ' + format, exact: true }).click(),
    ]);
    const bytes = await readFile(await download.path());
    assert.ok(download.suggestedFilename().endsWith('.' + format.toLowerCase()));
    if (format === 'PDF') {
      assert.ok((await PDFDocument.load(bytes)).getPageCount() > 1);
    } else {
      const text = bytes.toString('utf8');
      assert.match(text, /पहली पंक्ति/);
      assert.match(text, /Agenda item 104/);
      assert.equal(text.split('अंतिम शब्द').length, 2);
      if (format !== 'TXT') assert.equal(text.match(/ --> /g).length, 106);
    }
    console.log('PASS', format, 'full export with active search');
  }
} finally {
  await browser.close();
}
