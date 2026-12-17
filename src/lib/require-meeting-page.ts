import 'server-only';

import { cache } from 'react';
import { notFound } from 'next/navigation';
import { query } from './db';
import { validMeetingId } from './ids';
import type { PreviewRoom } from './meeting-preview';

// Share one lookup between the page and its metadata, only for this request.
export const requireMeetingPage = cache(async (id: string) => {
  if (!validMeetingId(id)) notFound();
  const [room] = await query<PreviewRoom>(
    `SELECT title, lobby, ended, scheduled_at::float8 AS start, duration_minutes AS minutes,
            schedule_info->>'zone' AS zone, schedule_info->>'cancelled'='true' AS cancelled,
            calendar_version AS version
       FROM rooms WHERE id=$1`,
    [id],
  );
  if (!room) notFound();
  return room;
});
