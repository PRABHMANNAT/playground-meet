import { afterEach, test, expect, vi } from 'vitest';
import { saveCaption } from '@/lib/caption-save';
const caption = { segment: crypto.randomUUID(), text: 'हाँ', language: 'hi' as const };
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});
test('retries transient failures with the original segment and language', async () => {
  vi.useFakeTimers();
  const send = vi
    .fn()
    .mockRejectedValueOnce(new TypeError('offline'))
    .mockResolvedValueOnce(new Response(null, { status: 503 }))
    .mockResolvedValue(new Response());
  vi.stubGlobal('fetch', send);
  const saving = saveCaption('room', caption);
  await vi.runAllTimersAsync();
  await saving;
  expect(send).toHaveBeenCalledTimes(3);
  for (const [url, init] of send.mock.calls) {
    expect(url).toBe('/api/meetings/room/actions');
    expect(JSON.parse(init.body)).toEqual({ type: 'transcript', ...caption });
  }
});
test('does not replay a caption after losing room access', async () => {
  const send = vi.fn().mockResolvedValue(new Response(null, { status: 403 }));
  vi.stubGlobal('fetch', send);
  await expect(saveCaption('room', caption)).rejects.toThrow();
  expect(send).toHaveBeenCalledTimes(1);
});
