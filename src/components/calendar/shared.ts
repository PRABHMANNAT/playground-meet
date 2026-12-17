import { Temporal } from '@js-temporal/polyfill';
import { browserShareOrigin, request } from '@/lib/client';
import { meetingSchedule } from '@/lib/meeting-preview';
import { localDate, roomPath, tz, type CalendarEvent } from '@/lib/calendar/model';
export const bookingCelebrationKey = 'meet-booking-celebration';
export function myZone(fallback = 'UTC') {
  try {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return tz.safeParse(zone).success ? zone : fallback;
  } catch {
    return fallback;
  }
}
export function format(
  ms: number,
  zone: string,
  options: Intl.DateTimeFormatOptions = { dateStyle: 'medium', timeStyle: 'short' },
) {
  return new Intl.DateTimeFormat(undefined, { ...options, timeZone: zone }).format(ms);
}
export const act = <T = Record<string, unknown>>(action: string, fields: object = {}) =>
  request<T>('/api/schedule', { ...fields, action });
export const guest = <T = Record<string, unknown>>(action: string, fields: object = {}) =>
  request<T>('/api/booking', { ...fields, action });
export function dayPlus(day: string, days: number) {
  return Temporal.PlainDate.from(day).add({ days }).toString();
}
export const absolute = (path: string) => new URL(path, browserShareOrigin()).href;
export function shareText(
  e: Pick<CalendarEvent, 'id' | 'title' | 'start' | 'minutes' | 'info'>,
  zone: string,
  includeDescription = true,
) {
  const { date, time, duration } = meetingSchedule(e.start, e.info.zone || zone, e.minutes);
  return [
    e.title,
    [date, time, duration].join(' · '),
    includeDescription && e.info.description,
    absolute(roomPath(e.id)),
  ]
    .filter(Boolean)
    .join('\n');
}
export function groupDay(ms: number, now: number, zone: string) {
  const today = localDate(now, zone),
    date = localDate(ms, zone);
  return date === today
    ? 'Today'
    : date === dayPlus(today, 1)
      ? 'Tomorrow'
      : date <= dayPlus(today, 7 - Temporal.PlainDate.from(today).dayOfWeek)
        ? 'This week'
        : 'Later';
}
export function countdown(ms: number) {
  const sec = Math.max(0, Math.ceil(ms / 1000));
  return sec >= 86400
    ? Math.floor(sec / 86400) + 'd ' + Math.floor((sec % 86400) / 3600) + 'h'
    : sec >= 3600
      ? Math.floor(sec / 3600) + 'h ' + Math.floor((sec % 3600) / 60) + 'm'
      : Math.floor(sec / 60) + 'm ' + (sec % 60) + 's';
}
export const statusText = {
  organizer: 'Organiser',
  pending: 'Awaiting response',
  tentative: 'Tentative',
  accepted: 'Accepted',
  declined: 'Declined',
};
