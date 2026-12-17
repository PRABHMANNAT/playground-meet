import { z } from 'zod';
import { after } from 'next/server';
import { api, body, sameOrigin } from '@/lib/http';
import { bookingNote, dateKey, quickBookingHandle, tz } from '@/lib/calendar/model';
import {
  bookingMonth,
  publicTimes,
  reserve,
  reserveBookingLink,
  guestBooking,
} from '@/lib/calendar/booking';
import { dispatchSoon } from '@/lib/calendar/mail/worker';
import { deliverPush } from '@/lib/calendar/push';
import { reply } from '@/lib/calendar/store';
import { transaction, query } from '@/lib/db';
import { invariant } from '@/lib/errors';
import { digest, opaqueId } from '@/lib/ids';
import { limit } from '@/lib/rate-limit';
import { currentPerson } from '@/lib/session';
const handle = z.string().min(1).max(80),
  type = z.coerce.number().int().min(0).max(11);
const receiptInput = z
  .string()
  .regex(/^[a-f0-9]{32}$/)
  .optional();
export const GET = (req: Request) =>
  api(async () => {
    const q = new URL(req.url).searchParams;
    const month = q.get('month');
    if (month !== null) {
      const host = handle.parse(q.get('host'));
      const person = quickBookingHandle.test(host) ? await currentPerson() : null;
      return bookingMonth(
        host,
        dateKey.refine((value) => value.endsWith('-01')).parse(month),
        tz.parse(q.get('zone')),
        type.parse(q.get('type') ?? 0),
        person?.account ? person.id : undefined,
      );
    }
    return publicTimes(
      handle.parse(q.get('host')),
      dateKey.parse(q.get('day')),
      type.parse(q.get('type') ?? 0),
    );
  });
export const POST = (req: Request) =>
  api(async () => {
    sameOrigin(req);
    const a = await body(req);
    after(deliverPush);
    if (['book', 'withdraw'].includes(String(a.action))) dispatchSoon();
    const ip =
      process.env.VERCEL === '1'
        ? (req.headers.get('x-vercel-forwarded-for') ?? 'unknown')
        : 'local';
    await limit('booking-client:' + digest(ip), 60);
    if (a.action === 'book') {
      const h = handle.parse(a.host);
      invariant(!a.website, 400, 'Unable to process booking.');
      const start = z.number().int().parse(a.start);
      const receipt = receiptInput.parse(a.receipt);
      await limit('booking-source:' + digest(ip), 30, 3600000);
      const zone = tz.optional().parse(a.zone);
      const note = bookingNote.default('').parse(a.note);
      if (quickBookingHandle.test(h)) {
        const person = await currentPerson();
        invariant(person?.account, 401, 'Sign in to book this meeting.');
        return reserveBookingLink(h, start, person.id, receipt ?? opaqueId(), note, zone);
      }
      const email = z.email().max(254).parse(a.email).toLowerCase();
      await limit('booking-mail:' + digest(h + email), 5, 3600000);
      await limit('booking-host:' + digest(h), 40, 3600000);
      return reserve(
        h,
        start,
        type.parse(a.type),
        z.string().trim().min(1).max(60).parse(a.name),
        email,
        receipt,
        z
          .object({ title: z.string().max(80), minutes: z.number().int() })
          .optional()
          .parse(a.expected),
        note,
        zone,
      );
    }
    const token = z
      .string()
      .regex(/^[\w-]{32}$/)
      .parse(a.token);
    if (a.action === 'reservation' || a.action === 'withdraw')
      return guestBooking(token, a.action === 'withdraw');
    if (a.action === 'answer')
      await transaction((db) =>
        reply(db, { token }, z.enum(['accepted', 'declined', 'tentative']).parse(a.response)),
      );
    invariant(a.action === 'invitation' || a.action === 'answer', 400, 'Invalid request.');
    const [r] = await query(
      `SELECT r.title,r.schedule_info->>'description' AS description,r.scheduled_at::float8 AS start,r.duration_minutes AS minutes,r.ended,p.name AS organizer,i.response,r.id AS room FROM calendar_invites i JOIN rooms r ON r.id=i.room JOIN people p ON p.id=r.host WHERE i.token_hash=$1 AND i.person IS NULL`,
      [digest(token)],
    );
    invariant(r, 404, 'Invitation unavailable.');
    return r;
  });
