import {
  ConnectionQuality,
  ConnectionState,
  DisconnectReason,
  RoomEvent,
  type Participant,
  type Room,
} from 'livekit-client';
import type { ParticipantCue } from './participant-chime';

// LiveKit emits ParticipantConnected only for new arrivals. Never replay the roster.
export function watchParticipants(room: Room, notify: (cue: ParticipantCue) => void) {
  const away = new Set<string>();
  const pending = new Map<string, ReturnType<typeof setTimeout>>();
  function cancel(id: string) {
    clearTimeout(pending.get(id));
    pending.delete(id);
  }
  function lost(id: string) {
    if (away.has(id) || room.state !== ConnectionState.Connected) return;
    away.add(id);
    notify('away');
  }
  function joined({ identity }: Participant) {
    cancel(identity);
    if (room.state !== ConnectionState.Connected) return;
    notify(away.delete(identity) ? 'return' : 'join');
  }
  function left({ identity }: Participant, reason?: DisconnectReason) {
    cancel(identity);
    if (room.state !== ConnectionState.Connected) return;
    switch (reason) {
      case DisconnectReason.ROOM_CLOSED:
      case DisconnectReason.ROOM_DELETED:
      case DisconnectReason.DUPLICATE_IDENTITY:
      case DisconnectReason.MIGRATION:
        return;
      case DisconnectReason.CONNECTION_TIMEOUT:
      case DisconnectReason.SIGNAL_CLOSE:
      case DisconnectReason.MEDIA_FAILURE:
      case DisconnectReason.SERVER_SHUTDOWN:
        lost(identity);
        return;
      default:
        away.delete(identity);
        notify('leave');
    }
  }
  function quality(value: ConnectionQuality, { identity, isLocal }: Participant) {
    if (isLocal || room.state !== ConnectionState.Connected || value === ConnectionQuality.Unknown)
      return;
    if (value === ConnectionQuality.Lost) {
      // Give brief network dips a chance to recover silently.
      if (!away.has(identity) && !pending.has(identity)) {
        pending.set(
          identity,
          setTimeout(() => {
            pending.delete(identity);
            lost(identity);
          }, 2500),
        );
      }
    } else {
      cancel(identity);
      if (away.delete(identity)) notify('return');
    }
  }
  function reset() {
    pending.forEach(clearTimeout);
    pending.clear();
    away.clear();
  }
  room.on(RoomEvent.ParticipantConnected, joined);
  room.on(RoomEvent.ParticipantDisconnected, left);
  room.on(RoomEvent.ConnectionQualityChanged, quality);
  room.on(RoomEvent.Reconnecting, reset);
  return () => {
    reset();
    room.off(RoomEvent.ParticipantConnected, joined);
    room.off(RoomEvent.ParticipantDisconnected, left);
    room.off(RoomEvent.ConnectionQualityChanged, quality);
    room.off(RoomEvent.Reconnecting, reset);
  };
}
