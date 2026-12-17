import { Temporal } from '@js-temporal/polyfill';
import { meetingInviteUrl } from '../../meeting-links';
import { exportEvent } from '../export';
import { tz, minute } from '../model';
import type { Recipient, Kind } from './planner';
import { sender, replyTo } from './config';

const clean = (s: string) => s.replace(/[\r\n\t]+/g, ' ').trim();
const escape = (s: string) =>
  s
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
export type Message = {
  from: string;
  reply_to: string;
  to: string;
  subject: string;
  text: string;
  html: string;
  attachments?: { filename: string; content: string }[];
};
export function render(
  r: Recipient,
  kind: Kind,
  room: string | null,
  origin: string,
  action: string,
  now: number,
  previous?: number | null,
  series = 1,
): Message {
  const host = r.reference === 'host',
    title = clean(r.title),
    zone = tz.safeParse(r.zone).success ? r.zone : 'UTC';
  const format = (ms: number) =>
    Temporal.Instant.fromEpochMilliseconds(ms)
      .toZonedDateTimeISO(zone)
      .toLocaleString('en-AU', { dateStyle: 'medium', timeStyle: 'short' });
  const when = format(r.start) + ' – ' + format(r.start + r.minutes * minute) + ' · ' + zone;
  const heading = {
    scheduled: 'Meeting scheduled',
    invite: 'You’re invited',
    confirmed: 'Booking confirmed',
    pending: host ? 'Booking request' : 'Awaiting approval',
    declined: 'Booking declined',
    withdrawn: 'Request withdrawn',
    cancelled: 'Meeting cancelled',
    update: 'Meeting updated',
    email60: 'Meeting reminder',
    email15: 'Meeting reminder',
    emailLive: 'Meeting started',
  }[kind];
  const offset = kind === 'email60' ? 60 : kind === 'email15' ? 15 : 0;
  const subject =
    kind === 'emailLive'
      ? title + ' has started'
      : offset && now - r.start + offset * minute < minute
        ? title + ' starts in ' + (offset === 60 ? '1 hour' : '15 minutes')
        : heading + ' · ' + title;
  const link = room && kind !== 'cancelled' ? meetingInviteUrl(room, origin) : '';
  const review = (kind === 'invite' || (kind === 'update' && !r.booker)) && !host;
  const primary = review
    ? r.person
      ? origin + '/?event=' + room + '#calendar'
      : action
    : kind === 'pending' && host
      ? origin + '/schedule'
      : link;
  const label = review
    ? 'Review invitation'
    : kind === 'pending'
      ? 'Review request'
      : kind === 'emailLive'
        ? 'Join now'
        : kind === 'email15'
          ? 'Join meeting'
          : 'View meeting';
  const note =
    kind === 'pending'
      ? host
        ? 'Review this request in your calendar.'
        : 'The organiser has not confirmed this time yet.'
      : kind === 'declined'
        ? 'The request was declined.'
        : kind === 'withdrawn'
          ? 'The guest withdrew this request.'
          : kind === 'cancelled'
            ? 'This meeting is no longer scheduled.'
            : host
              ? 'You organise this meeting.'
              : kind === 'invite'
                ? 'Please review your invitation.'
                : kind === 'emailLive'
                  ? 'The organiser has connected.'
                  : kind === 'confirmed'
                    ? 'Your time is reserved.'
                    : r.booker
                      ? 'You booked this time.'
                      : 'You were invited to this meeting.';
  const lines = [
    title,
    'Organiser · ' + clean(r.organizer),
    when,
    previous && previous !== r.start ? 'Previously · ' + format(previous) + ' · ' + zone : '',
    series > 1
      ? 'Repeats weekly for ' +
        series +
        ' meetings. Links and calendar files below cover the first date.'
      : '',
    note,
  ].filter(Boolean);
  const calendar =
    room && link && ['scheduled', 'invite', 'confirmed', 'update'].includes(kind)
      ? exportEvent(
          { id: room, start: r.start, title, minutes: r.minutes, version: r.version, info: {} },
          origin,
        )
      : null;
  const links = [
    ...(link ? [['Meeting link', link]] : []),
    ...(calendar
      ? [
          ['Google Calendar', calendar.google],
          ['Outlook', calendar.outlook],
        ]
      : []),
    ...(link && action ? [['Manage reminders for this meeting', action]] : []),
  ];
  const footer =
    'Playground Meet · ' +
    (calendar ? 'Calendar copies won’t update automatically. ' : '') +
    'Questions? Reply to this email.';
  return {
    from: sender,
    reply_to: replyTo,
    to: r.email,
    subject,
    text: [
      heading,
      ...lines,
      primary && primary !== link ? label + ' · ' + primary : '',
      ...links.map(([name, url]) => (url === primary ? label : name) + ' · ' + url),
      footer,
    ]
      .filter(Boolean)
      .join('\n\n'),
    html: `<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0;background:#f5f5f5;color:#171717;font:16px/1.5 Arial,sans-serif"><div style="display:none">${escape(title + ' · ' + when)}</div><div style="max-width:520px;margin:auto;background:white;padding:24px;overflow-wrap:anywhere"><b>Playground Meet</b><h1 style="font-size:25px">${heading}</h1>${lines.map((line, i) => '<p style="' + (i === 2 ? 'font-weight:bold;background:#f2f3f5;padding:14px' : 'margin:8px 0') + '">' + escape(line) + '</p>').join('')}${primary ? '<a style="display:inline-block;padding:13px 20px;margin:16px 0;background:#151515;color:white;border-radius:10px;text-decoration:none" href="' + escape(primary) + '">' + label + '</a>' : ''}${links.map(([name, url]) => '<p style="font-size:14px;word-break:break-word"><a style="color:#19499c" href="' + escape(url) + '">' + escape(name === 'Meeting link' ? url : name) + '</a></p>').join('')}<p style="font-size:13px;color:#555">${footer}</p></div></body></html>`,
    ...(calendar && {
      attachments: [
        { filename: 'meeting.ics', content: Buffer.from(calendar.ics).toString('base64') },
      ],
    }),
  };
}
