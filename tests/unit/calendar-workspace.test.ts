import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { schema } from '../../src/lib/schema';
import {
  schedule,
  readWorkspace,
  reply,
  inviteLink,
  verifyMailbox,
  cancel,
  removeFromCalendar,
} from '../../src/lib/calendar/store';
import {
  reserve,
  publicTimes,
  decideBooking,
  guestBooking,
  createBookingLink,
  bookingMonth,
  publicBookingProfile,
  reserveBookingLink,
} from '../../src/lib/calendar/booking';
import {
  defaultProfile,
  eventInput,
  localStart,
  localDate,
  weekly,
  slots,
  minute,
} from '../../src/lib/calendar/model';
import { exportEvent } from '../../src/lib/calendar/export';
import { claim, reminderFeed } from '../../src/lib/calendar/reminders';
import { deliverPush, pushIdentity } from '../../src/lib/calendar/push';
import * as webpush from 'web-push';
vi.mock('web-push', async (importOriginal) => ({
  ...(await importOriginal<typeof import('web-push')>()),
  sendNotification: vi.fn(),
}));
vi.mock('../../src/lib/db', () => ({
  query: async (sql: string, args: unknown[] = []) => (await db.query(sql, args)).rows,
  transaction: async (fn: Parameters<PGlite['transaction']>[0]) => db.transaction(fn),
}));
const db = new PGlite(),
  future = Date.now() + 86400000;
