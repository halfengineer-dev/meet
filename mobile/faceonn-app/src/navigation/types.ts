import { NavigatorScreenParams } from '@react-navigation/native';

export type MainTabParamList = {
  HomeTab: undefined;
  MeetingsTab: undefined;
  CalendarTab: undefined;
  ContactsTab: undefined;
  ProfileTab: undefined;
};

export type RootStackParamList = {
  Splash: undefined;
  Welcome: undefined;
  Onboarding: undefined;
  PermissionsIntro: { nextRoute?: 'Welcome' | 'Login' | 'MainTabs' } | undefined;

  Login: { prefillEmail?: string } | undefined;
  Register: undefined;
  ForgotPassword: { email?: string } | undefined;
  ResetPassword: { token?: string } | undefined;
  AccountVerification: undefined;

  MainTabs: NavigatorScreenParams<MainTabParamList> | undefined;
  Profile: undefined;

  Notifications: undefined;
  MeetingSearch: undefined;
  StartInstantMeeting: { initialTitle?: string } | undefined;
  JoinMeeting: { roomId?: string; passcode?: string } | undefined;
  ScheduleMeeting: { initialDate?: string } | undefined;
  EditMeeting: { meetingId: string };
  MeetingCreated: { meetingId: string; invitationText: string; roomUrl: string };
  MeetingDetails: { meetingId: string };
  OccurrenceDetails: { meetingId: string; occurrenceId: string };
  InviteParticipants: { meetingId: string };
  Invitations: undefined;

  EditProfile: undefined;
  AppSettings: undefined;
  AudioSettings: undefined;
  VideoSettings: undefined;
  NotificationSettings: undefined;
  PrivacySecurity: undefined;
  HelpSupport: undefined;
  AboutFaceonn: undefined;

  WaitingRoom: { roomId: string; occurrenceId?: string; passcode?: string };
  Prejoin: { roomId: string; occurrenceId?: string };
  DevicePermissionError: { missingPermissions: Array<'camera' | 'microphone'>; returnTo?: string };
  ActiveConference: { roomId: string; jitsiRoomName: string };
  MeetingEnded: {
    roomId: string;
    title: string;
    durationSeconds: number;
    peakParticipants: number;
    endedReason: 'left' | 'ended_by_host' | 'kicked' | 'error' | 'expired';
    canRejoin: boolean;
  };
  ConnectionError: {
    title: string;
    message: string;
    code?: string;
    roomId?: string;
    canRetry?: boolean;
  };
};
