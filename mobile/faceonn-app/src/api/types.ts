export type UserRole = 'user' | 'admin';

export interface User {
  id: string;
  name: string | null;
  email: string;
  avatarUrl: string | null;
  emailVerified: boolean;
  role: UserRole;
  adminRole?: string | null;
  organizationId?: string | null;
  organizationName?: string | null;
  country?: string | null;
  status: string;
  pmi?: string | null;
  createdAt: string;
  lastLoginAt: string | null;
  lastActiveAt?: string | null;
  isAdmin?: boolean;
  adminScope?: 'platform' | 'organization' | null;
  platformRole?: string | null;
  orgRole?: string | null;
  scopedOrganizationId?: string | null;
  permissions?: string[];
}

export interface AuthSessionResponse {
  user: User;
  accessToken: string;
  refreshToken?: string;
}

export interface ActiveSession {
  id: string;
  createdAt: string;
  lastUsedAt: string;
  userAgent: string | null;
  ipAddress: string | null;
  expiresAt: string;
}

export interface MeetingSettings {
  passcodeEnabled: boolean;
  waitingRoomEnabled: boolean;
  joinBeforeHost: boolean;
  joinBeforeHostMinutes?: number;
  hostVideoEnabled: boolean;
  participantVideoEnabled: boolean;
  muteOnEntry: boolean;
  allowParticipantsUnmute?: boolean;
  allowScreenSharing: boolean;
  allowChat: boolean;
  allowReactions?: boolean;
  allowRecording?: boolean;
  requireAuthentication: boolean;
  registrationRequired?: boolean;
  audioType?: string;
  autoRecording?: string;
}

export type MeetingType = 'instant' | 'scheduled' | 'recurring' | 'pmi';
export type MeetingStatus = 'active' | 'ended' | 'scheduled' | 'cancelled';
export type RecurrenceType = 'none' | 'daily' | 'weekdays' | 'weekly' | 'monthly' | 'custom';

