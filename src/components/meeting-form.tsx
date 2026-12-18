'use client';
import { useState, type CSSProperties } from 'react';
import {
  ArrowRight,
  CalendarClock,
  Check,
  Video,
  Link2 as LinkIcon,
  Send,
  ShieldCheck,
  UserRound,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { request } from '@/lib/client';
import { meetingPath, meetingInviteUrl } from '@/lib/meeting-links';
import { useToast } from './providers';
import { MailSettings } from './calendar/mail-settings';
import { SchedulePicker } from './schedule-picker';
import { BookingLinkForm } from './calendar/booking-link-form';
import { scheduledTimestamp } from '@/lib/schedule-date-time';
import type { Person } from '@/lib/types';
export type MeetingAction = 'start' | 'schedule' | 'invite';
export function MeetingForm({
  mode,
  setMode,
  person,
  onChange,
  onScheduled,
  onSignIn,
}: {
  mode: MeetingAction;
  setMode: (mode: MeetingAction) => void;
  person: Person | null;
  onChange: (p: Person) => void;
  onScheduled: () => void;
  onSignIn: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [scheduled, setScheduled] = useState<{
    id: string;
    title: string;
    at: number;
    url: string;
  } | null>(null);
  const [scheduleError, setScheduleError] = useState('');
  const [scheduleDate, setScheduleDate] = useState('');
  const [scheduleTime, setScheduleTime] = useState('');
  const [title, setTitle] = useState('Team meeting');
  const [zone, setZone] = useState('');
  const router = useRouter(),
    toast = useToast();
  const quickSchedule = mode === 'schedule' && !!person?.account;
  const form = (
    <form
      className="stack"
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy) return;
        const f = new FormData(e.currentTarget);
        setScheduleError('');
        const scheduledAt =
          mode === 'schedule' ? scheduledTimestamp(scheduleDate, scheduleTime) : undefined;
        if (mode === 'schedule' && (!scheduleDate || !scheduleTime)) {
          setScheduleError('Choose a date and time for your meeting.');
          e.currentTarget
            .querySelectorAll<HTMLButtonElement>('[aria-haspopup="dialog"]')
            [scheduleDate ? 1 : 0]?.focus();
          return;
        }
        if (scheduledAt === null) {
          setScheduleError('That local time is not available on this date. Choose another time.');
          return;
        }
        if (
          scheduledAt !== undefined &&
          (!Number.isFinite(scheduledAt) || scheduledAt <= Date.now())
        ) {
          setScheduleError('Choose a future date and time.');
          return;
        }
        const invites = String(f.get('invites') ?? '')
          .split(',')
          .map((v) => v.trim())
          .filter(Boolean);
        const verification =
          e.currentTarget.elements.namedItem('notificationCode') ??
          e.currentTarget.elements.namedItem('notificationEmail');
        if (invites.length && verification instanceof HTMLInputElement) {
          verification.focus();
          toast(
            f.has('notificationCode')
              ? 'Enter the code and select Verify email to send invitations.'
              : 'Verify your email to send invitations. Your guest list will stay here.',
          );
          return;
        }
        setBusy(true);
        try {
          if (!quickSchedule) {
            const { person: p } = await request<{ person: Person }>('/api/session', {
              name: f.get('name'),
            });
            onChange(p);
          }
          const { id } = await request<{ id: string }>('/api/meetings', {
            title: f.get('title'),
            lobby: true,
            scheduledAt,
            ...(scheduledAt && { zone, invites }),
          });
          if (scheduledAt !== undefined) {
            setScheduled({
              id,
              title: String(f.get('title')),
              at: scheduledAt,
              url: meetingInviteUrl(id),
            });
            onScheduled();
          } else router.push(meetingPath(id));
        } catch (e) {
          toast((e as Error).message);
        } finally {
          setBusy(false);
        }
      }}
    >
      {!quickSchedule && (
        <label>
          Your name
          <span className="launch-field-control">
            <UserRound size={18} aria-hidden="true" />
            <input
              name="name"
              placeholder="Enter your name"
              defaultValue={person?.name}
              key={person?.id}
              required
              maxLength={60}
              autoComplete="name"
            />
          </span>
        </label>
      )}
      <label>
        Meeting name
        <span className="launch-field-control">
          <Video size={18} aria-hidden="true" />
          <input
            name="title"
            placeholder="e.g. Design review"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            required
            maxLength={100}
          />
        </span>
      </label>
      {mode === 'schedule' && (
        <div className="stack schedule-fields">
          <SchedulePicker
            date={scheduleDate}
            time={scheduleTime}
            zone={zone}
            invalid={!!scheduleError}
            onDateChange={(value) => {
              setScheduleDate(value);
              setScheduleError('');
            }}
            onTimeChange={(value) => {
              setScheduleTime(value);
              setScheduleError('');
            }}
          />
          <p id="schedule-zone" className="muted">
            Your time zone: {zone}. Guests see the time in their own time zone.
          </p>
          <MailSettings
            key={person?.account ? person.id : 'guest'}
            invite
            onGuest={quickSchedule ? undefined : onChange}
          />
          {scheduleError && (
            <p id="schedule-error" className="error-message" role="alert">
              {scheduleError}
            </p>
          )}
        </div>
      )}
      <button className="button primary full" disabled={busy}>
        {busy ? 'Please wait…' : mode === 'schedule' ? 'Schedule meeting' : 'Start meeting'}
        <ArrowRight size={18} />
      </button>
      <div className="form-footnote">
        <ShieldCheck size={14} />
        <span>Waiting room is on by default.</span>
      </div>
    </form>
  );
  return (
    <section className="launch-card" id="start" tabIndex={-1}>
      <div
        className="launch-tabs"
        role="group"
        aria-label="Meeting action"
        style={
          {
            '--selected-index': mode === 'start' ? 0 : mode === 'schedule' ? 1 : 2,
          } as CSSProperties
        }
      >
        <button
          type="button"
          disabled={busy}
          aria-pressed={mode === 'start'}
          onClick={() => {
            setMode('start');
            setScheduled(null);
            setScheduleError('');
          }}
        >
          <Video size={20} strokeWidth={1.7} aria-hidden="true" /> New meeting
        </button>
        <button
          type="button"
          disabled={busy}
          aria-pressed={mode === 'schedule'}
          onClick={() => {
            setMode('schedule');
            setScheduleError('');
            setZone(Intl.DateTimeFormat().resolvedOptions().timeZone);
          }}
        >
          <CalendarClock size={20} strokeWidth={1.7} aria-hidden="true" /> Schedule
        </button>
        <button
          type="button"
          disabled={busy}
          aria-pressed={mode === 'invite'}
          onClick={() => {
            setMode('invite');
            setScheduled(null);
            setScheduleError('');
          }}
        >
          <Send size={20} strokeWidth={1.7} aria-hidden="true" /> Invite
        </button>
      </div>
      {scheduled && mode === 'schedule' ? (
        <div className="stack schedule-confirmation">
          <div className="schedule-result" role="status">
            <span className="schedule-result-icon">
              <Check size={19} strokeWidth={2.3} aria-hidden="true" />
            </span>
            <div>
              <h2>Meeting scheduled</h2>
              <p>{scheduled.title}</p>
              <small>
                <time dateTime={new Date(scheduled.at).toISOString()}>
                  {new Date(scheduled.at).toLocaleString(undefined, {
                    dateStyle: 'medium',
                    timeStyle: 'short',
                  })}
                </time>
                {' · '}
                {zone}
              </small>
            </div>
          </div>
          <label>
            Invite link
            <input value={scheduled.url} readOnly onFocus={(event) => event.target.select()} />
          </label>
          <button
            className="button primary full"
            onClick={() =>
              navigator.clipboard
                .writeText(scheduled.url)
                .then(() => toast('Meeting link copied.'))
                .catch(() => toast('Select and copy the invite link above.'))
            }
          >
            <LinkIcon size={16} /> Copy invite link
          </button>
          <div className="schedule-followups">
            <Link className="button schedule-open" href={meetingPath(scheduled.id)}>
              Open meeting <ArrowRight size={15} aria-hidden="true" />
            </Link>
            {person?.account && (
              <Link className="button secondary" href={'/?event=' + scheduled.id + '#calendar'}>
                Meeting details
              </Link>
            )}
          </div>
          <button className="button schedule-reset" onClick={() => setScheduled(null)}>
            Schedule another meeting
          </button>
          <p className="muted">
            Share this link with your guests. You can join early to check your devices.
          </p>
        </div>
      ) : mode === 'invite' ? (
        person?.account ? (
          <BookingLinkForm
            key={person.id}
            name={person.name}
            initialTitle={title === 'Team meeting' ? '' : title}
          />
        ) : (
          <div className="launch-invite">
            <div className="launch-invite-copy">
              <h2>Let guests pick a time</h2>
              <p>Share a booking link so guests can choose an available time.</p>
            </div>
            <button type="button" className="button primary full" onClick={onSignIn}>
              Sign in to create a link <ArrowRight size={16} aria-hidden="true" />
            </button>
          </div>
        )
      ) : (
        form
      )}
    </section>
  );
}
