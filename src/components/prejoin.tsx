'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  Hourglass,
  Link2,
  ShieldCheck,
  Check,
  Video,
} from 'lucide-react';
import { request } from '@/lib/client';
import { meetingPath, meetingInviteUrl } from '@/lib/meeting-links';
import { Header } from './header';
import { DevicePreview, type Devices } from './device-preview';
import { PrejoinAvatarPicker } from './prejoin-avatar-picker';
import { WaitingRoomMusic } from './waiting-room-music';
import {
  defaultPlaygroundAvatar,
  isPlaygroundAvatar,
  isSelectableMeetingAvatar,
  type MeetingAvatar,
} from '@/lib/meeting-avatars';
import { useToast } from './providers';
import type { Person } from '@/lib/types';
type Info = {
  id: string;
  title: string;
  ended: boolean;
  locked: boolean;
  lobby: boolean;
  host: boolean;
  status: string;
  scheduledAt: number | null;
};
export function Prejoin({
  id,
  avatarChoice,
  onAvatarChange,
  onJoin,
}: {
  id: string;
  avatarChoice?: MeetingAvatar | null;
  onAvatarChange: (avatar: MeetingAvatar | null) => void;
  onJoin: (devices: Devices, roomTitle: string, avatar?: MeetingAvatar) => void;
}) {
  const [info, setInfo] = useState<Info | null>(null),
    [name, setName] = useState<string | null>(null),
    [playgroundAvatars, setPlaygroundAvatars] = useState(false),
    [error, setError] = useState(''),
    [copied, setCopied] = useState(false),
    [waiting, setWaiting] = useState(false),
    [busy, setBusy] = useState(false),
    [previewBusy, setPreviewBusy] = useState(false),
    [devices, setDevices] = useState<Devices>({
      audio: false,
      video: false,
      audioId: '',
      videoId: '',
    });
  let avatar: MeetingAvatar | undefined = playgroundAvatars ? defaultPlaygroundAvatar : undefined;
  if (avatarChoice === null) avatar = undefined;
  else if (
    isSelectableMeetingAvatar(avatarChoice) &&
    (playgroundAvatars || !isPlaygroundAvatar(avatarChoice))
  )
    avatar = avatarChoice;
  const toast = useToast();
  const visit = useRef<{ room: string; id: string; recorded: Promise<unknown> } | null>(null);
  const copyReset = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    setCopied(false);
    return () => {
      if (copyReset.current) clearTimeout(copyReset.current);
    };
  }, [id]);
  const needsApproval = info?.lobby && !info.host && info.status !== 'admitted';
  const unavailable = !info && !!error;
  const showPreview = !info?.ended && !unavailable;
  const onDevices = useCallback((d: Devices) => setDevices(d), []);
  useEffect(() => {
    let active = true;
    Promise.all([
      request<Info>('/api/meetings/' + id),
      request<{ person: Person | null }>('/api/session'),
    ])
      .then(([i, s]) => {
        if (!active) return;
        if (visit.current?.room !== id && typeof crypto.randomUUID === 'function') {
          const visitId = crypto.randomUUID();
          const controller = new AbortController();
          const timeout = setTimeout(() => controller.abort(), 2500);
          visit.current = {
            room: id,
            id: visitId,
            recorded: fetch('/api/meetings/' + id + '/visit', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ visitId }),
              signal: controller.signal,
            })
              .catch(() => {})
              .finally(() => clearTimeout(timeout)),
          };
        }
        setInfo(i);
        const defaultName = s.person?.admin ? 'Playground' : (s.person?.name ?? '');
        setName((draft) => draft ?? defaultName);
        setPlaygroundAvatars(s.person?.playgroundAvatars === true);
      })
      .catch((e) => {
        if (active) setError(e.message);
      });
    return () => {
      active = false;
    };
  }, [id]);
  useEffect(() => {
    if (!waiting) return;
    let active = true;
    const t = setInterval(() => {
      request<Info>('/api/meetings/' + id)
        .then((i) => {
          if (!active) return;
          setInfo(i);
          if (i.status === 'admitted' && !previewBusy) {
            setWaiting(false);
            onJoin(devices, i.title, avatar);
          }
          if (i.status === 'denied' || i.ended) {
            setWaiting(false);
            setError(i.ended ? 'The meeting has ended.' : 'The host declined your request.');
          }
        })
        .catch((e) => {
          if (active) setError(e.message);
        });
    }, 1500);
    return () => {
      active = false;
      clearInterval(t);
    };
  }, [waiting, id, onJoin, devices, previewBusy, avatar]);
  return (
    <div className="meeting-entry prejoin-shell">
      <Header
        showTheme={false}
        context={
          <div className="prejoin-meeting-context">
            <Video size={19} aria-hidden="true" />
            <div>
              <h1>{info?.title || 'Meeting preview'}</h1>
              {info?.scheduledAt ? (
                <p className="prejoin-schedule">
                  <CalendarDays size={16} aria-hidden="true" />
                  <span>
                    Scheduled for{' '}
                    <time dateTime={new Date(info.scheduledAt).toISOString()}>
                      {new Date(info.scheduledAt).toLocaleString(undefined, {
                        dateStyle: 'full',
                        timeStyle: 'short',
                      })}
                    </time>{' '}
                    · {Intl.DateTimeFormat().resolvedOptions().timeZone}
                  </span>
                </p>
              ) : null}
            </div>
          </div>
        }
      />
      <main className="prejoin-main" id="main">
        <div className="prejoin-grid" data-preview={showPreview} data-waiting={waiting}>
          {showPreview && (
            <DevicePreview
              avatar={avatar}
              name={name ?? ''}
              onChange={onDevices}
              onBusyChange={setPreviewBusy}
              disabled={busy || !info}
            />
          )}
          <section
            className="join-card"
            data-waiting={waiting}
            aria-labelledby="prejoin-join-heading"
          >
            <header className="join-heading">
              {waiting && (
                <span className="waiting-mark" aria-hidden="true">
                  <Hourglass size={23} />
                </span>
              )}
              <h2 id="prejoin-join-heading">
                {info?.ended
                  ? 'Meeting ended'
                  : unavailable
                    ? 'Meeting unavailable'
                    : waiting
                      ? 'Waiting for the host'
                      : 'Join the meeting'}
              </h2>
              {waiting && (
                <p className="waiting-description" role="status">
                  Your request is with the host. You’ll join as soon as they let you in.
                </p>
              )}
            </header>
            {error && (
              <p role="alert" className="error-message">
                {error}
              </p>
            )}
            {info?.ended ? (
              <a className="button primary full" href={meetingPath(id, true)}>
                View recap <ArrowRight size={17} aria-hidden="true" />
              </a>
            ) : unavailable ? (
              <a className="button secondary full" href="/">
                Back to meetings
              </a>
            ) : waiting ? (
              info?.status !== 'admitted' && <WaitingRoomMusic />
            ) : (
              <form
                className="stack"
                aria-busy={busy}
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (previewBusy || busy || !info) return;
                  const displayName = name?.trim();
                  if (!displayName) {
                    setError('Enter your name to join.');
                    return;
                  }
                  setBusy(true);
                  setError('');
                  try {
                    await request('/api/session', { name: displayName });
                    const opening = visit.current?.room === id ? visit.current : null;
                    await opening?.recorded;
                    const { status } = await request<{ status: string }>(
                      `/api/meetings/${id}/join`,
                      { avatar: avatar ?? null, visitId: opening?.id },
                    );
                    if (status === 'admitted') onJoin(devices, info.title, avatar);
                    else setWaiting(true);
                  } catch (e) {
                    setError((e as Error).message);
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                <label>
                  Your name
                  <input
                    value={name ?? ''}
                    onChange={(e) => setName(e.target.value)}
                    required
                    maxLength={60}
                    autoComplete="name"
                    placeholder="Enter your name"
                    readOnly={busy}
                  />
                </label>
                <PrejoinAvatarPicker
                  name={name ?? ''}
                  avatar={avatar}
                  playgroundAvatars={playgroundAvatars}
                  onChange={onAvatarChange}
                  disabled={busy}
                />
                <button className="button primary full" disabled={busy || previewBusy || !info}>
                  {busy
                    ? 'Joining…'
                    : needsApproval
                      ? 'Ask to join'
                      : !info?.host && info?.status === 'admitted'
                        ? 'Rejoin meeting'
                        : 'Join meeting'}
                  <ArrowRight size={18} aria-hidden="true" />
                </button>
                {(info?.host || needsApproval) && (
                  <p className="join-privacy">
                    <ShieldCheck size={16} aria-hidden="true" />
                    {info?.host ? 'You’re the host' : 'Host approval required'}
                  </p>
                )}
                <p className="panel-helper">
                  Meeting administrators can review link opens and attendance.
                </p>
              </form>
            )}
            {showPreview && (
              <div className="invite-box">
                {waiting && (
                  <button
                    className="prejoin-text-action"
                    type="button"
                    onClick={() => setWaiting(false)}
                  >
                    <ArrowLeft size={17} aria-hidden="true" /> Back to preview
                  </button>
                )}
                <button
                  className="prejoin-text-action"
                  type="button"
                  aria-label="Copy invite link"
                  onClick={async () => {
                    const invite = meetingInviteUrl(id);
                    try {
                      await navigator.clipboard.writeText(invite);
                      if (copyReset.current) clearTimeout(copyReset.current);
                      setCopied(true);
                      copyReset.current = setTimeout(() => setCopied(false), 3000);
                    } catch {
                      if (copyReset.current) clearTimeout(copyReset.current);
                      setCopied(false);
                      toast(invite);
                    }
                  }}
                >
                  {copied ? (
                    <Check size={17} aria-hidden="true" />
                  ) : (
                    <Link2 size={17} aria-hidden="true" />
                  )}
                  <span aria-live="polite">{copied ? 'Link copied' : 'Copy invite link'}</span>
                </button>
              </div>
            )}
          </section>
        </div>
      </main>
    </div>
  );
}
