import type { MeetingTranscript } from './transcript-download';
type Format = 'srt' | 'vtt';
function timestamp(ms: number, format: Format) {
  const pair = (value: number) => String(Math.floor(value)).padStart(2, '0');
  return (
    [pair(ms / 3600000), pair((ms / 60000) % 60), pair((ms / 1000) % 60)].join(':') +
    (format === 'srt' ? ',' : '.') +
    String(ms % 1000).padStart(3, '0')
  );
}
// Flatten user-controlled newlines so a caption cannot introduce another cue.
function plain(value: string) {
  return value
    .replace(/\s+/gu, ' ')
    .trim()
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}
export function subtitles(transcript: MeetingTranscript, format: Format) {
  const cues = transcript.lines.map((line, index) => {
    const start = Math.max(0, line.at - transcript.started);
    const next = transcript.lines[index + 1];
    // Older clients and Lite mode do not report a duration. Allow simultaneous speakers.
    const fallback = next && next.at > line.at ? Math.min(4500, next.at - line.at) : 4500;
    const end = start + (line.durationMs ?? fallback);
    return [
      String(index + 1),
      timestamp(start, format) + ' --> ' + timestamp(end, format),
      plain(line.speaker) + ': ' + plain(line.text),
    ].join('\n');
  });
  return (format === 'vtt' ? 'WEBVTT\n\n' : '') + cues.join('\n\n') + '\n';
}
