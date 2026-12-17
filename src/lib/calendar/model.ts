import { Temporal } from '@js-temporal/polyfill';
import { z } from 'zod';
export const minute = 60000;
export const tz = z
  .string()
  .max(80)
  .refine((v) => {
    try {
      if (/^[+-]/.test(v)) return false;
      new Intl.DateTimeFormat('en', { timeZone: v });
      return true;
    } catch {
      return false;
    }
  }, 'Unknown time zone');
export const dateKey = z.iso.date();
export const calendarDuration = { min: 5, max: 480, default: 30 } as const;
export const duration = z.number().int().min(calendarDuration.min).max(calendarDuration.max);
export const offsets = z.array(z.number().int().min(0).max(10080)).max(8);
const reminderSounds = z.enum(['glass', 'bell', 'digital', 'rise']);
export type ReminderSound = z.infer<typeof reminderSounds>;
export const preferences = z.object({
  volume: z.number().min(0).max(1),
  dnd: z.boolean(),
  minutes: offsets,
  email60: z.boolean().default(true),
  email15: z.boolean().default(true),
  emailLive: z.boolean().default(true),
  zone: tz.optional(),
  sound: reminderSounds.default('glass'),
});
export const defaultPrefs = preferences.parse({ volume: 0.65, dnd: false, minutes: [15, 5, 1, 0] });
export const eventInput = z.object({
  title: z.string().trim().min(1).max(100),
  description: z.string().max(2000).default(''),
  start: z.number().int().positive(),
  minutes: duration,
  zone: tz,
  invites: z.array(z.string().trim().min(1).max(254)).max(24).default([]),
  weeks: z.number().int().min(1).max(12).default(1),
  reminders: offsets.nullable().default(null),
});
const clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
export const bookingDay = { start: '00:00', end: '24:00' } as const;
const closeTime = z.union([clock, z.literal(bookingDay.end)]);
export const meetingType = z.object({ title: z.string().trim().min(1).max(80), minutes: duration });
export const profileInput = z
  .object({
    published: z.boolean(),
    name: z.string().trim().min(1).max(60),
    bio: z.string().max(240),
    photo: z
      .string()
      .max(30000)
      .regex(/^(?:data:image\/(?:jpeg|webp|png);base64,[A-Za-z0-9+/=]+)?$/),
    zone: tz,
    days: z.array(z.number().int().min(1).max(7)).min(1).max(7),
    open: clock,
    close: closeTime,
    pause: z.union([clock, z.literal('')]),
    resume: z.union([clock, z.literal('')]),
    blocked: z.array(dateKey).max(120),
    buffer: z.number().int().min(0).max(120),
    notice: z.number().int().min(0).max(10080),
    daily: z.number().int().min(1).max(48).nullable(),
    approval: z.boolean(),
    cancelHours: z.number().int().min(0).max(168),
    types: z.array(meetingType).min(1).max(12),
  })
  .refine(
    (p) =>
      p.open < p.close &&
      ((!p.pause && !p.resume) || (!!p.pause && !!p.resume && p.pause < p.resume)),
    'Check working hours and break times.',
  );
export type Profile = z.infer<typeof profileInput>;
export const weeklyAvailabilityInput = z
  .object({
    days: profileInput.shape.days,
    open: clock,
    close: closeTime,
    zone: tz,
  })
  .refine((p) => p.open < p.close, 'Check working hours.');
export type PublicBookingProfile = Pick<
  Profile,
  'name' | 'bio' | 'photo' | 'zone' | 'types' | 'approval' | 'cancelHours'
