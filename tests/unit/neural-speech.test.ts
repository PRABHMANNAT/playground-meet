import { test, expect, afterEach, vi, beforeEach } from 'vitest';
import { neuralTranscriber } from '@/lib/neural-speech';
let audio: (data: Float32Array | string) => void;
let workers: SpeechWorker[] = [];
class SpeechWorker {
  postMessage = vi.fn();
  terminate = vi.fn();
  onmessage?: (event: { data: unknown }) => void;
  constructor(public path: string) {
    workers.push(this);
  }
  send(type: string, text?: string) {
    this.onmessage?.({ data: { type, text } });
  }
}
beforeEach(() => {
  workers = [];
  vi.stubGlobal('Worker', SpeechWorker);
  vi.stubGlobal(
    'AudioContext',
    class {
      audioWorklet = { addModule: async () => {} };
      async resume() {}
      async close() {}
    },
  );
  vi.stubGlobal(
    'AudioWorkletNode',
    class {
      port = {
        postMessage: () => audio('flushed'),
        close: vi.fn(),
        onmessage: ({ data }: { data: unknown }) => {
          void data;
        },
      };
      constructor() {
        audio = (data) => this.port.onmessage({ data });
      }
      connect() {}
      disconnect() {}
    },
  );
});
afterEach(() => vi.unstubAllGlobals());
function phrase() {
  for (let i = 0; i < 10; i++) audio(new Float32Array(512).fill(0.2));
  audio('flushed');
}
test('replays queued audio once when Whisper falls behind and ignores stale worker replies', async () => {
  const text = vi.fn(),
    error = vi.fn(),
    fallback = vi.fn();
  const session = neuralTranscriber('small', text, error, fallback);
  const ready = session.start();
  await vi.waitFor(() => expect(workers).toHaveLength(1));
  workers[0].send('ready');
  await ready;
  phrase();
  phrase();
  phrase();
  expect(workers[0].terminate).toHaveBeenCalledOnce();
  expect(workers[1].path).toContain('parakeet');
  workers[0].send('text', 'stale');
  workers[1].send('ready');
  for (const value of ['first', 'second', 'third']) workers[1].send('text', value);
  await session.stop();
  expect(text.mock.calls.map(([value]) => value)).toEqual(['first', 'second', 'third']);
  expect(error).not.toHaveBeenCalled();
});
test('waits for Hindi audio captured during startup before closing the worker', async () => {
  const text = vi.fn();
  const session = neuralTranscriber('indic', text, vi.fn(), vi.fn(), 'hi');
  const ready = session.start();
  await vi.waitFor(() => expect(workers).toHaveLength(1));
  expect(workers[0].postMessage).toHaveBeenCalledWith({ type: 'load', language: 'hi' });
  phrase();
  const stopped = session.stop();
  await ready;
  workers[0].send('ready');
  workers[0].send('text', 'नमस्ते');
  await stopped;
  expect(text).toHaveBeenCalledWith('नमस्ते', expect.any(Number), 320);
  expect(workers[0].terminate).toHaveBeenCalledOnce();
});
test('cancelling a download immediately releases the microphone worker', async () => {
  const session = neuralTranscriber('indic', vi.fn(), vi.fn(), vi.fn(), 'hi');
  const ready = session.start();
  await vi.waitFor(() => expect(workers).toHaveLength(1));
  phrase();
  await session.stop(true);
  await ready;
  expect(workers[0].terminate).toHaveBeenCalledOnce();
});
