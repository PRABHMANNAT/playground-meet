'use client';
import { useEffect, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { request } from '@/lib/client';
import { duration } from '@/lib/format';
import type { MeetingTranscript } from '@/lib/transcript-download';

export function TranscriptReader({
  id,
  finalizing,
  lastId,
}: {
  id: string;
  finalizing: boolean;
  lastId?: number;
}) {
  const [open, setOpen] = useState(false);
  const [archive, setArchive] = useState<MeetingTranscript>();
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [query, setQuery] = useState('');
  // The live snapshot contains just the last 100 events. Fetch the archive when expanded,
  // and invalidate it once the room closes its final-caption window.
  useEffect(() => {
    if (!open) {
      setArchive(undefined);
      return;
    }
    let stale = false;
    setFailed(false);
    if (!lastId) setArchive(undefined);
    request<MeetingTranscript>('/api/meetings/' + id + '/transcript')
      .then((data) => {
        if (!stale) setArchive(data);
      })
      .catch(() => {
        if (!stale) setFailed(true);
      });
    return () => {
      stale = true;
    };
  }, [id, open, attempt, finalizing, lastId]);
  const term = query.trim().normalize().toLowerCase();
  const matches =
    archive?.lines.filter(
      (line) => !term || (line.speaker + ' ' + line.text).normalize().toLowerCase().includes(term),
    ) ?? [];
  return (
    <details className="recap-transcript" onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary>
        Read saved transcript <ChevronDown size={16} aria-hidden="true" />
      </summary>
      {open &&
        (failed ? (
          <p role="alert">
            Couldn’t load the transcript.{' '}
            <button className="text-button" onClick={() => setAttempt((n) => n + 1)}>
              Retry
            </button>
          </p>
        ) : !archive ? (
          <p role="status">Loading transcript…</p>
        ) : (
          <>
            <div className="transcript-search">
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search words or speakers"
                aria-label="Search transcript"
              />
              <span role="status">
                {matches.length} of {archive.lines.length}
              </span>
            </div>
            <ol className="recap-transcript-lines">
              {matches.map((line) => (
                <li key={line.id}>
                  <div>
                    <strong>{line.speaker}</strong>
                    <time>{duration((line.at - archive.started) / 1000)}</time>
                  </div>
                  <p lang={line.language}>{line.text}</p>
                </li>
              ))}
            </ol>
            {!matches.length && <p>No matching captions.</p>}
          </>
        ))}
    </details>
  );
}
