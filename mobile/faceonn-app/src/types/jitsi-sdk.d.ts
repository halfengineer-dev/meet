declare module '@jitsi/react-native-sdk' {
  import type { ForwardRefExoticComponent, RefAttributes } from 'react';
  import type { ViewStyle } from 'react-native';

  export interface JitsiEventListeners {
    onAudioMutedChanged?: (muted: boolean) => void;
    onVideoMutedChanged?: (muted: boolean) => void;
    onConferenceBlurred?: () => void;
    onConferenceFocused?: () => void;
    onConferenceJoined?: () => void;
    onConferenceLeft?: () => void;
    onConferenceWillJoin?: () => void;
    onEnterPictureInPicture?: () => void;
    onEndpointMessageReceived?: (payload: { data: unknown; participant: unknown }) => void;
    onParticipantJoined?: (participant: unknown) => void;
    onParticipantLeft?: (payload: { id?: string }) => void;
    onReadyToClose?: () => void;
    onScreenShareToggled?: (payload: { sharing: boolean }) => void;
    onScreenShareStateChanged?: (payload: {
      state: 'idle' | 'permission_requested' | 'starting' | 'active' | 'stopping' | 'failed';
      error?: string | null;
    }) => void;
    onPipStateChanged?: (payload: {
      state: 'unsupported' | 'disabled' | 'available' | 'entering' | 'active' | 'exiting';
      error?: string | null;
    }) => void;
    onToolboxVisibilityChanged?: (payload: { visible: boolean }) => void;
  }

  export interface JitsiUserInfo {
    avatarURL?: string;
    displayName?: string;
    email?: string;
  }

  export interface JitsiAppProps {
    config?: Record<string, unknown>;
    eventListeners?: JitsiEventListeners;
    flags?: Record<string, boolean | string | number>;
    room: string;
    serverURL?: string;
    style?: ViewStyle;
    token?: string;
    userInfo?: JitsiUserInfo;
  }

  export interface JitsiRefProps {
    close: () => void;
    setLowBandwidthMode?: (value: boolean) => void;
    setAudioMuted?: (muted: boolean) => void;
    setVideoMuted?: (muted: boolean) => void;
    getRoomsInfo?: () => unknown;
  }

  export const JitsiMeeting: ForwardRefExoticComponent<
    JitsiAppProps & RefAttributes<JitsiRefProps>
  >;
}
