import { test, expect, vi } from 'vitest';
import { speechPhrases } from '@/lib/speech-phrases';
function capture() {
  const result = vi.fn();
  const { push, flush } = speechPhrases(result);
  let clock = 1000;
  function feed(n: number, level = 0) {
    for (let i = 0; i < n; i++) {
      clock += 32;
      push(new Float32Array(512).fill(level), clock);
    }
  }
  return { feed, flush, result };
}
test('rejects dead air and isolated microphone clicks', () => {
  const { feed, result } = capture();
  feed(500);
  feed(2, 0.8);
  feed(80);
  expect(result).not.toHaveBeenCalled();
});
test('recovers quiet replies and timestamps speech independently of pre-roll', () => {
  const { feed, result, flush } = capture();
  feed(40);
  feed(5, 0.002);
  feed(22);
  flush();
  expect(result).toHaveBeenCalledTimes(1);
  const [audio, start, duration] = result.mock.calls[0];
  expect(audio[0]).toBe(0);
  expect(Math.max(...audio)).toBeCloseTo(0.012);
  expect(start).toBe(2280);
  expect(duration).toBe(160);
});
test('keeps a short hesitation but ends a long clause at its next breath', () => {
  const { feed, result } = capture();
  feed(40, 0.3);
  feed(9);
  feed(125, 0.8);
  expect(result).not.toHaveBeenCalled();
  feed(8);
  expect(result).toHaveBeenCalledTimes(1);
});
test('caps uninterrupted audio and emits the remaining words just once', () => {
  const { feed, result, flush } = capture();
  feed(320, 0.8);
  flush();
  flush();
  expect(result).toHaveBeenCalledTimes(2);
  expect(result.mock.calls.reduce((n, [audio]) => n + audio.length, 0)).toBe(320 * 512);
});
