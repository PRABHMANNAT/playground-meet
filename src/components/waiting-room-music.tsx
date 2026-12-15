import { Disc3, Pause, Play } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

export function WaitingRoomMusic() {
  const audio = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [unavailable, setUnavailable] = useState(false);

  useEffect(() => {
    const track = audio.current;
    if (!track) return;

    // Browsers that block autoplay can still start the track from the button.
    void track.play().catch(() => {});
    return () => track.pause();
  }, []);

  return (
    <div className="waiting-music">
      <audio
        ref={audio}
        src="/audio/waiting-room-jazz.mp3"
        loop
        preload="none"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onError={() => {
          setPlaying(false);
          setUnavailable(true);
        }}
      />
      <div className="waiting-music-art" aria-hidden="true">
        <Disc3 size={25} />
      </div>
      <div className="waiting-music-info">
        <span className="waiting-music-title">Waiting room jazz</span>
        <span className="waiting-music-status" role="status">
          {unavailable ? 'Audio unavailable' : playing ? 'Playing' : 'Paused'}
        </span>
      </div>
      <button
        className="waiting-music-toggle"
        type="button"
        aria-label={playing ? 'Pause waiting music' : 'Play waiting music'}
        disabled={unavailable}
        onClick={() => {
          const track = audio.current;
          if (!track) return;
          if (track.paused) void track.play().catch(() => {});
          else track.pause();
        }}
      >
        {playing ? <Pause size={18} aria-hidden="true" /> : <Play size={18} aria-hidden="true" />}
      </button>
    </div>
  );
}
