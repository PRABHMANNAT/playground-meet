'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { microphoneTranscriber } from '@/lib/local-speech';
import { neuralTranscriber, type SpokenLanguage } from '@/lib/neural-speech';
import { saveCaption, type Caption } from '@/lib/caption-save';
export function useTranscript(id: string, track?: MediaStreamTrack, clockOffset = 0) {
  const [engine, setEngine] = useState<'parakeet' | 'whisper' | 'vosk'>('parakeet');
  const [language, setLanguage] = useState<SpokenLanguage>('en');
  const [fallback, setFallback] = useState<'loading' | 'ready'>();
  const [status, setStatus] = useState<'off' | 'loading' | 'on' | 'saving'>('off');
  const [draft, setDraft] = useState(''),
    [error, setError] = useState('');
  const session = useRef<ReturnType<typeof neuralTranscriber> | null>(null);
  const pending = useRef(Promise.resolve());
  const failed = useRef<Caption[]>([]);
  const save = useCallback((line: Caption) => saveCaption(id, line), [id]);
  const retry = useCallback(async () => {
    await pending.current;
    for (const line of [...failed.current]) {
      try {
        await save(line);
        failed.current = failed.current.filter((entry) => entry.segment !== line.segment);
      } catch {
        break;
      }
    }
    setError(
      failed.current.length ? 'Some captions could not be saved. Retry before leaving.' : '',
    );
  }, [save]);
  const stop = useCallback(
    async (cancel = false) => {
      const active = session.current;
      if (active) {
        setStatus('saving');
        await active.stop(cancel);
        await pending.current;
        if (failed.current.length) await retry();
        if (session.current !== active) return;
        session.current = null;
        setStatus('off');
        setDraft('');
        setFallback(undefined);
      }
    },
    [retry],
  );
  useEffect(() => {
    const resume = () => {
      if (failed.current.length) void retry();
    };
    window.addEventListener('online', resume);
    return () => window.removeEventListener('online', resume);
  }, [retry]);
  async function start() {
    if (session.current) return;
    if (failed.current.length) void retry();
    setStatus('loading');
    setError('');
    try {
      const onText = (text: string, started?: number, durationMs?: number) => {
        const line = {
          segment: crypto.randomUUID(),
          language,
          durationMs,
          text,
          spokenAt: started === undefined ? undefined : Math.round(started + clockOffset),
        };
        pending.current = pending.current
          .then(() => save(line))
          .catch(() => {
            failed.current.push(line);
            setError('A caption could not be saved. Retry to include it in the notes.');
          });
      };
      const active =
        language === 'en' && engine === 'vosk'
          ? microphoneTranscriber(onText, setDraft)
          : neuralTranscriber(
              language === 'hi' ? 'indic' : engine === 'whisper' ? 'small' : 'parakeet',
              onText,
              (message) => {
                setError(message);
                void stop();
              },
              setFallback,
              language,
            );
      session.current = active;
      active.attach(track);
      await active.start();
      if (session.current === active)
        setStatus((current) => (current === 'loading' ? 'on' : current));
    } catch (e) {
      await stop();
      setStatus('off');
      setError(
        e instanceof Error ? e.message : 'Speech recognition is unavailable in this browser.',
      );
    }
  }
  useEffect(() => {
    session.current?.attach(track);
  }, [track]);
  useEffect(
    () => () => {
      void stop();
    },
    [stop],
  );
  return {
    engine: language === 'hi' ? ('parakeet' as const) : engine,
    setEngine,
    language,
    setLanguage,
    fallback,
    status,
    draft,
    error,
    muted: !track,
    start,
    stop: () => stop(),
    cancel: () => stop(true),
    retry,
    async finishForLeave() {
      if (session.current) await stop();
      else if (failed.current.length) await retry();
      return failed.current.length === 0;
    },
    downloadUnsaved() {
      if (!failed.current.length) return;
      const text = failed.current
        .map(
          (line) => (line.spokenAt ? new Date(line.spokenAt).toISOString() + ' ' : '') + line.text,
        )
        .join('\r\n');
      const link = document.createElement('a');
      const url = URL.createObjectURL(
        new Blob(['\uFEFF', text], { type: 'text/plain;charset=utf-8' }),
      );
      link.href = url;
      link.download = 'playground-meet-' + id + '-unsaved.txt';
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
    },
    hasUnsaved: failed.current.length > 0,
  };
}
export type TranscriptControls = ReturnType<typeof useTranscript>;
