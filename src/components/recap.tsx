'use client';
import { useEffect, useState } from 'react';
import {
  Download,
  Star,
  Check,
  NotebookPen,
  AudioLines,
  ListChecks,
  BookOpenCheck,
  ArrowUpRight,
  Flag,
  Users,
  Clock3,
  Bookmark,
  MessageSquare,
  CheckCheck,
  ChevronDown,
  LoaderCircle,
} from 'lucide-react';
import { request, downloadSummary } from '@/lib/client';
import { ActionList, DecisionList } from './panels/outcomes';
import { LocalRecordingList } from './local-recording-list';
import { BookmarkList } from './panels/bookmarks';
import { PreparingRecap } from './meeting-transition';
import { RecapHeader, RecapTopbar } from './recap-frame';
import { Avatar } from './avatar';
import { useToast } from './providers';
import type { Snapshot } from '@/lib/types';
import { finalCaptionWindow, transcriptHighlights } from '@/lib/transcript';
import { duration } from '@/lib/format';
import {
  downloadTranscript,
  transcriptFormats,
  type TranscriptFormat,
} from '@/lib/transcript-download';
import { feedbackCharacterLimit } from '@/lib/rating-feedback';
export function Recap({ id }: { id: string }) {
  const [data, setData] = useState<Snapshot | null>(null),
    [error, setError] = useState(''),
    [rating, setRating] = useState(0),
    [previewRating, setPreviewRating] = useState<number | null>(null),
    [ratingHint, setRatingHint] = useState('Choose a star to rate the call.'),
    [saved, setSaved] = useState(false),
    [saving, setSaving] = useState(false);
  const toast = useToast();
  const [downloadStatus, setDownloadStatus] = useState('');
  const [exporting, setExporting] = useState<TranscriptFormat | null>(null);
  const [finalizing, setFinalizing] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [today, setToday] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setToday(Date.now()), 60000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    setDownloadStatus('');
    const url = new URL(location.href);
    // Older meeting links may carry this flag. Downloads now require a click.
    if (url.searchParams.get('notes') === 'download') {
      url.searchParams.delete('notes');
      history.replaceState(history.state, '', url);
    }
  }, [id]);
  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    const state = () => request<Snapshot>(`/api/meetings/${id}/state`);
    state()
      .then((initial) => {
        if (cancelled) return;
        setData(initial);
        const wait =
          (initial.meeting.state.transcriptClosedAt ?? 0) + finalCaptionWindow - initial.serverTime;
        if (initial.members.filter((m) => m.status === 'admitted').length < 2 || wait <= 0) return;
        setFinalizing(true);
        timer = setTimeout(() => {
          state()
            .then((latest) => {
              if (!cancelled) setData(latest);
            })
            .catch((e) => {
              if (!cancelled) setError(e.message);
            })
            .finally(() => {
              if (!cancelled) setFinalizing(false);
            });
        }, wait + 100);
      })
      .catch((e) => {
        if (!cancelled) setError(e.message);
      });
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [id]);
  const participants = data?.members.filter((member) => member.status === 'admitted') ?? [];
  const transcript = data?.events.filter((event) => event.kind === 'transcript') ?? [];
  const highlights = data ? transcriptHighlights(data.events) : [];
  const notes = [data?.meeting.state.notes, data?.meeting.state.liveNote?.text]
    .filter(Boolean)
    .join('\n\n');
  const endTime =
    data?.meeting.state.transcriptClosedAt ??
    data?.events.find((event) => event.kind === 'end')?.created;
  const durationUnavailable = !!data?.meeting.ended && endTime === undefined;
  const elapsed =
    data && !durationUnavailable
      ? duration(((endTime ?? data.serverTime) - data.meeting.created) / 1000)
      : '—';
  const currentDate = data ? new Date(today) : undefined;

  return (
    <div className="meeting-entry recap-page">
      <RecapHeader date={currentDate} />
      <main className="recap" id="main">
        <RecapTopbar date={currentDate} />
        {error ? (
          <p role="alert" className="error-message">
            {error}
          </p>
        ) : !data ? (
          <PreparingRecap />
        ) : (
          <>
            <section className="recap-overview" aria-label="Meeting overview">
              <div className="recap-overview-top">
                <div className="recap-heading">
                  <span className="recap-status">
                    <CheckCheck size={15} aria-hidden="true" />
                    {data.meeting.state.lifecycle?.endedAutomatically
                      ? 'Meeting ended automatically'
                      : data.meeting.ended
                        ? 'Meeting ended'
                        : 'You left the meeting'}
                  </span>
                  <h1>Meeting recap</h1>
                  <p>{data.meeting.title}</p>
                </div>
                <div className="recap-actions" role="group" aria-label="Recap downloads">
                  <RecapDownload
                    title="Meeting summary"
                    format="Markdown"
                    download={() => downloadSummary(id)}
                    onStatus={setDownloadStatus}
                  />
                  {!!data.meeting.state.strokes.length && (
                    <RecapDownload
                      title="Whiteboard"
                      format="PDF"
                      download={async () => {
                        const { downloadBoardPdf } = await import('@/lib/board-pdf');
                        await downloadBoardPdf(data.meeting.state.strokes, id, data.meeting.title);
                      }}
                      onStatus={setDownloadStatus}
                    />
                  )}
                </div>
              </div>
              <dl className="recap-stats">
                <div>
                  <dt>
                    <Users size={15} aria-hidden="true" />
                    Participants
                  </dt>
                  <dd>
                    {participants.length}
                    <small>Admitted to the room</small>
                  </dd>
                </div>
                <div>
                  <dt>
                    <Clock3 size={15} aria-hidden="true" />
                    {data.meeting.ended ? 'Room duration' : 'Elapsed at exit'}
                  </dt>
                  <dd>
                    {elapsed}
                    <small>
                      {durationUnavailable ? 'End time unavailable' : 'From room creation'}
                    </small>
                  </dd>
                </div>
                <div>
                  <dt>
                    <MessageSquare size={15} aria-hidden="true" />
                    Saved messages
                  </dt>
                  <dd>
                    {data.events.filter((event) => event.kind === 'chat').length}
                    <small>Available in this recap</small>
                  </dd>
                </div>
                <div>
                  <dt>
                    <Bookmark size={15} aria-hidden="true" />
                    Bookmarks
                  </dt>
                  <dd>
                    {data.meeting.state.bookmarks?.length ?? 0}
                    <small>Moments saved</small>
                  </dd>
                </div>
              </dl>
            </section>
            {downloadStatus && (
              <p role="status" className="recap-download-status">
                <Check size={14} aria-hidden="true" />
                {downloadStatus}
              </p>
            )}
            <div className="recap-grid">
              <div className="recap-card recap-record">
                <section className="recap-record-row">
                  <span className="recap-record-icon">
                    <NotebookPen aria-hidden="true" />
                  </span>
                  <div>
                    <h2>Shared notes</h2>
                    <p className={notes ? 'recap-notes' : 'recap-empty-copy'}>
                      {notes || 'No shared notes were saved for this meeting.'}
                    </p>
                  </div>
                </section>
                <section className="recap-record-row">
                  <span className="recap-record-icon">
                    <AudioLines aria-hidden="true" />
                  </span>
                  <div>
                    <h2>Meeting transcript</h2>
                    {finalizing && (
                      <p role="status" className="panel-helper">
                        Waiting for participants’ final captions…
                      </p>
                    )}
                    {transcript.length > 0 || finalizing ? (
                      <div className="transcript-downloads">
                        {transcriptFormats.map((format) => (
                          <button
                            key={format}
                            className="button secondary"
                            disabled={!!exporting || finalizing}
                            onClick={async () => {
                              setExporting(format);
                              try {
                                await downloadTranscript(id, format);
                              } catch (e) {
                                toast(
                                  e instanceof Error ? e.message : 'Transcript download failed.',
                                );
                              } finally {
                                setExporting(null);
                              }
                            }}
                          >
                            <Download size={16} aria-hidden="true" />
                            {exporting === format ? 'Preparing ' : 'Download '}
                            {format.toUpperCase()}
                          </button>
                        ))}
                      </div>
                    ) : (
                      <p className="recap-empty-copy">
                        No spoken captions were saved for this meeting.
                      </p>
                    )}

                    {!!transcript.length && (
                      <details className="recap-transcript">
                        <summary>
                          Read saved transcript <ChevronDown size={16} aria-hidden="true" />
                        </summary>
                        <ol className="recap-transcript-lines">
                          {transcript.map((event) => (
                            <li key={event.id}>
                              <div>
                                <strong>{event.name}</strong>
                                <time>
                                  {duration((event.created - data.meeting.created) / 1000)}
                                </time>
                              </div>
                              <p>{String(event.payload.text)}</p>
                            </li>
                          ))}
                        </ol>
                      </details>
                    )}
                  </div>
                </section>
              </div>
              <aside className="recap-card recap-roster" aria-label="Meeting participants">
                <h2>
                  <Users size={18} aria-hidden="true" />
                  Participants <span className="recap-count">{participants.length}</span>
                </h2>
                <ul className="recap-participants">
                  {participants.map((member) => (
                    <li key={member.id}>
                      <Avatar name={member.name} avatar={member.avatar ?? undefined} />
                      <div>
                        <strong>{member.name}</strong>
                        <small>
                          {member.id === data.meeting.host ? 'Host' : 'Participant'}
                          {member.id === data.me.id ? ' · You' : ''}
                        </small>
                      </div>
                    </li>
                  ))}
                </ul>
              </aside>
              <section className="recap-card recap-rating" aria-labelledby="recap-rating-heading">
                <form
                  className="recap-feedback-form"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (saving || saved) return;
                    if (!rating) {
                      setRatingHint('Choose a rating first.');
                      e.currentTarget.querySelector<HTMLButtonElement>('.stars button')?.focus();
                      return;
                    }
                    setSaving(true);
                    try {
                      await request(`/api/meetings/${id}/actions`, {
                        type: 'rating',
                        rating,
                        text: feedback,
                      });
                      setSaved(true);
                    } catch (e) {
                      toast((e as Error).message);
                    } finally {
                      setSaving(false);
                    }
                  }}
                >
                  <div className="recap-rating-choice">
                    <h2 id="recap-rating-heading">How was your meeting?</h2>
                    <div
                      className="stars"
                      role="group"
                      aria-label="Meeting rating"
                      onPointerLeave={() => setPreviewRating(null)}
                    >
                      {[1, 2, 3, 4, 5].map((n) => (
                        <button
                          type="button"
                          aria-label={`Rate ${n} out of 5`}
                          aria-pressed={rating === n}
                          title={
                            ['Needs work', 'Could be better', 'Good', 'Great', 'Excellent'][n - 1]
                          }
                          disabled={saving}
                          className={n <= (previewRating ?? rating) ? 'selected' : ''}
                          onPointerEnter={(event) => {
                            if (event.pointerType === 'mouse') setPreviewRating(n);
                          }}
                          onFocus={() => setPreviewRating(n)}
                          onBlur={() => setPreviewRating(null)}
                          onKeyDown={(event) => {
                            const next =
                              event.key === 'ArrowRight'
                                ? Math.min(5, n + 1)
                                : event.key === 'ArrowLeft'
                                  ? Math.max(1, n - 1)
                                  : event.key === 'Home'
                                    ? 1
                                    : event.key === 'End'
                                      ? 5
                                      : 0;
                            if (!next) return;
                            event.preventDefault();
                            setRating(next);
                            setSaved(false);
                            event.currentTarget.parentElement
                              ?.querySelectorAll<HTMLButtonElement>('button')
                              [next - 1]?.focus();
                          }}
                          key={n}
                          onClick={() => {
                            setRating(n);
                            setSaved(false);
                          }}
                        >
                          <Star
                            aria-hidden="true"
                            fill={n <= (previewRating ?? rating) ? 'currentColor' : 'none'}
                            size={23}
                          />
                        </button>
                      ))}
                    </div>
                    <p className="recap-rating-value" aria-live="polite">
                      {rating
                        ? `${['Needs work', 'Could be better', 'Good', 'Great', 'Excellent'][rating - 1]} · ${rating} of 5 stars`
                        : ratingHint}
                    </p>
                  </div>
                  <label className="recap-feedback-field">
                    <span className="recap-feedback-label">
                      Feedback <span className="recap-feedback-optional">Optional</span>
                    </span>
                    <span className="recap-feedback-editor">
                      <textarea
                        name="feedback"
                        aria-label="Feedback"
                        aria-describedby="recap-feedback-count"
                        maxLength={feedbackCharacterLimit}
                        value={feedback}
                        placeholder="What worked well? What could be better?"
                        rows={3}
                        disabled={saving}
                        onChange={(event) => {
                          setFeedback(event.target.value);
                          setSaved(false);
                        }}
                      />
                      <span className="recap-feedback-count" id="recap-feedback-count">
                        {feedback.length} / {feedbackCharacterLimit}
                      </span>
                    </span>
                  </label>
                  <div className="recap-feedback-footer">
                    {saved ? (
                      <p className="recap-feedback-saved" role="status">
                        <Check size={16} aria-hidden="true" /> Feedback saved
                      </p>
                    ) : (
                      <button className="button primary recap-submit" disabled={saving}>
                        {saving ? 'Saving…' : 'Share feedback'}{' '}
                        <ArrowUpRight size={15} aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </form>
              </section>
              <div className="recap-content">
                <LocalRecordingList scope={id + '/' + data.me.id} />
                {!!data.meeting.state.bookmarks?.length && (
                  <section className="recap-card">
                    <h2>
                      <Bookmark aria-hidden="true" />
                      Bookmarks
                    </h2>
                    <BookmarkList
                      entries={data.meeting.state.bookmarks}
                      start={data.meeting.created}
                    />
                  </section>
                )}
                {!!highlights.length && (
                  <section className="recap-card">
                    <h2>
                      <MessageSquare aria-hidden="true" />
                      Discussion highlights
                    </h2>
                    {highlights.map((e) => (
                      <p key={e.id}>
                        <strong>{e.name}</strong> · {String(e.payload.text)}
                      </p>
                    ))}
                  </section>
                )}
                {!!data.meeting.state.actionItems?.length && (
                  <section className="recap-card">
                    <h2>
                      <ListChecks aria-hidden="true" />
                      Action items
                    </h2>
                    <ActionList items={data.meeting.state.actionItems} />
                  </section>
                )}
                {!!data.meeting.state.decisions?.length && (
                  <section className="recap-card">
                    <h2>
                      <BookOpenCheck aria-hidden="true" />
                      Decision log
                    </h2>
                    <DecisionList decisions={data.meeting.state.decisions} />
                  </section>
                )}

                {data.events.some((event) => event.kind === 'marker') && (
                  <section className="recap-card">
                    <h2>
                      <Flag size={18} aria-hidden="true" />
                      Feedback markers
                    </h2>
                    {data.events
                      .filter((e) => e.kind === 'marker')
                      .map((e) => (
                        <article className="marker" key={e.id}>
                          <header>
                            <span>
                              {String(e.payload.kind)} · {e.name}
                            </span>
                            <span>{duration((e.created - data.meeting.created) / 1000)}</span>
                          </header>
                          <p>{String(e.payload.text)}</p>
                        </article>
                      ))}
                  </section>
                )}
              </div>
            </div>
          </>
        )}
      </main>
    </div>
  );
}

function RecapDownload({
  title,
  format,
  download,
  onStatus,
}: {
  title: string;
  format: string;
  download: () => Promise<void>;
  onStatus: (message: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const toast = useToast();

  async function startDownload() {
    setBusy(true);
    onStatus('');
    try {
      await download();
      onStatus(title + ' download started.');
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Download failed. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <button
      className="recap-download"
      type="button"
      aria-label={`Download ${title.toLowerCase()} (${format})`}
      aria-busy={busy}
      disabled={busy}
      onClick={startDownload}
    >
      <span>
        {title}
        <small>{busy ? 'Preparing…' : format}</small>
      </span>
      <span className="recap-download-icon" aria-hidden="true">
        {busy ? <LoaderCircle size={16} className="spin" /> : <Download size={16} />}
      </span>
    </button>
  );
}
