'use client';
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useTransition,
  type ComponentProps,
} from 'react';
import { useRouter } from 'next/navigation';
import {
  LiveKitRoom,
  RoomAudioRenderer,
  useAudioPlayback,
  useTracks,
  useLocalParticipant,
  useConnectionState,
  useRoomContext,
  useParticipants,
} from '@livekit/components-react';
import { Track, ConnectionState, DisconnectReason, type Participant } from 'livekit-client';
import {
  cameraCaptureOptions,
  cameraRoomOptions,
  isCameraDeviceError,
  isMobileCameraDevice,
} from '@/lib/camera-profile';
import {
  Mic,
  MicOff,
  Disc,
  Square,
  Video,
  VideoOff,
  ScreenShare,
  Phone,
  Users,
  Copy,
  Ellipsis,
  LoaderCircle,
  Settings2,
  BellRing,
  LayoutGrid,
  Globe,
  Image as ImageIcon,
  VolumeX,
} from 'lucide-react';
import { request } from '@/lib/client';
import { duration } from '@/lib/format';
import { meetingPath, meetingInviteUrl } from '@/lib/meeting-links';
import { useMeetingRecording } from '@/hooks/use-meeting-recording';
import { usePollSounds } from '@/hooks/use-poll-sounds';
import { useMeetingSounds } from '@/hooks/use-meeting-sounds';
import { useTranscript } from '@/hooks/use-transcript';
import { useCaptionTranslation } from '@/hooks/use-caption-translation';
import { useRoomState } from '@/hooks/use-room-state';
import { useShortcuts } from '@/hooks/use-shortcuts';
import { Brand } from './brand';
import { FullscreenHeader } from './fullscreen-header';
import {
  RecordingConfirmDialog,
  RecordingDetailsDialog,
  RecordingStatusButton,
} from './recording-controls';
import { SpeakRequestIcon } from './speak-request-icon';
import { MeetingEndNotice } from './meeting-end-notice';
import { MeetingTools, MeetingToolButtons, type MeetingTool } from './meeting-tools';
import { useToast } from './providers';
import { VideoTile } from './video-tile';
import { BoardPanel } from './panels/board';
import { SidePanel } from './panels';
import type { Panel } from './panels/types';
import { ReactionGlyph, ReactionPicker, Reactions } from './reactions';
import { MeetingConfetti } from './meeting-confetti';
import { Shortcuts } from './shortcuts';
import { Dialog } from './dialog';
import { LeaveMeetingDialog } from './leave-meeting-dialog';
import { JoiningMeeting } from './meeting-transition';
import { RecapLoadingScreen } from './recap-frame';
import { MeetingDeviceSelect } from './meeting-device-select';
import { CameraBackground } from './camera-background';
import type { Devices } from './device-preview';
import type { Action } from '@/lib/schemas';
import { meetingAvatarAttribute, type MeetingAvatar } from '@/lib/meeting-avatars';

const persistentPanels: Panel[] = ['browser', 'chat', 'notes', 'polls'];
const phonePrimaryTools = ['chat'] as const;
const phoneQuickTools = ['board', 'notes'] as const;
const phoneMoreTools = ['polls', 'transcript', 'browser'] as const;

function PhoneControl({ label, children, ...props }: ComponentProps<'button'> & { label: string }) {
  return (
    <button type="button" {...props}>
      {children}
      <span>{label}</span>
    </button>
  );
}

