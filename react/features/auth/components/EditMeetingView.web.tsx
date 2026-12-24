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
    Repeat,
    Shield,
    ShieldCheck,
    Sliders,
    Unlock
} from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { useSelector } from 'react-redux';

import { IReduxState } from '../../app/types';
import { authApiClient } from '../api';
import { getAccessToken } from '../functions';
import { IMeeting, IMeetingOccurrence, IUpdateMeetingDTO } from '../types';
import { COMMON_TIMEZONES, normalizeTimezone } from '../utils/timezones';

interface IEditMeetingViewProps {
    meetingId: string;
    onBack: () => void;
    onUpdated: (meeting: IMeeting) => void;
}

const DAY_CODE_TO_INDEX: Record<string, number> = {
    SU: 0,
    MO: 1,
    TU: 2,
    WE: 3,
    TH: 4,
    FR: 5,
    SA: 6
};

const DAY_INDEX_SHORT: Record<number, string> = {
    0: 'Sun',
    1: 'Mon',
    2: 'Tue',
    3: 'Wed',
    4: 'Thu',
    5: 'Fri',
    6: 'Sat'
};

function parseRruleIntoState(
        rule: string | null | undefined,
        recurrenceType: string | undefined,
        endAt: string | null | undefined,
        count: number | null | undefined
) {
    const tokens: Record<string, string> = {};

    if (rule) {
        rule.replace(/^RRULE:/i, '').split(';')
            .forEach(part => {
                const [ k, v ] = part.split('=');

                if (k && v) {
                    tokens[k.toUpperCase().trim()] = v.toUpperCase().trim();
                }
            });
    }

    let freq: 'daily' | 'weekdays' | 'weekly' | 'monthly' = 'weekly';

    if (recurrenceType === 'weekdays') {
        freq = 'weekdays';
    } else if (tokens.FREQ === 'DAILY') {
        freq = 'daily';
    } else if (tokens.FREQ === 'MONTHLY') {
        freq = 'monthly';
    } else if (tokens.FREQ === 'WEEKLY') {
        freq = tokens.BYDAY === 'MO,TU,WE,TH,FR' && recurrenceType !== 'weekly' ? 'weekdays' : 'weekly';
    }

    const interval = tokens.INTERVAL ? Math.max(1, parseInt(tokens.INTERVAL, 10) || 1) : 1;

    let weekdays: number[] = [ 1 ];
    let monthlyMode: 'day_of_month' | 'nth_weekday' = 'day_of_month';
    let monthlyWeek = 1;
    let monthlyWeekday = 1;

    if (tokens.BYDAY) {
        const bydayParts = tokens.BYDAY.split(',');
        const nthMatch = bydayParts[0]?.match(/^(-?\d+)([A-Z]{2})$/);

        if (freq === 'monthly' && nthMatch) {
            monthlyMode = 'nth_weekday';
            monthlyWeek = parseInt(nthMatch[1], 10) || 1;
            monthlyWeekday = DAY_CODE_TO_INDEX[nthMatch[2]] ?? 1;
        } else {
            const parsedDays = bydayParts
                .map(code => DAY_CODE_TO_INDEX[code.replace(/[^A-Z]/g, '')])
                .filter((n): n is number => n !== undefined);

            if (parsedDays.length > 0) {
                weekdays = Array.from(new Set(parsedDays)).sort((a, b) => a - b);
            }
        }
    } else if (freq === 'weekdays') {
        weekdays = [ 1, 2, 3, 4, 5 ];
    }

    let endType: 'never' | 'date' | 'count' = 'never';
    let endDate = '';
    let occurrenceCount = 10;

    if (count && count > 0) {
        endType = 'count';
        occurrenceCount = count;
    } else if (tokens.COUNT) {
        endType = 'count';
        occurrenceCount = Math.max(1, parseInt(tokens.COUNT, 10) || 10);
    } else if (endAt) {
        endType = 'date';
        endDate = endAt.split('T')[0];
    } else if (tokens.UNTIL) {
        const m = tokens.UNTIL.match(/^(\d{4})(\d{2})(\d{2})/);

        if (m) {
            endType = 'date';
            endDate = `${m[1]}-${m[2]}-${m[3]}`;
        }
    }

    if (!endDate) {
        const d = new Date();

        d.setMonth(d.getMonth() + 1);
        endDate = d.toISOString().split('T')[0];
    }

    return {
        freq,
        interval,
        weekdays,
        monthlyMode,
        monthlyWeek,
        monthlyWeekday,
        endType,
        endDate,
        occurrenceCount
    };
}

