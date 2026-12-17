import { z } from 'zod';
import {
  isSelectableMeetingAvatar,
  isPlaygroundAvatar,
  type MeetingAvatar,
} from '@/lib/meeting-avatars';
import { api, body, sameOrigin } from '@/lib/http';
import { requirePerson } from '@/lib/session';
import { transaction } from '@/lib/db';
import { getRoom } from '@/lib/authorization';
import { invariant } from '@/lib/errors';
import { limit } from '@/lib/rate-limit';
import type { Meeting } from '@/lib/types';
const joinInput = z.object({
  avatar: z
    .custom<MeetingAvatar>(isSelectableMeetingAvatar, 'Choose an avatar from the list.')
    .nullish(),
  visitId: z.uuid().optional(),
});

export const POST = (req: Request, { params }: { params: Promise<{ id: string }> }) =>
  api(async () => {
    sameOrigin(req);
    const p = await requirePerson();
    const { id } = await params;
    const { avatar, visitId } = req.body ? joinInput.parse(await body(req)) : {};
    invariant(
      !isPlaygroundAvatar(avatar) || p.playgroundAvatars,
      403,
      'Playground logo avatars are reserved for designated administrators.',
    );
    await getRoom(id);
    await limit('join:' + p.id, 30);
    return transaction(async (db) => {
      const {
        rows: [r],
      } = await db.query<Meeting>('SELECT * FROM rooms WHERE id=$1 FOR UPDATE', [id]);
      invariant(!r.ended, 410, 'This meeting has ended.');
      const {
        rows: [m],
      } = await db.query<{ status: string }>(
        'SELECT status FROM members WHERE room=$1 AND person=$2',
        [id, p.id],
      );
      invariant(m?.status !== 'denied', 403, 'The host has declined your request.');
      if (visitId) {
        await db.query(
          `UPDATE meeting_visits SET person=$3,name=$4,account=$5
           WHERE room=$1 AND id=$2 AND person IS NULL AND opened_at>=$6`,
          [id, visitId, p.id, p.name, p.account, Date.now() - 86400000],
        );
      }
      if (m && avatar !== undefined) {
        const updated = await db.query(
          'UPDATE members SET avatar=$3 WHERE room=$1 AND person=$2 AND avatar IS DISTINCT FROM $3 RETURNING person',
          [id, p.id, avatar],
        );
        if (updated.rows.length && m.status === 'admitted')
          await db.query('UPDATE rooms SET revision=revision+1 WHERE id=$1', [id]);
      }
      if (m?.status === 'admitted') return { status: 'admitted' };
      invariant(!r.locked, 423, 'This meeting is locked.');
      const {
        rows: [count],
      } = await db.query<{ total: string }>('SELECT COUNT(*) AS total FROM members WHERE room=$1', [
        id,
      ]);
      invariant(m || Number(count.total) < 25, 409, 'This room has reached its 25-person limit.');
      const status = r.lobby ? 'waiting' : 'admitted';
      // A new request after returning to preview keeps the same member ID.
      await db.query(
        `INSERT INTO members(room,person,status,joined,avatar) VALUES($1,$2,$3,$4,$5)
         ON CONFLICT(room,person) DO UPDATE SET joined=EXCLUDED.joined
         WHERE members.status='waiting'`,
        [id, p.id, status, Date.now(), avatar ?? null],
      );
      await db.query('UPDATE rooms SET revision=revision+1 WHERE id=$1', [id]);
      return { status: m?.status || status };
    });
  });
