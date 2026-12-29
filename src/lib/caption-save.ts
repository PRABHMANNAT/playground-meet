import type { SpokenLanguage } from './neural-speech';
export type Caption = {
  segment: string;
  text: string;
  spokenAt?: number;
  language: SpokenLanguage;
  durationMs?: number;
};
// A timed-out request may already have reached the room. Reuse the segment ID on every attempt.
export async function saveCaption(id: string, line: Caption) {
  const payload = JSON.stringify({ type: 'transcript', ...line });
  for (let attempt = 0; attempt < 3; attempt++) {
    let response: Response | undefined;
    try {
      response = await fetch('/api/meetings/' + id + '/actions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: payload,
        signal: AbortSignal.timeout(5000),
        keepalive: true,
      });
    } catch (error) {
      if (attempt === 2) throw error;
    }
    if (response?.ok) return;
    if (response && response.status < 500 && response.status !== 408 && response.status !== 429)
      break;
    if (attempt < 2)
      await new Promise((resolve) =>
        setTimeout(resolve, response?.status === 429 ? 2000 : 350 * (attempt + 1)),
      );
  }
  throw Error('Unable to save caption.');
}
