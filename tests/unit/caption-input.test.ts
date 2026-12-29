import { expect, test } from 'vitest';
import { actionInput } from '@/lib/schemas';
const legacy = { type: 'transcript', segment: crypto.randomUUID(), text: 'See you tomorrow.' };
test('accepts existing clients and preserves Hindi script and phrase duration', () => {
  expect(actionInput.parse(legacy)).toEqual(legacy);
  const caption = { ...legacy, language: 'hi', durationMs: 2400, text: 'कल फिर मिलेंगे।' };
  expect(actionInput.parse(caption)).toEqual(caption);
});
test.each([{ language: 'es' }, { durationMs: 0 }, { durationMs: 30001 }, { durationMs: 1.5 }])(
  'rejects invalid caption metadata %o',
  (fields) => {
    expect(actionInput.safeParse({ ...legacy, ...fields }).success).toBe(false);
  },
);
