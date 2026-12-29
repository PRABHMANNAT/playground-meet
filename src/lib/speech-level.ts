// Limit gain on quiet microphones so background noise is never boosted without bound.
export function levelSpeech(samples: Float32Array) {
  let peak = 0;
  for (const sample of samples) peak = Math.max(peak, Math.abs(sample));
  if (!peak || peak >= 0.65) return samples;
  const gain = Math.min(6, 0.65 / peak);
  for (let i = 0; i < samples.length; i++) samples[i] *= gain;
  return samples;
}
