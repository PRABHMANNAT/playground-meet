import { plan } from './mail/planner';
import { Temporal } from '@js-temporal/polyfill';
import { query, transaction, type DB } from '../db';
import { opaqueId, digest } from '../ids';
import { invariant } from '../errors';
import { busyTimes, cancel, checkFree, createRoom, lockHost, notify } from './store';
import {
  defaultProfile,
  localDate,
  minute,
  overlaps,
  quickBookingHandle,
  slots,
  type Profile,
  type PublicBookingProfile,
} from './model';
type LinkBooking = { id: string; settings: Profile; secret: string; used: boolean };
export async function createBookingLink(
  host: string,
  title: string,
  minutes: number,
  zone: string,
  hostName?: string,
) {
  const handle = '~invite-' + opaqueId();
  await query(
    'INSERT INTO booking_links(secret,host,title,minutes,zone,host_name) VALUES($1,$2,$3,$4,$5,$6)',
    [digest(handle), host, title, minutes, zone, hostName ?? null],
  );
  return { path: '/book/' + handle };
}
async function bookingLink(db: DB, handle: string): Promise<LinkBooking> {
  const secret = digest(handle);
  const [link] = (
    await db.query<{
      host: string;
      name: string;
      title: string;
      minutes: number;
      zone: string;
      settings: Profile | null;
      used: boolean;
    }>(
      `SELECT l.host,coalesce(l.host_name,p.name) AS name,l.title,l.minutes,l.zone,l.used,b.settings
       FROM booking_links l JOIN people p ON p.id=l.host
       LEFT JOIN booking_profiles b ON b.person=l.host
       WHERE l.secret=$1 AND p.account AND p.suspended_at IS NULL`,
      [secret],
    )
  ).rows;
  invariant(link, 404, 'This booking link is unavailable.');
  return {
    id: link.host,
    secret,
    used: link.used,
    settings: {
      ...(link.settings ?? defaultProfile(link.name, link.zone)),
      name: link.name,
      bio: '',
      photo: link.settings?.published ? link.settings.photo : '',
      approval: false,
      types: [{ title: link.title, minutes: link.minutes }],
    },
  };
}
async function published(db: DB, handle: string) {
  const [p] = (
    await db.query<{ id: string; settings: Profile }>(
      `SELECT p.id,b.settings FROM booking_profiles b JOIN people p ON p.id=b.person WHERE coalesce(lower(p.username),'~'||p.id)=$1 AND p.suspended_at IS NULL AND b.settings->>'published'='true'`,
      [handle],
    )
  ).rows;
  invariant(p, 404, 'This booking page is unavailable.');
  return p;
}
async function available(db: DB, id: string, p: Profile, day: string, minutes: number) {
  const midnight = Temporal.PlainDate.from(day).toZonedDateTime(p.zone);
  const busy = await busyTimes(
    db,
    id,
    midnight.epochMilliseconds - p.buffer * minute,
    midnight.add({ days: 1 }).epochMilliseconds + (minutes + p.buffer) * minute,
  );
  return slots(p, day, minutes, busy);
}
function guestProfile(p: Profile): PublicBookingProfile {
  const { name, bio, photo, zone, types, approval, cancelHours } = p;
  return { name, bio, photo, zone, types, approval, cancelHours };
}
export function publicBookingProfile(handle: string): Promise<PublicBookingProfile> {
  return transaction(async (db) => {
    if (!quickBookingHandle.test(handle))
      return guestProfile((await published(db, handle)).settings);
    const link = await bookingLink(db, handle);
    invariant(!link.used, 410, 'This booking link has already been used.');
    return { ...guestProfile(link.settings), invitation: true };
  });
}
export function bookingMonth(
  handle: string,
  month: string,
  zone: string,
  type: number,
  guestId?: string,
) {
  return transaction(async (db) => {
    const link = quickBookingHandle.test(handle) ? await bookingLink(db, handle) : null;
    invariant(!link?.used, 410, 'This booking link has already been used.');
    const { id, settings: p } = link ?? (await published(db, handle));
    const kind = p.types[type];
    invariant(kind, 409, 'This meeting type is no longer available.');
    const now = Date.now();
    const firstDay = Temporal.PlainDate.from(month);
    const nextMonth = firstDay.add({ months: 1 });
    const from = firstDay.toZonedDateTime(zone).epochMilliseconds;
    const to = nextMonth.toZonedDateTime(zone).epochMilliseconds;
    const hostFirst = Temporal.PlainDate.from(localDate(from, p.zone));
    const hostLast = Temporal.PlainDate.from(localDate(to - 1, p.zone));
    const busy = await busyTimes(
      db,
      id,
      hostFirst.toZonedDateTime(p.zone).epochMilliseconds - p.buffer * minute,
      hostLast.add({ days: 1 }).toZonedDateTime(p.zone).epochMilliseconds +
        (kind.minutes + p.buffer) * minute,
    );
    const guestBusy =
      link && guestId && guestId !== id
        ? await busyTimes(db, guestId, from, to + kind.minutes * minute)
        : [];
    const days: Record<string, number[]> = {};
    for (
      let day = hostFirst;
      Temporal.PlainDate.compare(day, hostLast) <= 0;
      day = day.add({ days: 1 })
    ) {
      for (const start of slots(p, day.toString(), kind.minutes, busy, now)) {
        if (start < from || start >= to) continue;
        if (guestBusy.some((span) => overlaps({ start, minutes: kind.minutes }, span))) continue;
        (days[localDate(start, zone)] ??= []).push(start);
      }
    }
    return { days, kind };
  });
}
export async function reserveBookingLink(
  handle: string,
  start: number,
  guestId: string,
  receipt: string,
  guestNote = '',
  guestZone?: string,
) {
  return transaction(async (db) => {
    const { id: host } = await bookingLink(db, handle);
    invariant(host !== guestId, 400, 'Share this link with your guest so they can choose a time.');
    for (const person of [host, guestId].sort()) await lockHost(db, person);
    const link = await bookingLink(db, handle);
    const secret = digest(receipt);
    const [previous] = (
      await db.query<{ room: string | null; status: string; starts: number }>(
        `SELECT b.room,b.status,b.starts::float8 AS starts FROM booking_requests b
         JOIN calendar_invites i ON i.room=b.room AND i.person=$3
         WHERE b.secret=$1 AND b.link_secret=$2`,
        [secret, link.secret, guestId],
      )
    ).rows;
    if (previous) {
      invariant(previous.starts === start, 409, 'Booking details have changed.');
      return { token: receipt, room: previous.room, status: previous.status };
    }
    invariant(!link.used, 410, 'This booking link has already been used.');
    const [guest] = (
      await db.query<{ name: string; address: string | null }>(
        `SELECT name,'@'||username AS address FROM people
         WHERE id=$1 AND account AND suspended_at IS NULL`,
        [guestId],
      )
    ).rows;
    invariant(guest, 403, 'Sign in to book this meeting.');
    const { settings } = link;
    const { title, minutes } = settings.types[0];
    invariant(
      Number.isSafeInteger(start) &&
        start > Date.now() &&
        start < Date.now() + 92 * 86400000 &&
        (await available(db, host, settings, localDate(start, settings.zone), minutes)).includes(
          start,
        ) &&
        !(await busyTimes(db, guestId, start, start + minutes * minute)).length,
      409,
      'That time is unavailable. Choose another slot.',
    );
    const room = await createRoom(db, host, title, start, minutes, { zone: settings.zone });
    await db.query(
      `INSERT INTO booking_requests(id,host,starts,minutes,label,email,name,status,room,policy,secret,guest_note,link_secret,guest_zone,event_zone)
       VALUES($1,$2,$3,$4,$5,'',$6,'confirmed',$7,$8,$9,$10,$11,$12,$13)`,
      [
        opaqueId(),
        host,
        start,
        minutes,
        title,
        guest.name,
        room,
        settings.cancelHours,
        secret,
        guestNote,
        link.secret,
        guestZone ?? null,
        settings.zone,
      ],
    );
    await db.query(
      "INSERT INTO calendar_invites(id,room,address,person,response,booking_guest) VALUES($1,$2,$3,$4,'accepted',true)",
      [opaqueId(), room, guest.address ?? guest.name, guestId],
    );
    await db.query('UPDATE booking_links SET used=true WHERE secret=$1', [link.secret]);
    await plan(db, { room }, { initial: true });
    await notify(db, host, room, 'Booking confirmed · ' + guest.name + ' · ' + title);
    await notify(db, guestId, room, 'Booking confirmed · ' + title);
    return { token: receipt, room, status: 'confirmed' };
  });
}
export async function publicTimes(handle: string, day: string, type: number) {
  return transaction(async (db) => {
    const { id, settings: p } = await published(db, handle);
    const kind = p.types[type];
    invariant(kind, 400, 'Choose a meeting type.');
    const offered = await available(db, id, p, day, kind.minutes);
    let nextDay: string | null = null;
    if (!offered.length) {
      const first = Temporal.PlainDate.from(day).add({ days: 1 }),
        bound = first.add({ days: 14 });
      const busy = await busyTimes(
        db,
        id,
        first.toZonedDateTime(p.zone).epochMilliseconds - p.buffer * minute,
        bound.toZonedDateTime(p.zone).epochMilliseconds + (kind.minutes + p.buffer) * minute,
      );
      for (
        let date = first;
        Temporal.PlainDate.compare(date, bound) < 0;
        date = date.add({ days: 1 })
      ) {
        if (slots(p, date.toString(), kind.minutes, busy).length) {
          nextDay = date.toString();
          break;
        }
      }
    }
    return {
      ...guestProfile(p),
      slots: offered,
      nextDay,
    };
  });
}
export async function reserve(
  handle: string,
  start: number,
  type: number,
  name: string,
  email: string,
  receipt = opaqueId(),
  expected?: { title: string; minutes: number },
  guestNote = '',
  guestZone?: string,
) {
  return transaction(async (db) => {
    const owner = await published(db, handle);
    await lockHost(db, owner.id);
    const { settings: p } = await published(db, handle);
    const existing = (
      await db.query<{
        room: string | null;
        status: string;
        starts: string;
        email: string;
        host: string;
      }>('SELECT room,status,starts,email,host FROM booking_requests WHERE secret=$1', [
        digest(receipt),
      ])
    ).rows[0];
    if (existing) {
      invariant(
        existing.host === owner.id && existing.email === email && Number(existing.starts) === start,
        409,
        'Booking details have changed.',
      );
      return { token: receipt, room: existing.room, status: existing.status };
    }
    const kind = p.types[type];
    invariant(
      !expected || (kind?.title === expected.title && kind?.minutes === expected.minutes),
      409,
      'Meeting type changed. Choose another slot.',
    );
    invariant(kind && Number.isSafeInteger(start), 400, 'Choose a meeting type and time.');
    invariant(
      (await available(db, owner.id, p, localDate(start, p.zone), kind.minutes)).includes(start),
      409,
      'That time is unavailable. Choose another slot.',
    );
    const id = opaqueId(),
      token = receipt,
      status = p.approval ? 'pending' : 'confirmed';
    const room = p.approval
      ? null
      : await createRoom(db, owner.id, kind.title, start, kind.minutes, { zone: p.zone });
    await db.query(
      'INSERT INTO booking_requests(id,host,starts,minutes,label,email,name,status,room,policy,secret,guest_note,guest_zone,event_zone) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)',
      [
        id,
        owner.id,
        start,
        kind.minutes,
        kind.title,
        email,
        name,
        status,
        room,
        p.cancelHours,
        digest(token),
        guestNote,
        guestZone ?? null,
        p.zone,
      ],
    );
    if (room) await bookingAttendee(db, room, email);
    await plan(db, { room, booking: id }, { initial: true });
    await notify(
      db,
      owner.id,
      room,
      (p.approval ? 'Booking request' : 'Booking confirmed') + ' · ' + name + ' · ' + kind.title,
    );
    return { token, room, status };
  });
}
async function bookingAttendee(db: DB, room: string, email: string) {
  const [account] = (
    await db.query<{ person: string }>('SELECT person FROM calendar_verified WHERE email=$1', [
      email,
    ])
  ).rows;
  // A public form cannot accept a meeting on behalf of a verified account.
  await db.query(
    'INSERT INTO calendar_invites(id,room,address,person,response) VALUES($1,$2,$3,$4,$5)',
    [opaqueId(), room, email, account?.person ?? null, account ? 'pending' : 'accepted'],
  );
  await notify(db, account?.person ?? null, room, 'Booking confirmed · review invitation');
}
export async function decideBooking(host: string, id: string, approve: boolean) {
  return transaction(async (db) => {
    await lockHost(db, host);
    const [r] = (
      await db.query<{
        starts: string;
        minutes: number;
        label: string;
        event_zone: string | null;
        email: string;
        status: string;
      }>('SELECT * FROM booking_requests WHERE id=$1 AND host=$2 FOR UPDATE', [id, host])
    ).rows;
    invariant(r?.status === 'pending', 409, 'This request has already been handled.');
    let room = null;
    if (approve) {
      invariant(Number(r.starts) > Date.now(), 409, 'This time has passed.');
      await checkFree(db, host, { start: Number(r.starts), minutes: r.minutes }, '', id);
      room = await createRoom(db, host, r.label, Number(r.starts), r.minutes, {
        zone: r.event_zone ?? 'UTC',
      });
      await bookingAttendee(db, room, r.email);
    }
    await db.query('UPDATE booking_requests SET room=$2,status=$3 WHERE id=$1', [
      id,
      room,
      approve ? 'confirmed' : 'declined',
    ]);
    await plan(db, { room, booking: id }, { initial: true });
    return { room };
  });
}
export async function guestBooking(token: string, remove = false) {
  return transaction(async (db) => {
    const secret = digest(token);
    if (remove) {
      const [booking] = (
        await db.query<{ host: string }>('SELECT host FROM booking_requests WHERE secret=$1', [
          secret,
        ])
      ).rows;
      invariant(booking, 404, 'Booking unavailable.');
      await lockHost(db, booking.host);
    }
    const [r] = (
      await db.query<{
        id: string;
        host: string;
        title: string;
        organizer: string;
        start: number;
        minutes: number;
        status: string;
        room: string | null;
        policy: number;
        ended: boolean;
        guestNote: string;
        calendarAdded: boolean;
      }>(
        `SELECT b.id,b.host,coalesce(r.title,b.label) AS title,coalesce(l.host_name,p.name) AS organizer,coalesce(r.scheduled_at,b.starts)::float8 AS start,coalesce(r.duration_minutes,b.minutes) AS minutes,b.status,b.room,b.policy,coalesce(r.ended,false) AS ended,b.guest_note AS "guestNote",b.link_secret IS NOT NULL AS "calendarAdded"
         FROM booking_requests b JOIN people p ON p.id=b.host LEFT JOIN rooms r ON r.id=b.room
         LEFT JOIN booking_links l ON l.secret=b.link_secret WHERE b.secret=$1`,
        [secret],
      )
    ).rows;
    invariant(r, 404, 'Booking unavailable.');
    if (remove) {
      invariant(
        !r.ended &&
          ['confirmed', 'pending'].includes(r.status) &&
          Date.now() < r.start - r.policy * 3600000,
        409,
        'The cancellation window has closed.',
      );
      if (r.room) await cancel(db, r.room, r.host);
      await db.query("UPDATE booking_requests SET status='cancelled' WHERE id=$1", [r.id]);
      if (!r.room) await plan(db, { booking: r.id });
      await notify(db, r.host, r.room, 'Booking cancelled · ' + r.title);
      r.status = 'cancelled';
    }
    return {
      title: r.title,
      organizer: r.organizer,
      start: r.start,
      minutes: r.minutes,
      status: r.status,
      room: r.room,
      policy: r.policy,
      ended: r.ended,
      guestNote: r.guestNote,
      calendarAdded: r.calendarAdded,
    };
  });
}
