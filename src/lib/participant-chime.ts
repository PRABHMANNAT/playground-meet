// Each note pairs its onset (seconds) with its pitch (Hz).
const motifs = {
  join: [
    [0, 587.33],
    [0.095, 739.99],
    [0.21, 880],
  ],
  leave: [
    [0, 739.99],
    [0.16, 493.88],
  ],
  away: [
    [0, 493.88],
    [0.12, 440],
    [0.3, 369.99],
  ],
  return: [
    [0, 659.25],
    [0.14, 880],
    [0.215, 1174.66],
  ],
  waiting: [
    [0, 1174.66],
    [0.29, 880],
  ],
} as const;

export type ParticipantCue = keyof typeof motifs;

// A warm fundamental, a short glassy attack and a softer octave underneath.
const partials = [
  [1, 0.165, 1],
  [2.01, 0.041, 0.44],
  [3.97, 0.018, 0.22],
  [0.5, 0.057, 0.8],
] as const;

export function playParticipantChime(ctx: AudioContext, cue: ParticipantCue) {
  if (ctx.state !== 'running') return;
  const notes = motifs[cue];
  const onset = ctx.currentTime + 0.005;
  notes.forEach(([offset, hz], index) => {
    const start = onset + offset;
    const duration = cue === 'waiting' ? 0.78 : index === notes.length - 1 ? 0.68 : 0.35;
    for (const [ratio, level, decay] of partials) {
      const peak = cue === 'waiting' ? level * 1.3 : level;
      const end = start + duration * decay;
      const tone = ctx.createOscillator();
      const envelope = ctx.createGain();
      tone.frequency.setValueAtTime(hz * ratio, start);
      envelope.gain.setValueAtTime(0, start);
      envelope.gain.linearRampToValueAtTime(peak, start + 0.009);
      envelope.gain.exponentialRampToValueAtTime(peak * 0.36, start + duration * decay * 0.25);
      envelope.gain.exponentialRampToValueAtTime(0.0001, end);
      tone.connect(envelope).connect(ctx.destination);
      tone.onended = () => {
        tone.disconnect();
        envelope.disconnect();
      };
      tone.start(start);
      tone.stop(end + 0.005);
    }
  });
}