export default function Meeting({
  id,
  devices,
  roomTitle,
  avatar,
  onBack,
}: {
  id: string;
  devices: Devices;
  roomTitle: string;
  avatar?: MeetingAvatar;
  onBack: () => void;
}) {
  const [connection, setConnection] = useState<{ url: string; token: string } | null>(null),
    [error, setError] = useState(''),
    [attempt, setAttempt] = useState(0);
  const [hasJoined, setHasJoined] = useState(false);
  const [openingRecap, startRecapTransition] = useTransition();
  const recapRequested = useRef(false);
  const router = useRouter();
  const toast = useToast();
  const openRecap = useCallback(() => {
    if (recapRequested.current) return;
    recapRequested.current = true;
    startRecapTransition(() => router.push(meetingPath(id, true)));
  }, [id, router]);
  useEffect(() => {
    if (!openingRecap) recapRequested.current = false;
  }, [openingRecap]);
  const onConnected = useCallback(() => setHasJoined(true), []);
  const onDisconnected = useCallback(
    (reason?: DisconnectReason) => {
      if (reason === DisconnectReason.PARTICIPANT_REMOVED) {
        toast('The host removed you from this meeting.');
        router.replace('/');
      } else openRecap();
    },
    [openRecap, router, toast],
  );
  // Meeting mounts only in the browser. Keep the room profile stable for its lifetime.
  const [mobile] = useState(isMobileCameraDevice);
  const [roomOptions] = useState(() => cameraRoomOptions(mobile));
  const onRoomError = useCallback(
    (error: Error) => {
      if (isCameraDeviceError(error)) {
        toast(
          'Could not start your camera or microphone. You can stay in the meeting and try again.',
        );
      } else setError(error.message);
    },
    [toast],
  );
  useEffect(() => {
    let active = true;
    request<{ url: string; token: string }>(`/api/meetings/${id}/token`, { avatar })
      .then((r) => {
        if (active) setConnection(r);
      })
      .catch((e) => {
        if (active) setError(e.message);
      });
    return () => {
      active = false;
    };
  }, [id, avatar, attempt]);
  const retry = () => {
    setConnection(null);
    setHasJoined(false);
    setError('');
    setAttempt((v) => v + 1);
  };
  if (openingRecap) return <RecapLoadingScreen />;
  if (error)
    return <JoiningMeeting roomTitle={roomTitle} onBack={onBack} error={error} onRetry={retry} />;
  return (
    <>
      {!hasJoined && <JoiningMeeting roomTitle={roomTitle} onBack={onBack} />}
      {connection && (
        <LiveKitRoom
          hidden={!hasJoined}
          token={connection.token}
          serverUrl={connection.url}
          connect
          audio={
            devices.audio
              ? {
                  deviceId: devices.audioId || undefined,
                  echoCancellation: true,
                  noiseSuppression: true,
                }
              : false
          }
          video={devices.video ? cameraCaptureOptions(mobile, devices.videoId) : false}
          options={roomOptions}
          onError={onRoomError}
          onConnected={onConnected}
          onDisconnected={onDisconnected}
        >
          <MeetingInterior id={id} active={hasJoined} openRecap={openRecap} />
          <RoomAudioRenderer />
        </LiveKitRoom>
      )}
    </>
  );
}
function MeetingInterior({
  id,
  active,
  openRecap,
}: {
  id: string;
  active: boolean;
  openRecap: () => void;
}) {
  const { data, error, act } = useRoomState(id),
    toast = useToast(),
    room = useRoomContext();
  const { canPlayAudio, startAudio } = useAudioPlayback(room);
  useEffect(() => {
    if (!active) return;
    const report = () => {
      const quality = room.localParticipant.connectionQuality;
      if (room.state === ConnectionState.Connected && quality !== 'unknown') {
        void request(`/api/meetings/${id}/quality`, { quality }).catch(() => {});
      }
    };
    report();
    const timer = setInterval(report, 30000);
    return () => clearInterval(timer);
  }, [active, id, room]);
  const [panel, setPanel] = useState<Panel | null>(null),
    [boardOpen, setBoardOpen] = useState(false),
    [boardExpanded, setBoardExpanded] = useState(false),
    [reactions, setReactions] = useState(false),
    [shortcuts, setShortcuts] = useState(false),
    [leaving, setLeaving] = useState(false),
    [settings, setSettings] = useState<'devices' | 'background' | null>(null),
    [phoneOptions, setPhoneOptions] = useState(false),
    [confirmRecording, setConfirmRecording] = useState(false),
    [recordingDetails, setRecordingDetails] = useState(false),
    [pinnedTrack, setPinnedTrack] = useState<string | null>(null),
    [expandedTrack, setExpandedTrack] = useState<string | null>(null),
    [now, setNow] = useState(Date.now());
  const fullscreenTrigger = useRef<HTMLButtonElement>(null);
  const exitFullscreen = useRef<HTMLButtonElement>(null);
  const reactionTrigger = useRef<HTMLButtonElement>(null);
  const phoneReactionTrigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const media = window.matchMedia('(max-width: 720px)');
    const update = () => {
      if (!media.matches) {
        setPhoneOptions(false);
        setSettings((current) => (current === 'background' ? null : current));
      }
    };
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);
  const participants = useParticipants();
  const cameraChanging = useRef(false);
  const [cameraBusy, setCameraBusy] = useState(false);
  const microphoneChanging = useRef(false);
  const [microphoneBusy, setMicrophoneBusy] = useState(false);
  const handChanging = useRef(false);
  const [handBusy, setHandBusy] = useState(false);
  const hasRoomLinks = !!(data?.meeting.state.browser || data?.meeting.state.browserLinks?.length);
  const hasSharedSearch = !!data?.meeting.state.browserSearch;
  const sharedNoteId = data?.meeting.state.liveNote?.id;
  const sharedNoteOwner = data?.meeting.state.liveNote?.owner;
  const meId = data?.me.id;
  useEffect(() => {
    if (sharedNoteId && meId && sharedNoteOwner !== meId) setPanel('notes');
  }, [sharedNoteId, sharedNoteOwner, meId]);
  const latestPoll = data?.meeting.state.polls.at(-1);
  const latestPollId = latestPoll?.id;
  const latestPollClosed = latestPoll?.closed;
  const previousPoll = useRef<string | null | undefined>(undefined);
  const hostId = data?.meeting.host;
  useEffect(() => {
    if (!meId) {
      previousPoll.current = undefined;
      return;
    }
    const previous = previousPoll.current;
    previousPoll.current = latestPollId ?? null;
    if (
      previous === undefined ||
      !latestPollId ||
      previous === latestPollId ||
      latestPollClosed ||
      meId === hostId
    )
      return;
    setExpandedTrack(null);
    setBoardExpanded(false);
    setPhoneOptions(false);
    setPanel('polls');
    requestAnimationFrame(() => {
      document.querySelector('[data-panel="polls"] .panel-content')?.scrollTo({ top: 0 });
    });
  }, [latestPollId, latestPollClosed, meId, hostId]);
  const participantAvatar = (participant: Participant) =>
    participant.attributes[meetingAvatarAttribute] ||
    data?.members.find((member) => member.id === participant.identity)?.avatar ||
    undefined;
  const recording = useMeetingRecording(room, id, toast);
  const recorders = participants
    .filter((p) => p.attributes.localRecording === 'on')
    .map((p) => ({
      id: p.identity,
      name: p.name || 'Guest',
      avatar: participantAvatar(p),
      isLocal: p.isLocal,
    }));
  useEffect(() => {
    if (!recorders.length) setRecordingDetails(false);
  }, [recorders.length]);

  const local = useLocalParticipant(),
    connection = useConnectionState();
  useEffect(() => {
    if (connection === ConnectionState.Connected) {
      sessionStorage.setItem('meet-calendar-joined', id);
      if (typeof BroadcastChannel !== 'undefined') {
        const channel = new BroadcastChannel('meet-calendar');
        channel.postMessage({ joined: id });
        channel.close();
      }
      window.dispatchEvent(new Event('calendar-updated'));
    }
  }, [connection, id]);
  const speech = useTranscript(
    id,
    local.isMicrophoneEnabled ? local.microphoneTrack?.track?.mediaStreamTrack : undefined,
    data?.clockOffset,
  );
  usePollSounds(data?.meeting.state.polls, data?.me.id);
  const { handSounds, participantSounds } = useMeetingSounds(
    room,
    connection === ConnectionState.Connected && !data?.meeting.ended,
    data,
  );
  const translation = useCaptionTranslation(data?.events);
  const tracks = useTracks([
    { source: Track.Source.Camera, withPlaceholder: true },
    { source: Track.Source.ScreenShare, withPlaceholder: false },
  ]);
  const trackKey = (t: (typeof tracks)[number]) => t.participant.identity + ':' + t.source;
  const isExpanded = expandedTrack !== null && tracks.some((t) => trackKey(t) === expandedTrack);
  if (expandedTrack !== null && !isExpanded) setExpandedTrack(null);
  const presenterId = data?.meeting.state.boardPresenter?.id;
  const showBoard = !!data && (boardOpen || !!presenterId);
  const isBoardExpanded = showBoard && boardExpanded && !isExpanded;

  useLayoutEffect(() => {
    if (isExpanded) {
      exitFullscreen.current?.focus();
    } else {
      if (document.activeElement === document.body) fullscreenTrigger.current?.focus();
      fullscreenTrigger.current = null;
    }
  }, [isExpanded]);

  const focused =
    tracks.length > 1 && tracks.some((t) => trackKey(t) === pinnedTrack) ? pinnedTrack : null;
  const visibleTracks = focused
    ? [...tracks].sort((a, b) => Number(trackKey(b) === focused) - Number(trackKey(a) === focused))
    : tracks;
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const send = useCallback(
    async (action: Action) => {
      try {
        const result = await act(action);
        if (result.warning) toast(result.warning);
        return true;
      } catch (e) {
        toast((e as Error).message);
        return false;
      }
    },
    [act, toast],
  );
  const host = !!data && data.meeting.host === data.me.id;
  const raised = data?.members.find((m) => m.id === data.me.id)?.hand || false;
  const speakRequestLabel = raised ? 'Cancel request' : 'Request to speak';
  const toggle = useCallback((p: Panel) => setPanel((current) => (current === p ? null : p)), []);
  const mic = useCallback(async () => {
    if (microphoneChanging.current) return;
    microphoneChanging.current = true;
    setMicrophoneBusy(true);
    try {
      await local.localParticipant.setMicrophoneEnabled(!local.isMicrophoneEnabled);
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Could not change the microphone.');
    } finally {
      microphoneChanging.current = false;
      setMicrophoneBusy(false);
    }
  }, [local.localParticipant, local.isMicrophoneEnabled, toast]);
  const camera = useCallback(async () => {
    if (cameraChanging.current) return;
    cameraChanging.current = true;
    setCameraBusy(true);
    try {
      await local.localParticipant.setCameraEnabled(!local.isCameraEnabled);
      return true;
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Could not change the camera.');
      return false;
    } finally {
      cameraChanging.current = false;
      setCameraBusy(false);
    }
  }, [local.localParticipant, local.isCameraEnabled, toast]);
  const toggleScreenShare = useCallback(
    async (surface?: 'window' | 'browser') => {
      try {
        await local.localParticipant.setScreenShareEnabled(!local.isScreenShareEnabled, {
          audio: true,
          video: surface ? { displaySurface: surface } : true,
          selfBrowserSurface: 'exclude',
          surfaceSwitching: 'include',
        });
      } catch {
        toast('Screen sharing was cancelled or is not supported. Try a desktop browser.');
      }
    },
    [local.localParticipant, local.isScreenShareEnabled, toast],
  );
  const screen = useCallback(() => void toggleScreenShare(), [toggleScreenShare]);
  const hand = useCallback(async () => {
    if (handChanging.current || !data) return;
    handChanging.current = true;
    setHandBusy(true);
    handSounds.prepare();
    try {
      await send({ type: 'hand', raised: !raised });
    } finally {
      handChanging.current = false;
      setHandBusy(false);
    }
  }, [send, raised, data, handSounds.prepare]);
  const keys = useMemo((): Record<string, () => void> => {
    if (!active) return {};
    return {
      m: mic,
      v: camera,
      s: screen,
      h: hand,
      c: () => toggle('chat'),
      '?': () => setShortcuts(true),
      escape: () => {
        if (panel) setPanel(null);
        else if (isExpanded) setExpandedTrack(null);
        else if (isBoardExpanded) setBoardExpanded(false);
      },
    };
  }, [active, mic, camera, screen, hand, toggle, panel, isExpanded, isBoardExpanded]);
  useShortcuts(keys);
  useEffect(() => {
    if (data?.meeting.ended) {
      void room.disconnect();
      openRecap();
    }
  }, [data?.meeting.ended, room, openRecap]);
  useEffect(() => {
    if (error.includes('admit') || error.includes('access')) void room.disconnect();
  }, [error, room]);
  const soloEndsAt =
    !data?.meeting.ended && participants.length <= 1
      ? data?.meeting.state.lifecycle?.soloEndsAt
      : undefined;
  const serverNow = now + (data?.clockOffset ?? 0);
  useEffect(() => {
    if (!showBoard) setBoardExpanded(false);
  }, [showBoard]);
  useEffect(() => {
    if (presenterId) setPanel(null);
  }, [presenterId]);
  const waiting = data?.members.filter((m) => m.status === 'waiting').length || 0;
  const isRecording = recording.phase === 'recording';
  const microphoneLabel = local.isMicrophoneEnabled ? 'Mute microphone' : 'Unmute microphone';
  const cameraLabel = local.isCameraEnabled ? 'Turn camera off' : 'Turn camera on';
  const screenLabel = local.isScreenShareEnabled ? 'Stop sharing screen' : 'Share screen';
  const recordLabel = isRecording
    ? 'Stop and save recording'
    : recording.phase === 'saving'
      ? 'Saving recording'
      : 'Record meeting';
  const recordCaption = isRecording
    ? duration((now - recording.started) / 1000)
    : recording.phase === 'saving'
      ? 'Saving'
      : 'Record';
  const recordBusy = recording.phase === 'selecting' || recording.phase === 'saving';
  const recordIcon = isRecording ? (
    <Square aria-hidden="true" />
  ) : recording.phase === 'idle' ? (
    <Disc aria-hidden="true" />
  ) : (
    <LoaderCircle className="spin" aria-hidden="true" />
  );
  const toggleRecording = () => (isRecording ? void recording.stop() : setConfirmRecording(true));

  function selectTool(tool: MeetingTool | 'bookmarks', keyboard: boolean) {
    const opening =
      tool === 'board' ? isExpanded || !!presenterId || !showBoard || !!panel : panel !== tool;
    if (tool === 'board') {
      setExpandedTrack(null);
      setBoardOpen(opening);
      setBoardExpanded(false);
      setPanel(null);
    } else {
      toggle(tool);
    }
    if (keyboard && opening)
      requestAnimationFrame(() => {
        const target =
          tool === 'board' ? '.board-head button' : `[data-panel="${tool}"] .panel-heading button`;
        document.querySelector<HTMLButtonElement>(target)?.focus();
      });
  }
  function restoreReactionFocus() {
    const trigger = reactionTrigger.current;
    if (trigger && trigger.getClientRects().length) trigger.focus();
    else phoneReactionTrigger.current?.focus();
  }
  return (
    <main
      className="meeting-shell"
      id={active ? 'main' : undefined}
      data-fullscreen={isExpanded ? 'video' : isBoardExpanded ? 'board' : undefined}
    >
      <header className="room-header">
        <Brand />
        <div className="room-title">
          <Video size={17} aria-hidden="true" />
          <h1>{data?.meeting.title || 'Meeting'}</h1>
        </div>
        <div className="room-header-right">
          {!canPlayAudio && (
            <button
              type="button"
              className="button secondary room-audio"
              aria-label="Enable meeting audio"
              title="Enable meeting audio"
              onClick={() => {
                void startAudio().catch(() => toast('Could not enable meeting audio. Try again.'));
              }}
            >
              <VolumeX size={18} aria-hidden="true" />
            </button>
          )}
          <RecordingStatusButton
            recorders={recorders}
            open={recordingDetails}
            onClick={() => setRecordingDetails(true)}
          />
          <button
            className="button secondary room-people"
            aria-label={`Open People, ${participants.length} in call${waiting && host ? `, ${waiting} waiting` : ''}`}
            title="Participants"
            aria-pressed={panel === 'people'}
            onClick={() => toggle('people')}
          >
            <Users size={17} /> {participants.length}
            {host && waiting > 0 && <b className="toolbar-count">{waiting}</b>}
          </button>
          <button
            className="button secondary room-invite"
            aria-label="Invite people"
            onClick={async () => {
              const invite = meetingInviteUrl(id);
              try {
                await navigator.clipboard.writeText(invite);
                toast('Invite link copied.');
              } catch {
                toast(invite);
              }
            }}
          >
            <Copy size={14} />
            <span>Invite people</span>
          </button>
        </div>
      </header>
      {connection !== ConnectionState.Connected && (
        <div className="call-status" role="status">
          {connection === ConnectionState.Reconnecting
            ? 'Connection interrupted. Reconnecting automatically…'
            : 'Connecting to the call…'}
        </div>
      )}
      {error && (
        <div className="call-status" role="alert">
          Collaboration connection: {error}
        </div>
      )}
      <span className="sr-only" role="status">
        {recorders.length > 0 ? `Recording: ${recorders.map((p) => p.name).join(', ')}` : ''}
      </span>
      <div className="live-stage">
        {soloEndsAt && <MeetingEndNotice endsAt={soloEndsAt} now={serverNow} />}
        {isExpanded && (
          <FullscreenHeader
            selected={expandedTrack ?? ''}
            tiles={tracks.map((t) => ({
              id: trackKey(t),
              name: t.participant.name || 'Guest',
              avatar: participantAvatar(t.participant),
              source: t.source === Track.Source.ScreenShare ? 'Screen share' : 'Camera',
              local: t.participant.isLocal,
            }))}
            onSelect={setExpandedTrack}
            onExit={() => setExpandedTrack(null)}
            exitRef={exitFullscreen}
          />
        )}
        <div className="room-body">
          <div
            className="call-area"
            data-board-open={showBoard && !isExpanded}
            data-board-expanded={isBoardExpanded}
            data-board-solo={
              showBoard &&
              !isExpanded &&
              participants.length === 1 &&
              tracks.length === 1 &&
              tracks[0].participant.isLocal &&
              !local.isCameraEnabled
            }
          >
            <h2 className="sr-only">In this meeting</h2>
            <div className="stage-heading">
              <div className="stage-actions">
                {(hasRoomLinks || hasSharedSearch) && panel !== 'browser' && (
                  <button className="gallery-button" onClick={() => setPanel('browser')}>
                    <Globe size={14} /> {hasRoomLinks ? 'Room links' : 'Shared search'}
                  </button>
                )}
                {focused && !isExpanded && (
                  <button className="gallery-button" onClick={() => setPinnedTrack(null)}>
                    <LayoutGrid size={14} /> Back to gallery
                  </button>
                )}
              </div>
            </div>
            {showBoard && data && (
              <BoardPanel
                data={data}
                host={host}
                send={send}
                expanded={isBoardExpanded}
                onExpand={setBoardExpanded}
                onClose={() => {
                  setBoardExpanded(false);
                  setBoardOpen(false);
                }}
              />
            )}
            <div
              className="video-grid"
              role={isExpanded ? 'region' : undefined}
              aria-label={isExpanded ? 'Fullscreen video' : undefined}
              data-fullscreen={isExpanded || undefined}
              data-count={tracks.length}
              data-many={tracks.length > 4}
              data-layout={focused ? 'focus' : 'gallery'}
            >
              {showBoard && !isExpanded && (
                <div className="board-people">
                  <Users size={15} />
                  <span>People</span>
                  <b>{participants.length}</b>
                </div>
              )}
              {visibleTracks.map((t) => (
                <VideoTile
                  key={trackKey(t)}
                  track={t}
                  pinned={focused === trackKey(t)}
                  expanded={expandedTrack === trackKey(t)}
                  onExpand={(button) => {
                    fullscreenTrigger.current = button;
                    setExpandedTrack(trackKey(t));
                  }}
                  onPin={
                    tracks.length > 1
                      ? () => setPinnedTrack(focused === trackKey(t) ? null : trackKey(t))
                      : undefined
                  }
                  raised={data?.members.find((m) => m.id === t.participant.identity)?.hand || false}
                />
              ))}
            </div>
            {data && <Reactions events={data.events} now={serverNow} />}
            {panel !== 'transcript' && translation.live && (
              <div className="live-translation" role="status">
                <strong>{translation.live.speaker}</strong>
                <span lang={translation.live.language}>{translation.live.text}</span>
              </div>
            )}
          </div>
          {data &&
            (panel && !persistentPanels.includes(panel)
              ? [...persistentPanels, panel]
              : persistentPanels
            ).map((tool) => (
              <SidePanel
                key={tool}
                panel={tool}
                now={now}
                speech={speech}
                translation={translation}
                browser={{
                  presenting: local.isScreenShareEnabled,
                  present: (surface) => toggleScreenShare(surface),
                }}
                hidden={tool !== panel}
                onClose={() => setPanel(null)}
                onSelect={selectTool}
                data={data}
                host={host}
                send={send}
              />
            ))}
          <MeetingTools
            active={panel ?? (showBoard ? 'board' : null)}
            ready={!!data}
            transcribing={speech.status === 'on'}
            onSelect={selectTool}
          />
        </div>
        {reactions && (
          <ReactionPicker
            onSend={(emoji) => {
              void send({ type: 'reaction', emoji });
              setReactions(false);
              restoreReactionFocus();
            }}
            onClose={() => setReactions(false)}
            onRestoreFocus={restoreReactionFocus}
          />
        )}
        <MeetingConfetti events={data?.events} now={serverNow} />
        <footer className="room-toolbar" aria-label="Meeting controls">
          <div className="call-clock" data-connected={connection === ConnectionState.Connected}>
            <i aria-hidden="true" />
            <span>{connection === ConnectionState.Connected ? 'In call' : connection}</span>
            <time>
              {duration(
                (serverNow -
                  (data?.meeting.state.lifecycle?.startedAt ??
                    data?.meeting.created ??
                    serverNow)) /
                  1000,
              )}
            </time>
          </div>
          <div className="call-dock">
            <div className="dock-wing">
              <div className="toolbar-tool">
                <button
                  className={
                    'control media-control mic-control ' + (!local.isMicrophoneEnabled ? 'off' : '')
                  }
                  aria-label={microphoneLabel}
                  aria-pressed={local.isMicrophoneEnabled}
                  aria-busy={microphoneBusy}
                  disabled={microphoneBusy}
                  title="Microphone · M"
                  onClick={mic}
                >
                  <span
                    className="control-symbol"
                    key={String(local.isMicrophoneEnabled)}
                    aria-hidden="true"
                  >
                    {local.isMicrophoneEnabled ? <Mic /> : <MicOff />}
                  </span>
                </button>
                <span>Microphone</span>
              </div>
              <div className="toolbar-tool">
                <button
                  className={
                    'control media-control camera-control ' + (!local.isCameraEnabled ? 'off' : '')
                  }
                  aria-label={cameraLabel}
                  aria-pressed={local.isCameraEnabled}
                  aria-busy={cameraBusy}
                  title="Camera · V"
                  disabled={cameraBusy}
                  onClick={camera}
                >
                  <span
                    className="control-symbol"
                    key={String(local.isCameraEnabled)}
                    aria-hidden="true"
                  >
                    {local.isCameraEnabled ? <Video /> : <VideoOff />}
                  </span>
                </button>
                <span>Camera</span>
              </div>
              <button
                className="control dock-action"
                type="button"
                data-sharing={local.isScreenShareEnabled}
                aria-label={screenLabel}
                title={screenLabel + ' · S'}
                onClick={screen}
              >
                <ScreenShare aria-hidden="true" />
                <span className="dock-caption">
                  {local.isScreenShareEnabled ? 'Stop sharing' : 'Share screen'}
                </span>
              </button>
            </div>
            <button
              className="control danger leave-call"
              aria-label="Leave meeting"
              title="Leave meeting"
              onClick={() => setLeaving(true)}
            >
              <Phone aria-hidden="true" />
            </button>
            <div className="dock-wing">
              <button
                className="control dock-action reaction-dock-button"
                type="button"
                aria-label="Send a reaction"
                ref={reactionTrigger}
                title="Send a reaction"
                aria-expanded={reactions}
                onClick={() => setReactions((v) => !v)}
              >
                <ReactionGlyph />
                <span className="dock-caption">React</span>
              </button>
              <button
                className="control dock-action hand-control"
                type="button"
                aria-pressed={raised}
                aria-label={speakRequestLabel}
                title={speakRequestLabel}
                disabled={!data || handBusy}
                aria-busy={handBusy}
                onClick={hand}
              >
                <SpeakRequestIcon pending={raised} />
                <span>{speakRequestLabel}</span>
              </button>
              <button
                className="control dock-action"
                type="button"
                aria-label={recordLabel}
                title={recordLabel}
                aria-pressed={isRecording}
                disabled={!data || recordBusy}
                onClick={toggleRecording}
              >
                {recordIcon}
                <span>{recordCaption}</span>
              </button>
              <div className="toolbar-tool">
                <button
                  className="control dock-settings"
                  title="Device settings"
                  aria-label="Device settings"
                  aria-haspopup="dialog"
                  aria-expanded={settings !== null}
                  onClick={() => setSettings('devices')}
                >
                  <Settings2 aria-hidden="true" />
                </button>
                <span>Device settings</span>
              </div>
            </div>
          </div>
          <div className="phone-call-dock">
            <div className="phone-control-row" role="group" aria-label="Call controls">
              <PhoneControl
                className="phone-media-control"
                label="Mic"
                aria-label={microphoneLabel}
                aria-pressed={local.isMicrophoneEnabled}
                aria-busy={microphoneBusy}
                disabled={microphoneBusy}
                onClick={mic}
              >
                {local.isMicrophoneEnabled ? (
                  <Mic aria-hidden="true" />
                ) : (
                  <MicOff aria-hidden="true" />
                )}
              </PhoneControl>
              <PhoneControl
                className="phone-media-control"
                label="Camera"
                aria-label={cameraLabel}
                aria-pressed={local.isCameraEnabled}
                aria-busy={cameraBusy}
                disabled={cameraBusy}
                onClick={camera}
              >
                {local.isCameraEnabled ? (
                  <Video aria-hidden="true" />
                ) : (
                  <VideoOff aria-hidden="true" />
                )}
              </PhoneControl>
              <PhoneControl
                className="leave-call"
                label="Leave"
                aria-label="Leave meeting"
                aria-haspopup="dialog"
                onClick={() => setLeaving(true)}
              >
                <Phone aria-hidden="true" />
              </PhoneControl>
              <PhoneControl
                label="React"
                aria-label="Send a reaction"
                aria-expanded={reactions}
                ref={phoneReactionTrigger}
                onClick={() => setReactions((v) => !v)}
              >
                <ReactionGlyph />
              </PhoneControl>
              <MeetingToolButtons
                active={panel}
                ready={!!data}
                transcribing={speech.status === 'on'}
                include={phonePrimaryTools}
                onSelect={selectTool}
              />
            </div>
            <div className="phone-control-row" role="group" aria-label="Meeting tools">
              <MeetingToolButtons
                active={panel ?? (showBoard ? 'board' : null)}
                ready={!!data}
                transcribing={speech.status === 'on'}
                include={phoneQuickTools}
                onSelect={selectTool}
              />
              <PhoneControl
                className="hand-control"
                label={raised ? 'Cancel' : 'Speak'}
                aria-label={speakRequestLabel}
                aria-pressed={raised}
                aria-busy={handBusy}
                disabled={!data || handBusy}
                onClick={hand}
              >
                <SpeakRequestIcon pending={raised} />
              </PhoneControl>
              <PhoneControl
                label={recordCaption}
                data-recording={isRecording}
                aria-label={recordLabel}
                aria-pressed={isRecording}
                disabled={!data || recordBusy}
                onClick={toggleRecording}
              >
                {recordIcon}
              </PhoneControl>
              <PhoneControl
                label="More options"
                data-sharing={local.isScreenShareEnabled}
                aria-description={local.isScreenShareEnabled ? 'Screen sharing is on' : undefined}
                aria-haspopup="dialog"
                aria-expanded={phoneOptions}
                onClick={() => {
                  setReactions(false);
                  setPhoneOptions(true);
                }}
              >
                <Ellipsis aria-hidden="true" />
              </PhoneControl>
            </div>
          </div>
        </footer>
      </div>
      <Dialog
        open={phoneOptions}
        onClose={() => setPhoneOptions(false)}
        title="More options"
        className="mobile-meeting-menu"
      >
        <div
          className="phone-settings-shortcuts"
          role="group"
          aria-label="Screen sharing and device settings"
        >
          <PhoneControl
            label={local.isScreenShareEnabled ? 'Stop sharing' : 'Share screen'}
            data-sharing={local.isScreenShareEnabled}
            aria-label={screenLabel}
            aria-pressed={local.isScreenShareEnabled}
            onClick={() => {
              setPhoneOptions(false);
              screen();
            }}
          >
            <ScreenShare aria-hidden="true" />
          </PhoneControl>
          <PhoneControl
            label="Devices"
            aria-label="Device settings"
            onClick={() => {
              setPhoneOptions(false);
              setSettings('devices');
            }}
          >
            <Settings2 aria-hidden="true" />
          </PhoneControl>
          <PhoneControl
            label="Background"
            aria-label="Camera background"
            onClick={() => {
              setPhoneOptions(false);
              setSettings('background');
            }}
          >
            <ImageIcon aria-hidden="true" />
          </PhoneControl>
        </div>
        <div className="phone-settings-tools" role="group" aria-label="More meeting tools">
          <MeetingToolButtons
            active={panel ?? (showBoard ? 'board' : null)}
            ready={!!data}
            transcribing={speech.status === 'on'}
            include={phoneMoreTools}
            onSelect={(tool, keyboard) => {
              setPhoneOptions(false);
              selectTool(tool, keyboard);
            }}
          />
        </div>
      </Dialog>
      <RecordingDetailsDialog
        recorders={recorders}
        open={recordingDetails}
        onClose={() => setRecordingDetails(false)}
      />
      <RecordingConfirmDialog
        open={confirmRecording}
        onClose={() => setConfirmRecording(false)}
        meetingTitle={data?.meeting.title || 'Meeting'}
        onConfirm={(options) => {
          setConfirmRecording(false);
          void recording.start(data?.meeting.title || 'Meeting', options);
        }}
      />
      <Shortcuts open={shortcuts} onClose={() => setShortcuts(false)} />
      <Dialog
        open={settings !== null}
        onClose={() => setSettings(null)}
        title={settings === 'background' ? 'Camera background' : 'Device settings'}
        className="call-settings-dialog"
        headingIcon={
          <span className="call-settings-icon">
            <Settings2 size={20} aria-hidden="true" />
          </span>
        }
      >
        {settings === 'devices' && (
          <div className="meeting-inputs">
            <MeetingDeviceSelect
              kind="audioinput"
              key={String(local.isMicrophoneEnabled) + '-mic'}
            />
            <MeetingDeviceSelect
              kind="videoinput"
              key={String(local.isCameraEnabled) + '-camera'}
            />
          </div>
        )}
        <CameraBackground
          track={local.localParticipant.getTrackPublication(Track.Source.Camera)?.videoTrack}
          cameraOn={local.isCameraEnabled}
          showPreview={settings !== null}
          standalone={settings === 'background'}
          cameraBusy={cameraBusy}
          onEnable={camera}
        />
        {settings === 'devices' &&
          [
            { label: 'Participant sounds', sounds: participantSounds },
            { label: 'Speaking request chime', sounds: handSounds },
          ].map(({ label, sounds }) => (
            <button
              key={label}
              type="button"
              className="chime-setting"
              role="switch"
              aria-checked={sounds.enabled}
              onClick={sounds.toggle}
            >
              <BellRing size={16} aria-hidden="true" />
              {label}
              <span className="chime-switch" aria-hidden="true" />
            </button>
          ))}
      </Dialog>
      <LeaveMeetingDialog
        open={leaving}
        onClose={() => setLeaving(false)}
        meetingTitle={data?.meeting.title || 'Meeting'}
        participants={participants.length}
        host={host}
        finishMedia={async () => {
          const [saved] = await Promise.all([speech.finishForLeave(), recording.stop()]);
          return saved;
        }}
        downloadUnsaved={speech.downloadUnsaved}
        onLeave={async () => {
          void room.disconnect();
          openRecap();
        }}
        onEnd={async () => {
          if (await send({ type: 'end' })) {
            void room.disconnect();
            openRecap();
            return true;
          }
          return false;
        }}
      />
    </main>
  );
}
