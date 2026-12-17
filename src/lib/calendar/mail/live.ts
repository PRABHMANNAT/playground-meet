import { query, transaction } from '../../db';
import { roomService } from '../../livekit';
import { minute } from '../model';
import { mode, scope } from './config';
import { plan } from './planner';
import { ParticipantInfo_State, type WebhookEvent } from 'livekit-server-sdk';

async function connected(room: string, host: string, connection?: string) {
  await transaction(async (db) => {
    const now = Date.now();
    const changed = await db.query(
      `UPDATE mail_occurrences o SET live_at=$3 FROM rooms r JOIN members m ON m.room=r.id AND m.person=r.host JOIN people p ON p.id=r.host
 WHERE o.room=r.id AND o.room=$1 AND r.host=$2 AND o.scope=$4 AND o.live_at IS NULL AND r.scheduled_at<=$3 AND NOT r.ended AND m.status='admitted' AND p.suspended_at IS NULL
 AND ($5::text IS NULL OR EXISTS(SELECT 1 FROM meeting_attendance a WHERE a.room=r.id AND a.person=r.host AND a.connection=$5 AND a.joined_at BETWEEN greatest(r.scheduled_at,$3::bigint-180000) AND $3 AND a.left_at IS NULL)) RETURNING o.room`,
      [room, host, now, scope(), connection ?? null],
    );
    if (changed.rows.length) await plan(db, { room }, { live: true });
  });
}
export async function hostJoined(event: WebhookEvent) {
  if (
    mode() === 'disabled' ||
    event.event !== 'participant_joined' ||
    !event.room?.name ||
    !event.participant?.sid
  )
    return;
  await connected(event.room.name, event.participant.identity, event.participant.sid);
}
// Early joins and missing webhooks need fresh media evidence, even with an open attendance row.
export async function checkPresence() {
  if (mode() === 'disabled') return;
  const now = Date.now();
  const rows = await query<{ room: string; host: string; start: string }>(
    `WITH batch AS (SELECT o.room,r.host,r.scheduled_at FROM mail_occurrences o JOIN rooms r ON r.id=o.room
 WHERE o.scope=$1 AND o.live_at IS NULL AND NOT r.ended AND r.scheduled_at<=$2 AND r.scheduled_at+r.duration_minutes*60000::bigint>$2 AND o.checked<$3
 ORDER BY o.checked LIMIT 12 FOR UPDATE OF o SKIP LOCKED)
 UPDATE mail_occurrences o SET checked=$2 FROM batch b WHERE o.room=b.room RETURNING o.room,b.host,b.scheduled_at AS start`,
    [scope(), now, now - 30000],
  );
  const checks = await Promise.allSettled(
    rows.map(async (r) => {
      const p = await roomService(3).getParticipant(r.room, r.host);
      if (p.identity !== r.host || p.state !== ParticipantInfo_State.ACTIVE) return;
      const at = Number(p.joinedAtMs) || Number(p.joinedAt) * 1000;
      if (at > 0 && Math.max(at, Number(r.start)) >= now - 3 * minute)
        await connected(r.room, r.host);
    }),
  );
  return checks.filter(
    (result) => result.status === 'rejected' && result.reason?.code !== 'not_found',
  ).length;
}
