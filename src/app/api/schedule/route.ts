import { dispatchSoon } from '@/lib/calendar/mail/worker';
import { after } from 'next/server';
import { z } from 'zod';
import { api, body, sameOrigin } from '@/lib/http';
import { query, transaction } from '@/lib/db';
import { requirePerson, sessionHash } from '@/lib/session';
import { invariant } from '@/lib/errors';
import { limit } from '@/lib/rate-limit';
import {
  readWorkspace,
  schedule,
  reply,
  inviteLink,
  cancel,
  removeFromCalendar,
  lockHost,
} from '@/lib/calendar/store';
import { createBookingLink, decideBooking } from '@/lib/calendar/booking';
import {
  defaultProfile,
  eventInput,
  profileInput,
  preferences,
  quickBookingInput,
  tz,
  weeklyAvailabilityInput,
} from '@/lib/calendar/model';
import { claim, reminderFeed } from '@/lib/calendar/reminders';
import { deliverPush, subscription, pushIdentity } from '@/lib/calendar/push';
const account = async () => {
  const p = await requirePerson();
  invariant(p.account, 403, 'Sign in to use your calendar.');
  return p.id;
};
export const GET = (req: Request) =>
  api(async () => {
    const id = await account(),
      q = new URL(req.url).searchParams;
    if (q.get('upcoming') === '1') {
      const events = await query(
        `SELECT r.id,r.title,r.scheduled_at::float8 AS start,r.duration_minutes AS minutes FROM rooms r WHERE NOT r.ended AND r.scheduled_at>$2 AND (r.host=$1 OR EXISTS(SELECT 1 FROM calendar_invites i WHERE i.room=r.id AND i.person=$1 AND i.response='accepted')) ORDER BY r.scheduled_at LIMIT 3`,
        [id, Date.now()],
      );
      return { events };
    }
    if (q.get('updates') === '1') {
      const [latest] = await query<{ latest: string }>(
        'SELECT coalesce(max(id),0)::text AS latest FROM calendar_notices WHERE person=$1',
        [id],
      );
      return latest;
    }
    if (q.get('feed') === '1') {
      after(deliverPush);
      return reminderFeed(id);
    }
    if (q.get('profile') === '1') {
      const [u] = await query<{ handle: string; published: boolean }>(
        `SELECT coalesce(lower(p.username),'~'||p.id) AS handle,coalesce((b.settings->>'published')::boolean,false) AS published FROM people p LEFT JOIN booking_profiles b ON b.person=p.id WHERE p.id=$1`,
        [id],
      );
      return u;
    }
    return readWorkspace(id, tz.parse(q.get('zone') ?? 'UTC'));
  });
export const POST = (req: Request) =>
  api(async () => {
    sameOrigin(req);
    const person = await account(),
      a = await body(req);
    await limit('calendar:' + person, 100);
    const key = () => z.string().min(1).max(90).parse(a.id);
    after(deliverPush);
    if (['create', 'edit', 'cancel', 'decision'].includes(String(a.action))) dispatchSoon();
    switch (a.action) {
      case 'create':
        await limit('create:' + person, 10);
        return schedule(person, eventInput.parse(a));
      case 'edit':
        return schedule(person, eventInput.parse(a), {
          id: key(),
          version: z.number().int().parse(a.version),
        });
      case 'cancel':
        return transaction(async (db) => {
          const id = key();
          await lockHost(db, person);
          await cancel(db, id, person);
          if (a.removeFromCalendar === true) await removeFromCalendar(db, id, person);
          return { ok: true };
        });
      case 'remove':
        await transaction((db) => removeFromCalendar(db, key(), person));
        break;
      case 'answer':
        return transaction(async (db) => {
          await reply(
            db,
            { person, id: key() },
            z.enum(['accepted', 'declined', 'tentative']).parse(a.response),
          );
          return { ok: true };
        });
      case 'inviteLink':
        return transaction((db) => inviteLink(db, person, key()));
      case 'createBookingLink': {
        const { name, title, minutes, zone } = quickBookingInput.parse(a);
        return createBookingLink(person, title, minutes, zone, name);
      }
      case 'decision':
        return decideBooking(person, key(), z.boolean().parse(a.approve));
      case 'availability': {
        const availability = weeklyAvailabilityInput.parse(a.availability);
        await transaction(async (db) => {
          await lockHost(db, person);
          await db.query(
            `INSERT INTO booking_profiles(person, settings)
             SELECT id, $2::jsonb || jsonb_build_object('name', name) FROM people WHERE id=$1
             ON CONFLICT(person) DO UPDATE SET settings=booking_profiles.settings || $3::jsonb`,
            [
              person,
              JSON.stringify({ ...defaultProfile(''), ...availability }),
              JSON.stringify(availability),
            ],
          );
        });
        break;
      }
      case 'profile': {
        const p = profileInput.parse(a.profile);
        await transaction(async (db) => {
          await lockHost(db, person);
          await db.query(
            'INSERT INTO booking_profiles VALUES($1,$2) ON CONFLICT(person) DO UPDATE SET settings=excluded.settings',
            [person, JSON.stringify(p)],
          );
        });
        break;
      }
      case 'note': {
        const saved = await query(
          `INSERT INTO calendar_notes(person,room,note) SELECT $1,r.id,$3 FROM rooms r WHERE r.id=$2 AND (r.host=$1 OR EXISTS(SELECT 1 FROM calendar_invites i WHERE i.room=r.id AND person=$1)) ON CONFLICT(person,room) DO UPDATE SET note=excluded.note RETURNING room`,
          [person, key(), z.string().max(5000).parse(a.note)],
        );
        invariant(saved.length, 404, 'Meeting unavailable.');
        break;
      }
      case 'preferences':
        await query(
          'INSERT INTO calendar_preferences VALUES($1,$2) ON CONFLICT(person) DO UPDATE SET settings=excluded.settings',
          [person, JSON.stringify(preferences.parse(a.preferences))],
        );
        break;
      case 'seen':
        await query('UPDATE calendar_notices SET seen=true WHERE person=$1 AND NOT seen', [person]);
        break;
      case 'claim':
        return claim(
          person,
          key(),
          z.number().int().parse(a.start),
          z.number().int().parse(a.offset),
        );
      case 'push': {
        const sub = subscription.parse(a.subscription);
        await query(
          'INSERT INTO calendar_push(person,endpoint,subscription,session_hash) VALUES($1,$2,$3,$4) ON CONFLICT(endpoint) DO UPDATE SET person=excluded.person,subscription=excluded.subscription,session_hash=excluded.session_hash',
          [person, sub.endpoint, JSON.stringify(sub), await sessionHash()],
        );
        break;
      }
      case 'pushKey':
        return { key: (await pushIdentity(true))?.publicKey };
      default:
        invariant(false, 400, 'Unknown scheduling action.');
    }
    return { ok: true };
  });
