/* eslint-disable react/jsx-no-bind, react-native/no-inline-styles */
import {
    AlertCircle,
    ArrowLeft,
    Calendar,
    Clock,
    Eye,
    EyeOff,
    Globe,
    Lock,
    Mic,
    MicOff,
    Plus,
    RefreshCw,
    Repeat,
    Search,
    Shield,
    ShieldCheck,
    Sliders,
    Unlock,
    Users,
    X
} from 'lucide-react';
import React, { useState } from 'react';
import { useSelector } from 'react-redux';

import { IReduxState } from '../../app/types';
import { authApiClient } from '../api';
import { getAccessToken, getAuthUser } from '../functions';
import { IScheduleMeetingDTO, IScheduleMeetingResponse } from '../types';
import { COMMON_TIMEZONES, detectUserTimezone, normalizeTimezone } from '../utils/timezones';

interface IScheduleMeetingViewProps {
    onBack: () => void;
    onScheduled: (result: IScheduleMeetingResponse) => void;
}

export default function ScheduleMeetingView({ onBack, onScheduled }: IScheduleMeetingViewProps) {
    const user = useSelector((state: IReduxState) => getAuthUser(state));
    const accessToken = useSelector((state: IReduxState) => getAccessToken(state));

    // Section A: Meeting Info
    const [ title, setTitle ] = useState('Team Sync');
    const [ description, setDescription ] = useState('');

    // Start time ~1 hour from now, rounded to next 15 minutes
    const [ date, setDate ] = useState(() => {
        const d = new Date();

        d.setHours(d.getHours() + 1);

        return d.toISOString().split('T')[0];
    });

    const [ time, setTime ] = useState(() => {
        const d = new Date();

        d.setHours(d.getHours() + 1);
        const minutes = Math.ceil(d.getMinutes() / 15) * 15;

        d.setMinutes(minutes);

        return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    });

    const [ durationMinutes, setDurationMinutes ] = useState(30);
    const [ isCustomDuration, setIsCustomDuration ] = useState(false);
    const [ timezone, setTimezone ] = useState(() => normalizeTimezone(detectUserTimezone()));

    // Section B: Recurrence
    const [ isRecurring, setIsRecurring ] = useState(false);
    const [ recurrenceFreq, setRecurrenceFreq ] = useState<'daily' | 'weekdays' | 'weekly' | 'monthly'>('weekly');
    const [ recurrenceInterval, setRecurrenceInterval ] = useState(1);
    const [ selectedWeekdays, setSelectedWeekdays ] = useState<number[]>([ 1 ]);
    const [ monthlyMode, setMonthlyMode ] = useState<'day_of_month' | 'nth_weekday'>('day_of_month');
    const [ monthlyWeek, setMonthlyWeek ] = useState<number>(1);
    const [ monthlyWeekday, setMonthlyWeekday ] = useState<number>(1);
    const [ recurrenceEndType, setRecurrenceEndType ] = useState<'never' | 'date' | 'count'>('date');
    const [ recurrenceEndDate, setRecurrenceEndDate ] = useState(() => {
        const d = new Date();

        d.setMonth(d.getMonth() + 1);

        return d.toISOString().split('T')[0];
    });
    const [ recurrenceCount, setRecurrenceCount ] = useState(10);

    // Section C: Meeting ID & Security
    const [ usePmi, setUsePmi ] = useState(false);
    const [ passcodeEnabled, setPasscodeEnabled ] = useState(true);
    const [ passcode, setPasscode ] = useState(() => {
        const chars = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
        let res = '';

        for (let i = 0; i < 6; i++) {
            res += chars[Math.floor(Math.random() * chars.length)];
        }

        return res;
    });
    const [ showPasscode, setShowPasscode ] = useState(false);
    const [ waitingRoomEnabled, setWaitingRoomEnabled ] = useState(true);
    const [ joinBeforeHost, setJoinBeforeHost ] = useState(false);
    const [ joinBeforeHostMinutes, setJoinBeforeHostMinutes ] = useState(0);
    const [ requireAuthentication, setRequireAuthentication ] = useState(false);

    // Section D: Video, Audio & Permissions
    const [ hostVideoEnabled, setHostVideoEnabled ] = useState(true);
    const [ participantVideoEnabled, setParticipantVideoEnabled ] = useState(true);
    const [ muteOnEntry, setMuteOnEntry ] = useState(true);
    const [ allowParticipantsUnmute, setAllowParticipantsUnmute ] = useState(true);
    const [ allowScreenSharing, setAllowScreenSharing ] = useState(true);
    const [ allowChat, setAllowChat ] = useState(true);
    const [ allowReactions, setAllowReactions ] = useState(true);
    const [ allowRecording, setAllowRecording ] = useState(false);

    // Alternative Hosts (verified Faceonn users)
    const [ altHostQuery, setAltHostQuery ] = useState('');
    const [ altHostResults, setAltHostResults ] = useState<Array<{ email: string; id: string; name: string | null; }>>([]);
    const [ altHosts, setAltHosts ] = useState<Array<{ email: string; id: string; name: string | null; }>>([]);
    const [ searchingAltHosts, setSearchingAltHosts ] = useState(false);

    // Section E: Invitations
    const [ inviteEmailInput, setInviteEmailInput ] = useState('');
    const [ invitees, setInvitees ] = useState<string[]>([]);
    const [ inviteError, setInviteError ] = useState<string | null>(null);

    // Submission & UI States
    const [ isSubmitting, setIsSubmitting ] = useState(false);
    const [ error, setError ] = useState<string | null>(null);

    const toggleWeekday = (dayIndex: number) => {
        if (selectedWeekdays.includes(dayIndex)) {
            if (selectedWeekdays.length > 1) {
                setSelectedWeekdays(selectedWeekdays.filter(d => d !== dayIndex));
            }
        } else {
            setSelectedWeekdays([ ...selectedWeekdays, dayIndex ].sort());
        }
    };

    const handleAddInvitee = () => {
        const email = inviteEmailInput.trim().toLowerCase();

        setInviteError(null);
        if (!email) {
            return;
        }

        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            setInviteError('Please enter a valid email address');

            return;
        }

        if (invitees.includes(email)) {
            setInviteError('Email already added');

            return;
        }

        setInvitees([ ...invitees, email ]);
        setInviteEmailInput('');
    };

    const handleRemoveInvitee = (emailToRemove: string) => {
        setInvitees(invitees.filter(e => e !== emailToRemove));
    };

    const handleGenerateNewPasscode = () => {
        const chars = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
        let res = '';

        for (let i = 0; i < 6; i++) {
            res += chars[Math.floor(Math.random() * chars.length)];
        }
        setPasscode(res);
    };

    const handleSearchAltHosts = async (q: string) => {
        setAltHostQuery(q);
        if (!accessToken || q.trim().length < 2) {
            setAltHostResults([]);

            return;
        }
        setSearchingAltHosts(true);
        try {
            const res = await authApiClient.searchUsers(q.trim(), accessToken);
            const selectedIds = new Set(altHosts.map(h => h.id));

            setAltHostResults((res.users || []).filter(u => !selectedIds.has(u.id)));
        } catch (_) {
            setAltHostResults([]);
        } finally {
            setSearchingAltHosts(false);
        }
    };

    const handleAddAltHost = (u: { email: string; id: string; name: string | null; }) => {
        if (!altHosts.some(h => h.id === u.id)) {
            setAltHosts([ ...altHosts, u ]);
        }
        setAltHostQuery('');
        setAltHostResults([]);
    };

    const handleRemoveAltHost = (userId: string) => {
        setAltHosts(altHosts.filter(h => h.id !== userId));
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError(null);

        if (!title.trim()) {
            setError('Please provide a meeting topic');

            return;
        }

        if (!accessToken) {
            setError('You must be signed in to schedule a meeting');

            return;
        }

        setIsSubmitting(true);

        try {
            const scheduledAtIso = new Date(`${date}T${time}:00`).toISOString();

            const payload: IScheduleMeetingDTO = {
                title: title.trim(),
                description: description.trim() || undefined,
                scheduledAt: scheduledAtIso,
                timezone,
                durationMinutes: Number(durationMinutes),
                meetingType: isRecurring ? 'recurring' : 'scheduled',
                usePmi,
                settings: {
                    passcodeEnabled,
                    passcode: passcodeEnabled ? passcode : undefined,
                    waitingRoomEnabled,
                    joinBeforeHost,
                    joinBeforeHostMinutes: joinBeforeHost ? joinBeforeHostMinutes : 0,
                    hostVideoEnabled,
                    participantVideoEnabled,
                    muteOnEntry,
                    allowParticipantsUnmute,
                    allowScreenSharing,
                    allowChat,
                    allowReactions,
                    allowRecording,
                    requireAuthentication,
                    audioType: 'computer'
                },
                invitees: invitees.length > 0 ? invitees : undefined,
                alternativeHostIds: altHosts.length > 0 ? altHosts.map(h => h.id) : undefined
            };

            if (isRecurring) {
                payload.recurrence = {
                    frequency: recurrenceFreq,
                    interval: recurrenceFreq === 'weekdays' ? 1 : recurrenceInterval,
                    weekdays: recurrenceFreq === 'weekly' ? selectedWeekdays : undefined,
                    monthlyMode: recurrenceFreq === 'monthly' ? monthlyMode : undefined,
                    monthlyWeek: recurrenceFreq === 'monthly' && monthlyMode === 'nth_weekday' ? monthlyWeek : undefined,
                    monthlyWeekday: recurrenceFreq === 'monthly' && monthlyMode === 'nth_weekday' ? monthlyWeekday : undefined,
                    endDate: recurrenceEndType === 'date' ? recurrenceEndDate : undefined,
                    occurrenceCount: recurrenceEndType === 'count' ? recurrenceCount : undefined
                };
            }

            const result = await authApiClient.scheduleMeeting(payload, accessToken);

            onScheduled(result);
        } catch (err: any) {
            setError(err.message || 'Failed to schedule meeting. Please try again.');
        } finally {
            setIsSubmitting(false);
        }
    };

    const weekdays = [
        { label: 'Su', name: 'Sunday', value: 0 },
        { label: 'Mo', name: 'Monday', value: 1 },
        { label: 'Tu', name: 'Tuesday', value: 2 },
        { label: 'We', name: 'Wednesday', value: 3 },
        { label: 'Th', name: 'Thursday', value: 4 },
        { label: 'Fr', name: 'Friday', value: 5 },
        { label: 'Sa', name: 'Saturday', value: 6 }
    ];

    const formattedPreviewDate = (() => {
        try {
            const parsed = new Date(`${date}T${time}:00`);

            if (isNaN(parsed.getTime())) {
                return `${date} at ${time}`;
            }

            return parsed.toLocaleString('en-US', {
                weekday: 'short',
                month: 'short',
                day: 'numeric',
                hour: 'numeric',
                minute: '2-digit'
            });
        } catch (_) {
            return `${date} at ${time}`;
        }
    })();

    const recurrenceUnit = recurrenceFreq === 'weekly'
        ? 'week(s)'
        : recurrenceFreq === 'daily'
            ? 'day(s)'
            : 'month(s)';

    return (
        <div className = 'faceonn-schedule-container'>
            {/* Header Navigation */}
            <div className = 'faceonn-schedule-header'>
                <button
                    className = 'schedule-btn-back'
                    onClick = { onBack }
                    type = 'button'>
                    <ArrowLeft size = { 15 } />
                    <span>Back to Meetings</span>
                </button>
                <div className = 'schedule-header-title'>
                    <h2>Schedule a meeting</h2>
                    <p>Configure timing, room access controls, and attendee invitations.</p>
                </div>
            </div>

            {error && (
                <div
                    className = 'schedule-error-banner'
                    role = 'alert'>
                    <AlertCircle size = { 17 } />
                    <span>{error}</span>
                </div>
            )}

            <form
                className = 'faceonn-schedule-layout'
                onSubmit = { handleSubmit }>
                {/* Left Column: Structured Form Sections */}
                <div className = 'schedule-main-column'>
                    {/* Card 1: Meeting Details, Timing & Recurrence */}
                    <div className = 'schedule-card-section'>
                        <div className = 'section-title-wrap'>
                            <div className = 'section-icon-box'>
                                <Calendar size = { 16 } />
                            </div>
                            <div className = 'section-title-text'>
                                <h3>Meeting details</h3>
                                <span>Topic, schedule, timezone, and optional recurrence</span>
                            </div>
                        </div>

                        <div className = 'schedule-input-group'>
                            <label htmlFor = 'schedule-topic'>
                                Topic <span className = 'req'>*</span>
                            </label>
                            <input
                                className = 'schedule-input-text'
                                id = 'schedule-topic'
                                maxLength = { 200 }
                                onChange = { e => setTitle(e.target.value) }
                                placeholder = 'e.g. Weekly Strategy Sync'
                                required = { true }
                                type = 'text'
                                value = { title } />
                        </div>

                        <div className = 'schedule-input-group'>
                            <label htmlFor = 'schedule-description'>Agenda or notes (optional)</label>
                            <textarea
                                className = 'schedule-input-textarea'
                                id = 'schedule-description'
                                onChange = { e => setDescription(e.target.value) }
                                placeholder = 'Share meeting objectives, topics, or reference links...'
                                rows = { 2 }
                                value = { description } />
                        </div>

                        <div className = 'schedule-grid-2'>
                            <div className = 'schedule-input-group'>
                                <label htmlFor = 'schedule-date'>Date</label>
                                <input
                                    className = 'schedule-input-text'
                                    id = 'schedule-date'
                                    min = { new Date().toISOString().split('T')[0] }
                                    onChange = { e => setDate(e.target.value) }
                                    required = { true }
                                    type = 'date'
                                    value = { date } />
                            </div>

                            <div className = 'schedule-input-group'>
                                <label htmlFor = 'schedule-time'>Start time</label>
                                <input
                                    className = 'schedule-input-text'
                                    id = 'schedule-time'
                                    onChange = { e => setTime(e.target.value) }
                                    required = { true }
                                    type = 'time'
                                    value = { time } />
                            </div>
                        </div>

                        <div className = 'schedule-grid-2'>
                            <div className = 'schedule-input-group'>
                                <label htmlFor = 'schedule-duration'>Duration</label>
                                {!isCustomDuration ? (
                                    <select
                                        className = 'schedule-input-select'
                                        id = 'schedule-duration'
                                        onChange = { e => {
                                            if (e.target.value === 'custom') {
                                                setIsCustomDuration(true);
                                            } else {
                                                setDurationMinutes(Number(e.target.value));
                                            }
                                        } }
                                        value = { durationMinutes }>
                                        <option value = { 15 }>15 minutes</option>
                                        <option value = { 30 }>30 minutes</option>
                                        <option value = { 45 }>45 minutes</option>
                                        <option value = { 60 }>1 hour</option>
                                        <option value = { 90 }>1.5 hours</option>
                                        <option value = { 120 }>2 hours</option>
                                        <option value = 'custom'>Custom duration...</option>
                                    </select>
                                ) : (
                                    <div style = {{ display: 'flex', gap: '8px' }}>
                                        <input
                                            className = 'schedule-input-text'
                                            id = 'schedule-duration'
                                            max = { 1440 }
                                            min = { 5 }
                                            onChange = { e => setDurationMinutes(Number(e.target.value)) }
                                            type = 'number'
                                            value = { durationMinutes } />
                                        <button
                                            className = 'schedule-btn-secondary'
                                            onClick = { () => setIsCustomDuration(false) }
                                            type = 'button'>
                                            Presets
                                        </button>
                                    </div>
                                )}
                            </div>

                            <div className = 'schedule-input-group'>
                                <label htmlFor = 'schedule-timezone'>Timezone</label>
                                <select
                                    className = 'schedule-input-select'
                                    id = 'schedule-timezone'
                                    onChange = { e => setTimezone(e.target.value) }
                                    value = { timezone }>
                                    {COMMON_TIMEZONES.map(tz => (
                                        <option
                                            key = { tz.value }
                                            value = { tz.value }>
                                            {tz.offset} — {tz.label}
                                        </option>
                                    ))}
                                </select>
                            </div>
                        </div>

                        {/* Inline Recurrence Toggle */}
                        <div className = 'schedule-inline-divider' />
                        <div className = 'schedule-switch-row'>
                            <div className = 'switch-info'>
                                <strong>Recurring meeting</strong>
                                <span>Reuse the same meeting room link across repeating sessions.</span>
                            </div>
                            <label className = 'faceonn-switch'>
                                <input
                                    checked = { isRecurring }
                                    onChange = { e => setIsRecurring(e.target.checked) }
                                    type = 'checkbox' />
                                <span className = 'slider round' />
                            </label>
                        </div>

                        {isRecurring && (
                            <div className = 'schedule-recurrence-box'>
                                <div className = 'schedule-grid-2'>
                                    <div className = 'schedule-input-group'>
                                        <label>Frequency</label>
                                        <select
                                            className = 'schedule-input-select'
                                            onChange = { e => setRecurrenceFreq(e.target.value as any) }
                                            value = { recurrenceFreq }>
                                            <option value = 'daily'>Daily</option>
                                            <option value = 'weekdays'>Every Weekday (Mon–Fri)</option>
                                            <option value = 'weekly'>Weekly</option>
                                            <option value = 'monthly'>Monthly</option>
                                        </select>
                                    </div>

                                    {recurrenceFreq !== 'weekdays' && (
                                        <div className = 'schedule-input-group'>
                                            <label>Repeat every</label>
                                            <div style = {{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                                <input
                                                    className = 'schedule-input-text'
                                                    max = { 12 }
                                                    min = { 1 }
                                                    onChange = { e => setRecurrenceInterval(Number(e.target.value)) }
                                                    type = 'number'
                                                    value = { recurrenceInterval } />
                                                <span className = 'schedule-unit-label'>
                                                    {recurrenceUnit}
                                                </span>
                                            </div>
                                        </div>
                                    )}
                                </div>

                                {recurrenceFreq === 'weekly' && (
                                    <div
                                        className = 'schedule-input-group'
                                        style = {{ marginTop: '12px' }}>
                                        <label>Occurs on</label>
                                        <div className = 'weekday-chips-row'>
                                            {weekdays.map(day => (
                                                <button
                                                    className = { `weekday-chip ${selectedWeekdays.includes(day.value) ? 'active' : ''}` }
                                                    key = { day.value }
                                                    onClick = { () => toggleWeekday(day.value) }
                                                    title = { day.name }
                                                    type = 'button'>
                                                    {day.label}
                                                </button>
                                            ))}
                                        </div>
                                    </div>
                                )}

                                {recurrenceFreq === 'monthly' && (
                                    <div
                                        className = 'schedule-grid-2'
                                        style = {{ marginTop: '12px' }}>
                                        <div className = 'schedule-input-group'>
                                            <label>Monthly pattern</label>
                                            <select
                                                className = 'schedule-input-select'
                                                onChange = { e => setMonthlyMode(e.target.value as any) }
                                                value = { monthlyMode }>
                                                <option value = 'day_of_month'>Same calendar date each month</option>
                                                <option value = 'nth_weekday'>Specific weekday (e.g. 1st Monday)</option>
                                            </select>
                                        </div>

                                        {monthlyMode === 'nth_weekday' && (
                                            <div className = 'schedule-input-group'>
                                                <label>Weekday occurrence</label>
                                                <div style = {{ display: 'flex', gap: '8px' }}>
                                                    <select
                                                        className = 'schedule-input-select'
                                                        onChange = { e => setMonthlyWeek(Number(e.target.value)) }
                                                        value = { monthlyWeek }>
                                                        <option value = { 1 }>First</option>
                                                        <option value = { 2 }>Second</option>
                                                        <option value = { 3 }>Third</option>
                                                        <option value = { 4 }>Fourth</option>
                                                        <option value = { -1 }>Last</option>
                                                    </select>
                                                    <select
                                                        className = 'schedule-input-select'
                                                        onChange = { e => setMonthlyWeekday(Number(e.target.value)) }
                                                        value = { monthlyWeekday }>
                                                        <option value = { 1 }>Monday</option>
                                                        <option value = { 2 }>Tuesday</option>
                                                        <option value = { 3 }>Wednesday</option>
                                                        <option value = { 4 }>Thursday</option>
                                                        <option value = { 5 }>Friday</option>
                                                        <option value = { 6 }>Saturday</option>
                                                        <option value = { 0 }>Sunday</option>
                                                    </select>
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                )}

                                <div
                                    className = 'schedule-grid-2'
                                    style = {{ marginTop: '12px' }}>
                                    <div className = 'schedule-input-group'>
                                        <label>Ends</label>
                                        <select
                                            className = 'schedule-input-select'
                                            onChange = { e => setRecurrenceEndType(e.target.value as any) }
                                            value = { recurrenceEndType }>
                                            <option value = 'date'>By Date</option>
                                            <option value = 'count'>After Occurrences</option>
                                            <option value = 'never'>Never (Rolling 90-day window)</option>
                                        </select>
                                    </div>

                                    {recurrenceEndType !== 'never' && (
                                        <div className = 'schedule-input-group'>
                                            {recurrenceEndType === 'date' ? (
                                                <>
                                                    <label>End date</label>
                                                    <input
                                                        className = 'schedule-input-text'
                                                        min = { date }
                                                        onChange = { e => setRecurrenceEndDate(e.target.value) }
                                                        type = 'date'
                                                        value = { recurrenceEndDate } />
                                                </>
                                            ) : (
                                                <>
                                                    <label>Occurrences</label>
                                                    <input
                                                        className = 'schedule-input-text'
                                                        max = { 90 }
                                                        min = { 1 }
                                                        onChange = { e => setRecurrenceCount(Number(e.target.value)) }
                                                        type = 'number'
                                                        value = { recurrenceCount } />
                                                </>
                                            )}
                                        </div>
                                    )}
                                </div>
                            </div>
                        )}
                    </div>

                    {/* Card 2: Access & Security */}
                    <div className = 'schedule-card-section'>
                        <div className = 'section-title-wrap'>
                            <div className = 'section-icon-box'>
                                <ShieldCheck size = { 16 } />
                            </div>
                            <div className = 'section-title-text'>
                                <h3>Access &amp; security</h3>
                                <span>Room identifier, passcode protection, and admission rules</span>
                            </div>
                        </div>

                        <div className = 'schedule-input-group'>
                            <label>Meeting ID</label>
                            <div className = 'schedule-radio-cards'>
                                <label className = { `schedule-radio-card ${!usePmi ? 'selected' : ''}` }>
                                    <input
                                        checked = { !usePmi }
                                        name = 'meetingIdType'
                                        onChange = { () => setUsePmi(false) }
                                        type = 'radio' />
                                    <div>
                                        <strong>Generate automatically</strong>
                                        <span>Unique random room link for this meeting</span>
                                    </div>
                                </label>
                                <label className = { `schedule-radio-card ${usePmi ? 'selected' : ''}` }>
                                    <input
                                        checked = { usePmi }
                                        name = 'meetingIdType'
                                        onChange = { () => setUsePmi(true) }
                                        type = 'radio' />
                                    <div>
                                        <strong>Personal Meeting ID</strong>
                                        <span className = 'mono'>{user?.pmi || 'Permanent room URL'}</span>
                                    </div>
                                </label>
                            </div>
                        </div>

                        <div className = 'schedule-switch-row'>
                            <div className = 'switch-info'>
                                <strong>Passcode</strong>
                                <span>Require attendees to enter a passcode before joining.</span>
                            </div>
                            <label className = 'faceonn-switch'>
                                <input
                                    checked = { passcodeEnabled }
                                    onChange = { e => setPasscodeEnabled(e.target.checked) }
                                    type = 'checkbox' />
                                <span className = 'slider round' />
                            </label>
                        </div>

                        {passcodeEnabled && (
                            <div className = 'schedule-passcode-box'>
                                <div className = 'passcode-input-wrap'>
                                    <input
                                        className = 'schedule-input-text mono'
                                        maxLength = { 16 }
                                        onChange = { e => setPasscode(e.target.value) }
                                        type = { showPasscode ? 'text' : 'password' }
                                        value = { passcode } />
                                    <button
                                        aria-label = { showPasscode ? 'Hide passcode' : 'Show passcode' }
                                        className = 'passcode-icon-btn'
                                        onClick = { () => setShowPasscode(!showPasscode) }
                                        type = 'button'>
                                        {showPasscode ? <EyeOff size = { 15 } /> : <Eye size = { 15 } />}
                                    </button>
                                    <button
                                        className = 'schedule-btn-secondary'
                                        onClick = { handleGenerateNewPasscode }
                                        type = 'button'>
                                        <RefreshCw size = { 13 } />
                                        <span>Regenerate</span>
                                    </button>
                                </div>
                            </div>
                        )}

                        <div className = 'schedule-switch-row'>
                            <div className = 'switch-info'>
                                <strong>Waiting room</strong>
                                <span>Hold participants in the lobby until admitted by a host.</span>
                            </div>
                            <label className = 'faceonn-switch'>
                                <input
                                    checked = { waitingRoomEnabled }
                                    onChange = { e => setWaitingRoomEnabled(e.target.checked) }
                                    type = 'checkbox' />
                                <span className = 'slider round' />
                            </label>
                        </div>

                        <div className = 'schedule-switch-row'>
                            <div className = 'switch-info'>
                                <strong>Allow participants to join before host</strong>
                                <span>When off, attendees wait on the pre-start screen until you open the room.</span>
                            </div>
                            <label className = 'faceonn-switch'>
                                <input
                                    checked = { joinBeforeHost }
                                    onChange = { e => setJoinBeforeHost(e.target.checked) }
                                    type = 'checkbox' />
                                <span className = 'slider round' />
                            </label>
                        </div>

                        {joinBeforeHost && (
                            <div className = 'schedule-sub-indent'>
                                <div
                                    className = 'schedule-input-group'
                                    style = {{ marginBottom: 0 }}>
                                    <label>Early entry window</label>
                                    <select
                                        className = 'schedule-input-select'
                                        onChange = { e => setJoinBeforeHostMinutes(Number(e.target.value)) }
                                        value = { joinBeforeHostMinutes }>
                                        <option value = { 0 }>Anytime</option>
                                        <option value = { 5 }>5 minutes before start time</option>
                                        <option value = { 10 }>10 minutes before start time</option>
                                        <option value = { 15 }>15 minutes before start time</option>
                                    </select>
                                </div>
                            </div>
                        )}

                        <div className = 'schedule-switch-row'>
                            <div className = 'switch-info'>
                                <strong>Require Faceonn authentication</strong>
                                <span>Restrict entry to signed-in users with verified accounts.</span>
                            </div>
                            <label className = 'faceonn-switch'>
                                <input
                                    checked = { requireAuthentication }
                                    onChange = { e => setRequireAuthentication(e.target.checked) }
                                    type = 'checkbox' />
                                <span className = 'slider round' />
                            </label>
                        </div>
                    </div>

                    {/* Card 3: Media & Room Controls */}
                    <div className = 'schedule-card-section'>
                        <div className = 'section-title-wrap'>
                            <div className = 'section-icon-box'>
                                <Sliders size = { 16 } />
                            </div>
                            <div className = 'section-title-text'>
                                <h3>Media &amp; permissions</h3>
                                <span>Default camera state, audio behavior, and participant controls</span>
                            </div>
                        </div>

                        <div className = 'schedule-grid-2'>
                            <div className = 'schedule-switch-row compact'>
                                <div className = 'switch-info'>
                                    <strong>Host video</strong>
                                    <span>Start with camera on</span>
                                </div>
                                <label className = 'faceonn-switch'>
                                    <input
                                        checked = { hostVideoEnabled }
                                        onChange = { e => setHostVideoEnabled(e.target.checked) }
                                        type = 'checkbox' />
                                    <span className = 'slider round' />
                                </label>
                            </div>

                            <div className = 'schedule-switch-row compact'>
                                <div className = 'switch-info'>
                                    <strong>Participant video</strong>
                                    <span>Start with camera on</span>
                                </div>
                                <label className = 'faceonn-switch'>
                                    <input
                                        checked = { participantVideoEnabled }
                                        onChange = { e => setParticipantVideoEnabled(e.target.checked) }
                                        type = 'checkbox' />
                                    <span className = 'slider round' />
                                </label>
                            </div>
                        </div>

                        <div className = 'schedule-inline-divider' />

                        <div className = 'schedule-switch-row'>
                            <div className = 'switch-info'>
                                <strong>Mute participants upon entry</strong>
                                <span>Automatically mute attendees when they join the room.</span>
                            </div>
                            <label className = 'faceonn-switch'>
                                <input
                                    checked = { muteOnEntry }
                                    onChange = { e => setMuteOnEntry(e.target.checked) }
                                    type = 'checkbox' />
                                <span className = 'slider round' />
                            </label>
                        </div>

                        <div className = 'schedule-switch-row'>
                            <div className = 'switch-info'>
                                <strong>Allow screen sharing</strong>
                                <span>Permit participants to present their screen during the call.</span>
                            </div>
                            <label className = 'faceonn-switch'>
                                <input
                                    checked = { allowScreenSharing }
                                    onChange = { e => setAllowScreenSharing(e.target.checked) }
                                    type = 'checkbox' />
                                <span className = 'slider round' />
                            </label>
                        </div>

                        <div className = 'schedule-switch-row'>
                            <div className = 'switch-info'>
                                <strong>Allow participants to unmute themselves</strong>
                                <span>Let attendees toggle their own microphone during the meeting.</span>
                            </div>
                            <label className = 'faceonn-switch'>
                                <input
                                    checked = { allowParticipantsUnmute }
                                    onChange = { e => setAllowParticipantsUnmute(e.target.checked) }
                                    type = 'checkbox' />
                                <span className = 'slider round' />
                            </label>
                        </div>

                        <div className = 'schedule-switch-row'>
                            <div className = 'switch-info'>
                                <strong>Allow recording</strong>
                                <span>Enable meeting recording when supported by the room.</span>
                            </div>
                            <label className = 'faceonn-switch'>
                                <input
                                    checked = { allowRecording }
                                    onChange = { e => setAllowRecording(e.target.checked) }
                                    type = 'checkbox' />
                                <span className = 'slider round' />
                            </label>
                        </div>

                        <div className = 'schedule-switch-row'>
                            <div className = 'switch-info'>
                                <strong>In-meeting chat &amp; reactions</strong>
                                <span>Enable text messaging and reactions inside the room.</span>
                            </div>
                            <label className = 'faceonn-switch'>
                                <input
                                    checked = { allowChat && allowReactions }
                                    onChange = { e => {
                                        setAllowChat(e.target.checked);
                                        setAllowReactions(e.target.checked);
                                    } }
                                    type = 'checkbox' />
                                <span className = 'slider round' />
                            </label>
                        </div>
                    </div>

                    {/* Card 4: Attendees & Alternative Hosts */}
                    <div className = 'schedule-card-section'>
                        <div className = 'section-title-wrap'>
                            <div className = 'section-icon-box'>
                                <Users size = { 16 } />
                            </div>
                            <div className = 'section-title-text'>
                                <h3>Attendees &amp; co-hosts</h3>
                                <span>Invite guests by email and assign alternative hosts</span>
                            </div>
                        </div>

                        <div className = 'schedule-input-group'>
                            <label htmlFor = 'schedule-invite-email'>Invite attendees</label>
                            <div className = 'invite-add-row'>
                                <input
                                    className = 'schedule-input-text'
                                    id = 'schedule-invite-email'
                                    onChange = { e => setInviteEmailInput(e.target.value) }
                                    onKeyDown = { e => {
                                        if (e.key === 'Enter') {
                                            e.preventDefault();
                                            handleAddInvitee();
                                        }
                                    } }
                                    placeholder = 'colleague@company.com'
                                    type = 'email'
                                    value = { inviteEmailInput } />
                                <button
                                    className = 'schedule-btn-secondary'
                                    onClick = { handleAddInvitee }
                                    type = 'button'>
                                    <Plus size = { 14 } />
                                    <span>Add</span>
                                </button>
                            </div>
                            {inviteError && <div className = 'schedule-field-error'>{inviteError}</div>}

                            {invitees.length > 0 && (
                                <div className = 'invitees-chips-list'>
                                    {invitees.map(email => (
                                        <div
                                            className = 'invitee-chip'
                                            key = { email }>
                                            <span className = 'invitee-chip-email'>{email}</span>
                                            <button
                                                aria-label = { `Remove ${email}` }
                                                className = 'invitee-chip-remove'
                                                onClick = { () => handleRemoveInvitee(email) }
                                                type = 'button'>
                                                <X size = { 13 } />
                                            </button>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>

                        <div className = 'schedule-inline-divider' />

                        <div
                            className = 'schedule-input-group'
                            style = {{ position: 'relative', marginBottom: 0 }}>
                            <label htmlFor = 'schedule-alt-hosts'>Alternative hosts (Faceonn directory)</label>
                            <div className = 'schedule-search-wrap'>
                                <Search
                                    className = 'schedule-search-icon'
                                    size = { 15 } />
                                <input
                                    className = 'schedule-input-text with-leading-icon'
                                    id = 'schedule-alt-hosts'
                                    onChange = { e => handleSearchAltHosts(e.target.value) }
                                    placeholder = 'Search registered users by name or email...'
                                    type = 'text'
                                    value = { altHostQuery } />
                            </div>

                            {(searchingAltHosts || altHostResults.length > 0) && (
                                <div className = 'alt-host-dropdown'>
                                    {searchingAltHosts ? (
                                        <div className = 'alt-host-dropdown-empty'>Searching users...</div>
                                    ) : (
                                        altHostResults.map(u => (
                                            <button
                                                className = 'alt-host-option'
                                                key = { u.id }
                                                onClick = { () => handleAddAltHost(u) }
                                                type = 'button'>
                                                <strong>{u.name || 'Faceonn User'}</strong>
                                                <span>{u.email}</span>
                                            </button>
                                        ))
                                    )}
                                </div>
                            )}

                            {altHosts.length > 0 && (
                                <div
                                    className = 'invitees-chips-list'
                                    style = {{ marginTop: '10px' }}>
                                    {altHosts.map(h => (
                                        <div
                                            className = 'invitee-chip'
                                            key = { h.id }>
                                            <Shield size = { 12 } />
                                            <span className = 'invitee-chip-email'>
                                                {h.name || h.email} ({h.email})
                                            </span>
                                            <button
                                                aria-label = { `Remove ${h.email}` }
                                                className = 'invitee-chip-remove'
                                                onClick = { () => handleRemoveAltHost(h.id) }
                                                type = 'button'>
                                                <X size = { 13 } />
                                            </button>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    </div>
                </div>

                {/* Right Column: Sticky Summary Preview & Submit */}
                <div className = 'schedule-summary-column'>
                    <div className = 'schedule-summary-card'>
                        <div className = 'summary-eyebrow'>MEETING SUMMARY</div>
                        <div className = 'summary-title'>{title || 'Untitled Meeting'}</div>

                        <div className = 'summary-meta-list'>
                            <div className = 'summary-meta-row'>
                                <Clock size = { 14 } />
                                <span>{formattedPreviewDate} · {durationMinutes}m</span>
                            </div>
                            <div className = 'summary-meta-row'>
                                <Globe size = { 14 } />
                                <span>{timezone}</span>
                            </div>
                            {isRecurring && (
                                <div className = 'summary-meta-row'>
                                    <Repeat size = { 14 } />
                                    <span>
                                        Repeats {recurrenceFreq} every {recurrenceInterval} {recurrenceUnit}
                                    </span>
                                </div>
                            )}
                            {invitees.length > 0 && (
                                <div className = 'summary-meta-row'>
                                    <Users size = { 14 } />
                                    <span>{invitees.length} invited attendee{invitees.length === 1 ? '' : 's'}</span>
                                </div>
                            )}
                        </div>

                        <div className = 'summary-badges-list'>
                            <span className = 'summary-badge'>
                                {passcodeEnabled ? <Lock size = { 13 } /> : <Unlock size = { 13 } />}
                                <span>{passcodeEnabled ? 'Passcode required' : 'No passcode'}</span>
                            </span>
                            <span className = 'summary-badge'>
                                <Shield size = { 13 } />
                                <span>{waitingRoomEnabled ? 'Waiting room enabled' : 'Direct room entry'}</span>
                            </span>
                            <span className = 'summary-badge'>
                                {muteOnEntry ? <MicOff size = { 13 } /> : <Mic size = { 13 } />}
                                <span>{muteOnEntry ? 'Mute on entry' : 'Open audio on entry'}</span>
                            </span>
                        </div>

                        <div className = 'summary-actions'>
                            <button
                                className = 'schedule-btn-submit'
                                disabled = { isSubmitting }
                                type = 'submit'>
                                {isSubmitting ? 'Scheduling...' : 'Schedule meeting'}
                            </button>
                            <button
                                className = 'schedule-btn-cancel-flat'
                                disabled = { isSubmitting }
                                onClick = { onBack }
                                type = 'button'>
                                Cancel
                            </button>
                        </div>
                    </div>
                </div>
            </form>
        </div>
    );
}
