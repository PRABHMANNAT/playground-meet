'use client';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { usePathname } from 'next/navigation';
import { AudioLines, Check, Moon, Volume2, Square, Monitor, X } from 'lucide-react';
import { MeetingOptionPicker } from '../meeting-option-picker';
import { act, countdown } from './shared';
import { MailSettings } from './mail-settings';
import type { ReminderRoom } from '@/lib/calendar/reminders';
import { defaultPrefs, roomPath, type ReminderSound } from '@/lib/calendar/model';
let audio: AudioContext | undefined;
export async function unlockSound() {
  audio ??= new AudioContext();
  if (audio.state === 'suspended') await audio.resume();
}
let playing: GainNode | undefined;
export function stopChime() {
  if (playing) {
    playing.disconnect();
    playing = undefined;
  }
}
const sounds = {
  glass: {
    label: 'Glass chime',
    notes: [
      [0, 554.37],
      [0.22, 830.61],
      [0.56, 932.33],
      [1.02, 739.99],
    ],
    harmonics: [
      [1, 0.66, 0.92],
      [2, 0.19, 0.42],
      [3, 0.09, 0.22],
    ],
    attack: 0.014,
  },
  bell: {
    label: 'Twin bell',
    notes: [
      [0, 659.25],
      [0.32, 659.25],
      [1.02, 523.25],
    ],
    harmonics: [
      [1, 0.6, 0.92],
      [2.76, 0.22, 0.48],
      [4.07, 0.1, 0.22],
    ],
    attack: 0.009,
  },
  digital: {
    label: 'Digital alarm',
    notes: [
      [0, 784],
      [0.16, 1046.5],
      [0.36, 784],
      [0.52, 1046.5],
      [1.7, 784],
    ],
    harmonics: [
      [1, 0.64, 0.19],
      [3, 0.16, 0.12],
    ],
    attack: 0.008,
  },
  rise: {
    label: 'Morning rise',
    notes: [
      [0, 392],
      [0.31, 493.88],
      [0.62, 587.33],
      [1.02, 783.99],
    ],
    harmonics: [
      [1, 0.62, 0.92],
      [2, 0.13, 0.58],
      [3, 0.05, 0.32],
    ],
    attack: 0.075,
  },
} satisfies Record<
  ReminderSound,
  {
    label: string;
    notes: [offset: number, hz: number][];
    harmonics: [partial: number, amplitude: number, duration: number][];
    attack: number;
  }
>;

export function ring(volume: number, long: boolean, sound: ReminderSound) {
  stopChime();
  if (!audio || audio.state !== 'running') return;
  const ctx = audio;
  const bus = ctx.createGain();
  const { notes, harmonics, attack } = sounds[sound] ?? sounds.glass;
  const start = ctx.currentTime;
  playing = bus;
  bus.gain.value = volume * 0.32;
  bus.connect(ctx.destination);
  for (const phrase of long ? [0, 2.65, 5.3, 7.95] : [0])
    for (const [offset, hz] of notes)
      for (const [partial, amp, tail] of harmonics) {
        const note = ctx.createOscillator(),
          envelope = ctx.createGain(),
          t = start + phrase + offset;
        note.frequency.value = hz * partial;
        envelope.gain.setValueAtTime(0.0001, t);
        envelope.gain.exponentialRampToValueAtTime(amp, t + attack);
        envelope.gain.exponentialRampToValueAtTime(0.0001, t + tail);
        note.connect(envelope).connect(bus);
        note.start(t);
        note.stop(t + tail + 0.01);
        note.onended = () => {
          note.disconnect();
          envelope.disconnect();
        };
      }
  return () => {
    if (playing === bus) stopChime();
  };
}