export interface Meeting {
  id: string;
  roomId: string;
  title: string;
  ownerId: string;
  status: string;
  seriesStatus: string;
  scheduledAt: string | null;
  durationMinutes: number;
  timezone: string;
  description: string | null;
  isScheduled: boolean;
  meetingType: MeetingType;
  recurrenceSeriesId: string | null;
  recurrenceType: RecurrenceType;
  recurrenceRule: string | null;
  recurrenceEndAt: string | null;
  recurrenceCount: number | null;
  joinBeforeHostMinutes: number;
  audioType: string;
  autoRecording: string;
  registrationRequired: boolean;
  alternativeHostIds: string[];
  endedAt: string | null;
  startedAt?: string | null;
  expiresAt: string | null;
  settings: MeetingSettings;
  hasPasscode: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface MeetingOccurrence {
  id: string;
  meetingId: string;
  occurrenceNumber: number;
  scheduledAt: string;
  scheduledEndAt: string;
  actualStartedAt: string | null;
  actualEndedAt: string | null;
  status: 'scheduled' | 'waiting_for_host' | 'active' | 'ended' | 'cancelled' | 'missed';
  sessionId: string | null;
  startedByUserId: string | null;
  endedByUserId: string | null;
}

export interface MeetingSession {
  id: string;
  meetingId: string;
  occurrenceId: string;
  jitsiRoomName: string;
  status: 'active' | 'ended';
  startedAt: string;
  endedAt: string | null;
}

export interface AlternativeHost {
  id: string;
  userId: string;
  name: string | null;
  email: string;
}

export interface MeetingInvitation {
  id: string;
  meeting_id?: string;
  meetingId?: string;
  email: string;
  invited_user_id?: string | null;
  status: 'pending' | 'accepted' | 'declined' | 'cancelled';
  invited_at?: string;
  responded_at?: string | null;
}

export interface ReceivedInvitation {
  id: string;
  meetingId: string;
  roomId: string;
  meetingTitle: string;
  meetingDescription: string | null;
  scheduledAt: string | null;
  durationMinutes: number;
  timezone: string;
  hostName: string | null;
  hostEmail: string | null;
  status: 'pending' | 'accepted' | 'declined' | 'cancelled';
  invitedAt: string;
  respondedAt: string | null;
}

export type PublicMeetingStatus =
  | 'not_found'
  | 'cancelled'
  | 'expired'
  | 'ended'
  | 'waiting_for_host'
  | 'active';

export interface PublicMeetingInfo {
  status: PublicMeetingStatus;
  resolutionStatus?: PublicMeetingStatus;
  rawStatus?: MeetingStatus;
  exists?: boolean;
  roomId: string;
  id?: string;
  meetingId?: string;
  title?: string;
  description?: string | null;
  meetingType?: MeetingType;
  scheduledAt?: string | null;
  durationMinutes?: number;
  timezone?: string;
  hostName?: string;
  isOwner?: boolean;
  isAlternativeHost?: boolean;
  isHost?: boolean;
  requiresPasscode?: boolean;
  passcodeEnabled?: boolean;
  requiresAuthentication?: boolean;
  requireAuthentication?: boolean;
  waitingRoomEnabled?: boolean;
  joinBeforeHost?: boolean;
  joinBeforeHostMinutes?: number;
  canJoinBeforeHostNow?: boolean;
  isHostJoined?: boolean;
  isHostInRoom?: boolean;
  allowGuestJoin?: boolean;
  allowChat?: boolean;
  allowScreenSharing?: boolean;
  allowRecording?: boolean;
  muteOnEntry?: boolean;
  countdownSeconds?: number | null;
  recurrenceSummary?: string | null;
  activeOccurrence?: MeetingOccurrence | null;
  nextOccurrence?: MeetingOccurrence | null;
  lastEndedOccurrence?: MeetingOccurrence | null;
  activeSession?: {
    id: string;
    startedAt: string;
    hostJoinedAt?: string | null;
    hostInRoom?: boolean;
  } | null;
}

export interface JoinMeetingResult {
  meeting: Meeting;
  occurrence: MeetingOccurrence;
  session: MeetingSession;
  token: string;
  role: 'owner' | 'moderator' | 'participant';
  displayName?: string;
}

export interface ScheduleMeetingPayload {
  title: string;
  description?: string;
  scheduledAt: string;
  durationMinutes: number;
  timezone: string;
  usePersonalMeetingId?: boolean;
  passcode?: string;
  waitingRoomEnabled?: boolean;
  joinBeforeHost?: boolean;
  joinBeforeHostMinutes?: number;
  hostVideoEnabled?: boolean;
  participantVideoEnabled?: boolean;
  muteOnEntry?: boolean;
  allowParticipantsUnmute?: boolean;
  allowScreenSharing?: boolean;
  allowChat?: boolean;
  allowReactions?: boolean;
  allowRecording?: boolean;
  requireAuthentication?: boolean;
  registrationRequired?: boolean;
  audioType?: 'computer' | 'phone' | 'both';
  autoRecording?: 'none' | 'local' | 'cloud';
  recurrenceType?: RecurrenceType;
  recurrenceInterval?: number;
  recurrenceDaysOfWeek?: string[];
  recurrenceMonthlyDay?: number;
  recurrenceMonthlyWeek?: number;
  recurrenceMonthlyWeekday?: string;
  recurrenceEndType?: 'never' | 'date' | 'count';
  recurrenceEndDate?: string;
  recurrenceCount?: number;
  alternativeHostIds?: string[];
  invitees?: string[];
}

export interface ScheduleMeetingResponse {
  meeting: Meeting;
  occurrences: MeetingOccurrence[];
  invitees: MeetingInvitation[];
  alternativeHosts: AlternativeHost[];
  token: string;
  roomUrl: string;
  googleCalendarUrl: string;
  outlookCalendarUrl: string;
  icsUrl: string;
  invitationText: string;
  recurrenceSummary: string | null;
}

export interface MeetingDetailsResponse {
  meeting: Meeting;
  occurrences: MeetingOccurrence[];
  nextOccurrence: MeetingOccurrence | null;
  alternativeHosts: AlternativeHost[];
  invitees: MeetingInvitation[];
  isOwner: boolean;
  isHost: boolean;
  googleCalendarUrl: string;
  outlookCalendarUrl: string;
  icsUrl: string;
  invitationText: string;
  recurrenceSummary: string | null;
}

export interface UserSearchResult {
  id: string;
  name: string | null;
  email: string;
  avatarUrl: string | null;
}

export interface UserNotification {
  id: string;
  title: string;
  message: string;
  type: 'info' | 'meeting_reminder' | 'invitation' | 'announcement' | 'security';
  isRead: boolean;
  meetingId?: string | null;
  roomId?: string | null;
  createdAt: string;
}

export interface SupportTicket {
  id: string;
  ticketNumber: string;
  subject: string;
  description: string;
  category: string;
  priority: 'low' | 'medium' | 'high' | 'urgent';
  status: string;
  createdAt: string;
  updatedAt: string;
}
