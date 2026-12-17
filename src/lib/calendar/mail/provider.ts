import 'server-only';
import { mode } from './config';
export class SendFailure extends Error {
  constructor(
    public retry = true,
    public wait = 0,
  ) {
    super('Mail unavailable');
  }
}
export async function submit(key: string, payload: string) {
  if (mode() === 'mock') return 'mock-' + key;
  if (mode() !== 'live') throw new SendFailure(false);
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: 'Bearer ' + process.env.RESEND_API_KEY,
      'Content-Type': 'application/json',
      'Idempotency-Key': key,
    },
    body: payload,
    signal: AbortSignal.timeout(4000),
    redirect: 'error',
  });
  if (!response.ok) {
    const value = response.headers.get('retry-after');
    const wait = value ? Number(value) * 1000 || Date.parse(value) - Date.now() : 0;
    throw new SendFailure(
      [408, 409, 429].includes(response.status) || response.status >= 500,
      Math.max(0, wait || 0),
    );
  }
  const result = await response.json();
  if (typeof result.id !== 'string') throw new SendFailure();
  return result.id as string;
}
