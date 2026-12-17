import * as webpush from 'web-push';
import { z } from 'zod';
import { query } from '../db';
import { appOrigin } from '../app-url';
type Keys = { publicKey: string; privateKey: string; subject: string };
let cached: Keys | null = null,
  checked = 0;
export async function pushIdentity(create = false): Promise<Keys | null> {
  const publicKey = process.env.MEET_PUSH_PUBLIC_KEY,
    privateKey = process.env.MEET_PUSH_PRIVATE_KEY;
  const subject =
    process.env.MEET_PUSH_CONTACT ||
    (appOrigin().startsWith('https:')
      ? new URL('/privacy', appOrigin()).href
      : 'mailto:localhost@localhost.local');
  if (publicKey && privateKey) return { publicKey, privateKey, subject };
  if (cached || (!create && Date.now() - checked < 60000)) return cached;
  if (create) {
    const keys = webpush.generateVAPIDKeys();
    await query('INSERT INTO calendar_push_identity VALUES(true,$1,$2) ON CONFLICT DO NOTHING', [
      keys.publicKey,
      keys.privateKey,
    ]);
  }
  const [key] = await query<{ publicKey: string; privateKey: string }>(
    'SELECT public_key AS "publicKey",private_key AS "privateKey" FROM calendar_push_identity WHERE singleton',
  );
  cached = key ? { ...key, subject } : null;
  checked = Date.now();
  return cached;
}
const endpoint = z
  .url()
  .max(2048)
  .refine((s) => {
    const u = new URL(s);
    return (
      u.protocol === 'https:' &&
      !u.username &&
      !u.password &&
      !u.port &&
      [
        'fcm.googleapis.com',
        'updates.push.services.mozilla.com',
        'web.push.apple.com',
        'notify.windows.com',
      ].some((h) => u.hostname === h || u.hostname.endsWith('.' + h))
    );
  });
export const subscription = z.object({
  endpoint,
  keys: z.object({
    auth: z.string().regex(/^[\w-]{22}$/),
    p256dh: z.string().regex(/^[\w-]{87}$/),
  }),
});
const tabGraceMs = 10_000;

export async function deliverPush({ waitForOpenTabs = false } = {}) {
  const keys = await pushIdentity();
  if (!keys) return;
  const { subject, publicKey, privateKey } = keys;
  // Allow an open tab to claim first. A wake-up from another session can deliver
  // a standard push when the recipient's browser is closed.
  const now = Date.now();
  const [pending] = await query<{ latest: number | null }>(
    `WITH due AS (
       SELECT j.* FROM calendar_jobs j WHERE due BETWEEN $1::bigint-60000 AND $1
       AND EXISTS(SELECT 1 FROM calendar_push s JOIN sessions t ON t.hash=s.session_hash WHERE s.person=j.person AND t.expires>$1)
       AND NOT EXISTS(SELECT 1 FROM meeting_attendance a WHERE a.room=j.room AND a.person=j.person AND a.joined_at IS NOT NULL)
       AND NOT EXISTS(SELECT 1 FROM calendar_alerts a WHERE (a.person,a.room,a.starts,a.offset_min)=(j.person,j.room,j.starts,j.offset_min))
       ORDER BY due LIMIT 100
     ), claimed AS (
       INSERT INTO calendar_alerts SELECT person,room,starts,offset_min FROM due WHERE due<=$2
       ON CONFLICT DO NOTHING RETURNING *
     ), notified AS (
       INSERT INTO calendar_notices(person,room,message,created)
       SELECT c.person,c.room,CASE WHEN c.offset_min=0 THEN 'Starting now' ELSE 'In '||c.offset_min||' min' END||' · '||r.title,$1
       FROM claimed c JOIN rooms r ON r.id=c.room WHERE NOT r.ended
     )
     SELECT max(due)::float8 AS latest FROM due WHERE due>$2`,
    [now, now - tabGraceMs],
  );
  await query(
    `WITH batch AS (UPDATE calendar_notices SET pushed=true WHERE id IN (SELECT id FROM calendar_notices WHERE NOT pushed AND created>$1 ORDER BY id LIMIT 64 FOR UPDATE SKIP LOCKED) RETURNING id,person)
 INSERT INTO calendar_deliveries(notice,endpoint,next_attempt) SELECT b.id,s.endpoint,$2 FROM batch b JOIN calendar_push s ON s.person=b.person JOIN sessions t ON t.hash=s.session_hash WHERE t.expires>$2 ON CONFLICT DO NOTHING`,
    [now - 86400000, now],
  );
  const deliveries = await query<{
    notice: string;
    endpoint: string;
    subscription: webpush.PushSubscription;
    attempts: number;
    message: string;
  }>(
    `WITH lease AS (SELECT d.notice,d.endpoint FROM calendar_deliveries d WHERE d.next_attempt<=$1 ORDER BY next_attempt LIMIT 16 FOR UPDATE SKIP LOCKED),
 tasks AS(UPDATE calendar_deliveries d SET next_attempt=$1::bigint+60000,attempts=d.attempts+1 FROM lease l WHERE l.notice=d.notice AND l.endpoint=d.endpoint RETURNING d.*)
 SELECT q.*,s.subscription,n.message FROM tasks q JOIN calendar_notices n ON n.id=q.notice JOIN calendar_push s ON s.endpoint=q.endpoint AND s.person=n.person JOIN sessions t ON t.hash=s.session_hash JOIN people p ON p.id=s.person WHERE p.suspended_at IS NULL AND t.expires>$1 AND NOT EXISTS(SELECT 1 FROM calendar_preferences f WHERE f.person=p.id AND f.settings->>'dnd'='true')`,
    [now],
  );
  await Promise.all(
    deliveries.map(async (d) => {
      const args = [d.notice, d.endpoint];
      try {
        const timed = /^(Starting now|In [0-9]+ min) · /.test(d.message);
        await webpush.sendNotification(d.subscription, JSON.stringify({ id: d.notice, timed }), {
          TTL: timed ? 60 : 3600,
          timeout: 4000,
          vapidDetails: { subject, publicKey, privateKey },
        });
        await query('DELETE FROM calendar_deliveries WHERE notice=$1 AND endpoint=$2', args);
      } catch (e) {
        const status = (e as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) {
          await query('DELETE FROM calendar_push WHERE endpoint=$1', [d.endpoint]);
          return;
        }
        if (d.attempts >= 5) {
          await query('DELETE FROM calendar_deliveries WHERE notice=$1 AND endpoint=$2', args);
          return;
        }
        await query(
          'UPDATE calendar_deliveries SET next_attempt=$3 WHERE notice=$1 AND endpoint=$2',
          [...args, now + Math.min(3600000, 30000 * 2 ** d.attempts)],
        );
      }
    }),
  );
  await query(
    'DELETE FROM calendar_deliveries WHERE attempts>=6 OR notice IN (SELECT id FROM calendar_notices WHERE created<$1)',
    [now - 86400000],
  );
  // Only the minute scheduler waits. Its next tick would miss the 60-second
  // delivery window. Recheck eligibility in case a tab claimed or cancelled the alert.
  if (waitForOpenTabs && pending.latest !== null) {
    const remaining = pending.latest + tabGraceMs - Date.now();
    if (remaining > 0) await new Promise((resolve) => setTimeout(resolve, remaining));
    await deliverPush();
  }
}