beforeAll(async () => {
  await db.exec(schema);
  await db.exec(schema);
  await db.exec(
    "INSERT INTO people(id,name,account,username) VALUES ('host','Host',true,'host'),('member','Member',true,'member'),('stranger','Stranger',true,'stranger')",
  );
}, 60000);
afterAll(() => db.close());
test('invitation visibility, RSVP, guest token rotation, rescheduling, verified account association and cancellation', async () => {
  const input = eventInput.parse({
    title: 'Planning',
    start: future,
    minutes: 35,
    zone: 'Asia/Kolkata',
    invites: ['@member', 'member', 'guest@example.test'],
  });
  const {
    ids: [id],
  } = await schedule('host', input);
  const guest = (await readWorkspace('member')).events[0];
  expect(guest.answer).toBe('pending');
  expect(guest.invites).toHaveLength(1);
  expect((await readWorkspace('stranger')).events).toHaveLength(0);
  await expect(
    db.transaction((tx) => reply(tx, { person: 'stranger', id: guest.invites[0].id }, 'accepted')),
  ).rejects.toThrow();
  await db.transaction((tx) =>
    reply(tx, { person: 'member', id: guest.invites[0].id }, 'accepted'),
  );
  const host = (await readWorkspace('host')).events[0];
  expect(host.invites).toHaveLength(2);
  expect(host.invites.find((i) => i.person === 'member')?.response).toBe('accepted');
  expect((await readWorkspace('member')).events[0].answer).toBe('accepted');
  await expect(schedule('member', { ...input, invites: [] })).rejects.toThrow(/reserved/);
  const external = host.invites.find((i) => !i.person)!;
  const old = await db.transaction((tx) => inviteLink(tx, 'host', external.id));
  const current = await db.transaction((tx) => inviteLink(tx, 'host', external.id));
  await expect(db.transaction((tx) => reply(tx, old, 'accepted'))).rejects.toThrow();
  await db.transaction((tx) => reply(tx, current, 'tentative'));
  await db.transaction((tx) => verifyMailbox(tx, 'stranger', 'guest@example.test'));
  expect((await readWorkspace('stranger')).events[0].answer).toBe('pending');
  await expect(db.transaction((tx) => reply(tx, current, 'accepted'))).rejects.toThrow();
  const edit = { ...input, start: future + 3600000, invites: [] };
  await schedule('host', edit, { id, version: 0 });
  await expect(schedule('host', edit, { id, version: 0 })).rejects.toThrow(/changed/);
  expect((await readWorkspace('member')).events[0]).toMatchObject({
    start: edit.start,
    version: 1,
    answer: 'pending',
  });
  await expect(db.transaction((tx) => cancel(tx, id, 'member'))).rejects.toThrow();
  await db.transaction((tx) => cancel(tx, id, 'host'));
  expect((await readWorkspace('member')).events[0].info.cancelled).toBe(true);
  expect((await readWorkspace('member')).notices.some((n) => n.message.includes('Cancelled'))).toBe(
    true,
  );
});
test('only calendar members can hide closed meetings and hiding is personal and repeatable', async () => {
  const {
    ids: [id],
  } = await schedule(
    'host',
    eventInput.parse({
      title: 'Closeout',
      start: future + 3 * 3600000,
      minutes: 30,
      zone: 'UTC',
      invites: ['@member'],
    }),
  );
  await expect(db.transaction((tx) => removeFromCalendar(tx, id, 'host'))).rejects.toThrow(
    /Only ended/,
  );
  await db.transaction(async (tx) => {
    await cancel(tx, id, 'host');
    await removeFromCalendar(tx, id, 'host');
  });
  const read = async (person: string) =>
    (await readWorkspace(person)).events.find((event) => event.id === id);
  expect(await read('host')).toMatchObject({ ended: true, calendarHidden: true });
  expect(await read('member')).toMatchObject({ ended: true, calendarHidden: false });
  await expect(db.transaction((tx) => removeFromCalendar(tx, id, 'stranger'))).rejects.toThrow(
    /Meeting unavailable/,
  );
  await db.transaction((tx) => removeFromCalendar(tx, id, 'member'));
  await db.transaction((tx) => removeFromCalendar(tx, id, 'member'));
  expect(await read('member')).toMatchObject({ ended: true, calendarHidden: true });
  expect((await db.query('SELECT id FROM rooms WHERE id=$1', [id])).rows).toHaveLength(1);
});
test('public reservations hold a slot atomically, support approval, cutoffs and private guest receipts', async () => {
  const p = {
    ...defaultProfile('Host', 'Australia/Sydney'),
    days: [1, 2, 3, 4, 5, 6, 7],
    published: true,
    buffer: 15,
    daily: 1,
    approval: true,
  };
  await db.query('INSERT INTO booking_profiles VALUES ($1,$2)', ['host', JSON.stringify(p)]);
  const day = localDate(future + 3 * 86400000, p.zone),
    listing = await publicTimes('host', day, 1);
  expect(listing.slots.length).toBeGreaterThan(0);
  expect(listing).not.toHaveProperty('busy');
  const start = listing.slots[0];
  const results = await Promise.allSettled(
    ['a', 'b'].map((n) => reserve('host', start, 1, 'External ' + n, n + '@example.test')),
  );
  expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
  const winner = results.find((r) => r.status === 'fulfilled')!;
  expect(winner.value.room).toBeNull();
  expect((await publicTimes('host', day, 1)).slots).toHaveLength(0);
  const request = (await readWorkspace('host')).requests[0];
  await expect(decideBooking('member', request.id, true)).rejects.toThrow();
  const result = await decideBooking('host', request.id, true);
  expect(result.room).toMatch(/^[a-f0-9]{6}-/);
  expect((await guestBooking(winner.value.token)).room).toBe(result.room);
  await expect(guestBooking('bad-token')).rejects.toThrow();
  await guestBooking(winner.value.token, true);
  expect((await publicTimes('host', day, 1)).slots).toContain(start);
  await db.query('UPDATE booking_profiles SET settings=$1', [
    JSON.stringify({ ...p, approval: false, cancelHours: 168 }),
  ]);
  const confirmed = await reserve('host', start, 1, 'Guest', 'q@example.test');
  expect(confirmed.room).toBeTruthy();
  await expect(guestBooking(confirmed.token, true)).rejects.toThrow(/window/);
});
test('one reminder claim across tabs and durable jobs, respecting attendance and DND', async () => {
  const start = Date.now() + 59500;
  const {
    ids: [id],
  } = await schedule(
    'member',
    eventInput.parse({ title: 'In a minute', start, minutes: 10, zone: 'UTC' }),
  );
  expect((await reminderFeed('member')).rooms.some((r) => r.id === id)).toBe(true);
  expect((await db.query('SELECT * FROM calendar_jobs WHERE room=$1', [id])).rows).toHaveLength(4);
  const deliveries = await Promise.all([
    claim('member', id, start, 1),
    claim('member', id, start, 1),
  ]);
  expect(deliveries.filter((r) => r.deliver)).toHaveLength(1);
  await db.query("INSERT INTO calendar_preferences VALUES ('member',$1)", [
    JSON.stringify({ volume: 1, dnd: true, minutes: [1] }),
  ]);
  expect((await reminderFeed('member')).prefs.sound).toBe('glass');
  expect((await db.query('SELECT * FROM calendar_jobs WHERE room=$1', [id])).rows).toHaveLength(0);
  await db.query(
    "INSERT INTO meeting_attendance(room,connection,media_room,person,name,account,joined_at) VALUES ($1,'conn','media','member','Member',true,$2)",
    [id, Date.now()],
  );
  expect((await reminderFeed('member')).rooms.some((r) => r.id === id)).toBe(false);
});
test('member and admin booking links start open around the clock and honor saved hours', async () => {
  await db.exec(
    `INSERT INTO people(id,name,account,username) VALUES
       ('weekendhost','Weekend Host',true,'weekendhost'),
       ('weekendadmin','Weekend Admin',true,'weekendadmin');
     INSERT INTO meet_admin VALUES ('weekendadmin')`,
  );
  const saturday = future + ((6 - new Date(future).getUTCDay() + 7) % 7) * 86400000;
  const week = Array.from({ length: 7 }, (_, index) =>
    localDate(saturday + index * 86400000, 'UTC'),
  );
  const { path: memberLink } = await createBookingLink('weekendhost', 'Weekend review', 30, 'UTC');
  const { path: adminLink } = await createBookingLink('weekendadmin', 'Admin review', 30, 'UTC');
  const months = [...new Set(week.map((day) => day.slice(0, 7) + '-01'))];
  const handles = [memberLink, adminLink].map((path) => path.slice('/book/'.length));
  for (const handle of handles) {
    const days = Object.assign(
      {},
      ...(await Promise.all(
        months.map(async (month) => (await bookingMonth(handle, month, 'UTC', 0)).days),
      )),
    );
    for (const day of week) {
      expect(days[day]).toEqual(
        expect.arrayContaining([
          localStart(day, '00:00', 'UTC'),
          localStart(day, '04:00', 'UTC'),
          localStart(day, '23:45', 'UTC'),
        ]),
      );
    }
  }
  await db.query('INSERT INTO booking_profiles VALUES ($1,$2)', [
    'weekendhost',
    JSON.stringify({
      ...defaultProfile('Weekend Host'),
      days: [1, 2, 3, 4, 5],
      open: '09:00',
      close: '17:00',
    }),
  ]);
  const [member] = handles;
  for (const day of week.slice(0, 2)) {
    expect(
      (await bookingMonth(member, day.slice(0, 7) + '-01', 'UTC', 0)).days[day],
    ).toBeUndefined();
  }
  const monday = week[2];
  const weekday = (await bookingMonth(member, monday.slice(0, 7) + '-01', 'UTC', 0)).days[monday];
  expect(weekday).toContain(localStart(monday, '09:00', 'UTC'));
  expect(weekday).not.toContain(localStart(monday, '04:00', 'UTC'));
  expect(weekday).not.toContain(localStart(monday, '17:00', 'UTC'));
});

