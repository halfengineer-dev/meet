/* eslint-disable react/jsx-no-bind, react-native/no-inline-styles */
import {
    AlertCircle,
    ArrowLeft,
    Calendar,
    Check,
    Copy,
    Download,
    ExternalLink,
    Lock,
    Mail,
    MessageSquare,
    Mic,
    MicOff,
    Monitor,
    Pencil,
    Plus,
    Repeat,
    Shield,
    ShieldCheck,
    Trash2,
    Unlock,
    Users,
    Video,
    X
} from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { useSelector } from 'react-redux';

import { IReduxState } from '../../app/types';
import { authApiClient } from '../api';
import { getAccessToken } from '../functions';
import { IMeetingDetailsResponse } from '../types';
import {
    downloadIcsFile,
    formatMeetingInvitationText,
    getRelativeMeetingTime
} from '../utils/calendar';

interface IMeetingDetailsViewProps {
    meetingId: string;
    onBack: () => void;
    onCancelled: () => void;
    onEdit: (meetingId: string) => void;
}

export default function MeetingDetailsView({
    meetingId,
    onBack,
    onEdit,
    onCancelled
}: IMeetingDetailsViewProps) {
    const accessToken = useSelector((state: IReduxState) => getAccessToken(state));

    const [ details, setDetails ] = useState<IMeetingDetailsResponse | null>(null);
    const [ loading, setLoading ] = useState(true);
    const [ error, setError ] = useState<string | null>(null);

    const [ copiedLink, setCopiedLink ] = useState(false);
    const [ copiedInvite, setCopiedInvite ] = useState(false);
    const [ showAllOccurrences, setShowAllOccurrences ] = useState(false);

    // Cancel modal state
    const [ showCancelModal, setShowCancelModal ] = useState(false);
    const [ cancelScope, setCancelScope ] = useState<'occurrence' | 'series'>('occurrence');
    const [ cancelling, setCancelling ] = useState(false);

    // New Invitee State
    const [ newEmail, setNewEmail ] = useState('');
    const [ addingInvitee, setAddingInvitee ] = useState(false);

    const loadDetails = () => {
        if (!accessToken) {
            return;
        }
        setLoading(true);
        setError(null);

        authApiClient
            .getMeetingDetails(meetingId, accessToken)
            .then(data => setDetails(data))
            .catch(err => setError(err.message || 'Failed to load meeting details'))
            .finally(() => setLoading(false));
    };

    useEffect(() => {
        loadDetails();
    }, [ meetingId, accessToken ]);

    const handleCopyLink = () => {
        if (!details) {
            return;
        }
        const link = `${window.location.origin}/${details.meeting.roomId}`;

        navigator.clipboard.writeText(link);
        setCopiedLink(true);
        setTimeout(() => setCopiedLink(false), 2000);
    };

    const handleCopyInvite = () => {
        if (!details) {
            return;
        }
        const text = formatMeetingInvitationText(details.meeting, null, window.location.origin);

        navigator.clipboard.writeText(text);
        setCopiedInvite(true);
        setTimeout(() => setCopiedInvite(false), 2000);
    };

    const handleDownloadIcs = () => {
        if (!details) {
            return;
        }
        downloadIcsFile(details.meeting, null, window.location.origin);
    };

    const handleStartMeeting = async (occurrenceId?: string) => {
        if (!details || !accessToken) {
            return;
        }
        try {
            if (details.isOwner || details.isHost) {
                await authApiClient.startMeeting(details.meeting.id, accessToken, occurrenceId);
            }
        } catch (err: any) {
            alert(err.message || 'Failed to start meeting');

            return;
        }
        window.location.href = `/${details.meeting.roomId}`;
    };

    const handleEndActiveOccurrence = async () => {
        if (!details || !accessToken) {
            return;
        }
        try {
            await authApiClient.endOccurrence(details.meeting.id, accessToken);
            loadDetails();
        } catch (err: any) {
            alert(err.message || 'Failed to end active occurrence');
        }
    };

    const handleCancelSingleOccurrence = async (occurrenceId: string) => {
        if (!details || !accessToken) {
            return;
        }
        try {
            await authApiClient.cancelOccurrence(details.meeting.id, occurrenceId, accessToken);
            loadDetails();
        } catch (err: any) {
            alert(err.message || 'Failed to cancel occurrence');
        }
    };

    const handleConfirmCancel = async () => {
        if (!accessToken) {
            return;
        }
        setCancelling(true);
        try {
            await authApiClient.cancelMeeting(meetingId, accessToken, cancelScope);
            setShowCancelModal(false);
            onCancelled();
        } catch (err: any) {
            alert(err.message || 'Failed to cancel meeting');
        } finally {
            setCancelling(false);
        }
    };

    const handleAddInvitee = async () => {
        const email = newEmail.trim().toLowerCase();

        if (!email || !accessToken) {
            return;
        }

        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            alert('Please enter a valid email address');

            return;
        }

        setAddingInvitee(true);
        try {
            const res = await authApiClient.addInvitations(meetingId, [ email ], accessToken);

            if (details && res.invitees) {
                setDetails({
                    ...details,
                    invitees: [ ...details.invitees, ...res.invitees ]
                });
            }
            setNewEmail('');
        } catch (err: any) {
            alert(err.message || 'Failed to add invitation');
        } finally {
            setAddingInvitee(false);
        }
    };

    const handleRemoveInvitee = async (invitationId: string) => {
        if (!accessToken || !details) {
            return;
        }
        try {
            await authApiClient.removeInvitation(meetingId, invitationId, accessToken);
            setDetails({
                ...details,
                invitees: details.invitees.filter(i => i.id !== invitationId)
            });
        } catch (err: any) {
            alert(err.message || 'Failed to remove invitation');
        }
    };

    if (loading) {
        return (
            <div
                className = 'faceonn-schedule-container'
                style = {{ textAlign: 'center', padding: '60px 0' }}>
                <div className = 'dash-loading-spinner' />
                <p
                    className = 'dash-muted-text'
                    style = {{ marginTop: '16px' }}>Loading meeting details...</p>
            </div>
        );
    }

    if (error || !details) {
        return (
            <div className = 'faceonn-schedule-container'>
                <button
                    className = 'schedule-btn-back'
                    onClick = { onBack }
                    type = 'button'>
                    <ArrowLeft size = { 15 } />
                    <span>Back to Meetings</span>
                </button>
                <div
                    className = 'schedule-error-banner'
                    style = {{ marginTop: '20px' }}>
                    <AlertCircle size = { 17 } />
                    <span>{error || 'Meeting not found'}</span>
                </div>
            </div>
        );
    }

    const {
        meeting,
        invitees,
        isOwner,
        isHost,
        occurrences = [],
        nextOccurrence,
        alternativeHosts = [],
        recurrenceSummary
    } = details;
    const canHost = Boolean(isOwner || isHost);
    const roomUrl = `${window.location.origin}/${meeting.roomId}`;
    const relativeTime = getRelativeMeetingTime(nextOccurrence?.scheduledAt || meeting.scheduledAt, meeting.timezone);
    const visibleOccurrences = showAllOccurrences ? occurrences : occurrences.slice(0, 6);

    return (
        <div className = 'faceonn-schedule-container'>
            {/* Header Toolbar */}
            <div className = 'faceonn-details-header'>
                <button
                    className = 'schedule-btn-back'
                    onClick = { onBack }
                    type = 'button'>
                    <ArrowLeft size = { 15 } />
                    <span>Back to Meetings</span>
                </button>

                <div className = 'details-header-main'>
                    <div>
                        <div className = 'details-title-row'>
                            <h2>{meeting.title}</h2>
                            <span className = { `status-pill ${meeting.status}` }>
                                {meeting.status.toUpperCase()}
                            </span>
                            <span className = { `time-pill ${relativeTime.badgeClass}` }>
                                {relativeTime.label}
                            </span>
                        </div>
                        <p className = 'details-subtitle'>
                            Created {new Date(meeting.createdAt).toLocaleDateString()} · Room:{' '}
                            <span className = 'mono'>{meeting.roomId}</span>
                        </p>
                    </div>

                    <div className = 'details-header-actions'>
                        {meeting.status !== 'cancelled' && meeting.status !== 'ended' && (
                            <button
                                className = 'schedule-btn-action blue'
                                onClick = { () => handleStartMeeting(nextOccurrence?.id) }
                                type = 'button'>
                                <Video size = { 15 } />
                                <span>
                                    {canHost
                                        ? (meeting.status === 'active' ? 'Rejoin meeting' : 'Start meeting')
                                        : 'Join meeting'}
                                </span>
                            </button>
                        )}

                        {canHost && meeting.status === 'active' && (
                            <button
                                className = 'schedule-btn-danger'
                                onClick = { handleEndActiveOccurrence }
                                type = 'button'>
                                End session
                            </button>
                        )}

                        <button
                            className = 'schedule-btn-secondary'
                            onClick = { handleCopyLink }
                            type = 'button'>
                            {copiedLink ? <Check size = { 14 } /> : <Copy size = { 14 } />}
                            <span>{copiedLink ? 'Copied' : 'Copy link'}</span>
                        </button>

                        <button
                            className = 'schedule-btn-secondary'
                            onClick = { handleCopyInvite }
                            type = 'button'>
                            {copiedInvite ? <Check size = { 14 } /> : <Copy size = { 14 } />}
                            <span>{copiedInvite ? 'Copied' : 'Copy invite'}</span>
                        </button>

                        {isOwner && meeting.status !== 'cancelled' && meeting.status !== 'ended' && (
                            <>
                                <button
                                    className = 'schedule-btn-secondary'
                                    onClick = { () => onEdit(meeting.id) }
                                    type = 'button'>
                                    <Pencil size = { 14 } />
                                    <span>Edit</span>
                                </button>
                                <button
                                    className = 'schedule-btn-danger'
                                    onClick = { () => setShowCancelModal(true) }
                                    type = 'button'>
                                    <Trash2 size = { 14 } />
                                    <span>Cancel</span>
                                </button>
                            </>
                        )}
                    </div>
                </div>
            </div>

            {/* Main Content Grid */}
            <div className = 'details-content-grid'>
                {/* Left: Overview, Occurrences, Security, Attendees */}
                <div className = 'details-main-pane'>
                    {/* Overview Card */}
                    <div className = 'schedule-card-section'>
                        <div className = 'section-title-wrap'>
                            <div className = 'section-icon-box'>
                                <Calendar size = { 16 } />
                            </div>
                            <div className = 'section-title-text'>
                                <h3>Meeting details</h3>
                                <span>Schedule, room identifier, and recurrence summary</span>
                            </div>
                        </div>

                        <div className = 'details-row-grid'>
                            <div className = 'detail-item'>
                                <label>Date &amp; time</label>
                                <span>
                                    {meeting.scheduledAt
                                        ? new Date(meeting.scheduledAt).toLocaleString('en-US', {
                                            weekday: 'short',
                                            year: 'numeric',
                                            month: 'short',
                                            day: 'numeric',
                                            hour: 'numeric',
                                            minute: '2-digit',
                                            timeZoneName: 'short'
                                        })
                                        : 'Instant Meeting'}
                                </span>
                            </div>

                            <div className = 'detail-item'>
                                <label>Duration</label>
                                <span>{meeting.durationMinutes} minutes</span>
                            </div>

                            <div className = 'detail-item'>
                                <label>Timezone</label>
                                <span>{meeting.timezone || 'UTC'}</span>
                            </div>

                            <div className = 'detail-item'>
                                <label>Meeting ID</label>
                                <span className = 'mono'>{meeting.roomId}</span>
                            </div>

                            <div
                                className = 'detail-item'
                                style = {{ gridColumn: '1 / -1' }}>
                                <label>Join URL</label>
                                <span className = 'mono-link'>{roomUrl}</span>
                            </div>

                            {meeting.description && (
                                <div
                                    className = 'detail-item'
                                    style = {{ gridColumn: '1 / -1' }}>
                                    <label>Description</label>
                                    <p className = 'detail-description'>{meeting.description}</p>
                                </div>
                            )}

                            {(recurrenceSummary || meeting.recurrenceRule) && (
                                <div
                                    className = 'detail-item'
                                    style = {{ gridColumn: '1 / -1' }}>
                                    <label>Recurrence</label>
                                    <span className = 'detail-recurrence-val'>
                                        <Repeat size = { 14 } />
                                        <span>{recurrenceSummary || meeting.recurrenceRule}</span>
                                    </span>
                                </div>
                            )}

                            {nextOccurrence && meeting.meetingType === 'recurring' && (
                                <div
                                    className = 'detail-item'
                                    style = {{ gridColumn: '1 / -1' }}>
                                    <label>Next occurrence</label>
                                    <span>
                                        #{nextOccurrence.occurrenceNumber} ·{' '}
                                        {new Date(nextOccurrence.scheduledAt).toLocaleString('en-US', {
                                            weekday: 'long',
                                            month: 'short',
                                            day: 'numeric',
                                            year: 'numeric',
                                            hour: 'numeric',
                                            minute: '2-digit',
                                            timeZoneName: 'short'
                                        })}
                                    </span>
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Recurring Occurrences Timeline */}
                    {meeting.meetingType === 'recurring' && occurrences.length > 0 && (
                        <div className = 'schedule-card-section'>
                            <div className = 'details-section-head'>
                                <div style = {{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                    <Repeat size = { 16 } />
                                    <h3>Scheduled occurrences</h3>
                                    <span className = 'dash-count-badge'>{occurrences.length}</span>
                                </div>
                                {occurrences.length > 6 && (
                                    <button
                                        className = 'dash-link-action'
                                        onClick = { () => setShowAllOccurrences(prev => !prev) }
                                        type = 'button'>
                                        {showAllOccurrences ? 'Show fewer' : `Show all ${occurrences.length}`}
                                    </button>
                                )}
                            </div>
                            <div className = 'occurrences-timeline-list'>
                                {visibleOccurrences.map(occ => (
                                    <div
                                        className = 'occurrence-row-item'
                                        key = { occ.id }>
                                        <div className = 'occurrence-row-left'>
                                            <span className = 'occurrence-num'>#{occ.occurrenceNumber}</span>
                                            <div>
                                                <div className = 'occurrence-date'>
                                                    {new Date(occ.scheduledAt).toLocaleString('en-US', {
                                                        weekday: 'short',
                                                        month: 'short',
                                                        day: 'numeric',
                                                        year: 'numeric',
                                                        hour: 'numeric',
                                                        minute: '2-digit'
                                                    })}
                                                </div>
                                                <span className = { `occurrence-status-badge ${occ.status}` }>
                                                    {occ.status.replace('_', ' ').toUpperCase()}
                                                </span>
                                            </div>
                                        </div>

                                        {canHost && (occ.status === 'scheduled' || occ.status === 'waiting_for_host' || occ.status === 'active') && (
                                            <div className = 'occurrence-row-actions'>
                                                <button
                                                    className = 'schedule-btn-action blue'
                                                    onClick = { () => handleStartMeeting(occ.id) }
                                                    type = 'button'>
                                                    {occ.status === 'active' ? 'Rejoin' : 'Start'}
                                                </button>
                                                {occ.status !== 'active' && (
                                                    <button
                                                        className = 'schedule-btn-danger'
                                                        onClick = { () => handleCancelSingleOccurrence(occ.id) }
                                                        type = 'button'>
                                                        Cancel
                                                    </button>
                                                )}
                                            </div>
                                        )}
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

                    {/* Alternative Hosts */}
                    {alternativeHosts.length > 0 && (
                        <div className = 'schedule-card-section'>
                            <div className = 'details-section-head'>
                                <div style = {{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                    <Shield size = { 16 } />
                                    <h3>Alternative hosts</h3>
                                    <span className = 'dash-count-badge'>{alternativeHosts.length}</span>
                                </div>
                            </div>
                            <div
                                className = 'invitees-chips-list'
                                style = {{ marginTop: '12px' }}>
                                {alternativeHosts.map(ah => (
                                    <div
                                        className = 'invitee-chip'
                                        key = { ah.userId }>
                                        <Shield size = { 12 } />
                                        <span className = 'invitee-chip-email'>
                                            {ah.name || ah.email} ({ah.email})
                                        </span>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

                    {/* Security & Configured Settings */}
                    <div className = 'schedule-card-section'>
                        <div className = 'section-title-wrap'>
                            <div className = 'section-icon-box'>
                                <ShieldCheck size = { 16 } />
                            </div>
                            <div className = 'section-title-text'>
                                <h3>Security &amp; conference settings</h3>
                                <span>Access protections and in-room capabilities</span>
                            </div>
                        </div>

                        <div className = 'settings-pills-wrap'>
                            <div className = 'settings-pill-box'>
                                <span className = 'pill-title'>Passcode</span>
                                <span className = 'pill-value icon-inline'>
                                    {meeting.hasPasscode ? <Lock size = { 13 } /> : <Unlock size = { 13 } />}
                                    <span>{meeting.hasPasscode ? 'Required' : 'Not required'}</span>
                                </span>
                            </div>

                            <div className = 'settings-pill-box'>
                                <span className = 'pill-title'>Waiting room</span>
                                <span className = 'pill-value icon-inline'>
                                    <Shield size = { 13 } />
                                    <span>{meeting.settings?.waitingRoomEnabled ? 'Enabled' : 'Direct entry'}</span>
                                </span>
                            </div>

                            <div className = 'settings-pill-box'>
                                <span className = 'pill-title'>Join before host</span>
                                <span className = 'pill-value'>
                                    {meeting.settings?.joinBeforeHost ? 'Allowed' : 'Host required'}
                                </span>
                            </div>

                            <div className = 'settings-pill-box'>
                                <span className = 'pill-title'>Mute on entry</span>
                                <span className = 'pill-value icon-inline'>
                                    {meeting.settings?.muteOnEntry ? <MicOff size = { 13 } /> : <Mic size = { 13 } />}
                                    <span>{meeting.settings?.muteOnEntry ? 'Muted' : 'Open'}</span>
                                </span>
                            </div>

                            <div className = 'settings-pill-box'>
                                <span className = 'pill-title'>Screen sharing</span>
                                <span className = 'pill-value icon-inline'>
                                    <Monitor size = { 13 } />
                                    <span>{meeting.settings?.allowScreenSharing !== false ? 'Allowed' : 'Disabled'}</span>
                                </span>
                            </div>

                            <div className = 'settings-pill-box'>
                                <span className = 'pill-title'>In-meeting chat</span>
                                <span className = 'pill-value icon-inline'>
                                    <MessageSquare size = { 13 } />
                                    <span>{meeting.settings?.allowChat !== false ? 'Enabled' : 'Disabled'}</span>
                                </span>
                            </div>
                        </div>
                    </div>

                    {/* Attendees & Invitations */}
                    <div className = 'schedule-card-section'>
                        <div className = 'details-section-head'>
                            <div style = {{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                <Users size = { 16 } />
                                <h3>Invited attendees</h3>
                                <span className = 'dash-count-badge'>{invitees.length}</span>
                            </div>
                        </div>

                        {isOwner && (
                            <div
                                className = 'invite-add-row'
                                style = {{ marginTop: '12px' }}>
                                <input
                                    className = 'schedule-input-text'
                                    onChange = { e => setNewEmail(e.target.value) }
                                    onKeyDown = { e => {
                                        if (e.key === 'Enter') {
                                            e.preventDefault();
                                            handleAddInvitee();
                                        }
                                    } }
                                    placeholder = 'Add participant email...'
                                    type = 'email'
                                    value = { newEmail } />
                                <button
                                    className = 'schedule-btn-action blue'
                                    disabled = { addingInvitee }
                                    onClick = { handleAddInvitee }
                                    type = 'button'>
                                    <Plus size = { 14 } />
                                    <span>{addingInvitee ? 'Adding...' : 'Invite'}</span>
                                </button>
                            </div>
                        )}

                        {invitees.length === 0 ? (
                            <p
                                className = 'dash-muted-text'
                                style = {{ fontSize: '13px', marginTop: '12px' }}>
                                No attendees invited yet.
                            </p>
                        ) : (
                            <div className = 'details-invitees-list'>
                                {invitees.map(invitee => (
                                    <div
                                        className = 'details-invitee-row'
                                        key = { invitee.id }>
                                        <div className = 'invitee-main-info'>
                                            <span className = 'invitee-email'>{invitee.email}</span>
                                            <span className = { `invitee-status-tag ${invitee.status}` }>
                                                {invitee.status}
                                            </span>
                                        </div>

                                        {isOwner && (
                                            <button
                                                className = 'btn-remove-invitee'
                                                onClick = { () => handleRemoveInvitee(invitee.id) }
                                                type = 'button'>
                                                Remove
                                            </button>
                                        )}
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                </div>

                {/* Right: Calendar Shortcuts */}
                <div className = 'details-sidebar-pane'>
                    <div className = 'schedule-summary-card'>
                        <div className = 'summary-eyebrow'>CALENDAR EXPORT</div>
                        <h4>Add to calendar</h4>
                        <p className = 'details-calendar-desc'>
                            Export this event to your preferred calendar application.
                        </p>

                        <div className = 'calendar-vertical-links'>
                            <a
                                className = 'btn-calendar-provider google full-width'
                                href = { details.googleCalendarUrl }
                                rel = 'noopener noreferrer'
                                target = '_blank'>
                                <Calendar size = { 15 } />
                                <span>Google Calendar</span>
                                <ExternalLink size = { 13 } />
                            </a>

                            <a
                                className = 'btn-calendar-provider outlook full-width'
                                href = { details.outlookCalendarUrl }
                                rel = 'noopener noreferrer'
                                target = '_blank'>
                                <Mail size = { 15 } />
                                <span>Outlook Calendar</span>
                                <ExternalLink size = { 13 } />
                            </a>

                            <button
                                className = 'btn-calendar-provider ics full-width'
                                onClick = { handleDownloadIcs }
                                type = 'button'>
                                <Download size = { 15 } />
                                <span>Download .ics File</span>
                            </button>
                        </div>
                    </div>
                </div>
            </div>

            {/* Cancellation Confirmation Modal */}
            {showCancelModal && (
                <div
                    className = 'faceonn-dash-modal-overlay'
                    onClick = { () => setShowCancelModal(false) }>
                    <div
                        className = 'faceonn-dash-modal-card'
                        onClick = { e => e.stopPropagation() }>
                        <div className = 'faceonn-dash-modal-header'>
                            <h3>Cancel Meeting</h3>
                            <button
                                className = 'dash-modal-close'
                                onClick = { () => setShowCancelModal(false) }
                                type = 'button'>
                                <X size = { 18 } />
                            </button>
                        </div>

                        <p className = 'dash-modal-desc'>
                            Are you sure you want to cancel <strong>{meeting.title}</strong>? Participants will no
                            longer be able to join using this invitation.
                        </p>

                        {meeting.recurrenceSeriesId && (
                            <div
                                className = 'cancel-recurrence-options'
                                style = {{ margin: '16px 0' }}>
                                <label className = 'schedule-radio-label'>
                                    <input
                                        checked = { cancelScope === 'occurrence' }
                                        name = 'cancelScope'
                                        onChange = { () => setCancelScope('occurrence') }
                                        type = 'radio' />
                                    <span>Cancel only this occurrence</span>
                                </label>
                                <label
                                    className = 'schedule-radio-label'
                                    style = {{ marginTop: '8px' }}>
                                    <input
                                        checked = { cancelScope === 'series' }
                                        name = 'cancelScope'
                                        onChange = { () => setCancelScope('series') }
                                        type = 'radio' />
                                    <span>Cancel all occurrences in this recurring series</span>
                                </label>
                            </div>
                        )}

                        <div className = 'dash-modal-actions'>
                            <button
                                className = 'faceonn-dash-btn-cancel'
                                disabled = { cancelling }
                                onClick = { () => setShowCancelModal(false) }
                                type = 'button'>
                                Keep Meeting
                            </button>
                            <button
                                className = 'schedule-btn-danger'
                                disabled = { cancelling }
                                onClick = { handleConfirmCancel }
                                type = 'button'>
                                {cancelling ? 'Cancelling...' : 'Yes, Cancel Meeting'}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
