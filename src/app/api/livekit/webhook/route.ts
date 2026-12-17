import { hostJoined } from '@/lib/calendar/mail/live';
import { dispatchSoon } from '@/lib/calendar/mail/worker';
import { WebhookReceiver } from 'livekit-server-sdk';
import { mediaConfig, roomService } from '@/lib/livekit';
import { query, store } from '@/lib/db';
import { readBody } from '@/lib/read-body';
import { recordAttendance } from '@/lib/attendance';
export async function POST(req: Request) {
  const { key, secret } = mediaConfig();
  let event;
  try {
    event = await new WebhookReceiver(key, secret).receive(
      await readBody(req),
      req.headers.get('authorization') || '',
    );
  } catch {
    return new Response('Invalid signature', { status: 401 });
  }
  if (event.event === 'participant_joined' && event.room?.name && event.participant?.identity) {
    const room = event.room.name,
      person = event.participant.identity;
    const [allowed] = await query(
      'SELECT m.person FROM members m JOIN rooms r ON r.id=m.room JOIN people p ON p.id=m.person WHERE m.room=$1 AND m.person=$2 AND m.status=$3 AND r.ended=FALSE AND p.suspended_at IS NULL',
      [room, person, 'admitted'],
    );
    if (!allowed) {
      await roomService().removeParticipant(room, person);
      return new Response('OK');
    }
  }
  if (['participant_joined', 'participant_left', 'room_finished'].includes(event.event))
    await recordAttendance((await store()).db, event);
  if (event.event === 'participant_joined') {
    await hostJoined(event);
    dispatchSoon();
  }
  return new Response('OK');
}
