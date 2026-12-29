// This module runs in a dedicated worker. Only finalized text leaves the recognizer.
import { env, pipeline } from './whisper-base-en-v1/transformers.min.js';

const assets = new URL('./whisper-base-en-v1/', self.location.href).href;
env.allowRemoteModels = false;
env.allowLocalModels = true;
env.localModelPath = new URL('./', self.location.href).href;
env.backends.onnx.wasm.wasmPaths = assets;
env.backends.onnx.wasm.numThreads = 1;
env.backends.onnx.wasm.proxy = false;
let recognize;
let language;

self.onmessage = async ({ data }) => {
  try {
    if (data.type === 'load') {
      language = data.language;
      const model = language ? 'whisper-small-v1' : 'whisper-base-en-v1/model';
      recognize = await pipeline('automatic-speech-recognition', model, {
        device: 'wasm',
        dtype: 'q8',
      });
      self.postMessage({ type: 'ready' });
    } else if (data.type === 'recognize') {
      const result = await recognize(data.audio, {
        max_new_tokens: 192,
        do_sample: false,
        ...(language
          ? { language: language === 'hi' ? 'hindi' : 'english', task: 'transcribe' }
          : {}),
      });
      self.postMessage({ type: 'text', text: result.text.trim() });
    }
  } catch (error) {
    self.postMessage({ type: 'error', message: String(error?.message || error) });
  }
};
