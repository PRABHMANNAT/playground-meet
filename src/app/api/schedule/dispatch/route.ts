import { dispatchMail } from '@/lib/calendar/mail/worker';
import { checkPresence } from '@/lib/calendar/mail/live';
import { timingSafeEqual, createHash } from 'node:crypto';
import { api } from '@/lib/http';
import { invariant } from '@/lib/errors';
import { deliverPush } from '@/lib/calendar/push';
export const dynamic = 'force-dynamic';
export const GET = (req: Request) =>
  api(async () => {
    const secret = process.env.CRON_SECRET;
    const digest = (s: string) => createHash('sha256').update(s).digest();
    invariant(
      secret &&
        timingSafeEqual(digest(req.headers.get('authorization') ?? ''), digest('Bearer ' + secret)),
      403,
      'Access denied.',
    );
    const [push, mail] = await Promise.allSettled([
      deliverPush({ waitForOpenTabs: true }),
      (async () => {
        const presenceFailures = await checkPresence().catch(() => 1);
        return { presenceFailures: presenceFailures ?? 0, ...(await dispatchMail()) };
      })(),
    ]);
    const failures = Number(push.status === 'rejected') + Number(mail.status === 'rejected');
    return { ok: !failures, failures, mail: mail.status === 'fulfilled' ? mail.value : {} };
  });
