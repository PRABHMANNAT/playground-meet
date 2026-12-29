import { request } from './client';
import { subtitles } from './transcript-subtitles';
import { duration } from './format';

export type MeetingTranscript = {
  title: string;
  started: number;
  lines: {
    id: number;
    at: number;
    speaker: string;
    text: string;
    language: 'en' | 'hi';
    durationMs?: number;
  }[];
};
export function speakerLine(at: number, started: number, speaker: string) {
  return '[' + duration((at - started) / 1000) + '] ' + speaker;
}
export const transcriptFormats = ['txt', 'pdf', 'srt', 'vtt'] as const;
export type TranscriptFormat = (typeof transcriptFormats)[number];
export async function downloadTranscript(id: string, format: TranscriptFormat) {
  const transcript = await request<MeetingTranscript>('/api/meetings/' + id + '/transcript');
  if (!transcript.lines.length) throw new Error('No spoken captions were saved for this meeting.');
  let blob: Blob;
  if (format === 'pdf') {
    const { transcriptPdf } = await import('./transcript-pdf');
    blob = await transcriptPdf(transcript);
  } else if (format === 'srt' || format === 'vtt') {
    blob = new Blob([subtitles(transcript, format)], {
      type: format === 'vtt' ? 'text/vtt;charset=utf-8' : 'application/x-subrip;charset=utf-8',
    });
  } else {
    const text = [
      transcript.title,
      'Meeting transcript',
      new Date(transcript.started).toISOString(),
      '',
      ...transcript.lines.map(
        (line) => speakerLine(line.at, transcript.started, line.speaker) + ': ' + line.text,
      ),
    ];
    blob = new Blob(['\uFEFF', text.join('\r\n') + '\r\n'], { type: 'text/plain;charset=utf-8' });
  }
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'playground-meet-' + id + '-transcript.' + format;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
