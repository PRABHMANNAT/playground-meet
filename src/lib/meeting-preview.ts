export type PreviewRoom = {
  title: string;
  start: number | null;
  zone: string | null;
  minutes: number;
  lobby: boolean;
  ended: boolean;
  cancelled: boolean | null;
  version: number;
};

export function meetingSchedule(start: number, zone: string | null, minutes: number) {
  let timeZone = zone || 'UTC';
  try {
    new Intl.DateTimeFormat('en', { timeZone });
  } catch {
    timeZone = 'UTC';
  }
  const date = new Intl.DateTimeFormat('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone,
  }).format(start);
  const time = new Intl.DateTimeFormat('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
    timeZone,
  }).format(start);
  const zoneLabel = (timeZoneName: 'short' | 'longOffset') =>
    new Intl.DateTimeFormat('en-IN', { timeZone, timeZoneName })
      .formatToParts(start)
      .find((part) => part.type === 'timeZoneName')!.value;
  const short = zoneLabel('short');
  const offset = zoneLabel('longOffset').replace('GMT', 'UTC').replace('UTC+00:00', 'UTC');
  const label = short.startsWith('GMT') || short === offset ? offset : `${short} (${offset})`;
  return { date, time: `${time} ${label}`, duration: `${minutes} min` };
}

export function meetingPreview(room: PreviewRoom) {
  if (room.cancelled || room.ended) {
    return {
      title: room.cancelled ? 'Meeting cancelled' : 'Meeting ended',
      description: 'This Playground Meet room is closed.',
    };
  }
  const title = room.title.replace(/\s+/g, ' ').trim();
  const access = room.lobby ? 'Host approval required' : 'Join in your browser';
  const schedule =
    room.start === null ? undefined : meetingSchedule(room.start, room.zone, room.minutes);
  const description = schedule
    ? [schedule.date, schedule.time, schedule.duration, access].join(' · ')
    : `Video meeting · ${access}`;
  return { title, description, schedule };
}
