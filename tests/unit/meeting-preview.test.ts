import { expect, test, vi } from 'vitest';
import { meetingPreview, meetingSchedule, type PreviewRoom } from '../../src/lib/meeting-preview';
import { shareText } from '../../src/components/calendar/shared';

const room: PreviewRoom = {
  title: 'Planning   &\nreview',
  start: Date.UTC(2026, 11, 17, 20, 30),
  zone: 'Asia/Kolkata',
  minutes: 45,
  version: 0,
  lobby: true,
  ended: false,
  cancelled: false,
};

test('a shared meeting uses its own date, time zone and duration across midnight', () => {
  expect(meetingPreview(room)).toMatchObject({
    title: 'Planning & review',
    description: 'Fri, 18 Dec 2026 · 2:00 AM IST (UTC+05:30) · 45 min · Host approval required',
  });
  expect(meetingSchedule(room.start!, 'America/New_York', 45).time).toContain('UTC-05:00');
  expect(meetingSchedule(Date.UTC(2026, 6, 2), 'America/New_York', 45).time).toContain('UTC-04:00');
  expect(meetingSchedule(room.start!, 'Invalid/Zone', 45).time).toBe('8:30 PM UTC');
});

test('instant rooms have no fake schedule and closed rooms hide meeting details', () => {
  expect(meetingPreview({ ...room, start: null, lobby: false }).description).toBe(
    'Video meeting · Join in your browser',
  );
  for (const cancelled of [true, false]) {
    const closed = meetingPreview({ ...room, cancelled, ended: true });
    expect(closed.title).toBe(cancelled ? 'Meeting cancelled' : 'Meeting ended');
    expect(closed.schedule).toBeUndefined();
    expect(closed.description).not.toContain('Planning');
  }
});

test('the WhatsApp message includes the meeting link and excludes notes and other URLs', () => {
  vi.stubGlobal('document', { body: { dataset: { meetOrigin: 'https://meet.example.com' } } });
  try {
    const event = {
      id: 'abcdef-123456-123456',
      title: 'Project review',
      start: room.start!,
      minutes: 45,
      info: { zone: 'Asia/Kolkata', description: 'Notes https://private.example.com' },
    };
    expect(shareText(event, 'UTC', false)).toBe(
      'Project review\nFri, 18 Dec 2026 · 2:00 AM IST (UTC+05:30) · 45 min\nhttps://meet.example.com/playground-meet/abcdef-123456-123456',
    );
    expect(shareText(event, 'UTC')).toContain(event.info.description);
  } finally {
    vi.unstubAllGlobals();
  }
});
