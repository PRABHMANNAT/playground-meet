'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { playHandRaiseChime } from '@/lib/hand-raise-chime';
import type { Snapshot } from '@/lib/types';
import type { Room } from 'livekit-client';
import { watchParticipants } from '@/lib/participant-sounds';
import { playParticipantChime, type ParticipantCue } from '@/lib/participant-chime';

function useSoundPreference(preference: string) {
  const [enabled, setEnabled] = useState(() => {
    try {
      return localStorage.getItem(preference) !== 'off';
    } catch {
      return true;
    }
  });
  return {
    enabled,
    toggle() {
      setEnabled(!enabled);
      try {
        localStorage.setItem(preference, enabled ? 'off' : 'on');
      } catch {}
    },
  };
}

export function useMeetingSounds(room: Room, connected: boolean, data: Snapshot | null) {
  const hands = useSoundPreference('meet-hand-sounds');
  const people = useSoundPreference('meet-participant-sounds');
  const enabled = hands.enabled || people.enabled;
  const events = data?.events;
  const clockOffset = data?.clockOffset ?? 0;
  const audio = useRef<AudioContext | null>(null);
  const lastSeen = useRef<number | null>(null);
  const prepare = useCallback(() => {
    if (!enabled || typeof AudioContext === 'undefined') return;
    try {
      const ctx = (audio.current ??= new AudioContext());
      void ctx.resume().catch(() => {});
    } catch {}
  }, [enabled]);

  useEffect(() => {
    window.addEventListener('pointerdown', prepare);
    window.addEventListener('keydown', prepare);
    if (navigator.userActivation?.hasBeenActive) prepare();
    return () => {
      window.removeEventListener('pointerdown', prepare);
      window.removeEventListener('keydown', prepare);
      if (audio.current) void audio.current.close().catch(() => {});
      audio.current = null;
    };
  }, [prepare]);

  useEffect(() => {
    if (!events) return;
    const before = lastSeen.current;
    lastSeen.current = Math.max(before ?? 0, ...events.map((event) => event.id));
    if (before === null || !hands.enabled) return;
    const now = Date.now() + clockOffset;
    const raised = events.some(
      (event) =>
        event.id > before &&
        event.kind === 'hand' &&
        event.payload.raised === true &&
        now - event.created < 10_000,
    );
    if (raised && audio.current) playHandRaiseChime(audio.current);
  }, [events, clockOffset, hands.enabled]);

  const lastCue = useRef(new Map<ParticipantCue, number>());
  const notify = useCallback(
    (cue: ParticipantCue) => {
      const ctx = audio.current;
      if (!people.enabled || ctx?.state !== 'running') return;
      // A group joining together should produce one clear chord.
      const now = performance.now();
      if (now - (lastCue.current.get(cue) ?? -Infinity) < 400) return;
      lastCue.current.set(cue, now);
      playParticipantChime(ctx, cue);
    },
    [people.enabled],
  );

  useEffect(() => {
    if (connected && people.enabled) return watchParticipants(room, notify);
  }, [room, connected, people.enabled, notify]);

  const waiting = useRef<Set<string> | null>(null);
  useEffect(() => {
    if (!data || data.meeting.host !== data.me.id || !connected) {
      waiting.current = null;
      return;
    }
    const ids = data.members.filter((m) => m.status === 'waiting').map((m) => m.id);
    const before = waiting.current;
    waiting.current = new Set(ids);
    if (before && ids.some((id) => !before.has(id))) notify('waiting');
  }, [data, connected, notify]);

  return { handSounds: { ...hands, prepare }, participantSounds: people };
}
