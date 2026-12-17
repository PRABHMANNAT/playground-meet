import { useEffect, useRef, useState } from 'react';

const tracks = [
  { title: 'Blue Hour', style: 'Soft swing', src: '/audio/blue-hour.mp3' },
  { title: 'Rio Drift', style: 'Bossa nova', src: '/audio/rio-drift.mp3' },
  { title: 'Moonlit', style: 'Jazz waltz', src: '/audio/moonlit.mp3' },
];

function play(track: HTMLAudioElement) {
  // A browser may require a gesture before playback, or a skip may interrupt play().
  void track.play().catch(() => {});
}

export function WaitingRoomMusic() {
  const audio = useRef<HTMLAudioElement>(null);
  const [index, setIndex] = useState(0);
  const [status, setStatus] = useState<'paused' | 'playing' | 'loading' | 'unavailable'>('paused');
  const active = status === 'playing' || status === 'loading';
  const current = tracks[index];
  const next = (index + 1) % tracks.length;

  useEffect(() => {
    const track = audio.current;
    if (!track) return;

    track.src = tracks[0].src;
    play(track);
    return () => track.pause();
  }, []);

  function advance() {
    const track = audio.current;
    if (!track) return;
    const resume = !track.paused || track.ended || status === 'unavailable';
    setStatus('paused');
    setIndex(next);
    track.src = tracks[next].src;
    if (resume) play(track);
  }

  return (
    <div
      className="waiting-music"
      role="group"
      aria-label="Waiting room jazz"
      data-track={index}
      data-playing={status === 'playing'}
    >
      <audio
        ref={audio}
        preload="none"
        onPlaying={() => setStatus('playing')}
        onWaiting={(event) => {
          if (!event.currentTarget.paused) setStatus('loading');
        }}
        onPause={(event) => {
          // A failed media load can emit pause after error.
          if (!event.currentTarget.error) setStatus('paused');
        }}
        onEnded={advance}
        onError={() => setStatus('unavailable')}
      />
      <button
        className="waiting-music-toggle"
        type="button"
        aria-label={active ? 'Pause waiting music' : 'Play waiting music'}
        title={`${active ? 'Pause' : 'Play'} · ${current.title}`}
        disabled={status === 'unavailable'}
        onClick={() => {
          const track = audio.current;
          if (!track) return;
          if (track.paused) play(track);
          else track.pause();
        }}
      />
      <button
        className="waiting-record"
        type="button"
        aria-label={`Next jazz track, ${tracks[next].title}`}
        title={`Next track · ${tracks[next].title}`}
        onClick={advance}
      />
      <span className="waiting-vinyl" aria-hidden="true">
        <span className="waiting-label">
          <span className="brand-mark" />
        </span>
      </span>
      <span className="sr-only" role="status">
        {current.title}, {current.style}. {status === 'unavailable' ? 'Try next track' : status}
      </span>
    </div>
  );
}
