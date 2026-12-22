import { create } from 'zustand';
import {
  JoinMeetingResult,
  Meeting,
  MeetingOccurrence,
  MeetingSession,
  PublicMeetingInfo,
} from '@/api/types';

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
  lastEndedSummary: MeetingStatsSummary | null;

  setPublicInfo: (info: PublicMeetingInfo | null) => void;
  setActiveJoinResult: (result: JoinMeetingResult, options?: { isGuest?: boolean; guestDisplayName?: string }) => void;
  setPrejoinMediaState: (patch: {
    audioMuted?: boolean;
    videoMuted?: boolean;
    frontCamera?: boolean;
  }) => void;
  setLastEndedSummary: (summary: MeetingStatsSummary | null) => void;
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
  lastEndedSummary: null,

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
    }),

  setPrejoinMediaState: patch =>
    set(state => ({
      prejoinAudioMuted: patch.audioMuted ?? state.prejoinAudioMuted,
      prejoinVideoMuted: patch.videoMuted ?? state.prejoinVideoMuted,
      prejoinFrontCamera: patch.frontCamera ?? state.prejoinFrontCamera,
    })),

  setLastEndedSummary: lastEndedSummary => set({ lastEndedSummary }),

  clearActiveMeeting: () =>
    set({
      activeMeeting: null,
      activeOccurrence: null,
      activeSession: null,
      jitsiToken: null,
      role: null,
      isGuest: false,
      guestDisplayName: '',
    }),
}));
