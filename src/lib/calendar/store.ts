import { plan } from './mail/planner';
import { z } from 'zod';
import { query, transaction, type DB } from '../db';
import { invariant } from '../errors';
import { digest, meetingId, opaqueId } from '../ids';
import { emptyState } from '../types';
import {
  defaultPrefs,
  preferences,
  defaultProfile,
  eventInput,
  minute,
  overlaps,
  weekly,
  type Profile,
  type Span,
  type Workspace,
  type CalendarEvent,
  type Answer,
} from './model';

export const lockHost = async (db: DB, id: string) => {
  await db.query('SELECT id FROM people WHERE id=$1 FOR UPDATE', [id]);
};
export async function busyTimes(
  db: DB,
  person: string,
  from: number,
  to: number,
  except = '',
  request = '',
): Promise<Span[]> {
  const rows = await db.query<{ start: string; minutes: number }>(
    `SELECT scheduled_at as start,duration_minutes as minutes FROM rooms r WHERE NOT ended AND scheduled_at<$3 AND scheduled_at+duration_minutes*60000::bigint>$2 AND id<>$4 AND (host=$1 OR EXISTS(SELECT 1 FROM calendar_invites i WHERE i.room=r.id AND i.person=$1 AND response='accepted'))
 UNION ALL SELECT starts,minutes FROM booking_requests WHERE host=$1 AND starts<$3 AND starts+minutes*60000::bigint>$2 AND status='pending' AND id<>$5`,
    [person, from, to, except, request],
  );
  return rows.rows.map((r) => ({ ...r, start: Number(r.start) }));
}
export async function checkFree(db: DB, person: string, slot: Span, except = '', request = '') {
  const [profile] = (
    await db.query<{ buffer: number }>(
      "SELECT (settings->>'buffer')::integer AS buffer FROM booking_profiles WHERE person=$1",
      [person],
    )
  ).rows;
  const buffer = profile?.buffer ?? 0;
  invariant(
    !(
      await busyTimes(
        db,
        person,
        slot.start - buffer * minute,
        slot.start + (slot.minutes + buffer) * minute,
        except,
        request,
      )
    ).some((b) => overlaps(slot, b, buffer)),
    409,
    'That time is already reserved. Choose another time.',
  );
}
export async function createRoom(
  db: DB,
  host: string,
  title: string,
  start: number,
  minutes: number,
  info: object = {},
  lobby = true,
) {
  const id = meetingId(),
    now = Date.now();
  await db.query(
    'INSERT INTO rooms(id,title,host,created,lobby,state,scheduled_at,duration_minutes,schedule_info) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)',
    [
      id,
      title,
      host,
      now,
      lobby,
      JSON.stringify(emptyState()),
      start,
      minutes,
      JSON.stringify(info),
    ],
  );
  await db.query("INSERT INTO members(room,person,status,joined) VALUES($1,$2,'admitted',$3)", [
    id,
    host,
    now,
  ]);
  return id;
}
export async function notify(db: DB, person: string | null, room: string | null, message: string) {
  if (person)
    await db.query(
      'INSERT INTO calendar_notices(person,room,message,created) VALUES($1,$2,$3,$4)',
      [person, room, message, Date.now()],
    );
}
export async function attachInvites(
  db: DB,
  id: string,
  host: string,
  addresses: string[],
  title: string,
) {
  const added: string[] = [];
  for (const raw of new Set(addresses.map((a) => a.trim().toLowerCase()))) {
    const email = z.email().safeParse(raw).success,
      address = email ? raw : raw.replace(/^@/, '');
    const [recipient] = (
      await db.query<{ id: string }>(
        email
          ? 'SELECT person AS id FROM calendar_verified WHERE email=$1'
          : 'SELECT id FROM people WHERE lower(username)=$1 AND account AND suspended_at IS NULL',
        [address],
      )
    ).rows;
    invariant(email || recipient, 400, 'Unknown Playground username: ' + address);
    if (recipient?.id === host) continue;
    if (
      recipient &&
      (
        await db.query('SELECT id FROM calendar_invites WHERE room=$1 AND person=$2', [
          id,
          recipient.id,
        ])
      ).rows.length
    )
      continue;
    const inserted = await db.query<{ id: string }>(
      'INSERT INTO calendar_invites(id,room,address,person) VALUES($1,$2,$3,$4) ON CONFLICT(room,address) DO NOTHING RETURNING id',
      [opaqueId(), id, address, recipient?.id ?? null],
    );
    if (inserted.rows.length) added.push(inserted.rows[0].id);
    if (inserted.rows.length) await notify(db, recipient?.id, id, 'Invitation · ' + title);
  }
  return added;
}
export async function owned(db: DB, room: string, host: string) {
  const [r] = (
    await db.query<{
      id: string;
      title: string;
      ended: boolean;
      scheduled_at: string;
      duration_minutes: number;
      calendar_version: number;
      started: boolean;
    }>(
      `SELECT id,title,ended,scheduled_at,duration_minutes,calendar_version,state ? 'lifecycle' AS started FROM rooms WHERE id=$1 AND host=$2 AND scheduled_at IS NOT NULL FOR UPDATE`,
      [room, host],
    )
  ).rows;
  invariant(r, 404, 'Meeting unavailable.');
  return r;
}
export async function schedule(
  host: string,
  data: z.infer<typeof eventInput>,
  edit?: { id: string; version: number },
) {
  invariant(
    data.start > Date.now() && data.start < Date.now() + 2 * 365 * 86400000,
    400,
    'Choose a future time within two years.',
  );
  return transaction(async (db) => {
    await lockHost(db, host);
    const dates = weekly(data.start, data.zone, edit ? 1 : data.weeks);
    const series = dates.length > 1 ? opaqueId() : undefined,
      ids: string[] = [];
    for (const start of dates) {
      await checkFree(db, host, { start, minutes: data.minutes }, edit?.id);
      const info = {
        description: data.description,
        zone: data.zone,
        reminders: data.reminders,
        ...(series && { series }),
      };
      let id, previous: number | undefined;
      if (edit) {
        const r = await owned(db, edit.id, host);
        invariant(
          !r.started && !r.ended && r.calendar_version === edit.version,
          409,
          'Meeting changed. Refresh and try again.',
        );
        id = r.id;
        if (
          r.title !== data.title ||
          Number(r.scheduled_at) !== start ||
          r.duration_minutes !== data.minutes
        )
          previous = Number(r.scheduled_at);
        await db.query(
          'UPDATE rooms SET title=$2,scheduled_at=$3,duration_minutes=$4,schedule_info=schedule_info||$5::jsonb,calendar_version=calendar_version+1 WHERE id=$1',
          [id, data.title, start, data.minutes, JSON.stringify(info)],
        );
        const recipients = await db.query<{ person: string | null }>(
          "UPDATE calendar_invites SET response=CASE WHEN $2 THEN 'pending' ELSE response END WHERE room=$1 RETURNING person",
          [id, Number(r.scheduled_at) !== start],
        );
        for (const i of recipients.rows)
          await notify(db, i.person, id, 'Meeting updated · ' + data.title);
      } else {
        id = await createRoom(db, host, data.title, start, data.minutes, info);
      }
      const added = await attachInvites(db, id, host, data.invites, data.title);
      await plan(
        db,
        { room: id },
        {
          initial: !edit && !ids.length,
          added: edit ? added : [],
          previous,
          seriesCount: dates.length,
        },
      );
      ids.push(id);
    }
    return { ids };
  });
}
export async function cancel(db: DB, id: string, host: string) {
  const r = await owned(db, id, host);
  if (r.ended) return;
  invariant(
    !r.started && Number(r.scheduled_at) > Date.now(),
    409,
    'Use the in-room controls for a meeting that has started.',
  );
  await db.query(
    `UPDATE rooms SET ended=true,schedule_info=schedule_info||'{"cancelled":true}'::jsonb,calendar_version=calendar_version+1 WHERE id=$1`,
    [id],
  );
  await db.query("UPDATE booking_requests SET status='cancelled' WHERE room=$1", [id]);
  await plan(db, { room: id });
  for (const i of (
    await db.query<{ person: string | null }>('SELECT person FROM calendar_invites WHERE room=$1', [
      id,
    ])
  ).rows)
    await notify(db, i.person, id, 'Cancelled · ' + r.title);
}
export async function removeFromCalendar(db: DB, id: string, person: string) {
  const [room] = (
    await db.query<{ ended: boolean }>(
      `SELECT r.ended FROM rooms r WHERE r.id=$2 AND r.scheduled_at IS NOT NULL
       AND (r.host=$1 OR EXISTS(SELECT 1 FROM calendar_invites i WHERE i.room=r.id AND i.person=$1))`,
      [person, id],
    )
  ).rows;
  invariant(room, 404, 'Meeting unavailable.');
  invariant(room.ended, 409, 'Only ended or cancelled meetings can be removed.');
  await db.query('INSERT INTO calendar_hidden(person,room) VALUES($1,$2) ON CONFLICT DO NOTHING', [
    person,
    id,
  ]);
}

