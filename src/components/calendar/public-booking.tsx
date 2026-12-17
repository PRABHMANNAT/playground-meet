'use client';

import { Temporal } from '@js-temporal/polyfill';
import {
  ArrowLeft,
  ArrowRight,
  CalendarCheck,
  ChevronLeft,
  ChevronRight,
  Globe2,
  LoaderCircle,
  MessageSquare,
  Plus,
  Video,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { request } from '@/lib/client';
import { useSession } from '@/hooks/use-session';
import { localDate, type PublicBookingProfile } from '@/lib/calendar/model';
import { MeetingOptionPicker, type MeetingOption } from '../meeting-option-picker';
import { BookingFrame } from './booking-frame';
import { BookingTimePicker } from './booking-time-wheel';
import { useBookingSounds } from './booking-sounds';
import { Account } from '../account';
import { bookingCelebrationKey, format, guest, myZone } from './shared';
import styles from './public-booking.module.css';

type Availability = { days: Record<string, number[]>; kind: PublicBookingProfile['types'][number] };
const noteLimit = 280;
const sydneyZone = 'Australia/Sydney';
const monthOf = (day: string) => day.slice(0, 7) + '-01';

function canonicalZone(zone: string) {
  try {
    return new Intl.DateTimeFormat('en', { timeZone: zone }).resolvedOptions().timeZone || zone;
  } catch {
    return zone;
  }
}

function bookingZones(device: string, host: string) {
  const options: MeetingOption<string>[] = [];
  for (const [zone, detail] of [
    [device, 'Your device'],
    [host, 'Host time zone'],
    [sydneyZone, 'Australia/Sydney'],
    ['UTC', 'Coordinated Universal Time'],
  ]) {
    if (!zone) continue;
    const id = canonicalZone(zone);
    if (options.some((item) => item.id === id)) continue;
    const city = (id.split('/').at(-1) ?? id).replaceAll('_', ' ');
    options.push({ id, name: city === 'Calcutta' ? 'Kolkata' : city, detail });
  }
  return options;
}
const dateLabel = (day: string, options: Intl.DateTimeFormatOptions) =>
  format(Date.parse(day + 'T00:00:00Z'), 'UTC', options);

function DateCalendar({
  month,
  first,
  last,
  day,
  today,
  days,
  onMonth,
  onDate,
}: {
  month: string;
  first: string;
  last: string;
  day: string;
  today: string;
  days: Availability['days'];
  onMonth: (value: string) => void;
  onDate: (value: string) => void;
}) {
  const date = Temporal.PlainDate.from(month);
  const previous = date.subtract({ months: 1 }).toString();
  const next = date.add({ months: 1 }).toString();
  return (
    <>
      <div className={styles.monthBar}>
        <strong aria-live="polite">{dateLabel(month, { month: 'long', year: 'numeric' })}</strong>
        <div className={styles.arrows}>
          <button
            aria-label="Previous month"
            disabled={previous < first}
            onClick={() => onMonth(previous)}
          >
            <ChevronLeft size={19} aria-hidden="true" />
          </button>
          <button aria-label="Next month" disabled={next > last} onClick={() => onMonth(next)}>
            <ChevronRight size={19} aria-hidden="true" />
          </button>
        </div>
      </div>
      <div className={styles.dateGrid} role="group" aria-label="Available dates">
        {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((label) => (
          <span key={label} className={styles.weekday}>
            {label}
          </span>
        ))}
        {Array.from({ length: date.dayOfWeek - 1 }, (_, index) => (
          <span key={'blank-' + index} aria-hidden="true" />
        ))}
        {Array.from({ length: date.daysInMonth }, (_, index) => {
          const value = date.add({ days: index }).toString();
          return (
            <button
              key={value}
              aria-label={dateLabel(value, { dateStyle: 'full' })}
              aria-pressed={day === value}
              aria-current={value === today ? 'date' : undefined}
              disabled={!days[value]?.length}
              onClick={() => onDate(value)}
            >
              {index + 1}
            </button>
          );
        })}
      </div>
    </>
  );
}

export function PublicBooking({
  handle,
  profile,
}: {
  handle: string;
  profile: PublicBookingProfile;
}) {
  const [deviceZone, setDeviceZone] = useState<string | null>(null);
  const [zone, setZone] = useState(sydneyZone);
  const [month, setMonth] = useState('');
  const [type, setType] = useState(0);
  const [selection, setSelection] = useState('');
  const [start, setStart] = useState(0);
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState<{ key: string; data?: Availability; error?: string }>();
  const [bookingError, setBookingError] = useState('');
  const [saving, setSaving] = useState(false);
  const [details, setDetails] = useState({ name: '', email: '', note: '' });
  const [noteOpen, setNoteOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const sounds = useBookingSounds();
  const { person, setPerson, loading: loadingAccount } = useSession();
  const invitation = profile.invitation;
  const zones = useMemo(
    () => (deviceZone === null ? [] : bookingZones(deviceZone, profile.zone)),
    [deviceZone, profile.zone],
  );
  const receipt = useRef({ key: '', token: '' });
  const detailsHeading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    const localZone = myZone('');
    const initialZone = canonicalZone(localZone || sydneyZone);
    setDeviceZone(localZone);
    setZone(initialZone);
    setMonth(monthOf(localDate(Date.now(), initialZone)));
  }, []);

  const query = new URLSearchParams({ host: handle, month, zone, type: String(type) }).toString();
  const key = query + ':' + revision + ':' + (invitation ? (person?.id ?? '') : '');
  useEffect(() => {
    if (!month) return;
    let active = true;
    request<Availability>('/api/booking?' + query).then(
      (data) => {
        if (active) setResult({ key, data });
      },
      (error: Error) => {
        if (active) setResult({ key, error: error.message });
      },
    );
    return () => {
      active = false;
    };
  }, [key, month, query]);
  useEffect(() => {
    if (start) detailsHeading.current?.focus();
  }, [start]);

  const current = result?.key === key ? result : undefined;
  const days = current?.data?.days ?? {};
  const day = days[selection]?.length ? selection : (Object.keys(days)[0] ?? '');
  const shownDay = start ? localDate(start, zone) : day;
  const slotAvailable = start > 0 && days[shownDay]?.includes(start);
  const kind = current?.data?.kind ?? profile.types[type];
  const today = localDate(Date.now(), zone);
  const hostEnd = Temporal.PlainDate.from(localDate(Date.now(), profile.zone))
    .add({ days: 91 })
    .toZonedDateTime(profile.zone).epochMilliseconds;
  const last = monthOf(localDate(hostEnd - 1, zone));
  const resetTime = () => {
    setStart(0);
    setBookingError('');
  };
  const changeMonth = (value: string) => {
    setMonth(value);
    setSelection('');
    resetTime();
  };

  async function book(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving || !slotAvailable || (invitation && !person?.account)) return;
    const form = new FormData(event.currentTarget);
    setSaving(true);
    setBookingError('');
    try {
      const attempt = JSON.stringify([
        handle,
        invitation ? person?.id : null,
        type,
        start,
        details,
      ]);
      if (receipt.current.key !== attempt)
        receipt.current = { key: attempt, token: crypto.randomUUID().replaceAll('-', '') };
      const booking = await guest<{ token: string; status: string }>('book', {
        ...details,
        receipt: receipt.current.token,
        zone,
        expected: kind,
        host: handle,
        type,
        start,
        website: form.get('website'),
      });
      if (booking.status === 'confirmed') {
        try {
          sessionStorage.setItem(bookingCelebrationKey, booking.token);
        } catch {
          // Storage restrictions should not prevent opening the receipt.
        }
      }
      location.assign('/reservation#' + booking.token);
    } catch (error) {
      const message = (error as Error).message;
      setBookingError(message);
      setSaving(false);
      if (message.includes('Choose another slot')) {
        setStart(0);
        setRevision((value) => value + 1);
      }
    }
  }

  return (
    <BookingFrame
      title={invitation ? profile.types[0].title : 'Meet with ' + profile.name}
      action={
        invitation && (
          <Account
            person={person}
            onChange={setPerson}
            dialogState={[accountOpen, setAccountOpen]}
          />
        )
      }
    >
      <div className={styles.board} data-visual>
        <section className={styles.summary} aria-labelledby="booking-type">
          <h2 id="booking-type" className={styles.srOnly}>
            Meeting details
          </h2>
          {invitation && (
            <p className={styles.host}>
              <span>Hosted by</span> <strong>{profile.name}</strong>
            </p>
          )}
          {profile.bio && <p>{profile.bio}</p>}
          {!invitation && (
            <label>
              Meeting type
              <select
                value={type}
                disabled={saving}
                onChange={(event) => {
                  setType(Number(event.target.value));
                  resetTime();
                }}
              >
                {profile.types.map((item, index) => (
                  <option key={index} value={index}>
                    {item.title}
                  </option>
                ))}
              </select>
            </label>
          )}
          <ul className={styles.meta}>
            <li aria-label="Playground Meet video call">
              <Video size={16} aria-hidden="true" /> <span>Video call</span>
            </li>
          </ul>
          <div className={styles.zone}>
            <span className={styles.zoneLabel} aria-hidden="true">
              <Globe2 size={16} aria-hidden="true" /> Time zone
            </span>
            <MeetingOptionPicker
              label="Time zone"
              icon={Globe2}
              options={zones}
              value={zone}
              compact
              pending={deviceZone === null}
              emptyLabel="Detecting time zone…"
              disabled={saving}
              onChange={(value) => {
                setZone(value);
                changeMonth(monthOf(localDate(Date.now(), value)));
              }}
            />
          </div>
        </section>
        <section className={styles.calendar} aria-labelledby="booking-date" aria-busy={!current}>
          <h2 id="booking-date">Choose a date</h2>
          <fieldset disabled={saving} className={styles.dateFields}>
            <legend className={styles.srOnly}>Booking date</legend>
            {month && (
              <DateCalendar
                month={month}
                first={monthOf(today)}
                last={last}
                day={day}
                today={today}
                days={days}
                onMonth={changeMonth}
                onDate={(value) => {
                  if (value !== day) sounds.play('date');
                  setSelection(value);
                  resetTime();
                  if (window.matchMedia('(max-width: 620px)').matches) {
                    detailsHeading.current?.focus();
                  }
                }}
              />
            )}
          </fieldset>
          {current?.data && (
            <p className={styles.calendarLegend}>
              {day ? (
                <>
                  <span aria-hidden="true" /> Available dates
                </>
              ) : (
                'No openings this month.'
              )}
            </p>
          )}
        </section>
        <section className={styles.times} aria-labelledby="booking-time">
          <h2 id="booking-time" tabIndex={-1} ref={detailsHeading}>
            {start ? 'Your details' : 'Choose a time'}
          </h2>
          {shownDay && (
            <p className={styles.selectedDate}>
              {dateLabel(shownDay, { weekday: 'long', month: 'long', day: 'numeric' })}
            </p>
          )}
          {start ? (
            <form className={styles.form} onSubmit={book}>
              <button
                type="button"
                className={styles.changeTime}
                disabled={saving}
                onClick={resetTime}
              >
                <ArrowLeft size={15} aria-hidden="true" />{' '}
                {format(start, zone, { timeStyle: 'short' })} · Change time
              </button>
              {invitation && !person?.account ? (
                <>
                  <p className={styles.calendarHint}>
                    Sign in to add the meeting to your Playground Meet calendar.
                  </p>
                  <button
                    type="button"
                    className={styles.primary}
                    disabled={loadingAccount}
                    onClick={() => setAccountOpen(true)}
                  >
                    {loadingAccount ? 'Checking account…' : 'Sign in to book'}{' '}
                    <ArrowRight size={16} aria-hidden="true" />
                  </button>
                </>
              ) : (
                <>
                  {invitation ? (
                    <p className={styles.calendarHint}>
                      Booking as <strong>{person?.name}</strong>
                    </p>
                  ) : (
                    <>
                      <label>
                        Your name
                        <input
                          name="name"
                          required
                          maxLength={60}
                          autoComplete="name"
                          value={details.name}
                          onChange={(event) => setDetails({ ...details, name: event.target.value })}
                        />
                      </label>
                      <label>
                        Email
                        <input
                          name="email"
                          type="email"
                          required
                          maxLength={254}
                          autoComplete="email"
                          value={details.email}
                          onChange={(event) =>
                            setDetails({ ...details, email: event.target.value })
                          }
                        />
                      </label>
                    </>
                  )}
                  <input
                    name="website"
                    tabIndex={-1}
                    aria-hidden="true"
                    className="cal-honey"
                    autoComplete="off"
                  />
                  {current?.error && (
                    <p className={styles.error} role="alert">
                      {current.error}
                    </p>
                  )}
                  {current?.data && !slotAvailable && (
                    <p className={styles.error} role="alert">
                      This time is unavailable. Choose another slot.
                    </p>
                  )}
                  <button
                    type="submit"
                    className={`${styles.primary} ${styles.confirmBooking}`}
                    aria-busy={saving}
                    disabled={saving || !slotAvailable}
                  >
                    <span className={styles.confirmIcon} aria-hidden="true">
                      {saving ? <LoaderCircle size={17} /> : <CalendarCheck size={17} />}
                    </span>
                    <span>
                      {saving ? 'Saving…' : profile.approval ? 'Request time' : 'Confirm booking'}
                    </span>
                    <ArrowRight className={styles.confirmArrow} size={17} aria-hidden="true" />
                  </button>
                  {profile.approval && (
                    <p className={styles.calendarHint}>Your host will review this request.</p>
                  )}
                </>
              )}
            </form>
          ) : current?.error ? (
            <div role="alert">
              <p>{current.error}</p>
              <button
                className={styles.changeTime}
                onClick={() => setRevision((value) => value + 1)}
              >
                Retry availability
              </button>
            </div>
          ) : !current ? (
            <p role="status" className={styles.calendarHint}>
              Loading availability…
            </p>
          ) : day ? (
            <BookingTimePicker
              key={day}
              times={days[day]}
              zone={zone}
              onSelect={(time) => {
                sounds.play('time');
                setBookingError('');
                setStart(time);
              }}
              onScroll={() => sounds.play('scroll')}
            />
          ) : (
            <p className={styles.calendarHint}>Browse another month to check for openings.</p>
          )}
          {bookingError && (
            <p className={styles.error} role="alert">
              {bookingError}
            </p>
          )}
        </section>
        {(day || start > 0) && (
          <div className={styles.note}>
            <button
              type="button"
              className={styles.noteToggle}
              aria-expanded={noteOpen}
              aria-controls="booking-note"
              onClick={() => setNoteOpen(!noteOpen)}
            >
              <MessageSquare size={16} aria-hidden="true" />
              <span>{details.note ? 'Edit your note' : 'Add a short note'}</span>
              <Plus size={15} aria-hidden="true" />
            </button>
            <div
              id="booking-note"
              className={styles.notePanel}
              data-open={noteOpen}
              inert={!noteOpen}
            >
              <div className={styles.noteClip}>
                <label className={styles.noteEditor}>
                  <span className={styles.noteCaption}>
                    <span>Note for the host</span>
                    <span className={styles.noteCount} aria-hidden="true">
                      {details.note.length}/{noteLimit}
                    </span>
                  </span>
                  <textarea
                    rows={2}
                    maxLength={noteLimit}
                    value={details.note}
                    disabled={saving}
                    placeholder="Anything you’d like the host to know?"
                    onChange={(event) => setDetails({ ...details, note: event.target.value })}
                  />
                </label>
              </div>
            </div>
          </div>
        )}
      </div>
    </BookingFrame>
  );
}
