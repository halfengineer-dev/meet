/* eslint-disable react/jsx-no-bind, react-native/no-inline-styles */
import {
    ArrowLeft,
    Calendar,
    Check,
    CheckCircle2,
    Clock,
    Copy,
    Download,
    Lock,
    Mail,
    Video
} from 'lucide-react';
import React, { useEffect, useState } from 'react';

import { IScheduleMeetingResponse } from '../types';
import { downloadIcsFile } from '../utils/calendar';

interface IScheduleConfirmationViewProps {
    onBackToMeetings: () => void;
    onViewDetails: (meetingId: string) => void;
    result: IScheduleMeetingResponse;
}

export default function ScheduleConfirmationView({
    result,
    onViewDetails,
    onBackToMeetings
}: IScheduleConfirmationViewProps) {
    const { meeting, roomUrl, googleCalendarUrl, outlookCalendarUrl, invitationText } = result;
    const [ copiedLink, setCopiedLink ] = useState(false);
    const [ copiedInvite, setCopiedInvite ] = useState(false);
    const [ countdown, setCountdown ] = useState('');

    useEffect(() => {
        if (!meeting.scheduledAt) {
            return;
        }

        const updateCountdown = () => {
            const now = Date.now();
            const target = new Date(meeting.scheduledAt!).getTime();
            const diff = target - now;

            if (diff <= 0) {
                setCountdown('Meeting starting now');

                return;
            }

            const hours = Math.floor(diff / (1000 * 60 * 60));
            const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
            const days = Math.floor(hours / 24);

            if (days > 0) {
                setCountdown(`Starts in ${days} day(s) and ${hours % 24} hr(s)`);
            } else if (hours > 0) {
                setCountdown(`Starts in ${hours} hr(s) and ${minutes} min(s)`);
            } else {
                setCountdown(`Starts in ${minutes} minute(s)`);
            }
        };

        updateCountdown();
        const interval = setInterval(updateCountdown, 30000);

        return () => clearInterval(interval);
    }, [ meeting.scheduledAt ]);

    const handleCopyLink = () => {
        navigator.clipboard.writeText(roomUrl);
        setCopiedLink(true);
        setTimeout(() => setCopiedLink(false), 2000);
    };

    const handleCopyInvitation = () => {
        navigator.clipboard.writeText(invitationText);
        setCopiedInvite(true);
        setTimeout(() => setCopiedInvite(false), 2000);
    };

    const handleDownloadIcs = () => {
        downloadIcsFile(meeting, null, window.location.origin);
    };

    const handleStartNow = () => {
        window.location.href = `/${meeting.roomId}`;
    };

    return (
        <div className = 'faceonn-schedule-container'>
            <div className = 'schedule-confirmation-card'>
                <div className = 'confirm-icon-wrap'>
                    <CheckCircle2 size = { 30 } />
                </div>

                <h2>Meeting scheduled</h2>
                <p className = 'confirm-sub-text'>
                    Your room is ready. Share the invitation link or export it to your calendar.
                </p>

                {countdown && (
                    <div className = 'confirm-countdown-pill'>
                        <Clock size = { 13 } />
                        <span>{countdown}</span>
                    </div>
                )}

                <div className = 'confirm-details-box'>
                    <div className = 'confirm-detail-row'>
                        <span className = 'detail-key'>Topic</span>
                        <span className = 'detail-val bold'>{meeting.title}</span>
                    </div>

                    <div className = 'confirm-detail-row'>
                        <span className = 'detail-key'>Time</span>
                        <span className = 'detail-val'>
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
                                : 'Scheduled'}
                            {' '}({meeting.durationMinutes} min)
                        </span>
                    </div>

                    <div className = 'confirm-detail-row'>
                        <span className = 'detail-key'>Meeting ID</span>
                        <span className = 'detail-val mono'>{meeting.roomId}</span>
                    </div>

                    {meeting.hasPasscode && (
                        <div className = 'confirm-detail-row'>
                            <span className = 'detail-key'>Security</span>
                            <span className = 'detail-val badge-passcode'>
                                <Lock size = { 12 } />
                                <span>Passcode protected</span>
                            </span>
                        </div>
                    )}
                </div>

                <div className = 'confirm-link-section'>
                    <label>Shareable Meeting URL</label>
                    <div className = 'confirm-link-box'>
                        <input
                            readOnly = { true }
                            type = 'text'
                            value = { roomUrl } />
                        <button
                            className = 'schedule-btn-action blue'
                            onClick = { handleCopyLink }
                            type = 'button'>
                            {copiedLink ? <Check size = { 14 } /> : <Copy size = { 14 } />}
                            <span>{copiedLink ? 'Copied' : 'Copy link'}</span>
                        </button>
                    </div>
                </div>

                <div className = 'confirm-calendar-section'>
                    <label>Add to Calendar</label>
                    <div className = 'calendar-buttons-row'>
                        <a
                            className = 'btn-calendar-provider google'
                            href = { googleCalendarUrl }
                            rel = 'noopener noreferrer'
                            target = '_blank'>
                            <Calendar size = { 15 } />
                            <span>Google Calendar</span>
                        </a>

                        <a
                            className = 'btn-calendar-provider outlook'
                            href = { outlookCalendarUrl }
                            rel = 'noopener noreferrer'
                            target = '_blank'>
                            <Mail size = { 15 } />
                            <span>Outlook</span>
                        </a>

                        <button
                            className = 'btn-calendar-provider ics'
                            onClick = { handleDownloadIcs }
                            type = 'button'>
                            <Download size = { 15 } />
                            <span>Download .ics</span>
                        </button>
                    </div>
                </div>

                <div className = 'confirm-actions-footer'>
                    <button
                        className = 'schedule-btn-secondary'
                        onClick = { handleCopyInvitation }
                        type = 'button'>
                        {copiedInvite ? <Check size = { 14 } /> : <Copy size = { 14 } />}
                        <span>{copiedInvite ? 'Invitation copied' : 'Copy invitation text'}</span>
                    </button>
                    <button
                        className = 'schedule-btn-secondary'
                        onClick = { () => onViewDetails(meeting.id) }
                        type = 'button'>
                        View details
                    </button>
                    <button
                        className = 'schedule-btn-action blue'
                        onClick = { handleStartNow }
                        type = 'button'>
                        <Video size = { 15 } />
                        <span>Start meeting</span>
                    </button>
                </div>

                <div style = {{ marginTop: '18px' }}>
                    <button
                        className = 'schedule-btn-back'
                        onClick = { onBackToMeetings }
                        type = 'button'>
                        <ArrowLeft size = { 14 } />
                        <span>Back to All Meetings</span>
                    </button>
                </div>
            </div>
        </div>
    );
}
