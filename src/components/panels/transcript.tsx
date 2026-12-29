'use client';
import { useEffect, useRef, useState } from 'react';
import { AudioLines, Captions, ChevronDown, Languages, LoaderCircle, Square } from 'lucide-react';
import { duration } from '@/lib/format';
import type { TranscriptControls } from '@/hooks/use-transcript';
import {
  captionLanguages,
  type CaptionLanguage,
  type CaptionTranslation,
} from '@/hooks/use-caption-translation';
import type { Snapshot } from '@/lib/types';
import { MeetingOptionPicker, type MeetingOption } from '../meeting-option-picker';

const recognitionModes: MeetingOption<TranscriptControls['engine']>[] = [
  { id: 'parakeet', name: 'Fast · Automatic' },
  { id: 'whisper', name: 'Whisper Small' },
  { id: 'vosk', name: 'Lite' },
];
const spokenLanguages = [
  { id: 'en', name: 'English', detail: 'Includes Australian English' },
  { id: 'hi', name: 'Hindi · हिन्दी', detail: 'Transcribe in Devanagari' },
] as const;
const languages = Object.entries(captionLanguages).map(([code, name]) => ({
  id: code as CaptionLanguage,
  name,
}));

export function TranscriptPanel({
  data,
  speech,
  translation,
}: {
  data: Snapshot;
  speech: TranscriptControls;
  translation: CaptionTranslation;
}) {
  const [follow, setFollow] = useState(true);
  const scroll = useRef<HTMLDivElement>(null);
  const { entries, language, lines } = translation;
  const last = entries.at(-1)?.id;
  useEffect(() => {
    if (follow && scroll.current) scroll.current.scrollTop = scroll.current.scrollHeight;
  }, [last, lines, speech.draft, follow]);
  const active = speech.status !== 'off';
  const status = {
    off: 'Microphone excluded',
    loading: speech.fallback
      ? 'Loading backup recognizer…'
      : speech.language === 'hi'
        ? 'Loading Hindi speech model…'
        : 'Loading English speech model…',
    saving: 'Saving final words…',
    on: speech.muted ? 'Paused · microphone muted' : 'Listening to your microphone',
  }[speech.status];
  return (
    <div className="transcript-panel">
      <section className="transcript-controls">
        <div className="transcript-status" role="status">
          <AudioLines size={18} />
          <strong>{status}</strong>
        </div>
        <MeetingOptionPicker
          label="Spoken language"
          icon={Languages}
          options={spokenLanguages}
          value={speech.language}
          disabled={active}
          onChange={speech.setLanguage}
        />
        <p>Each speaker opts in separately. Your captions are shared and saved in the recap.</p>
        {speech.fallback && speech.status === 'on' && (
          <p role="status">
            {speech.fallback === 'loading'
              ? 'Loading backup recognizer…'
              : 'Using a backup recognizer.'}
          </p>
        )}
        <button
          className="button primary"
          disabled={speech.status === 'saving'}
          onClick={
            speech.status === 'loading' ? speech.cancel : active ? speech.stop : speech.start
          }
        >
          {speech.status === 'loading' || speech.status === 'saving' ? (
            <LoaderCircle className="spin" size={15} />
          ) : active ? (
            <Square size={13} />
          ) : (
            <Captions size={16} />
          )}
          {speech.status === 'loading'
            ? 'Cancel'
            : active
              ? 'Stop my transcript'
              : 'Include my microphone'}
        </button>
        {speech.error && (
          <div role="alert">
            {speech.error}{' '}
            {speech.hasUnsaved && (
              <>
                <button className="text-button" onClick={speech.retry}>
                  Retry save
                </button>{' '}
                <button className="text-button" onClick={speech.downloadUnsaved}>
                  Download unsaved captions
                </button>
              </>
            )}
          </div>
        )}
      </section>
      <label className="caption-overlay">
        <input
          type="checkbox"
          checked={translation.overlay}
          onChange={(e) => translation.setOverlay(e.target.checked)}
        />{' '}
        Show captions over the call
      </label>
      <details className="transcript-settings">
        <summary>
          Caption settings
          <span>
            {speech.language === 'hi'
              ? 'IndicConformer'
              : recognitionModes.find((m) => m.id === speech.engine)?.name}
          </span>
          <ChevronDown size={15} aria-hidden="true" />
        </summary>
        <div>
          <MeetingOptionPicker
            label="Recognition mode"
            icon={AudioLines}
            options={
              speech.language === 'hi'
                ? [{ id: 'parakeet', name: 'IndicConformer' }]
                : recognitionModes
            }
            value={speech.engine}
            disabled={active || speech.language === 'hi'}
            onChange={speech.setEngine}
          />
          <MeetingOptionPicker
            label="Translate English to"
            icon={Languages}
            options={languages}
            value={language}
            onChange={translation.setLanguage}
          />
          {(!active || language === 'en') && (
            <small className="caption-downloads">
              {!active &&
                {
                  parakeet:
                    speech.language === 'hi'
                      ? 'IndicConformer · about 150 MiB on first use.'
                      : 'Parakeet · 142 MiB with Whisper fallback.',
                  whisper: 'About 260 MiB. Switches to fast recognition if captions fall behind.',
                  vosk: 'Smaller model with live word previews.',
                }[speech.engine]}
              {!active && language === 'en' && ' '}
              {language === 'en' && 'Translation needs 107–114 MiB on first use.'}
            </small>
          )}
        </div>
      </details>
      {translation.status === 'loading' && (
        <small role="status">Loading {captionLanguages[language]} on this device…</small>
      )}
      {translation.status === 'error' && (
        <p role="alert">
          Translation stopped.{' '}
          <button className="text-button" onClick={translation.retry}>
            Retry translation
          </button>
        </p>
      )}
      <div className="transcript-heading">
        <h3>Room transcript</h3>
        <button aria-pressed={follow} onClick={() => setFollow(!follow)}>
          {follow ? 'Following live' : 'Follow live'}
        </button>
      </div>
      <div
        ref={scroll}
        className="transcript-feed"
        role="log"
        aria-label="Speaker captions"
        aria-live="polite"
      >
        {!entries.length && !speech.draft && (
          <p className="panel-helper">Spoken captions will appear here.</p>
        )}
        {entries.map((e) => (
          <article key={e.id}>
            <header>
              <strong>{e.name}</strong>
              <time>{duration((e.created - data.meeting.created) / 1000)}</time>
            </header>
            <p lang={e.payload.language === 'hi' ? 'hi' : 'en'}>{String(e.payload.text)}</p>
            {language !== 'en' && lines[e.id] && (
              <p className="translated-line" lang={language}>
                {lines[e.id]}
              </p>
            )}
          </article>
        ))}
        {speech.draft && (
          <article className="transcript-draft">
            <header>
              <strong>You</strong>
              <small>Transcribing…</small>
            </header>
            <p>{speech.draft}</p>
          </article>
        )}
      </div>
    </div>
  );
}
