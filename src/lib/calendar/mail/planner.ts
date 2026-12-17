import { z } from 'zod';
import { digest } from '../../ids';
import type { DB } from '../../db';
import { minute, type defaultPrefs } from '../model';
import { mode, scope } from './config';

export type Kind =
  | 'scheduled'
  | 'invite'
  | 'confirmed'
  | 'pending'
  | 'declined'
  | 'withdrawn'
  | 'update'
  | 'cancelled'
  | 'email60'
  | 'email15'
  | 'emailLive';
export type Target = { room?: string | null; booking?: string | null };
export type Recipient = {
  reference: string;
  email: string;
  person: string | null;
  host: string;
  organizer: string;
  title: string;
  start: number;
  minutes: number;
  zone: string;
  version: number;
  status: string;
  ended: boolean;
  cancelled: boolean;
  declined: boolean;
  suspended: boolean;
  settings: typeof defaultPrefs | null;
  rotation: string | null;
  booker: boolean;
  verified: boolean;
};
export const reminder = (kind: Kind) => kind.startsWith('email');
export async function hasMailbox(db: DB, id: string) {
  return !!(
    await db.query(
      'SELECT person FROM calendar_verified WHERE person=$1 UNION SELECT person FROM mail_contacts WHERE person=$1',
      [id],
    )
  ).rows.length;
}