> & { invitation?: true };
export const bookingNote = z.string().trim().max(1000);
export const quickBookingInput = z.object({
  name: z.string().trim().min(1).max(60).optional(),
  title: z.string().trim().min(1).max(100),
  minutes: duration.default(calendarDuration.default),
  zone: tz,
});
export const quickBookingHandle = /^~invite-[A-Za-z0-9_-]{32}$/;
export function defaultProfile(name: string, zone = 'UTC'): Profile {
  return {
    published: false,
    name,
    bio: '',
    photo: '',
    zone,
    days: [1, 2, 3, 4, 5, 6, 7],
    open: bookingDay.start,
    close: bookingDay.end,
    pause: '',
    resume: '',
    blocked: [],
    buffer: 0,
    notice: 0,
    daily: null,
    approval: false,
    cancelHours: 0,
    types: ['Quick connect', 'Discovery call', 'Discussion', 'Consultation'].map((title, i) => ({
      title,
      minutes: 15 * (i + 1),
    })),
  };
}
export function localDate(ms: number, zone: string) {
  return Temporal.Instant.fromEpochMilliseconds(ms)
    .toZonedDateTimeISO(zone)
    .toPlainDate()
    .toString();
}
export function localStart(day: string, time: string, zone: string) {
  return Temporal.PlainDateTime.from(day + 'T' + time).toZonedDateTime(zone, {
    disambiguation: 'reject',
  }).epochMilliseconds;
}
export function weekly(start: number, zone: string, n: number) {
  const d = Temporal.Instant.fromEpochMilliseconds(start).toZonedDateTimeISO(zone);
  return Array.from({ length: n }, (_, i) => d.add({ weeks: i }).epochMilliseconds);
}
export type Span = { start: number; minutes: number };
export function overlaps(a: Span, b: Span, buffer = 0) {
  return (
    a.start < b.start + (b.minutes + buffer) * minute &&
    b.start < a.start + (a.minutes + buffer) * minute
  );
}
export function slots(p: Profile, day: string, minutes: number, busy: Span[], now = Date.now()) {
  const date = Temporal.PlainDate.from(day),
    today = Temporal.PlainDate.from(localDate(now, p.zone));
  if (
    date.since(today).days < 0 ||
    date.since(today).days > 90 ||
    !p.days.includes(date.dayOfWeek) ||
    p.blocked.includes(day) ||
    (p.daily !== null && busy.filter((b) => localDate(b.start, p.zone) === day).length >= p.daily)
  )
    return [];
  const epoch = (d: Temporal.PlainDate, t: string) =>
    d.toPlainDateTime(t).toZonedDateTime(p.zone).epochMilliseconds;
  const next = date.add({ days: 1 });
  const close =
    p.close === bookingDay.end
      ? next.toZonedDateTime(p.zone).epochMilliseconds
      : epoch(date, p.close);
  const continuesAtMidnight =
    p.close === bookingDay.end &&
    p.open === bookingDay.start &&
    p.days.includes(next.dayOfWeek) &&
    !p.blocked.includes(next.toString());
  const latestEnd = continuesAtMidnight
    ? p.pause
      ? epoch(next, p.pause)
      : next.add({ days: 1 }).toZonedDateTime(p.zone).epochMilliseconds
    : close;
  const pause = p.pause ? epoch(date, p.pause) : null;
  const resume = p.resume ? epoch(date, p.resume) : null;
  const out: number[] = [];
  for (let start = epoch(date, p.open); start < close; start += 15 * minute) {
    const end = start + minutes * minute;
    if (end > latestEnd) break;
    if (
      start <= now + p.notice * minute ||
      (pause !== null && resume !== null && start < resume && end > pause)
    )
      continue;
    if (!busy.some((b) => overlaps({ start, minutes }, b, p.buffer))) out.push(start);
  }
  return out;
}
export type Answer = 'accepted' | 'declined' | 'tentative' | 'pending';
export type Invitation = { id: string; address: string; response: Answer; person: string | null };
export type CalendarEvent = {
  id: string;
  title: string;
  host: string;
  organizer: string;
  start: number;
  minutes: number;
  ended: boolean;
  started: boolean;
  calendarHidden: boolean;
  version: number;
  info: {
    description?: string;
    zone?: string;
    reminders?: number[] | null;
    series?: string;
    cancelled?: boolean;
  };
  answer: Answer | 'organizer';
  invites: Invitation[];
  note: string;
  guestNote?: string;
};
export type Notice = {
  id: string;
  message: string;
  created: number;
  seen: boolean;
  room: string | null;
};
export type Reservation = {
  id: string;
  label: string;
  name: string;
  email: string;
  starts: number;
  minutes: number;
  status: string;
  guestNote: string;
};
export type Workspace = {
  person: string;
  handle: string;
  events: CalendarEvent[];
  profile: Profile;
  notices: Notice[];
  preferences: typeof defaultPrefs;
  requests: Reservation[];
};
export const roomPath = (id: string) => '/playground-meet/' + id;
