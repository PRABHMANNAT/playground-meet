import { publicOrigin } from '../../app-url';
export function mode() {
  const {
    MEET_MAIL_MODE,
    VERCEL_ENV,
    CI,
    NODE_ENV,
    RESEND_API_KEY,
    MEET_MAIL_SECRET,
    RESEND_WEBHOOK_SECRET,
  } = process.env;
  if (MEET_MAIL_MODE === 'mock' && VERCEL_ENV !== 'production') return 'mock';
  if (
    (process.env.MEET_MAIL_FROM && process.env.MEET_MAIL_FROM !== sender) ||
    (process.env.MEET_MAIL_REPLY_TO && process.env.MEET_MAIL_REPLY_TO !== replyTo)
  )
    return 'disabled';
  if (
    MEET_MAIL_MODE !== 'live' ||
    CI ||
    NODE_ENV !== 'production' ||
    ((process.env.VERCEL === '1' || VERCEL_ENV) && VERCEL_ENV !== 'production') ||
    !RESEND_API_KEY ||
    !RESEND_WEBHOOK_SECRET ||
    !MEET_MAIL_SECRET ||
    MEET_MAIL_SECRET.length < 32
  )
    return 'disabled';
  try {
    return publicOrigin() === 'https://meet.tryplayground.net' ? 'live' : 'disabled';
  } catch {
    return 'disabled';
  }
}
export const scope = () =>
  mode() === 'live' ? 'production' : 'mock:' + (process.env.VERCEL_URL || 'local');
export const sender = 'Playground Meet <contact@tryplayground.net>';
export const replyTo = 'contact@tryplayground.net';
