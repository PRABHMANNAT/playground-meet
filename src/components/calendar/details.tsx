'use client';
import { useState } from 'react';
import {
  ArrowUpRight,
  CalendarDays,
  CalendarX,
  ChevronDown,
  Clock3,
  Copy,
  Files,
  LockKeyhole,
  Mail,
  PencilLine,
  Share2,
} from 'lucide-react';
import { Dialog } from '../dialog';
import { type CalendarEvent, roomPath } from '@/lib/calendar/model';
import { exportEvent } from '@/lib/calendar/export';
import { absolute, act, format, shareText, statusText } from './shared';
export function MeetingDetails({
  event: e,
  zone,
  close,
  edit,
  refresh,
  confirmCancellation,
}: {
  event: CalendarEvent;
  zone: string;
  close: () => void;
  edit: (duplicate: boolean) => void;
  refresh: () => Promise<void>;
  confirmCancellation: boolean;
}) {
  const [msg, message] = useState(''),
    [busy, working] = useState(false),
    [note, setNote] = useState(e.note),
    [confirmCancel, setConfirmCancel] = useState(confirmCancellation);
  const owner = e.answer === 'organizer',
    future = e.start > Date.now() && !e.ended,
    canCancel = owner && future && !e.started,
    active = !e.ended && e.start + e.minutes * 60000 > Date.now(),
    external = exportEvent(e, absolute('/'));
  const perform = async (fn: () => Promise<unknown>, success = '') => {
    if (busy) return;
    working(true);
    message('');
    try {
      await fn();
      await refresh();
      message(success);
    } catch (error) {
      message((error as Error).message);
    } finally {
      working(false);
    }
  };
  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      message('Copied to clipboard.');
    } catch {
      message(text);
    }
  };
  function download() {
    const url = URL.createObjectURL(
      new Blob([external.ics], { type: 'text/calendar;charset=utf-8' }),
    );
    const a = document.createElement('a');
    a.href = url;
    a.download = e.id + '.ics';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 3000);
  }
  return (
    <Dialog
      open
      title={e.title}
      onClose={close}
      className="cal-dialog cal-meeting-dialog"
      headingIcon={
        <span className="cal-dialog-icon">
          <CalendarDays size={19} aria-hidden="true" />
        </span>
      }
    >
      <div className="cal-detail">
        <div className="cal-meeting-meta">
          <Clock3 size={17} aria-hidden="true" />
          <div>
            <strong>{format(e.start, zone)}</strong>
            <small>
              {zone} · {e.minutes} min · Hosted by {e.organizer}
            </small>
          </div>
        </div>
        {e.info.description && <p>{e.info.description}</p>}
        {e.guestNote && (
          <div>
            <h3>Note from the guest</h3>
            <p className="cal-guest-note">{e.guestNote}</p>
          </div>
        )}
        {e.ended && <strong>{e.info.cancelled ? 'Cancelled' : 'Ended'}</strong>}
        <div className="cal-tools cal-meeting-links">
          {active && (
            <a className="cal-primary" href={roomPath(e.id)}>
              Join meeting <ArrowUpRight size={16} />
            </a>
          )}
          <button onClick={() => void copy(absolute(roomPath(e.id)))}>
            <Copy size={15} />
            Meeting link
          </button>
        </div>
        {e.invites.length > 0 && (
          <section>
            <h3>{owner ? 'Participants' : 'Your invitation'}</h3>
            {e.invites.map((i) => (
              <div className="cal-row" key={i.id}>
                <span>
                  {i.address}
                  <small>{statusText[i.response]}</small>
                </span>
                {owner && !i.person && active && (
                  <button
                    disabled={busy}
                    onClick={async () => {
                      working(true);
                      try {
                        const { token } = await act<{ token: string }>('inviteLink', { id: i.id });
                        await copy(absolute('/invitation#' + token));
                      } catch (err) {
                        message((err as Error).message);
                      } finally {
                        working(false);
                      }
                    }}
                  >
                    Copy new RSVP link
                  </button>
                )}
              </div>
            ))}
            {!owner && active && (
              <div className="cal-tools">
                {(['accepted', 'tentative', 'declined'] as const).map((r, i) => (
                  <button
                    disabled={busy}
                    key={r}
                    aria-pressed={e.answer === r}
                    onClick={() =>
                      perform(
                        () => act('answer', { id: e.invites[0].id, response: r }),
                        'Response saved.',
                      )
                    }
                  >
                    {['Accept', 'Tentative', 'Decline'][i]}
                  </button>
                ))}
              </div>
            )}
          </section>
        )}
        <details className="cal-disclosure" name={`meeting-actions-${e.id}`}>
          <summary>
            <Share2 size={17} aria-hidden="true" /> Share or export
            <ChevronDown size={16} aria-hidden="true" />
          </summary>
          <div className="cal-disclosure-body cal-share-actions">
            <button onClick={() => void copy(shareText(e, zone))}>
              <Copy size={16} aria-hidden="true" /> Copy invitation
            </button>
            <a
              href={
                'mailto:?subject=' +
                encodeURIComponent(e.title) +
                '&body=' +
                encodeURIComponent(shareText(e, zone))
              }
            >
              <Mail size={16} aria-hidden="true" /> Email
            </a>
            <a
              target="_blank"
              rel="noreferrer"
              href={'https://wa.me/?text=' + encodeURIComponent(shareText(e, zone, false))}
            >
              <img src="/brand/calendar-whatsapp.svg" alt="" width={16} height={16} /> WhatsApp
            </a>
            <a target="_blank" rel="noreferrer" href={external.google}>
              <img src="/brand/calendar-google-calendar.svg" alt="" width={16} height={16} /> Google
              Calendar
            </a>
            <a target="_blank" rel="noreferrer" href={external.outlook}>
              <img src="/brand/calendar-outlook.svg" alt="" width={16} height={16} /> Outlook
            </a>
            <button onClick={download}>
              <img src="/brand/calendar-apple.svg" alt="" width={16} height={16} /> Apple Calendar /
              ICS
            </button>
          </div>
        </details>
        <details className="cal-disclosure" name={`meeting-actions-${e.id}`}>
          <summary>
            <LockKeyhole size={17} aria-hidden="true" /> Private notes
            <ChevronDown size={16} aria-hidden="true" />
          </summary>
          <div className="cal-disclosure-body cal-private-note">
            <label>
              <small>Only visible to you</small>
              <textarea
                aria-label="Private notes"
                maxLength={5000}
                value={note}
                onChange={(v) => setNote(v.target.value)}
              />
            </label>
            <button
              className="cal-primary"
              disabled={busy || note === e.note}
              onClick={() => perform(() => act('note', { id: e.id, note }), 'Notes saved.')}
            >
              Save notes
            </button>
          </div>
        </details>
        <div className="cal-tools cal-meeting-actions">
          {canCancel && (
            <button disabled={busy} onClick={() => edit(false)}>
              <PencilLine size={15} aria-hidden="true" /> Edit or invite
            </button>
          )}
          <button disabled={busy} onClick={() => edit(true)}>
            <Files size={15} aria-hidden="true" /> Duplicate meeting
          </button>
          {canCancel && !confirmCancel && (
            <button className="cal-danger" disabled={busy} onClick={() => setConfirmCancel(true)}>
              <CalendarX size={15} aria-hidden="true" /> Cancel meeting
            </button>
          )}
        </div>
        {canCancel && confirmCancel && (
          <div className="cal-cancel-confirm">
            <p>Cancel this meeting for all participants?</p>
            <p>It will be removed from your calendar.</p>
            <div className="cal-tools">
              <button autoFocus disabled={busy} onClick={() => setConfirmCancel(false)}>
                Keep meeting
              </button>
              <button
                className="cal-danger"
                disabled={busy}
                onClick={() =>
                  void perform(
                    () => act('cancel', { id: e.id, removeFromCalendar: true }),
                    'Meeting cancelled and removed from your calendar.',
                  )
                }
              >
                {busy ? 'Cancelling…' : 'Confirm cancellation'}
              </button>
            </div>
          </div>
        )}
        {msg && (
          <p className="cal-dialog-feedback" role="status">
            {msg}
          </p>
        )}
      </div>
    </Dialog>
  );
}