export default function EditMeetingView({ meetingId, onBack, onUpdated }: IEditMeetingViewProps) {
    const accessToken = useSelector((state: IReduxState) => getAccessToken(state));

    const [ loading, setLoading ] = useState(true);
    const [ saving, setSaving ] = useState(false);
    const [ error, setError ] = useState<string | null>(null);

    const [ , setMeeting ] = useState<IMeeting | null>(null);
    const [ nextOccurrence, setNextOccurrence ] = useState<IMeetingOccurrence | null>(null);

    const [ title, setTitle ] = useState('');
    const [ description, setDescription ] = useState('');
    const [ date, setDate ] = useState('');
    const [ time, setTime ] = useState('');
    const [ durationMinutes, setDurationMinutes ] = useState(30);
    const [ isCustomDuration, setIsCustomDuration ] = useState(false);
    const [ timezone, setTimezone ] = useState('UTC');

    // Recurrence state (editable for recurring meetings)
    const [ isRecurring, setIsRecurring ] = useState(false);
    const [ recurrenceFreq, setRecurrenceFreq ] = useState<'daily' | 'weekdays' | 'weekly' | 'monthly'>('weekly');
    const [ recurrenceInterval, setRecurrenceInterval ] = useState(1);
    const [ selectedWeekdays, setSelectedWeekdays ] = useState<number[]>([ 1 ]);
    const [ monthlyMode, setMonthlyMode ] = useState<'day_of_month' | 'nth_weekday'>('day_of_month');
    const [ monthlyWeek, setMonthlyWeek ] = useState<number>(1);
    const [ monthlyWeekday, setMonthlyWeekday ] = useState<number>(1);
    const [ recurrenceEndType, setRecurrenceEndType ] = useState<'never' | 'date' | 'count'>('never');
    const [ recurrenceEndDate, setRecurrenceEndDate ] = useState(() => {
        const d = new Date();

        d.setMonth(d.getMonth() + 1);

        return d.toISOString().split('T')[0];
    });
    const [ recurrenceCount, setRecurrenceCount ] = useState(10);

    // Security & options
    const [ passcodeEnabled, setPasscodeEnabled ] = useState(false);
    const [ passcode, setPasscode ] = useState('');
    const [ showPasscode, setShowPasscode ] = useState(false);
    const [ waitingRoomEnabled, setWaitingRoomEnabled ] = useState(false);
    const [ joinBeforeHost, setJoinBeforeHost ] = useState(true);
    const [ muteOnEntry, setMuteOnEntry ] = useState(true);
    const [ allowScreenSharing, setAllowScreenSharing ] = useState(true);
    const [ allowParticipantsUnmute, setAllowParticipantsUnmute ] = useState(true);
    const [ allowRecording, setAllowRecording ] = useState(false);
    const [ allowChat, setAllowChat ] = useState(true);
    const [ allowReactions, setAllowReactions ] = useState(true);

    const [ scope, setScope ] = useState<'occurrence' | 'series'>('series');

    useEffect(() => {
        if (!accessToken) {
            return;
        }
        setLoading(true);
        authApiClient
            .getMeetingDetails(meetingId, accessToken)
            .then(data => {
                const m = data.meeting;

                setMeeting(m);
                setNextOccurrence(data.nextOccurrence || null);
                setTitle(m.title);
                setDescription(m.description || '');
                const dur = m.durationMinutes || 30;

                setDurationMinutes(dur);
                setIsCustomDuration(![ 15, 30, 45, 60, 90, 120 ].includes(dur));
                setTimezone(normalizeTimezone(m.timezone));

                if (m.scheduledAt) {
                    const d = new Date(m.scheduledAt);
                    const year = d.getFullYear();
                    const month = String(d.getMonth() + 1).padStart(2, '0');
                    const day = String(d.getDate()).padStart(2, '0');

                    setDate(`${year}-${month}-${day}`);
                    setTime(`${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`);
                }

                const recurring = m.meetingType === 'recurring' || Boolean(m.recurrenceRule) || Boolean(m.recurrenceSeriesId);

                setIsRecurring(recurring);
                setScope('series');

                if (recurring) {
                    const parsed = parseRruleIntoState(
                        m.recurrenceRule,
                        m.recurrenceType,
                        m.recurrenceEndAt,
                        m.recurrenceCount
                    );

                    setRecurrenceFreq(parsed.freq);
                    setRecurrenceInterval(parsed.interval);
                    setSelectedWeekdays(parsed.weekdays);
                    setMonthlyMode(parsed.monthlyMode);
                    setMonthlyWeek(parsed.monthlyWeek);
                    setMonthlyWeekday(parsed.monthlyWeekday);
                    setRecurrenceEndType(parsed.endType);
                    setRecurrenceEndDate(parsed.endDate);
                    setRecurrenceCount(parsed.occurrenceCount);
                }

                if (m.settings) {
                    setPasscodeEnabled(Boolean(m.settings.passcodeEnabled));
                    setWaitingRoomEnabled(Boolean(m.settings.waitingRoomEnabled));
                    setJoinBeforeHost(Boolean(m.settings.joinBeforeHost));
                    setMuteOnEntry(Boolean(m.settings.muteOnEntry));
                    setAllowScreenSharing(m.settings.allowScreenSharing !== false);
                    setAllowParticipantsUnmute(m.settings.allowParticipantsUnmute !== false);
                    setAllowRecording(Boolean(m.settings.allowRecording));
                    setAllowChat(m.settings.allowChat !== false);
                    setAllowReactions(m.settings.allowReactions !== false);
                }
            })
            .catch(err => setError(err.message || 'Failed to load meeting for editing'))
            .finally(() => setLoading(false));
    }, [ meetingId, accessToken ]);

    const toggleWeekday = (dayIndex: number) => {
        // If currently on Mon-Fri preset, clicking any chip converts cleanly to custom Weekly days
        if (recurrenceFreq === 'weekdays') {
            setRecurrenceFreq('weekly');
            const base = [ 1, 2, 3, 4, 5 ];
            const next = base.includes(dayIndex)
                ? base.filter(d => d !== dayIndex)
                : [ ...base, dayIndex ].sort((a, b) => a - b);

            setSelectedWeekdays(next.length > 0 ? next : [ dayIndex ]);

            return;
        }

        if (selectedWeekdays.includes(dayIndex)) {
            if (selectedWeekdays.length > 1) {
                setSelectedWeekdays(selectedWeekdays.filter(d => d !== dayIndex));
            }
        } else {
            setSelectedWeekdays([ ...selectedWeekdays, dayIndex ].sort((a, b) => a - b));
        }
    };

    const handleFrequencyChange = (nextFreq: 'daily' | 'weekdays' | 'weekly' | 'monthly') => {
        setRecurrenceFreq(nextFreq);
        if (nextFreq === 'weekdays') {
            setSelectedWeekdays([ 1, 2, 3, 4, 5 ]);
        }
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError(null);

        if (!title.trim()) {
            setError('Meeting topic cannot be empty');

            return;
        }

        if (!accessToken) {
            return;
        }
        setSaving(true);

        try {
            const scheduledAtIso = date && time ? new Date(`${date}T${time}:00`).toISOString() : undefined;
            const isSingleOccurrenceEdit = isRecurring && scope === 'occurrence' && Boolean(nextOccurrence?.id);

            const payload: IUpdateMeetingDTO = {
                title: title.trim(),
                description: description.trim() || undefined,
                scheduledAt: scheduledAtIso,
                durationMinutes: Number(durationMinutes),
                timezone,
                settings: {
                    passcodeEnabled,
                    passcode: passcodeEnabled && passcode ? passcode : undefined,
                    waitingRoomEnabled,
                    joinBeforeHost,
                    muteOnEntry,
                    allowScreenSharing,
                    allowParticipantsUnmute,
                    allowRecording,
                    allowChat,
                    allowReactions
                },
                scope: isSingleOccurrenceEdit ? 'occurrence' : 'series',
                ...(isSingleOccurrenceEdit && nextOccurrence?.id ? { occurrenceId: nextOccurrence.id } : {})
            };

            if (isRecurring && !isSingleOccurrenceEdit) {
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

            const res = await authApiClient.updateMeeting(meetingId, payload, accessToken);

            onUpdated(res.meeting);
        } catch (err: any) {
            setError(err.message || 'Failed to save changes');
        } finally {
            setSaving(false);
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

    const weekdays = [
        { label: 'Su', name: 'Sunday', value: 0 },
        { label: 'Mo', name: 'Monday', value: 1 },
        { label: 'Tu', name: 'Tuesday', value: 2 },
        { label: 'We', name: 'Wednesday', value: 3 },
        { label: 'Th', name: 'Thursday', value: 4 },
        { label: 'Fr', name: 'Friday', value: 5 },
        { label: 'Sa', name: 'Saturday', value: 6 }
    ];

    const timezoneExists = COMMON_TIMEZONES.some(tz => tz.value === timezone);
    const activeDayLabels = (recurrenceFreq === 'weekdays' ? [ 1, 2, 3, 4, 5 ] : selectedWeekdays)
        .map(d => DAY_INDEX_SHORT[d])
        .join(', ');

    const isEditingSingleOccurrence = isRecurring && scope === 'occurrence' && Boolean(nextOccurrence?.id);

    const recurrenceUnit = recurrenceFreq === 'weekly'
        ? 'week(s)'
        : recurrenceFreq === 'daily'
            ? 'day(s)'
            : 'month(s)';

    return (
        <div className = 'faceonn-schedule-container'>
            <div className = 'faceonn-schedule-header'>
                <button
                    className = 'schedule-btn-back'
                    onClick = { onBack }
                    type = 'button'>
                    <ArrowLeft size = { 15 } />
                    <span>Back to Meeting Details</span>
                </button>
                <div className = 'schedule-header-title'>
                    <h2>Edit meeting</h2>
                    <p>Update topic, schedule, recurring days, and room access settings.</p>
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
                <div className = 'schedule-main-column'>
                    {/* Card 1: Meeting Details & Recurrence */}
                    <div className = 'schedule-card-section'>
                        <div className = 'section-title-wrap'>
                            <div className = 'section-icon-box'>
                                <Calendar size = { 16 } />
                            </div>
                            <div className = 'section-title-text'>
                                <h3>Meeting details &amp; schedule</h3>
                                <span>Topic, date, duration, timezone, and recurring schedule</span>
                            </div>
                        </div>

                        {isRecurring && nextOccurrence && (
                            <div className = 'schedule-input-group'>
                                <label>Update scope</label>
                                <div className = 'schedule-radio-cards'>
                                    <label className = { `schedule-radio-card ${scope === 'series' ? 'selected' : ''}` }>
                                        <input
                                            checked = { scope === 'series' }
                                            name = 'editScope'
                                            onChange = { () => setScope('series') }
                                            type = 'radio' />
                                        <div>
                                            <strong>Entire recurring series</strong>
                                            <span>Edit recurring days, pattern, topic, and settings</span>
                                        </div>
                                    </label>
                                    <label className = { `schedule-radio-card ${scope === 'occurrence' ? 'selected' : ''}` }>
                                        <input
                                            checked = { scope === 'occurrence' }
                                            name = 'editScope'
                                            onChange = { () => setScope('occurrence') }
                                            type = 'radio' />
                                        <div>
                                            <strong>Next occurrence only (#{nextOccurrence.occurrenceNumber})</strong>
                                            <span>Reschedule date or duration for this single session</span>
                                        </div>
                                    </label>
                                </div>
                            </div>
                        )}

                        {!isEditingSingleOccurrence && (
                            <>
                                <div className = 'schedule-input-group'>
                                    <label htmlFor = 'edit-topic'>
                                        Topic <span className = 'req'>*</span>
                                    </label>
                                    <input
                                        className = 'schedule-input-text'
                                        id = 'edit-topic'
                                        maxLength = { 200 }
                                        onChange = { e => setTitle(e.target.value) }
                                        required = { true }
                                        type = 'text'
                                        value = { title } />
                                </div>

                                <div className = 'schedule-input-group'>
                                    <label htmlFor = 'edit-description'>Agenda or notes</label>
                                    <textarea
                                        className = 'schedule-input-textarea'
                                        id = 'edit-description'
                                        onChange = { e => setDescription(e.target.value) }
                                        rows = { 2 }
                                        value = { description } />
                                </div>
                            </>
                        )}

                        <div className = 'schedule-grid-2'>
                            <div className = 'schedule-input-group'>
                                <label htmlFor = 'edit-date'>Date</label>
                                <input
                                    className = 'schedule-input-text'
                                    id = 'edit-date'
                                    onChange = { e => setDate(e.target.value) }
                                    required = { true }
                                    type = 'date'
                                    value = { date } />
                            </div>

                            <div className = 'schedule-input-group'>
                                <label htmlFor = 'edit-time'>Start time</label>
                                <input
                                    className = 'schedule-input-text'
                                    id = 'edit-time'
                                    onChange = { e => setTime(e.target.value) }
                                    required = { true }
                                    type = 'time'
                                    value = { time } />
                            </div>
                        </div>

                        <div className = 'schedule-grid-2'>
                            <div className = 'schedule-input-group'>
                                <label htmlFor = 'edit-duration'>Duration</label>
                                {!isCustomDuration ? (
                                    <select
                                        className = 'schedule-input-select'
                                        id = 'edit-duration'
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
                                            id = 'edit-duration'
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

                            {!isEditingSingleOccurrence && (
                                <div className = 'schedule-input-group'>
                                    <label htmlFor = 'edit-timezone'>Timezone</label>
                                    <select
                                        className = 'schedule-input-select'
                                        id = 'edit-timezone'
                                        onChange = { e => setTimezone(e.target.value) }
                                        value = { timezone }>
                                        {!timezoneExists && (
                                            <option value = { timezone }>{timezone}</option>
                                        )}
                                        {COMMON_TIMEZONES.map(tz => (
                                            <option
                                                key = { tz.value }
                                                value = { tz.value }>
                                                {tz.offset} — {tz.label}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            )}
                        </div>

                        {/* Recurrence Days & Pattern Editor */}
                        {isRecurring && !isEditingSingleOccurrence && (
                            <div className = 'schedule-recurrence-box'>
                                <div className = 'schedule-recurrence-head'>
                                    <Repeat size = { 14 } />
                                    <span>Recurring schedule</span>
                                </div>

                                <div className = 'schedule-grid-2'>
                                    <div className = 'schedule-input-group'>
                                        <label>Frequency</label>
                                        <select
                                            className = 'schedule-input-select'
                                            onChange = { e => handleFrequencyChange(e.target.value as any) }
                                            value = { recurrenceFreq }>
                                            <option value = 'daily'>Daily</option>
                                            <option value = 'weekdays'>Every Weekday (Mon–Fri)</option>
                                            <option value = 'weekly'>Weekly (Custom days)</option>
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

                                {(recurrenceFreq === 'weekly' || recurrenceFreq === 'weekdays') && (
                                    <div
                                        className = 'schedule-input-group'
                                        style = {{ marginTop: '10px' }}>
                                        <label>
                                            Occurs on {recurrenceFreq === 'weekdays' ? '(click any day to customize)' : ''}
                                        </label>
                                        <div className = 'weekday-chips-row'>
                                            {weekdays.map(day => {
                                                const isActive = recurrenceFreq === 'weekdays'
                                                    ? day.value >= 1 && day.value <= 5
                                                    : selectedWeekdays.includes(day.value);

                                                return (
                                                    <button
                                                        className = { `weekday-chip ${isActive ? 'active' : ''}` }
                                                        key = { day.value }
                                                        onClick = { () => toggleWeekday(day.value) }
                                                        title = { day.name }
                                                        type = 'button'>
                                                        {day.label}
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    </div>
                                )}

                                {recurrenceFreq === 'monthly' && (
                                    <div
                                        className = 'schedule-grid-2'
                                        style = {{ marginTop: '10px' }}>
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
                                    style = {{ marginTop: '10px' }}>
                                    <div
                                        className = 'schedule-input-group'
                                        style = {{ marginBottom: 0 }}>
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
                                        <div
                                            className = 'schedule-input-group'
                                            style = {{ marginBottom: 0 }}>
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

                    {/* Card 2: Security & Permissions */}
                    {!isEditingSingleOccurrence && (
                        <>
                            <div className = 'schedule-card-section'>
                                <div className = 'section-title-wrap'>
                                    <div className = 'section-icon-box'>
                                        <ShieldCheck size = { 16 } />
                                    </div>
                                    <div className = 'section-title-text'>
                                        <h3>Access &amp; security</h3>
                                        <span>Passcode, waiting room, and entry rules</span>
                                    </div>
                                </div>

                                <div className = 'schedule-switch-row'>
                                    <div className = 'switch-info'>
                                        <strong>Require passcode</strong>
                                        <span>Protect this meeting with an entry passcode.</span>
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
                                                placeholder = 'Leave blank to keep existing passcode'
                                                type = { showPasscode ? 'text' : 'password' }
                                                value = { passcode } />
                                            <button
                                                aria-label = { showPasscode ? 'Hide passcode' : 'Show passcode' }
                                                className = 'passcode-icon-btn'
                                                onClick = { () => setShowPasscode(!showPasscode) }
                                                type = 'button'>
                                                {showPasscode ? <EyeOff size = { 15 } /> : <Eye size = { 15 } />}
                                            </button>
                                        </div>
                                    </div>
                                )}

                                <div className = 'schedule-switch-row'>
                                    <div className = 'switch-info'>
                                        <strong>Waiting room</strong>
                                        <span>Participants wait in the lobby for host admission.</span>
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
                                        <strong>Allow join before host</strong>
                                        <span>Let participants enter the room before the host arrives.</span>
                                    </div>
                                    <label className = 'faceonn-switch'>
                                        <input
                                            checked = { joinBeforeHost }
                                            onChange = { e => setJoinBeforeHost(e.target.checked) }
                                            type = 'checkbox' />
                                        <span className = 'slider round' />
                                    </label>
                                </div>
                            </div>

                            <div className = 'schedule-card-section'>
                                <div className = 'section-title-wrap'>
                                    <div className = 'section-icon-box'>
                                        <Sliders size = { 16 } />
                                    </div>
                                    <div className = 'section-title-text'>
                                        <h3>Media &amp; permissions</h3>
                                        <span>Default audio behavior and participant capabilities</span>
                                    </div>
                                </div>

                                <div className = 'schedule-switch-row'>
                                    <div className = 'switch-info'>
                                        <strong>Mute participants on entry</strong>
                                        <span>Automatically mute attendees when they join the call.</span>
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
                                        <span>Permit participants to share screens during the call.</span>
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
                                        <span>Let attendees toggle their microphone during the meeting.</span>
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
                                        <span>Enable group chat and interactive reactions.</span>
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
                        </>
                    )}
                </div>

                {/* Sticky Save Panel */}
                <div className = 'schedule-summary-column'>
                    <div className = 'schedule-summary-card'>
                        <div className = 'summary-eyebrow'>EDIT SUMMARY</div>
                        <div className = 'summary-title'>{title || 'Untitled Meeting'}</div>

                        <div className = 'summary-meta-list'>
                            <div className = 'summary-meta-row'>
                                <Clock size = { 14 } />
                                <span>{date} at {time} · {durationMinutes}m</span>
                            </div>
                            <div className = 'summary-meta-row'>
                                <Globe size = { 14 } />
                                <span>{timezone}</span>
                            </div>
                            {isRecurring && !isEditingSingleOccurrence && (
                                <div className = 'summary-meta-row'>
                                    <Repeat size = { 14 } />
                                    <span>
                                        {recurrenceFreq === 'weekly' || recurrenceFreq === 'weekdays'
                                            ? `Every ${recurrenceInterval > 1 && recurrenceFreq === 'weekly' ? `${recurrenceInterval} weeks on ` : ''}${activeDayLabels}`
                                            : `Repeats ${recurrenceFreq}${recurrenceInterval > 1 ? ` (every ${recurrenceInterval})` : ''}`}
                                    </span>
                                </div>
                            )}
                        </div>

                        {!isEditingSingleOccurrence && (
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
                        )}

                        <div className = 'summary-actions'>
                            <button
                                className = 'schedule-btn-submit'
                                disabled = { saving }
                                type = 'submit'>
                                {saving ? 'Saving...' : 'Save changes'}
                            </button>
                            <button
                                className = 'schedule-btn-cancel-flat'
                                disabled = { saving }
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
