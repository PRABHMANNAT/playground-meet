'use client';
import { useState } from 'react';
import { Temporal } from '@js-temporal/polyfill';
import { Dialog } from '../dialog';
import { localStart, type CalendarEvent, type Profile } from '@/lib/calendar/model';
import { act } from './shared';
export function EventEditor({
  date,
  time,
  zone,
  event,
  duplicate,
  initialTitle,
  templates,
  onClose,
  onSave,
}: {
  date: string;
  time: string;
  zone: string;
  event?: CalendarEvent;
  duplicate?: boolean;
  initialTitle?: string;
  templates: Profile['types'];
  onClose: () => void;
  onSave: (id: string) => void;
}) {
  const [busy, setBusy] = useState(false),
    [err, error] = useState(''),
    [title, setTitle] = useState(event?.title ?? initialTitle ?? ''),
    [minutes, setMinutes] = useState(event?.minutes ?? 30);
  const d =
    event && !duplicate
      ? Temporal.Instant.fromEpochMilliseconds(event.start).toZonedDateTimeISO(zone)
      : null;
  return (
    <Dialog
      title={event && !duplicate ? 'Edit meeting' : 'Schedule meeting'}
      open
      onClose={onClose}
      dismissible={!busy}
      className="cal-dialog"
    >
      <form
        className="cal-form"
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy) return;
          setBusy(true);
          error('');
          const f = new FormData(e.currentTarget),
            value = (k: string) => String(f.get(k) ?? '');
          try {
            const start = localStart(value('date'), value('time'), zone);
            const res = await act<{ ids: string[] }>(event && !duplicate ? 'edit' : 'create', {
              id: event?.id,
              version: event?.version,
              title,
              start,
              minutes,
              description: value('description'),
              zone,
              invites: value('guests')
                .split(/[,\n]/)
                .map((s) => s.trim())
                .filter(Boolean),
              weeks: Number(value('weeks') || 1),
              reminders: value('reminders').trim()
                ? value('reminders').split(',').map(Number)
                : null,
            });
            onSave(res.ids[0]);
          } catch (ex) {
            error(
              ex instanceof RangeError
                ? 'This local time is skipped or repeated by a clock change. Choose another time.'
                : (ex as Error).message,
            );
          } finally {
            setBusy(false);
          }
        }}
      >
        <label>
          Meeting title
          <input
            autoFocus
            required
            maxLength={100}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Team catch-up"
          />
        </label>
        <div className="cal-fields">
          <label>
            Date
            <input
              name="date"
              type="date"
              required
              defaultValue={d?.toPlainDate().toString() ?? date}
            />
          </label>
          <label>
            Start time
            <input
              name="time"
              type="time"
              required
              defaultValue={d?.toPlainTime().toString().slice(0, 5) ?? time}
            />
          </label>
          <label>
            Minutes
            <input
              type="number"
              min="5"
              max="480"
              required
              value={minutes}
              onChange={(e) => setMinutes(Number(e.target.value))}
            />
          </label>
        </div>
        <small>{zone}</small>
        <label>
          {event && !duplicate ? 'Invite more people' : 'Invite people'}
          <input
            name="guests"
            placeholder="Email or @username, separated by commas"
            maxLength={5000}
            defaultValue={duplicate ? event?.invites.map((i) => i.address).join(', ') : ''}
          />
        </label>
        <small>
          Email requires a verified organiser and enabled delivery. Members can verify in Reminder
          preferences. You can also share a link.
        </small>
        <details>
          <summary>Meeting options</summary>
          <label>
            Description
            <textarea name="description" defaultValue={event?.info.description} maxLength={2000} />
          </label>
          {(!event || duplicate) && (
            <>
              <label>
                Repeat weekly
                <select name="weeks" defaultValue="1">
                  {[1, 2, 3, 4, 6, 8, 12].map((n) => (
                    <option key={n} value={n}>
                      {n === 1 ? 'Does not repeat' : n + ' occurrences'}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Use a meeting type
                <select
                  defaultValue=""
                  onChange={(e) => {
                    const t = templates[Number(e.target.value)];
                    if (t) {
                      setTitle(t.title);
                      setMinutes(t.minutes);
                    }
                  }}
                >
                  <option value="" disabled>
                    Choose a template
                  </option>
                  {templates.map((t, i) => (
                    <option key={i} value={i}>
                      {t.title}
                    </option>
                  ))}
                </select>
              </label>
            </>
          )}
          <label>
            Reminder minutes before start
            <input
              name="reminders"
              placeholder="Use personal preferences"
              defaultValue={event?.info.reminders?.join(', ')}
            />
          </label>
        </details>
        {err && <p role="alert">{err}</p>}
        <button className="cal-primary" disabled={busy}>
          {busy ? 'Saving…' : event && !duplicate ? 'Save changes' : 'Schedule meeting'}
        </button>
      </form>
    </Dialog>
  );
}
