import { levelSpeech } from './speech-level';
// Keep a little leading audio so quiet consonants survive the start of a phrase.
const sampleRate = 16000;
export function speechPhrases(
  onPhrase: (samples: Float32Array, started: number, durationMs: number) => void,
) {
  let frames: Float32Array[] = [];
  let leading = 0,
    count = 0,
    voiced = 0,
    quiet = 0,
    noiseFloor = 0.0008,
    started = 0;
  const reset = () => {
    frames = [];
    count = voiced = quiet = 0;
  };
  function flush() {
    if (voiced >= sampleRate * 0.115) {
      const samples = new Float32Array(count);
      let offset = 0;
      for (const frame of frames) {
        samples.set(frame, offset);
        offset += frame.length;
      }
      // Exclude trailing silence and the pre-roll from subtitle timing.
      const end = count - quiet;
      onPhrase(
        levelSpeech(samples),
        started,
        Math.max(1, Math.round(((end - leading) * 1000) / sampleRate)),
      );
    }
    reset();
  }
  function push(frame: Float32Array, now: number) {
    if (!frame.length) return;
    let energy = 0;
    for (const sample of frame) energy += sample * sample;
    const rms = Math.sqrt(energy / frame.length);
    const speech = rms > Math.max(0.0015, noiseFloor * 2.45);
    if (!voiced && !speech) noiseFloor = 0.94 * noiseFloor + 0.06 * rms;
    frames.push(frame);
    count += frame.length;
    if (speech) {
      if (!voiced) {
        leading = count - frame.length;
        started = now - (frame.length * 1000) / sampleRate;
      }
      voiced += frame.length;
      quiet = 0;
    } else if (voiced) {
      quiet += frame.length;
    } else {
      while (count > sampleRate * 0.32 && frames.length > 1) count -= frames.shift()!.length;
    }
    // Give short replies context, then prefer a natural pause over cutting a word mid-syllable.
    const pause = count >= sampleRate * 5 ? 0.22 : count >= sampleRate * 2 ? 0.48 : 0.64;
    if (quiet >= sampleRate * pause || count >= sampleRate * 9) flush();
  }
  return { push, flush };
}