// Resolve again at send time. Never fall back to people.email or a linked user's display name.
export async function recipients(db: DB, target: Target) {
  const { rows } = await db.query<Recipient>(
    `WITH event AS (
 SELECT r.id AS room,r.host,r.title,r.scheduled_at::float8 AS start,r.duration_minutes AS minutes,
 r.calendar_version AS version,r.ended,coalesce((r.schedule_info->>'cancelled')::boolean,false) AS cancelled,
 r.schedule_info->>'zone' AS zone,b.status,b.email AS guest,b.guest_zone,b.link_secret
 FROM rooms r LEFT JOIN booking_requests b ON b.room=r.id WHERE r.id=$1 AND r.scheduled_at IS NOT NULL
 UNION ALL SELECT null,host,label,starts::float8,minutes,0,false,false,event_zone,status,email,guest_zone,link_secret FROM booking_requests
 WHERE id=$2 AND room IS NULL AND $1 IS NULL)
 SELECT e.host,e.title,e.start,e.minutes,e.version,e.ended,e.cancelled,e.status,
 coalesce(l.host_name,h.name) AS organizer,a.reference,a.person,a.declined,a.rotation,
 (a.reference='host' OR a.booker) AS booker,
 coalesce(CASE WHEN a.booker THEN e.guest_zone END,prefs.settings->>'zone',mc.zone,bp.settings->>'zone',e.zone,'UTC') AS zone,
 prefs.settings,(h.suspended_at IS NOT NULL OR p.suspended_at IS NOT NULL) AS suspended,
 (hv.person IS NOT NULL OR hc.person IS NOT NULL) AS verified,
 lower(CASE WHEN a.person IS NULL THEN a.address ELSE coalesce(v.email,mc.email) END) AS email
 FROM event e JOIN people h ON h.id=e.host
 LEFT JOIN booking_links l ON l.secret=e.link_secret
 LEFT JOIN calendar_verified hv ON hv.person=e.host LEFT JOIN mail_contacts hc ON hc.person=e.host
 CROSS JOIN LATERAL (
 SELECT 'host' AS reference,e.host AS person,null::text AS address,false AS declined,null::text AS rotation,false AS booker
 UNION ALL SELECT i.id,i.person,i.address,i.mail_declined OR i.response='declined',i.token_hash,
 e.status IS NOT NULL AND (lower(i.address)=lower(e.guest) OR (e.link_secret IS NOT NULL AND i.booking_guest))
 FROM calendar_invites i WHERE i.room=e.room
 UNION ALL SELECT 'booker',v.person,e.guest,false,null,true FROM (SELECT 1) seed LEFT JOIN calendar_verified v ON v.email=lower(e.guest) WHERE e.room IS NULL
 ) a
 LEFT JOIN people p ON p.id=a.person LEFT JOIN calendar_verified v ON v.person=p.id
 LEFT JOIN mail_contacts mc ON mc.person=p.id LEFT JOIN calendar_preferences prefs ON prefs.person=p.id
 LEFT JOIN booking_profiles bp ON bp.person=p.id ORDER BY (a.reference='host') DESC,a.booker DESC,a.reference`,
    [target.room ?? null, target.booking ?? null],
  );
  const unique = new Map<string, Recipient>();
  for (const r of rows) {
    if (!z.email().safeParse(r.email).success || (!r.verified && !r.booker)) continue;
    if (!unique.has(r.email)) unique.set(r.email, r);
  }
  return [...unique.values()];
}
type Change = {
  initial?: boolean;
  previous?: number;
  added?: string[];
  seriesCount?: number;
  live?: boolean;
  backfill?: boolean;
};
export async function plan(db: DB, target: Target, change: Change = {}) {
  if (mode() === 'disabled') return 0;
  const now = Date.now(),
    { room = null, booking = null } = target;
  if (room) {
    const registered = await db.query(
      `INSERT INTO mail_occurrences(room,scope) SELECT id,$2 FROM rooms WHERE id=$1 AND scheduled_at IS NOT NULL
 ON CONFLICT(room) DO UPDATE SET scope=excluded.scope WHERE mail_occurrences.scope=excluded.scope RETURNING room`,
      [room, scope()],
    );
    if (!registered.rows.length) return 0;
  }
  const people = await recipients(db, target);
  if (!change.live && !change.backfill) {
    await db.query(
      `UPDATE mail_outbox SET status='obsolete',payload=null,action_hash=null,updated=$4 WHERE scope=$1 AND (room=$2 OR booking=$3)
 AND status IN ('queued','sending') AND (kind='pending' OR starts<>$5 OR $6 OR (kind IN ('update','invite','scheduled','confirmed') AND $7))`,
      [
        scope(),
        room,
        booking,
        now,
        people[0]?.start ?? 0,
        !!people[0]?.cancelled,
        change.previous !== undefined,
      ],
    );
  }
  const jobs: unknown[][] = [];
  for (const r of people) {
    if (r.declined || r.suspended) continue;
    const recipient = digest(r.email);
    function queue(kind: Kind, due = now) {
      const key = [
        scope(),
        room || booking,
        recipient,
        kind,
        kind === 'update' ? r.version : kind === 'email15' || kind === 'email60' ? r.start : '',
      ];
      jobs.push([
        digest(JSON.stringify(key)),
        scope(),
        room,
        booking,
        recipient,
        r.reference,
        kind,
        r.start,
        r.version,
        due,
        due,
        now,
        now,
        change.previous ?? null,
        change.seriesCount ?? null,
      ]);
    }
    if (!room) {
      if (['pending', 'declined', 'cancelled'].includes(r.status))
        queue(r.status === 'cancelled' ? 'withdrawn' : (r.status as Kind));
      continue;
    }
    if (r.ended) {
      if (r.cancelled && !change.backfill && !change.live) queue('cancelled');
      continue;
    }
    if (change.live) {
      queue('emailLive');
      continue;
    }
    if (!change.backfill) {
      if (change.initial || change.added?.includes(r.reference))
        queue(
          r.status === 'confirmed' && r.booker
            ? 'confirmed'
            : r.reference === 'host'
              ? 'scheduled'
              : 'invite',
        );
      else if (change.previous !== undefined) queue('update');
    }
    for (const n of [60, 15] as const)
      if (r.start - n * minute > now) queue(n === 60 ? 'email60' : 'email15', r.start - n * minute);
  }
  if (!jobs.length) return 0;
  const values = jobs
    .map((job, i) => '(' + job.map((_, n) => '$' + (i * job.length + n + 1)).join(',') + ')')
    .join(',');
  const { rows } = await db.query(
    `INSERT INTO mail_outbox(id,scope,room,booking,recipient,reference,kind,starts,version,due,next_attempt,created,updated,previous,series_count)
 VALUES ${values}
 ON CONFLICT(id) DO UPDATE SET version=excluded.version,status='queued',updated=excluded.updated,starts=excluded.starts,next_attempt=excluded.next_attempt,due=excluded.due
 WHERE mail_outbox.status='obsolete' AND mail_outbox.attempts=0 RETURNING id`,
    jobs.flat(),
  );
  return rows.length;
}
