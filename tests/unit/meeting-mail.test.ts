import { beforeAll, beforeEach, afterAll, expect, test, vi } from 'vitest';
import { Webhook } from 'svix';
import { POST as receiptEvent } from '../../src/app/api/mail/webhook/route';
import { POST as mailAction } from '../../src/app/api/mail/route';
import { mode } from '../../src/lib/calendar/mail/config';
import { inviteLink } from '../../src/lib/calendar/store';
import { digest } from '../../src/lib/ids';
import { RoomServiceClient, ParticipantInfo, ParticipantInfo_State } from 'livekit-server-sdk';
import { PGlite } from '@electric-sql/pglite';
import { AccessToken } from 'livekit-server-sdk';
import { createHash } from 'node:crypto';
import { schema } from '../../src/lib/schema';
import { dispatchMail } from '../../src/lib/calendar/mail/worker';
import { checkPresence } from '../../src/lib/calendar/mail/live';
import { submit } from '../../src/lib/calendar/mail/provider';
import { plan } from '../../src/lib/calendar/mail/planner';
import { defaultProfile, eventInput, minute, weekly } from '../../src/lib/calendar/model';
import { schedule, reply, cancel } from '../../src/lib/calendar/store';
import {
  reserve,
  decideBooking,
  guestBooking,
  createBookingLink,
  reserveBookingLink,
} from '../../src/lib/calendar/booking';
import { POST } from '../../src/app/api/livekit/webhook/route';
import { GET } from '../../src/app/api/schedule/dispatch/route';
import type { Message } from '../../src/lib/calendar/mail/template';

vi.mock('../../src/lib/session', () => ({
  requirePerson: async () => ({ id: 'other', account: true }),
}));
vi.mock('server-only', () => ({}));
vi.mock('next/server', async (original) => ({
  ...(await original<typeof import('next/server')>()),
  after: vi.fn(),
}));
vi.mock('../../src/lib/calendar/mail/provider', async (original) => ({
  ...(await original<typeof import('../../src/lib/calendar/mail/provider')>()),
  submit: vi.fn(async (key: string) => 'mock-' + key),
}));
vi.mock('../../src/lib/db', () => ({
  query: async (sql: string, args: unknown[] = []) => (await db.query(sql, args)).rows,
  transaction: async (fn: Parameters<PGlite['transaction']>[0]) => db.transaction(fn),
  store: async () => ({ db }),
}));
const db = new PGlite(),
  start = Date.parse('2026-12-18T05:00:00Z'),
  zone = 'Australia/Sydney';
const host = 'host@example.test',
  guest = 'guest@example.test';
const messages = () =>
  vi.mocked(submit).mock.calls.map(([, payload]) => JSON.parse(payload) as Message);
const time = (at: number) => vi.spyOn(Date, 'now').mockReturnValue(at);
const event = (minutes = 30) =>
  eventInput.parse({
    title: 'Product <review>',
    minutes,
    start,
    zone,
    invites: [guest, '@guest', '@unverified'],
  });
