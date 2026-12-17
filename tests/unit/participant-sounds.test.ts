import { EventEmitter } from 'node:events';
import { afterEach, expect, it, vi } from 'vitest';
import {
  ConnectionQuality,
  ConnectionState,
  DisconnectReason,
  RoomEvent,
  type Room,
} from 'livekit-client';
import { watchParticipants } from '@/lib/participant-sounds';

function listen() {
  vi.useFakeTimers();
  const room = Object.assign(new EventEmitter(), { state: ConnectionState.Connected });
  const cues: string[] = [];
  const stop = watchParticipants(room as unknown as Room, (cue) => cues.push(cue));
  const person = { identity: 'guest', isLocal: false };
  const quality = (value: ConnectionQuality) =>
    room.emit(RoomEvent.ConnectionQualityChanged, value, person);
  return { room, cues, stop, person, quality };
}
afterEach(() => {
  vi.useRealTimers();
});

it('distinguishes new arrivals, ordinary departures and returning after a timeout', () => {
  const { room, cues, person } = listen();
  expect(cues).toEqual([]);
  room.emit(RoomEvent.ParticipantConnected, person);
  room.emit(RoomEvent.ParticipantDisconnected, person, DisconnectReason.CONNECTION_TIMEOUT);
  room.emit(RoomEvent.ParticipantConnected, person);
  room.emit(RoomEvent.ParticipantDisconnected, person, DisconnectReason.CLIENT_INITIATED);
  room.emit(RoomEvent.ParticipantConnected, person);
  room.emit(RoomEvent.ParticipantDisconnected, person, DisconnectReason.PARTICIPANT_REMOVED);
  expect(cues).toEqual(['join', 'away', 'return', 'leave', 'join', 'leave']);
});

it('ignores local quality, brief interruptions, room shutdown and local reconnection', () => {
  const { room, cues, person, quality } = listen();
  room.emit(RoomEvent.ConnectionQualityChanged, ConnectionQuality.Lost, {
    identity: 'me',
    isLocal: true,
  });
  quality(ConnectionQuality.Lost);
  vi.advanceTimersByTime(2000);
  quality(ConnectionQuality.Good);
  vi.advanceTimersByTime(3000);
  room.emit(RoomEvent.ParticipantDisconnected, person, DisconnectReason.ROOM_CLOSED);
  quality(ConnectionQuality.Lost);
  room.emit(RoomEvent.Reconnecting);
  vi.advanceTimersByTime(3000);
  room.state = ConnectionState.Reconnecting;
  room.emit(RoomEvent.ParticipantDisconnected, person);
  room.emit(RoomEvent.ParticipantConnected, person);
  expect(cues).toEqual([]);
});

it('plays one away cue per outage and cancels pending sounds on cleanup', () => {
  const { room, cues, stop, person, quality } = listen();
  quality(ConnectionQuality.Lost);
  vi.advanceTimersByTime(3000);
  quality(ConnectionQuality.Lost);
  quality(ConnectionQuality.Good);
  quality(ConnectionQuality.Lost);
  vi.advanceTimersByTime(3000);
  room.emit(RoomEvent.ParticipantDisconnected, person, DisconnectReason.SIGNAL_CLOSE);
  room.emit(RoomEvent.ParticipantConnected, person);
  quality(ConnectionQuality.Lost);
  stop();
  vi.advanceTimersByTime(3000);
  room.emit(RoomEvent.ParticipantConnected, person);
  expect(cues).toEqual(['away', 'return', 'away', 'return']);
  expect(room.eventNames()).toEqual([]);
});
