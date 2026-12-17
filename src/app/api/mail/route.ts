import { randomInt, createHmac } from 'node:crypto';
import { z } from 'zod';
import { api, body, sameOrigin } from '@/lib/http';
import { currentPerson, requirePerson } from '@/lib/session';
import { query, transaction } from '@/lib/db';
import { limit } from '@/lib/rate-limit';
import { digest, opaqueId } from '@/lib/ids';
import { invariant } from '@/lib/errors';
import { mode, sender, replyTo, scope } from '@/lib/calendar/mail/config';
import { hasMailbox, plan, recipients } from '@/lib/calendar/mail/planner';
import { submit } from '@/lib/calendar/mail/provider';
import { reply } from '@/lib/calendar/store';
import { tz } from '@/lib/calendar/model';
import type { Job } from '@/lib/calendar/mail/worker';
export const GET = () =>
  api(async () => {
    const p = await currentPerson();
    return {
      available: mode() === 'live',
      verified: p ? await transaction((db) => hasMailbox(db, p.id)) : false,
    };
  });
export const POST = (req: Request) =>
  api(async () => {
    sameOrigin(req);
    const a = await body(req);
    if (a.action === 'review' || a.action === 'mute' || a.action === 'answer') {
      const hash = digest(z.string().length(43).parse(a.token));
      return transaction(async (db) => {
        const [j] = (
          await db.query<Job>(
            `SELECT * FROM mail_outbox WHERE action_hash=$1 AND scope=$2 AND status IN ('accepted','delivered','mocked') AND due>$3`,
            [hash, scope(), Date.now() - 14 * 86400000],
          )
        ).rows;
        invariant(j?.room, 404, 'This link has expired.');
        await db.query('SELECT id FROM rooms WHERE id=$1 FOR UPDATE', [j.room]);
        const r = (await recipients(db, j)).find(
          (r) => r.reference === j.reference && digest(r.email) === j.recipient,
        );
        invariant(
          r &&
            !r.ended &&
            !r.suspended &&
            j.action_person === r.person &&
            j.rotation === r.rotation,
          404,
          'Meeting unavailable.',
        );
        const canReply =
          !r.person &&
          ['invite', 'update', 'email60', 'email15'].includes(j.kind) &&
          Number(j.starts) === r.start &&
          !r.booker;
        if (a.action === 'mute')
          await db.query('INSERT INTO mail_mutes VALUES($1,$2) ON CONFLICT DO NOTHING', [
            j.room,
            j.recipient,
          ]);
        if (a.action === 'answer') {
          invariant(canReply, 403, 'Request a current invitation from the organiser.');
          await reply(
            db,
            { external: r.reference },
            z.enum(['accepted', 'tentative', 'declined']).parse(a.response),
          );
        }
        return { title: r.title, room: j.room, canReply, start: r.start };
      });
    }
    const p = await requirePerson();
    invariant(
      mode() === 'live',
      503,
      'Email delivery is unavailable. Share a meeting link instead.',
    );
    const email = z.email().max(254).parse(a.email).toLowerCase();
    const proof = (code: string) =>
      createHmac('sha256', process.env.MEET_MAIL_SECRET!)
        .update(JSON.stringify([p.id, email, code]))
        .digest('hex');
    await limit('mail-check:' + p.id, 10, 600000);
    if (a.action === 'send') {
      await limit('mail-challenge:' + digest(email), 3, 3600000);
      await limit('mail-code:' + p.id, 3, 3600000);
      await limit(
        'mail-source:' +
          digest(
            process.env.VERCEL === '1'
              ? req.headers.get('x-vercel-forwarded-for') || 'unknown'
              : 'local',
          ),
        12,
        3600000,
      );
      const code = String(randomInt(100000, 1000000));
      invariant(
        !(await query('SELECT 1 FROM mail_suppressed WHERE recipient=$1', [digest(email)])).length,
        400,
        'Cannot verify this address.',
      );
      await query(
        `INSERT INTO mail_challenges(person,email,proof,expires) VALUES($1,$2,$3,$4) ON CONFLICT(person) DO UPDATE SET email=$2,proof=$3,expires=$4,attempts=0`,
        [p.id, email, proof(code), Date.now() + 600000],
      );
      const text =
        'Your Playground Meet notification code is ' +
        code +
        '. It expires in 10 minutes. Ignore this if you didn’t request it.';
      await submit(
        opaqueId(),
        JSON.stringify({
          from: sender,
          reply_to: replyTo,
          to: email,
          subject: 'Verify your notification email',
          text,
        }),
      );
      return { ok: true };
    }
    invariant(a.action === 'verify', 400, 'Invalid action.');
    const code = z
        .string()
        .regex(/^\d{6}$/)
        .parse(a.code),
      zone = tz.parse(a.zone);
    const verified = await transaction(async (db) => {
      const [check] = (
        await db.query<{ ok: boolean }>(
          'UPDATE mail_challenges SET attempts=attempts+1 WHERE person=$1 AND email=$2 AND attempts<5 AND expires>$3 RETURNING proof=$4 AS ok',
          [p.id, email, Date.now(), proof(code)],
        )
      ).rows;
      if (!check?.ok) return false;
      await db.query('DELETE FROM mail_challenges WHERE person=$1', [p.id]);
      await db.query(
        'INSERT INTO mail_contacts(person,email,zone) VALUES($1,$2,$3) ON CONFLICT DO NOTHING',
        [p.id, email, zone],
      );
      const future = await db.query<{ id: string }>(
        `SELECT r.id FROM rooms r JOIN mail_occurrences o ON o.room=r.id WHERE o.scope=$3 AND NOT r.ended AND r.scheduled_at>$2 AND (r.host=$1 OR EXISTS(SELECT FROM calendar_invites i WHERE i.room=r.id AND i.person=$1)) FOR UPDATE OF r`,
        [p.id, Date.now(), scope()],
      );
      for (const { id } of future.rows) await plan(db, { room: id }, { backfill: true });
      return true;
    });
    invariant(verified, 400, 'Invalid or expired code. Request a new code after five attempts.');
    return { ok: true };
  });