beforeAll(async () => {
  await db.exec(schema);
  await db.exec(schema);
  vi.stubEnv('MEET_MAIL_MODE', 'mock');
  vi.stubEnv('LIVEKIT_API_KEY', 'test-key');
  vi.stubEnv('LIVEKIT_API_SECRET', 'a'.repeat(40));
  vi.stubEnv('LIVEKIT_URL', 'ws://localhost:7880');
  await db.exec(`INSERT INTO people(id,name,account,username) VALUES ('host','Host',true,'host'),('guest','Guest',true,'guest'),('other','Other',true,'unverified');
 INSERT INTO calendar_verified VALUES ('host','host@example.test'),('guest','guest@example.test');`);
}, 60000);
beforeEach(async () => {
  time(start - 120 * minute);
  vi.mocked(submit).mockClear();
  await db.exec(
    'TRUNCATE mail_contacts,mail_challenges,mail_events,mail_suppressed,rooms,booking_requests,booking_profiles,booking_links,rate_limits,calendar_preferences CASCADE',
  );
  await db.query('INSERT INTO booking_profiles VALUES ($1,$2)', [
    'host',
    JSON.stringify({ ...defaultProfile('Host', zone), published: true }),
  ]);
});
afterAll(async () => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  await db.close();
});
async function webhook(
  room: string,
  identity: string,
  sid: string,
  event = 'participant_joined',
  at = Date.now(),
) {
  const body = JSON.stringify({
    event,
    createdAt: at / 1000,
    room: { name: room, sid: 'RM' },
    participant: { identity, sid, joinedAtMs: at },
  });
  const token = new AccessToken('test-key', 'a'.repeat(40));
  token.sha256 = createHash('sha256').update(body).digest('base64');
  expect(
    (
      await POST(
        new Request('https://example.test', {
          method: 'POST',
          body,
          headers: { authorization: await token.toJwt() },
        }),
      )
    ).status,
  ).toBe(200);
}
async function book() {
  return reserve(
    'host',
    start,
    0,
    'Guest',
    guest,
    'receipt',
    undefined,
    'private note',
    'Asia/Kolkata',
  );
}
test('private booking, two offsets and a verified late join produce exactly eight emails', async () => {
  const booking = await book(),
    room = booking.room!;
  await book();
  expect((await db.query('SELECT response FROM calendar_invites')).rows).toEqual([
    { response: 'pending' },
  ]);
  await Promise.all([dispatchMail(), dispatchMail()]);
  expect(
    messages()
      .map((m) => m.to)
      .sort(),
  ).toEqual([guest, host]);
  const receipt = messages().find((m) => m.to === guest)!;
  expect(receipt.subject).toContain('Booking confirmed');
  expect(receipt.text).toMatch(/10:30.*10:45.*Asia\/Kolkata/);
  expect(receipt.text).toContain('/playground-meet/' + room);
  expect(receipt.html).not.toContain('private note');
  expect(Buffer.from(receipt.attachments![0].content, 'base64').toString()).not.toContain(
    'meeting-email',
  );
  for (const offset of [60, 15]) {
    time(start - offset * minute);
    await dispatchMail();
    expect(
      messages()
        .slice(-2)
        .map((m) => m.to)
        .sort(),
    ).toEqual([guest, host]);
    expect(messages().at(-1)?.subject).toContain(offset === 60 ? '1 hour' : '15 minutes');
  }
  time(start - minute);
  await webhook(room, 'host', 'early');
  await webhook(room, 'host', 'early', 'participant_left');
  await db.query("INSERT INTO members(room,person,status,joined) VALUES($1,'guest','admitted',0)", [
    room,
  ]);
  await db.query(`UPDATE rooms SET state='{"lifecycle":{"startedAt":123}}'`);
  time(start);
  await webhook(room, 'guest', 'other');
  await dispatchMail();
  expect(messages()).toHaveLength(6);
  time(start + 7 * minute);
  await webhook(room, 'host', 'gone', 'participant_left');
  await webhook(room, 'host', 'gone');
  await dispatchMail();
  expect(messages()).toHaveLength(6);
  await webhook(room, 'host', 'real');
  await webhook(room, 'host', 'real');
  await webhook(room, 'host', 'again');
  await dispatchMail();
  expect(messages()).toHaveLength(8);
  expect(
    messages()
      .slice(-2)
      .every((m) => m.subject.endsWith('has started') && m.text.includes('Join now')),
  ).toBe(true);
  expect(
    Number(
      (await db.query<{ live_at: string }>('SELECT live_at FROM mail_occurrences')).rows[0].live_at,
    ),
  ).toBe(start + 7 * minute);
});
test('pending, approval, decline and withdrawal have distinct messages', async () => {
  await db.exec(`UPDATE booking_profiles SET settings=settings||'{"approval":true}'`);
  await book();
  await dispatchMail();
  expect(messages()).toHaveLength(2);
  expect(messages().every((m) => !m.text.includes('/playground-meet/'))).toBe(true);
  const id = async () =>
    String(
      (await db.query<{ id: string }>("SELECT id FROM booking_requests WHERE status='pending'"))
        .rows[0].id,
    );
  await decideBooking('host', await id(), true);
  await dispatchMail();
  expect(messages()[2].subject).toContain('confirmed');
  await guestBooking('receipt', true);
  await dispatchMail();
  expect(messages()[4].subject).toContain('cancelled');
  await reserve('host', start, 0, 'Guest', guest, 'second');
  await decideBooking('host', await id(), false);
  await dispatchMail();
  expect(messages()[6].subject).toContain('declined');
  await reserve('host', start, 0, 'Guest', guest, 'third');
  await guestBooking('third', true);
  await dispatchMail();
  expect(messages()[8].subject).toContain('withdrawn');
});
test('decline survives edits, new invite, material change, cancel and weekly grouping', async () => {
  const {
    ids: [room],
  } = await schedule('host', { ...event(), weeks: 3 });
  await dispatchMail();
  expect(messages()).toHaveLength(2);
  expect(
    messages().every((m) => m.html.includes('&lt;review&gt;') && m.text.includes('3 meetings')),
  ).toBe(true);
  const id = String(
    (
      await db.query<{ id: string }>(
        "SELECT id FROM calendar_invites WHERE room=$1 AND person='guest'",
        [room],
      )
    ).rows[0].id,
  );
  await db.transaction((tx) => reply(tx, { id, person: 'guest' }, 'declined'));
  await schedule(
    'host',
    { ...event(), start: start + minute, invites: ['new@example.test'] },
    { id: room, version: 0 },
  );
  await dispatchMail();
  expect(messages()).toHaveLength(4);
  expect(messages().find((m) => m.subject.includes('updated'))?.text).toContain('Previously');
  expect(messages().find((m) => m.to === 'new@example.test')?.text).toContain('Review invitation');
  await db.transaction((tx) => cancel(tx, room, 'host'));
  await dispatchMail();
  expect(
    messages()
      .slice(4)
      .map((m) => m.to)
      .sort(),
  ).toEqual([host, 'new@example.test']);
  expect(messages()[4].text).not.toContain('/playground-meet/');
  expect(weekly(Date.parse('2026-10-02T06:00:00Z'), zone, 2)[1]).toBe(
    Date.parse('2026-10-09T05:00:00Z'),
  );
});
test('single-use booking with blank email, retries, crash recovery and stale suppression', async () => {
  const { path } = await createBookingLink('host', 'Intro', 30, zone);
  const { room } = await reserveBookingLink(path.slice(6), start, 'guest', 'one');
  expect(await db.transaction((tx) => plan(tx, { room }, { backfill: true }))).toBe(0);
  vi.mocked(submit).mockRejectedValueOnce(new Error('timeout'));
  await dispatchMail();
  expect(messages()).toHaveLength(2);
  await db.exec("UPDATE mail_outbox SET status='sending',lease_until=0 WHERE error='temporary'");
  time(start - 119 * minute);
  await dispatchMail();
  expect(vi.mocked(submit).mock.calls[2]).toEqual(vi.mocked(submit).mock.calls[0]);
  time(start - 10 * minute);
  await dispatchMail();
  expect(messages()).toHaveLength(3);
  expect(
    (await POST(new Request('https://example.test', { method: 'POST', body: '{}' }))).status,
  ).toBe(401);
  vi.stubEnv('CRON_SECRET', '');
  expect((await GET(new Request('https://example.test'))).status).toBe(403);
});
test.each([60, 40, 15, 10])('only future offsets at %i minutes', async (n) => {
  time(start - n * minute);
  await book();
  await dispatchMail();
  expect(messages()).toHaveLength(2);
  expect((await db.query("SELECT id FROM mail_outbox WHERE status='queued'")).rows).toHaveLength(
    n > 15 ? 2 : 0,
  );
  await checkPresence();
});

