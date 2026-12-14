import { Music2, Pause } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

export function WaitingRoomMusic() {
  const audio = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    const track = audio.current;
    if (!track) return;

    // Browsers that block autoplay can still start the track from the button.
    void track.play().catch(() => {});
    return () => track.pause();
  }, []);

  return (
    <>
      <audio
        ref={audio}
        src="/audio/waiting-room-jazz.mp3"
        loop
        preload="none"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onError={() => setPlaying(false)}
      />
      <button
        className="prejoin-text-action"
        type="button"
        onClick={() => {
          const track = audio.current;
          if (!track) return;
          if (track.paused) void track.play().catch(() => {});
          else track.pause();
        }}
      >
        {playing ? <Pause size={16} aria-hidden="true" /> : <Music2 size={16} aria-hidden="true" />}
        {playing ? 'Pause waiting music' : 'Play waiting music'}
      </button>
    </>
  );
}
