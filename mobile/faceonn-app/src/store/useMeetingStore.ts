import { create } from 'zustand';
import {
  JoinMeetingResult,
  Meeting,
  MeetingOccurrence,
  MeetingSession,
  PublicMeetingInfo,
} from '@/api/types';

export type MeetingLifecycleState =
  | 'idle'
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'disconnected'
  | 'ended';

export type ScreenShareLifecycleState =
  | 'idle'
  | 'permission_requested'
  | 'starting'
  | 'active'
  | 'stopping'
  | 'failed';

export type PipLifecycleState =
  | 'unsupported'
  | 'disabled'
  | 'available'
  | 'entering'
  | 'active'
  | 'exiting';

export type AppLifecycleState = 'foreground' | 'background' | 'inactive';

export interface MeetingStatsSummary {
  roomId: string;
  title: string;
  durationSeconds: number;
  peakParticipants: number;
  endedReason: 'left' | 'ended_by_host' | 'kicked' | 'error' | 'expired';
  canRejoin: boolean;
}

interface MeetingState {
  publicInfo: PublicMeetingInfo | null;
  activeMeeting: Meeting | null;
  activeOccurrence: MeetingOccurrence | null;
  activeSession: MeetingSession | null;
  jitsiToken: string | null;
  role: 'owner' | 'moderator' | 'participant' | null;
  isGuest: boolean;
  guestDisplayName: string;
  prejoinAudioMuted: boolean;
  prejoinVideoMuted: boolean;
  prejoinFrontCamera: boolean;
  meetingLifecycle: MeetingLifecycleState;
  screenShareLifecycle: ScreenShareLifecycleState;
  screenShareError: string | null;
  pipLifecycle: PipLifecycleState;
  pipError: string | null;
  appLifecycle: AppLifecycleState;
  lastEndedSummary: MeetingStatsSummary | null;
  pendingDeepLink: { roomId: string; passcode?: string } | null;

  setPublicInfo: (info: PublicMeetingInfo | null) => void;
  setActiveJoinResult: (result: JoinMeetingResult, options?: { isGuest?: boolean; guestDisplayName?: string }) => void;
  setPrejoinMediaState: (patch: {
    audioMuted?: boolean;
    videoMuted?: boolean;
    frontCamera?: boolean;
  }) => void;
  setMeetingLifecycle: (state: MeetingLifecycleState) => void;
  setScreenShareState: (state: ScreenShareLifecycleState, error?: string | null) => void;
  setPipState: (state: PipLifecycleState, error?: string | null) => void;
  setAppLifecycle: (state: AppLifecycleState) => void;
  setLastEndedSummary: (summary: MeetingStatsSummary | null) => void;
  setPendingDeepLink: (link: { roomId: string; passcode?: string } | null) => void;
  clearActiveMeeting: () => void;
}

export const useMeetingStore = create<MeetingState>(set => ({
  publicInfo: null,
  activeMeeting: null,
  activeOccurrence: null,
  activeSession: null,
  jitsiToken: null,
  role: null,
  isGuest: false,
  guestDisplayName: '',
  prejoinAudioMuted: false,
  prejoinVideoMuted: false,
  prejoinFrontCamera: true,
  meetingLifecycle: 'idle',
  screenShareLifecycle: 'idle',
  screenShareError: null,
  pipLifecycle: 'available',
  pipError: null,
  appLifecycle: 'foreground',
  lastEndedSummary: null,
  pendingDeepLink: null,

  setPublicInfo: publicInfo => set({ publicInfo }),

  setActiveJoinResult: (result, options) =>
    set({
      activeMeeting: result.meeting,
      activeOccurrence: result.occurrence,
      activeSession: result.session,
      jitsiToken: result.token,
      role: result.role,
      isGuest: Boolean(options?.isGuest),
      guestDisplayName: options?.guestDisplayName || result.displayName || '',
      meetingLifecycle: 'connecting',
      screenShareLifecycle: 'idle',
      screenShareError: null,
    }),

  setPrejoinMediaState: patch =>
    set(state => ({
      prejoinAudioMuted: patch.audioMuted ?? state.prejoinAudioMuted,
      prejoinVideoMuted: patch.videoMuted ?? state.prejoinVideoMuted,
      prejoinFrontCamera: patch.frontCamera ?? state.prejoinFrontCamera,
    })),

  setMeetingLifecycle: meetingLifecycle => set({ meetingLifecycle }),

  setScreenShareState: (screenShareLifecycle, error = null) =>
    set({ screenShareLifecycle, screenShareError: error }),

  setPipState: (pipLifecycle, error = null) =>
    set({ pipLifecycle, pipError: error }),

  setAppLifecycle: appLifecycle => set({ appLifecycle }),

  setLastEndedSummary: lastEndedSummary => set({ lastEndedSummary }),

  setPendingDeepLink: pendingDeepLink => set({ pendingDeepLink }),

  clearActiveMeeting: () =>
    set({
      activeMeeting: null,
      activeOccurrence: null,
      activeSession: null,
      jitsiToken: null,
      role: null,
      isGuest: false,
      guestDisplayName: '',
      meetingLifecycle: 'idle',
      screenShareLifecycle: 'idle',
      screenShareError: null,
      pipLifecycle: 'available',
      pipError: null,
    }),
}));