function mail(action: string, fields: object) {
  return mailAction(
    new Request('http://localhost:3000/api/mail', {
      method: 'POST',
      headers: {
        origin: process.env.APP_URL || 'http://localhost:3000',
        'content-type': 'application/json',
      },
      body: JSON.stringify({ action, ...fields }),
    }),
  );
}
test('external RSVP actions require confirmation, respect link rotation and separate mutes from notices', async () => {
  const {
    ids: [room],
  } = await schedule('host', { ...event(), invites: ['outside@example.test'] });
  await dispatchMail();
  const token = messages()
    .find((m) => m.to === 'outside@example.test')!
    .text.match(/meeting-email#([\w-]+)/)![1];
  expect((await (await mail('review', { token })).json()).canReply).toBe(true);
  const [invite] = (
    await db.query<{ id: string; response: string }>('SELECT id,response FROM calendar_invites')
  ).rows;
  expect(invite.response).toBe('pending');
  expect((await mail('mute', { token })).status).toBe(200);
  await db.transaction((tx) => inviteLink(tx, 'host', invite.id));
  expect((await mail('answer', { token, response: 'accepted' })).status).toBe(404);
  await db.exec(`INSERT INTO calendar_preferences VALUES('host','{"email60":false}')`);
  time(start - 60 * minute);
  await dispatchMail();
  expect(messages()).toHaveLength(2);
  await db.transaction((tx) => cancel(tx, room, 'host'));
  await dispatchMail();
  expect(messages()).toHaveLength(4);
});
test('early check requires active presence, fallback recovers a missed join', async () => {
  const { room } = await book();
  await dispatchMail();
  await webhook(room!, 'host', 'early');
  const lookup = vi
    .spyOn(RoomServiceClient.prototype, 'getParticipant')
    .mockRejectedValueOnce(Error('not connected'))
    .mockResolvedValue(
      new ParticipantInfo({
        identity: 'host',
        state: ParticipantInfo_State.ACTIVE,
        joinedAtMs: BigInt(start + minute),
      }),
    );
  time(start);
  await checkPresence();
  await dispatchMail();
  expect(messages()).toHaveLength(2);
  time(start + minute);
  await checkPresence();
  await dispatchMail();
  expect(messages()).toHaveLength(4);
  lookup.mockRestore();
});
test('mocked production API verifies one code without claiming invitations and suppresses replayed bounces', async () => {
  const secret = 'whsec_' + Buffer.alloc(32, 7).toString('base64');
  for (const [key, value] of Object.entries({
    CI: '',
    VERCEL_ENV: 'preview',
    NODE_ENV: 'production',
    MEET_MAIL_MODE: 'live',
    MEET_PUBLIC_URL: 'https://meet.tryplayground.net',
    MEET_MAIL_SECRET: 'x'.repeat(40),
    RESEND_API_KEY: 'test',
    RESEND_WEBHOOK_SECRET: secret,
  }))
    vi.stubEnv(key, value);
  try {
    expect(mode()).toBe('disabled');
    vi.stubEnv('VERCEL_ENV', 'production');
    await schedule('host', { ...event(), invites: ['outside@example.test'] });
    const fields = { email: 'outside@example.test', zone };
    expect((await mail('send', fields)).status).toBe(200);
    const code = messages()[0].text.match(/\d{6}/)![0];
    expect((await mail('verify', { ...fields, code })).status).toBe(200);
    expect((await mail('verify', { ...fields, code })).status).toBe(400);
    expect((await db.query('SELECT person FROM calendar_invites')).rows).toEqual([
      { person: null },
    ]);
    await dispatchMail();
    const id = 'evt_1',
      timestamp = new Date(Date.now()),
      body = JSON.stringify({
        type: 'email.bounced',
        data: {
          email_id:
            'mock-' + vi.mocked(submit).mock.calls.find(([, v]) => JSON.parse(v).to === host)![0],
          to: [host],
        },
      });
    const signature = new Webhook(secret).sign(id, timestamp, body);
    const send = (sig: string) =>
      receiptEvent(
        new Request('https://example.test', {
          method: 'POST',
          body,
          headers: {
            'svix-id': id,
            'svix-timestamp': String(+timestamp / 1000),
            'svix-signature': sig,
          },
        }),
      );
    expect((await send('invalid')).status).toBe(401);
    expect((await send(signature)).status).toBe(204);
    expect((await send(signature)).status).toBe(204);
    expect((await db.query('SELECT id FROM mail_events')).rows).toHaveLength(1);
    expect((await db.query('SELECT recipient FROM mail_suppressed')).rows).toEqual([
      { recipient: digest(host) },
    ]);
    time(start - 60 * minute);
    await dispatchMail();
    expect(messages().at(-1)?.to).toBe(fields.email);
    expect(messages().filter((m) => m.to === host)).toHaveLength(1);
  } finally {
    vi.unstubAllEnvs();
    vi.stubEnv('MEET_MAIL_MODE', 'mock');
  }
});