const soundOptions = (Object.keys(sounds) as ReminderSound[]).map((id) => ({
  id,
  name: sounds[id].label,
}));
export async function enableDesktop() {
  if (!('Notification' in window) || !('serviceWorker' in navigator))
    throw Error('Desktop alerts are unavailable in this browser.');
  if ((await Notification.requestPermission()) !== 'granted')
    throw Error('Allow notifications in browser settings to enable desktop alerts.');
  const reg = await navigator.serviceWorker.register('/meet-reminders.js');
  await navigator.serviceWorker.ready;
  const { key } = await act<{ key?: string }>('pushKey');
  if (key && reg.pushManager) {
    const sub =
      (await reg.pushManager.getSubscription()) ??
      (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key }));
    await act('push', { subscription: sub.toJSON() });
    return 'Desktop and Web Push alerts enabled.';
  }
  return 'Desktop alerts enabled while Meet is open.';
}
export function ReminderSettings({
  prefs,
  onSave,
}: {
  prefs: typeof defaultPrefs;
  onSave: () => Promise<void>;
}) {
  const [volume, setVolume] = useState(prefs.volume);
  const [sound, setSound] = useState(prefs.sound);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const volumePercent = Math.round(volume * 100) + '%';
  const preview = useRef<{ generation: number; stop?: () => void }>({ generation: 0 });
  const stopPreview = () => {
    preview.current.generation++;
    preview.current.stop?.();
  };
  useEffect(() => stopPreview, []);

  async function previewSound() {
    stopPreview();
    const { generation } = preview.current;
    try {
      await unlockSound();
      if (generation === preview.current.generation) {
        preview.current.stop = ring(volume, true, sound);
      }
    } catch {
      if (generation === preview.current.generation)
        setMsg('Audio is unavailable in this browser.');
    }
  }

  return (
    <form
      className="cal-form cal-reminder-form"
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy) return;
        const f = new FormData(e.currentTarget);
        setMsg('');
        setBusy(true);
        try {
          await act('preferences', {
            preferences: {
              sound,
              volume,
              dnd: f.has('dnd'),
              zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
              email60: f.has('email60'),
              email15: f.has('email15'),
              emailLive: f.has('emailLive'),
              minutes: String(f.get('times'))
                .split(',')
                .filter((s) => s.trim())
                .map(Number),
            },
          });
          await onSave();
          window.dispatchEvent(new Event('calendar-updated'));
          setMsg('Preferences saved.');
        } catch (err) {
          setMsg((err as Error).message);
        } finally {
          setBusy(false);
        }
      }}
    >
      <label className="cal-dnd">
        <span>
          <Moon size={16} aria-hidden="true" /> Do Not Disturb
        </span>
        <input
          name="dnd"
          type="checkbox"
          role="switch"
          defaultChecked={prefs.dnd}
          onChange={(e) => {
            if (e.target.checked) {
              stopPreview();
              stopChime();
            }
          }}
        />
      </label>
      <div className="cal-reminder-fields">
        <label>
          Reminder times (minutes before)
          <input name="times" defaultValue={prefs.minutes.join(', ')} placeholder="15, 5, 1, 0" />
        </label>
        <label>
          <span className="cal-volume-label">
            Alert volume <span>{volumePercent}</span>
          </span>
          <input
            aria-label="Alert volume"
            type="range"
            step=".05"
            min="0"
            max="1"
            value={volume}
            style={{ '--cal-volume-fill': volumePercent } as CSSProperties}
            onChange={(e) => setVolume(Number(e.target.value))}
          />
        </label>
      </div>
      <div className="cal-reminder-sound">
        <div className="cal-sound-picker">
          <MeetingOptionPicker
            label="Alert sound"
            icon={AudioLines}
            options={soundOptions}
            value={sound}
            onChange={(value) => {
              stopPreview();
              setSound(value);
            }}
          />
        </div>
        <div className="cal-tools cal-sound-actions">
          <button type="button" className="cal-sound-preview" onClick={previewSound}>
            <Volume2 size={15} aria-hidden="true" /> Preview
          </button>
          <button type="button" className="cal-sound-stop" onClick={stopPreview}>
            <Square size={13} aria-hidden="true" /> Stop
          </button>
        </div>
      </div>
      <small>Keep Meet open for timed sounds. Desktop delivery depends on browser settings.</small>
      <details>
        <summary>Email reminders</summary>
        <small>
          Do Not Disturb affects browser alerts and sounds. These switches only affect email
          reminders. Meeting confirmations, changes and cancellations still arrive.
        </small>
        {(['email60', 'email15', 'emailLive'] as const).map((key, i) => (
          <label className="cal-dnd" key={key}>
            <span>{['1 hour before', '15 minutes before', 'When the host connects'][i]}</span>
            <input role="switch" type="checkbox" name={key} defaultChecked={prefs[key] ?? true} />
          </label>
        ))}
        <MailSettings />
      </details>
      <div className="cal-reminder-actions">
        <button
          type="button"
          className="cal-desktop-enable"
          onClick={() =>
            enableDesktop()
              .then(setMsg)
              .catch((e) => setMsg(e.message))
          }
        >
          <Monitor size={15} aria-hidden="true" /> Enable desktop alerts
        </button>
        <button className="cal-primary cal-reminder-save" disabled={busy}>
          {!busy && <Check size={15} aria-hidden="true" />}
          {busy ? 'Saving…' : 'Save preferences'}
        </button>
      </div>
      {msg && (
        <span className="cal-dialog-feedback" role="status">
          {msg}
        </span>
      )}
    </form>
  );
}
export function CalendarAlerts() {
  const path = usePathname(),
    [alert, show] = useState<ReminderRoom | null>(null),
    [now, clock] = useState(Date.now),
    channel = useRef<BroadcastChannel | null>(null);
  useEffect(() => {
    stopChime();
    show(null);
    let disposed = false,
      feed: { person: string; prefs: typeof defaultPrefs; rooms: ReminderRoom[] } | null = null,
      claimed = new Set<string>(),
      snooze: { r: ReminderRoom; until: number } | null = null,
      refreshing = false,
      reloadRequested = false,
      last = 0,
      knownGuest = false;
    const clear = () => {
      stopChime();
      show(null);
    };
    const bc =
      typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('meet-calendar') : null;
    channel.current = bc;
    const joined = (id: string) => sessionStorage.getItem('meet-calendar-joined') === id;
    if (bc)
      bc.onmessage = (e) => {
        if (e.data === 'clear') {
          snooze = null;
          clear();
        } else if (e.data?.joined) {
          const id = e.data.joined;
          claimed.add('joined:' + id);
          if (snooze?.r.id === id) snooze = null;
          show((r) => {
            if (r?.id === id) {
              stopChime();
              return null;
            }
            return r;
          });
        }
      };
    async function load() {
      if (disposed) return;
      if (refreshing) {
        reloadRequested = true;
        return;
      }
      refreshing = true;
      try {
        const res = await fetch('/api/schedule?feed=1', { cache: 'no-store' });
        if (disposed) return;
        if (!res.ok) {
          feed = null;
          knownGuest = [401, 403].includes(res.status);
          clear();
          return;
        }
        const data = await res.json();
        if (disposed) return;
        feed = data;
        knownGuest = false;
        if (data.prefs.dnd) {
          snooze = null;
          clear();
        } else
          show((current) => {
            if (
              current &&
              (joined(current.id) ||
                !data.rooms.some(
                  (r: ReminderRoom) => r.id === current.id && r.start === current.start,
                ))
            ) {
              stopChime();
              return null;
            }
            return current;
          });
      } catch {
        feed = null;
      } finally {
        last = Date.now();
        refreshing = false;
        if (reloadRequested) {
          reloadRequested = false;
          void load();
        }
      }
    }
    async function tick() {
      if (disposed) return;
      const t = Date.now();
      if (!document.hidden && !knownGuest && t - last > 60000) void load();
      if (!feed || feed.prefs.dnd) return;
      if (snooze && t >= snooze.until) {
        if (
          !joined(snooze.r.id) &&
          feed.rooms.some((r) => r.id === snooze!.r.id && r.start === snooze!.r.start)
        ) {
          clock(t);
          show(snooze.r);
        }
        snooze = null;
      }
      for (const r of feed.rooms) {
        if (
          joined(r.id) ||
          claimed.has('joined:' + r.id) ||
          Number(localStorage.getItem('calendar-snooze:' + feed.person + ':' + r.id)) > t ||
          r.start < t - 60000 ||
          snooze?.r.id === r.id
        )
          continue;
        const offset = [...r.minutes]
          .sort((a, b) => a - b)
          .find((m) => t >= r.start - m * 60000 && t < r.start - m * 60000 + 60000);
        if (offset === undefined) continue;
        const key = [r.id, r.start, offset].join('/');
        if (claimed.has(key)) continue;
        claimed.add(key);
        try {
          const result = await act<{ deliver: boolean }>('claim', {
            id: r.id,
            start: r.start,
            offset,
          });
          if (disposed || !result.deliver) continue;
          clock(Date.now());
          show(r);
          if (offset === 1 || offset === 5) ring(feed.prefs.volume, offset === 1, feed.prefs.sound);
          if (
            document.hidden &&
            typeof Notification !== 'undefined' &&
            Notification.permission === 'granted'
          ) {
            const reg = await navigator.serviceWorker?.getRegistration();
            await reg?.showNotification(r.title, {
              body: offset ? 'Starts in ' + offset + ' minutes' : 'Starting now',
              tag: key,
              silent: true,
            });
          }
        } catch {
          claimed.delete(key);
        }
      }
    }
    const wake = () => {
      if (!document.hidden) void load();
    };
    const changed = (e: StorageEvent) => {
      if (e.key === 'meet-session-change') {
        snooze = null;
        clear();
        void load();
      }
    };
    const snoozed = (e: Event) => {
      snooze = { r: (e as CustomEvent<ReminderRoom>).detail, until: Date.now() + 60000 };
      if (feed)
        localStorage.setItem(
          'calendar-snooze:' + feed.person + ':' + snooze.r.id,
          String(snooze.until),
        );
      clear();
    };
    const gesture = () => {
      if (!knownGuest) void unlockSound().catch(() => {});
    };
    window.addEventListener('pointerdown', gesture, { once: true });
    window.addEventListener('keydown', gesture, { once: true });
    window.addEventListener('storage', changed);
    void load();
    const timer = setInterval(() => void tick(), 2000);
    window.addEventListener('calendar-updated', wake);
    document.addEventListener('visibilitychange', wake);
    window.addEventListener('calendar-snooze', snoozed);
    return () => {
      disposed = true;
      bc?.close();
      window.removeEventListener('storage', changed);
      clearInterval(timer);
      stopChime();
      window.removeEventListener('calendar-updated', wake);
      document.removeEventListener('visibilitychange', wake);
      window.removeEventListener('calendar-snooze', snoozed);
      window.removeEventListener('pointerdown', gesture);
      window.removeEventListener('keydown', gesture);
    };
  }, [path]);
  useEffect(() => {
    if (!alert) return;
    const t = setInterval(() => clock(Date.now()), 1000);
    return () => clearInterval(t);
  }, [alert]);
  if (!alert) return null;
  const remaining = alert.start - now;
  const seconds = Math.ceil(remaining / 1000);
  const timing =
    seconds <= 0
      ? 'Starting now'
      : 'Starts in ' + (seconds < 60 ? seconds + 's' : countdown(remaining));
  const dismiss = () => {
    stopChime();
    show(null);
    channel.current?.postMessage('clear');
  };
  return (
    <aside className="cal-incoming" aria-label="Meeting reminder">
      <button className="cal-incoming-close" aria-label="Dismiss reminder" onClick={dismiss}>
        <X size={17} aria-hidden="true" />
      </button>
      <div className="cal-incoming-title" role="status" title={alert.title}>
        <span className="sr-only">{seconds <= 0 ? 'Starting now, ' : 'Meeting reminder for '}</span>
        {alert.title}
      </div>
      <div className="cal-incoming-meta">
        <span className="cal-incoming-host" title={alert.organizer}>
          {alert.organizer}
        </span>
        <span aria-hidden="true">·</span>
        <span role="timer" aria-live="off">
          {timing}
        </span>
      </div>
      <div className="cal-incoming-actions">
        <a href={roomPath(alert.id)} onClick={dismiss}>
          Join meeting
        </a>
        <button
          onClick={() => {
            dismiss();
            window.dispatchEvent(new CustomEvent('calendar-snooze', { detail: alert }));
          }}
        >
          Snooze 1 min
        </button>
      </div>
    </aside>
  );
}
