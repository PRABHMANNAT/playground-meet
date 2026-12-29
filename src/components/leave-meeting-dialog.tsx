'use client';
import { useId, useRef, useState } from 'react';
import { LoaderCircle, LogOut, PhoneOff, Users } from 'lucide-react';
import { Dialog } from './dialog';

export function LeaveMeetingDialog({
  open,
  onClose,
  meetingTitle,
  participants,
  host,
  finishMedia,
  downloadUnsaved,
  onLeave,
  onEnd,
}: {
  open: boolean;
  onClose: () => void;
  meetingTitle: string;
  participants: number;
  host: boolean;
  finishMedia: () => Promise<boolean>;
  downloadUnsaved: () => void;
  onLeave: () => Promise<void>;
  onEnd: () => Promise<boolean>;
}) {
  const descriptionId = useId();
  const [pending, setPending] = useState<'leave' | 'end' | null>(null);
  const [error, setError] = useState('');
  const [unsaved, setUnsaved] = useState(false);
  const busy = useRef(false);
  function close() {
    if (busy.current) return;
    setError('');
    setUnsaved(false);
    onClose();
  }
  async function choose(action: 'leave' | 'end') {
    if (busy.current) return;
    busy.current = true;
    setPending(action);
    setError('');
    try {
      if (!unsaved && !(await finishMedia())) {
        setUnsaved(true);
        return;
      }
      if (action === 'leave') await onLeave();
      else if (!(await onEnd())) setError('The meeting is still open. Please try again.');
    } catch {
      setError(
        action === 'leave'
          ? 'Couldn’t leave the meeting. Please try again.'
          : 'Couldn’t end the meeting. Please try again.',
      );
    } finally {
      busy.current = false;
      setPending(null);
    }
  }
  return (
    <Dialog
      open={open}
      onClose={close}
      title="Leave meeting?"
      className="leave-dialog"
      descriptionId={descriptionId}
      dismissible={!pending}
    >
      <p id={descriptionId} className="leave-description">
        Your notes and feedback will be waiting in the recap.
      </p>
      <p id={descriptionId + '-self'} className="sr-only">
        {participants > 1 ? 'Everyone else can keep talking.' : 'Continue to your meeting recap.'}
      </p>
      {unsaved && (
        <div role="alert" className="leave-error">
          Some of your captions couldn’t be saved. Choose Stay to retry in Transcript, or leave
          again to continue without them.
          <button type="button" className="text-button" onClick={downloadUnsaved}>
            Download unsaved captions
          </button>
        </div>
      )}
      {error && (
        <p className="leave-error" role="alert">
          {error}
        </p>
      )}
      <div className="leave-actions" aria-busy={!!pending}>
        <button
          type="button"
          className="leave-stay"
          aria-label="Stay in meeting"
          data-autofocus
          disabled={!!pending}
          onClick={close}
        >
          Stay
        </button>
        <button
          type="button"
          className="leave-option leave-self"
          aria-label={pending === 'leave' ? 'Leaving…' : 'Leave meeting'}
          aria-describedby={descriptionId + '-self'}
          disabled={!!pending}
          onClick={() => void choose('leave')}
        >
          {pending === 'leave' ? (
            <LoaderCircle size={16} className="spin" aria-hidden="true" />
          ) : (
            <LogOut size={16} aria-hidden="true" />
          )}
          <span>{pending === 'leave' ? 'Leaving…' : 'Leave meeting'}</span>
        </button>
      </div>
      {host && (
        <div className="leave-host-action">
          <p id={descriptionId + '-end'} className="sr-only">
            Close {meetingTitle} for {participants} {participants === 1 ? 'person' : 'people'} in
            the call.
          </p>
          <button
            type="button"
            className="leave-option leave-end"
            aria-label={pending === 'end' ? 'Ending for everyone…' : 'End meeting for everyone'}
            aria-describedby={descriptionId + '-end'}
            disabled={!!pending}
            onClick={() => void choose('end')}
          >
            {pending === 'end' ? (
              <LoaderCircle size={16} className="spin" aria-hidden="true" />
            ) : (
              <PhoneOff size={16} aria-hidden="true" />
            )}
            <span className="leave-end-label">
              {pending === 'end' ? 'Ending for everyone…' : 'End meeting for everyone'}
            </span>
            <span className="leave-end-count" aria-hidden="true">
              <Users size={13} />
              {participants}
            </span>
          </button>
        </div>
      )}
    </Dialog>
  );
}
