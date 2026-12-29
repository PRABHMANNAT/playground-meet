import { expect, test } from 'vitest';
import { subtitles } from '@/lib/transcript-subtitles';
import type { MeetingTranscript } from '@/lib/transcript-download';
const line = { id: 1, at: 1000, speaker: 'Mira', language: 'hi' as const, text: 'कल मिलेंगे।' };
const room: MeetingTranscript = {
  title: 'Review',
  started: 1000,
  lines: [
    line,
    { ...line, id: 2, at: 1620, text: 'yes', language: 'en' },
    { ...line, id: 3, at: 3601050, durationMs: 1205 },
  ],
};
test('writes Unicode SubRip cues across hour boundaries with fallback timing', () => {
  const srt = subtitles(room, 'srt');
  expect(srt).toContain('1\n00:00:00,000 --> 00:00:00,620\nMira: कल मिलेंगे।');
  expect(srt).toContain('01:00:00,050 --> 01:00:01,255');
  expect(srt).toContain('00:00:00,620 --> 00:00:05,120');
});
test('keeps overlapping voices and escapes markup and injected WebVTT cues', () => {
  const vtt = subtitles(
    {
      ...room,
      lines: [
        { ...line, speaker: 'A & B', text: '<b>hello</b>\n\n00 --> 10', durationMs: 2500 },
        line,
      ],
    },
    'vtt',
  );
  expect(vtt.startsWith('WEBVTT\n\n1\n00:00:00.000 --> 00:00:02.500')).toBe(true);
  expect(vtt).toContain('A &amp; B: &lt;b&gt;hello&lt;/b&gt; 00 --&gt; 10');
  expect(vtt.match(/ --> /g)).toHaveLength(2);
});
test('exports every caption beyond the live snapshot limit', () => {
  const lines = Array.from({ length: 250 }, (_, i) => ({
    ...line,
    id: i,
    at: i * 2000,
    text: 'phrase ' + i,
  }));
  const srt = subtitles({ ...room, lines }, 'srt');
  expect(srt.match(/ --> /g)).toHaveLength(250);
  expect(srt).toContain('Mira: phrase 249');
});