export async function reply(
  db: DB,
  identity: { person: string; id: string } | { token: string } | { external: string },
  response: Exclude<Answer, 'pending'>,
) {
  if ('person' in identity) await lockHost(db, identity.person);
  const [i] = (
    await db.query<{
      id: string;
      room: string;
      person: string | null;
      host: string;
      title: string;
      address: string;
      start: string;
      minutes: number;
      response: Answer;
    }>(
      `SELECT i.id,i.room,i.person,r.host,r.title,i.address,r.scheduled_at AS start,r.duration_minutes AS minutes,i.response FROM calendar_invites i JOIN rooms r ON r.id=i.room WHERE NOT r.ended AND ` +
        ('token' in identity
          ? 'i.token_hash=$1 AND i.person IS NULL'
          : 'external' in identity
            ? 'i.id=$1 AND i.person IS NULL'
            : 'i.person=$1 AND i.id=$2') +
        ' FOR UPDATE OF r,i',
      'token' in identity
        ? [digest(identity.token)]
        : 'external' in identity
          ? [identity.external]
          : [identity.person, identity.id],
    )
  ).rows;
  invariant(i, 404, 'Invitation unavailable.');
  if (i.response === response) return;
  if (i.person && response === 'accepted')
    await checkFree(db, i.person, { start: Number(i.start), minutes: i.minutes }, i.room);
  await db.query(
    "UPDATE calendar_invites SET response=$2,mail_declined=CASE WHEN $2='accepted' THEN false WHEN $2='declined' THEN true ELSE mail_declined END WHERE id=$1",
    [i.id, response],
  );
  await plan(db, { room: i.room }, { backfill: true });
  await notify(db, i.host, i.room, i.address + ' · ' + response + ' · ' + i.title);
}
export async function inviteLink(db: DB, host: string, id: string) {
  const token = opaqueId();
  const result = await db.query(
    'UPDATE calendar_invites SET token_hash=$2 FROM rooms r WHERE calendar_invites.id=$1 AND calendar_invites.room=r.id AND r.host=$3 AND NOT r.ended AND calendar_invites.person IS NULL RETURNING calendar_invites.id',
    [id, digest(token), host],
  );
  invariant(result.rows.length, 404, 'External invitation unavailable.');
  return { token };
}
export async function readWorkspace(person: string, zone = 'UTC'): Promise<Workspace> {
  const [u] = await query<{ name: string; handle: string; settings: Profile | null }>(
    `SELECT p.name,coalesce(lower(username),'~'||p.id) AS handle,b.settings FROM people p LEFT JOIN booking_profiles b ON b.person=p.id WHERE p.id=$1`,
    [person],
  );
  const events = await query<CalendarEvent>(
    `SELECT r.id,r.title,r.host,p.name AS organizer,r.scheduled_at::float8 AS start,r.duration_minutes AS minutes,r.ended,r.calendar_version AS version,r.schedule_info AS info,
 r.state ? 'lifecycle' AS started,
 EXISTS(SELECT 1 FROM calendar_hidden h WHERE h.room=r.id AND h.person=$1) AS "calendarHidden",
 CASE WHEN r.host=$1 THEN 'organizer' ELSE mine.response END AS answer,
 CASE WHEN r.host=$1 THEN coalesce((SELECT jsonb_agg(jsonb_build_object('id',i.id,'address',i.address,'person',i.person,'response',i.response)) FROM calendar_invites i WHERE i.room=r.id),'[]'::jsonb) ELSE jsonb_build_array(jsonb_build_object('id',mine.id,'response',mine.response,'address',mine.address,'person',mine.person)) END AS invites,
 coalesce(n.note,'') AS note,
 coalesce((SELECT b.guest_note FROM booking_requests b WHERE b.room=r.id AND b.host=$1), '') AS "guestNote"
 FROM rooms r JOIN people p ON p.id=r.host LEFT JOIN calendar_invites mine ON mine.room=r.id AND mine.person=$1 LEFT JOIN calendar_notes n ON n.room=r.id AND n.person=$1 WHERE r.scheduled_at IS NOT NULL AND (r.host=$1 OR mine.id IS NOT NULL) ORDER BY r.scheduled_at`,
    [person],
  );
  const [prefs, notices, requests] = await Promise.all([
    query<{ settings: Workspace['preferences'] }>(
      'SELECT settings FROM calendar_preferences WHERE person=$1',
      [person],
    ),
    query<Workspace['notices'][number]>(
      'SELECT id::text,message,created::float8,seen,room FROM calendar_notices WHERE person=$1 ORDER BY id DESC LIMIT 60',
      [person],
    ),
    query<Workspace['requests'][number]>(
      `SELECT id,label,name,email,starts::float8,minutes,status,guest_note AS "guestNote" FROM booking_requests WHERE host=$1 AND status='pending' ORDER BY starts`,
      [person],
    ),
  ]);
  return {
    person,
    handle: u.handle,
    events,
    profile: u.settings ?? defaultProfile(u.name, zone),
    preferences: preferences.parse(prefs[0]?.settings ?? defaultPrefs),
    notices,
    requests,
  };
}
export async function verifyMailbox(db: DB, id: string, email?: string) {
  if (!email) return;
  const saved = await db.query(
    'INSERT INTO calendar_verified(person,email) VALUES($1,$2) ON CONFLICT DO NOTHING RETURNING person',
    [id, email],
  );
  if (
    !saved.rows.length &&
    !(
      await db.query('SELECT person FROM calendar_verified WHERE person=$1 AND email=$2', [
        id,
        email,
      ])
    ).rows.length
  )
    return;
  await db.query(
    `UPDATE calendar_invites i SET person=$1,token_hash=NULL,response='pending' WHERE person IS NULL AND address=$2 AND NOT EXISTS(SELECT 1 FROM calendar_invites a WHERE a.room=i.room AND a.person=$1)`,
    [id, email],
  );
}