test('a late-night booking checks conflicts after midnight, including across months', async () => {
  await db.exec(
    "INSERT INTO people(id,name,account,username) VALUES ('latenighthost','Late Night Host',true,'latenighthost')",
  );
  const { path } = await createBookingLink('latenighthost', 'Late review', 30, 'UTC');
  const handle = path.slice('/book/'.length);
  const next = new Date(future);
  const boundary = Date.UTC(next.getUTCFullYear(), next.getUTCMonth() + 2, 1);
  const start = boundary - 15 * minute;
  const day = localDate(start, 'UTC');
  const month = day.slice(0, 7) + '-01';
  const listing = async () => (await bookingMonth(handle, month, 'UTC', 0)).days[day];
  expect(await listing()).toContain(start);
  await schedule(
    'latenighthost',
    eventInput.parse({ title: 'Midnight conflict', start: boundary, minutes: 30, zone: 'UTC' }),
  );
  expect(await listing()).not.toContain(start);
  await expect(reserveBookingLink(handle, start, 'stranger', 'blocked-receipt')).rejects.toThrow(
    /unavailable/,
  );
  const confirmed = await reserveBookingLink(handle, start - 86400000, 'stranger', 'late-receipt');
  expect(confirmed.status).toBe('confirmed');
});
test('a meeting link skips busy times for the signed-in guest and creates one accepted event', async () => {
  await db.exec(
    "INSERT INTO people(id,name,account,username) VALUES ('linkhost','Link Host',true,'linkhost'),('linkguest','Link Guest',true,'linkguest')",
  );
  const profile = { ...defaultProfile('Link Host'), days: [1, 2, 3, 4, 5, 6, 7], approval: true };
  await db.query('INSERT INTO booking_profiles VALUES ($1,$2)', [
    'linkhost',
    JSON.stringify(profile),
  ]);
  const { path } = await createBookingLink('linkhost', 'Link review', 25, 'UTC');
  const handle = path.slice('/book/'.length);
  const day = localDate(future + 7 * 86400000, 'UTC');
  const month = day.slice(0, 7) + '-01';
  const listing = await bookingMonth(handle, month, 'UTC', 0);
  expect(listing.kind).toEqual({ title: 'Link review', minutes: 25 });
  expect(await publicBookingProfile(handle)).toMatchObject({ invitation: true, approval: false });
  const start = listing.days[day][0];
  await schedule('linkguest', eventInput.parse({ title: 'Busy', start, minutes: 25, zone: 'UTC' }));
  const guestTimes = (await bookingMonth(handle, month, 'UTC', 0, 'linkguest')).days[day];
  expect(guestTimes).not.toContain(start);
  await expect(reserveBookingLink(handle, start, 'linkguest', 'busy-try')).rejects.toThrow(
    /unavailable/,
  );
  const bookedAt = guestTimes[0];
  const [first, retry] = await Promise.all([
    reserveBookingLink(handle, bookedAt, 'linkguest', 'same-receipt'),
    reserveBookingLink(handle, bookedAt, 'linkguest', 'same-receipt'),
  ]);
  expect(first).toEqual(retry);
  expect(await guestBooking(first.token)).toMatchObject({ calendarAdded: true, room: first.room });
  await expect(reserveBookingLink(handle, bookedAt, 'stranger', 'other-try')).rejects.toThrow(
    /already been used/,
  );
  expect((await readWorkspace('linkhost')).events).toHaveLength(1);
  expect(
    (await readWorkspace('linkguest')).events.find((event) => event.id === first.room),
  ).toMatchObject({ answer: 'accepted' });
});
test('wall-clock recurrence across Sydney DST and UTC calendar interchange', () => {
  const first = localStart('2027-03-29', '09:00', 'Australia/Sydney'),
    [a, b] = weekly(first, 'Australia/Sydney', 2);
  expect(b - a).toBe(7 * 86400000 + 3600000);
  expect(a).toBe(localStart('2027-03-29', '03:30', 'Asia/Kolkata'));
  expect(b).toBe(localStart('2027-04-05', '04:30', 'Asia/Kolkata'));
  expect(() => localStart('2027-10-03', '02:15', 'Australia/Sydney')).toThrow();
  const event = {
    id: 'abc123-123abc-123abc',
    start: first,
    title: 'Design, review; ' + '界'.repeat(60),
    info: { description: 'one\ntwo' },
    minutes: 30,
    version: 2,
  };
  const out = exportEvent(event, 'https://example.test');
  expect(out.ics).toContain('SEQUENCE:2\r\n');
  expect(out.ics).toContain('DTSTART:20270328T220000Z');
  expect(out.ics).toContain('UID:' + event.id + '@playground-meet');
  expect(out.ics.split('\r\n').every((l) => new TextEncoder().encode(l).length <= 75)).toBe(true);
  expect(out.google).toContain('20270328T220000Z');
  expect(out.outlook).toContain('example.test');
  const t = localStart('2027-03-29', '10:00', 'Australia/Sydney');
  const available = slots(
    { ...defaultProfile('h', 'Australia/Sydney'), buffer: 15, pause: '12:00', resume: '13:00' },
    '2027-03-29',
    30,
    [{ start: t, minutes: 30 }],
    first - 86400000,
  );
  expect(available).not.toContain(t + 30 * minute);
  expect(available).toContain(t + 45 * minute);
});
test('push jobs claim once, retry a transient transport error and revoke devices on sign-out', async () => {
  const keys = await pushIdentity(true);
  expect(keys?.publicKey).toHaveLength(87);
  expect((await pushIdentity())?.publicKey).toBe(keys?.publicKey);
  const person = 'stranger',
    device = 'https://fcm.googleapis.com/test-device';
  await db.query('INSERT INTO sessions(hash,person,expires) VALUES($1,$2,$3)', [
    'session',
    person,
    Date.now() + 600000,
  ]);
  await db.query(
    'INSERT INTO calendar_push(person,endpoint,subscription,session_hash) VALUES($1,$2,$3,$4)',
    [person, device, JSON.stringify({ endpoint: device }), 'session'],
  );
  const start = Date.now() + 40000;
  const {
    ids: [id],
  } = await schedule(
    person,
    eventInput.parse({ title: 'Dispatch', start, minutes: 15, zone: 'UTC', reminders: [1] }),
  );
  vi.mocked(webpush.sendNotification)
    .mockRejectedValueOnce({ statusCode: 503 })
    .mockResolvedValue({ statusCode: 201, headers: {}, body: '' });
  await deliverPush();
  expect((await db.query('SELECT 1 FROM calendar_alerts WHERE room=$1', [id])).rows).toHaveLength(
    1,
  );
  await db.query('UPDATE calendar_deliveries SET next_attempt=0');
  await deliverPush();
  expect((await db.query('SELECT * FROM calendar_deliveries')).rows).toHaveLength(0);
  expect(webpush.sendNotification).toHaveBeenCalled();
  await db.query("DELETE FROM sessions WHERE hash='session'");
  expect(
    (await db.query('SELECT * FROM calendar_push WHERE person=$1', [person])).rows,
  ).toHaveLength(0);
});
test.each([false, true])(
  'early cron tick rechecks push after the grace period (open tab claims: %s)',
  async (tabClaims) => {
    const person = tabClaims ? 'open-tab' : 'closed-tab';
    const start = Date.now() + minute;
    const device = 'https://fcm.googleapis.com/' + person;
    await pushIdentity(true);
    await db.query('INSERT INTO people(id,name,account,username) VALUES ($1,$1,true,$1)', [person]);
    await db.query('INSERT INTO sessions(hash,person,expires) VALUES($1,$1,$2)', [
      person,
      start + minute,
    ]);
    await db.query(
      'INSERT INTO calendar_push(person,endpoint,subscription,session_hash) VALUES($1,$2,$3,$1)',
      [person, device, JSON.stringify({ endpoint: device })],
    );
    const {
      ids: [room],
    } = await schedule(
      person,
      eventInput.parse({ title: 'Early tick', start, minutes: 5, zone: 'UTC', reminders: [1] }),
    );
    const send = vi
      .mocked(webpush.sendNotification)
      .mockReset()
      .mockResolvedValue({ statusCode: 201, headers: {}, body: '' });
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
    try {
      vi.setSystemTime(start - minute + 2000);
      const tick = deliverPush({ waitForOpenTabs: true });
      await vi.waitFor(() => expect(vi.getTimerCount()).toBeGreaterThan(0));
      expect(send).not.toHaveBeenCalled();
      if (tabClaims) expect(await claim(person, room, start, 1)).toEqual({ deliver: true });
      await vi.advanceTimersByTimeAsync(10000);
      await tick;
      await deliverPush();
      expect(send).toHaveBeenCalledTimes(tabClaims ? 0 : 1);
      expect(
        (await db.query('SELECT 1 FROM calendar_notices WHERE room=$1', [room])).rows,
      ).toHaveLength(1);
    } finally {
      vi.useRealTimers();
      await db.query('DELETE FROM sessions WHERE hash=$1', [person]);
    }
  },
);
