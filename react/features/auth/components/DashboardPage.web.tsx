/* eslint-disable react/jsx-no-bind, react-native/no-inline-styles, @stylistic/max-statements-per-line */
import {
    AlertTriangle,
    Bell,
    Building2,
    Calendar,
    CalendarPlus,
    Check,
    ChevronDown,
    Clock,
    Copy,
    Film,
    Home,
    KeyRound,
    LayoutGrid,
    Link2,
    Lock,
    LogIn,
    LogOut,
    Moon,
    Repeat,
    Settings,
    Shield,
    Sun,
    User,
    UserPlus,
    Video,
    X,
    Zap
} from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';

import { IReduxState } from '../../app/types';
import { StandaloneWhiteboardsHub } from '../../collab-whiteboard/components/StandaloneWhiteboardsHub';
import { createMeeting, logout } from '../actions';
import { authApiClient } from '../api';
import { getAccessToken, getAuthUser, isAdminUser } from '../functions';
import { IMeeting, IScheduleMeetingResponse } from '../types';
import { getRelativeMeetingTime } from '../utils/calendar';

import AdminOnboardingView from './AdminOnboardingView.web';
import EditMeetingView from './EditMeetingView.web';
import MeetingDetailsView from './MeetingDetailsView.web';
import PasscodePromptModal from './PasscodePromptModal.web';
import ScheduleConfirmationView from './ScheduleConfirmationView.web';
import ScheduleMeetingView from './ScheduleMeetingView.web';

export default function DashboardPage() {
    const dispatch = useDispatch();
    const user = useSelector((state: IReduxState) => getAuthUser(state));
    const accessToken = useSelector((state: IReduxState) => getAccessToken(state));
    const isAdmin = useSelector((state: IReduxState) => isAdminUser(state));

    const [ activeTab, setActiveTab ] = useState<'home' | 'meetings' | 'whiteboards' | 'recordings' | 'users' | 'settings' | 'profile'>('home');
    const [ meetingsSubTab, setMeetingsSubTab ] = useState<'upcoming' | 'previous' | 'personal'>('upcoming');
    const [ meetingsViewMode, setMeetingsViewMode ] = useState<'list' | 'schedule' | 'confirmation' | 'details' | 'edit'>('list');
    const [ selectedMeetingId, setSelectedMeetingId ] = useState<string | null>(null);
    const [ scheduleResult, setScheduleResult ] = useState<IScheduleMeetingResponse | null>(null);

    const [ joinInput, setJoinInput ] = useState('');
    const [ showJoinModal, setShowJoinModal ] = useState(false);
    const [ showUserDropdown, setShowUserDropdown ] = useState(false);
    const [ showNotifications, setShowNotifications ] = useState(false);
    const [ showMeetingsTabDropdown, setShowMeetingsTabDropdown ] = useState(false);
    const [ isCreating, setIsCreating ] = useState(false);
    const [ createError, setCreateError ] = useState<string | null>(null);

    // Meetings list state
    const [ upcomingMeetings, setUpcomingMeetings ] = useState<IMeeting[]>([]);
    const [ pastMeetings, setPastMeetings ] = useState<IMeeting[]>([]);
    const [ loadingUpcoming, setLoadingUpcoming ] = useState(false);
    const [ loadingPast, setLoadingPast ] = useState(false);

    // Cancel modal state from list
    const [ meetingToCancel, setMeetingToCancel ] = useState<IMeeting | null>(null);
    const [ cancelScope, setCancelScope ] = useState<'occurrence' | 'series'>('occurrence');
    const [ cancelling, setCancelling ] = useState(false);

    // Passcode modal state
    const [ passcodeModalRoom, setPasscodeModalRoom ] = useState<string | null>(null);
    const [ passcodeModalError ] = useState<string | null>(null);

    // Copy toast indicator
    const [ copiedId, setCopiedId ] = useState<string | null>(null);

    // Dark/Light theme toggle
    const [ theme, setTheme ] = useState<'light' | 'dark'>(() => {
        try {
            return localStorage.getItem('faceonn_dash_theme') === 'dark' ? 'dark' : 'light';
        } catch (_) {
            return 'light';
        }
    });

    // Parse URL error if redirected from meeting room
    const [ urlBannerError, setUrlBannerError ] = useState<string | null>(null);

    const userMenuRef = useRef<HTMLDivElement | null>(null);
    const notificationsRef = useRef<HTMLDivElement | null>(null);
    const meetingsDropdownRef = useRef<HTMLDivElement | null>(null);

    useEffect(() => {
        try {
            const params = new URLSearchParams(window.location.search);
            const err = params.get('error');

            if (err) {
                setUrlBannerError(decodeURIComponent(err));
                window.history.replaceState({}, document.title, window.location.pathname);
            }
        } catch (_) {}
    }, []);

    useEffect(() => {
        document.documentElement.classList.add('faceonn-dash-html');
        document.body.classList.add('faceonn-dash-body');
        document.title = 'Faceonn — Dashboard';

        if (theme === 'dark') {
            document.documentElement.classList.add('theme-dark');
            document.body.classList.add('theme-dark');
        } else {
            document.documentElement.classList.remove('theme-dark');
            document.body.classList.remove('theme-dark');
        }

        try {
            localStorage.setItem('faceonn_dash_theme', theme);
        } catch (_) {}

        return () => {
            document.documentElement.classList.remove('faceonn-dash-html', 'theme-dark');
            document.body.classList.remove('faceonn-dash-body', 'theme-dark');
        };
    }, [ theme ]);

    useEffect(() => {
        const handleOutsideClick = (event: MouseEvent) => {
            const target = event.target as Node;

            if (userMenuRef.current && !userMenuRef.current.contains(target)) {
                setShowUserDropdown(false);
            }
            if (notificationsRef.current && !notificationsRef.current.contains(target)) {
                setShowNotifications(false);
            }
            if (meetingsDropdownRef.current && !meetingsDropdownRef.current.contains(target)) {
                setShowMeetingsTabDropdown(false);
            }
        };

        document.addEventListener('mousedown', handleOutsideClick);

        return () => document.removeEventListener('mousedown', handleOutsideClick);
    }, []);

    const sortUpcomingMeetings = (meetings: IMeeting[]) => {
        const now = Date.now();
        const freshInstantMs = 2 * 60 * 60 * 1000;

        return [ ...meetings ].sort((a, b) => {
            const isFreshInstant = (m: IMeeting) =>
                !m.isScheduled && (now - new Date(m.createdAt).getTime()) <= freshInstantMs;
            const isPriorityUpcoming = (m: IMeeting) =>
                Boolean(m.isScheduled && m.scheduledAt) || isFreshInstant(m);

            const aPriority = isPriorityUpcoming(a);
            const bPriority = isPriorityUpcoming(b);

            if (aPriority && !bPriority) {
                return -1;
            }
            if (!aPriority && bPriority) {
                return 1;
            }

            const timeA = new Date(a.scheduledAt || a.createdAt).getTime();
            const timeB = new Date(b.scheduledAt || b.createdAt).getTime();

            return aPriority ? timeA - timeB : timeB - timeA;
        });
    };

    const fetchUpcomingMeetings = () => {
        if (!accessToken) return;
        setLoadingUpcoming(true);
        authApiClient
            .getUpcomingMeetings(accessToken)
            .then(data => {
                if (data?.meetings) {
                    setUpcomingMeetings(sortUpcomingMeetings(data.meetings));
                }
            })
            .catch(() => undefined)
            .finally(() => setLoadingUpcoming(false));
    };

    const fetchPastMeetings = () => {
        if (!accessToken) return;
        setLoadingPast(true);
        authApiClient
            .getPastMeetings(accessToken)
            .then(data => {
                if (data?.meetings) {
                    setPastMeetings(data.meetings);
                }
            })
            .catch(() => undefined)
            .finally(() => setLoadingPast(false));
    };

    useEffect(() => {
        if (accessToken) {
            fetchUpcomingMeetings();
            fetchPastMeetings();
        }
    }, [ accessToken ]);

    const handleCreateMeeting = async () => {
        setIsCreating(true);
        setCreateError(null);
        try {
            await dispatch(createMeeting('Faceonn Instant Meeting') as any);
        } catch (err: any) {
            setCreateError(err.message || 'Failed to create meeting');
            setIsCreating(false);
        }
    };

    const handleJoinSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        const input = joinInput.trim();

        if (!input) return;

        let room = input;

        try {
            if (input.includes('/')) {
                const url = new URL(input.startsWith('http') ? input : `https://${input}`);

                room = url.pathname.replace(/^\/+/, '');
            }
        } catch (_) {}

        window.location.href = `/${encodeURIComponent(room)}`;
    };

    const handleCopyText = (text: string, id: string) => {
        navigator.clipboard?.writeText(text);
        setCopiedId(id);
        setTimeout(() => setCopiedId(prev => (prev === id ? null : prev)), 2000);
    };

    const handleCopyMeetingLink = (roomId: string, id: string) => {
        handleCopyText(`${window.location.origin}/${roomId}`, id);
    };

    const handleStartOrJoinMeeting = async (meeting: IMeeting) => {
        const isHost = Boolean(
            user?.id && (meeting.ownerId === user?.id || (meeting.alternativeHostIds?.includes(user?.id)))
        );

        if (accessToken && isHost && meeting.isScheduled && meeting.status === 'scheduled') {
            try {
                await authApiClient.startMeeting(meeting.id, accessToken);
            } catch (_) {
                // Fall through to room page which handles state cleanly
            }
        }
        window.location.href = `/${meeting.roomId}`;
    };

    const handleConfirmCancelFromList = async () => {
        if (!meetingToCancel || !accessToken) return;
        setCancelling(true);
        try {
            await authApiClient.cancelMeeting(meetingToCancel.id, accessToken, cancelScope);
            setMeetingToCancel(null);
            fetchUpcomingMeetings();
            fetchPastMeetings();
        } catch (err: any) {
            alert(err.message || 'Failed to cancel meeting');
        } finally {
            setCancelling(false);
        }
    };

    const handleOpenSchedule = () => {
        setActiveTab('meetings');
        setMeetingsViewMode('schedule');
    };

    const handleOpenMeetingDetails = (meetingId: string) => {
        setSelectedMeetingId(meetingId);
        setActiveTab('meetings');
        setMeetingsViewMode('details');
    };

    const handleLogout = () => {
        dispatch(logout() as any);
    };

    const displayName = user?.name || user?.email?.split('@')[0] || 'User';

    const getInitials = (name?: string | null) => {
        if (!name) return 'U';
        const parts = name.trim().split(/\s+/);

        if (parts.length >= 2) {
            return (parts[0][0] + parts[1][0]).toUpperCase();
        }

        return name.slice(0, 2).toUpperCase();
    };

    const userInitials = getInitials(displayName);
    const pmi = user?.pmi || (user?.id ? `pmi-${user.id.slice(0, 8)}` : 'my-personal-room');

    const todayFormatted = new Date().toLocaleDateString('en-US', {
        weekday: 'long',
        month: 'short',
        day: 'numeric'
    });

    const tabLabelMap: Record<typeof activeTab, string> = {
        home: 'Overview',
        meetings: 'Meetings',
        whiteboards: 'Whiteboards',
        recordings: 'Recordings',
        users: 'Onboard Users',
        settings: 'Settings',
        profile: 'Profile'
    };

    const isMeetingHost = (meeting: IMeeting) => Boolean(
        user?.id && (meeting.ownerId === user.id || (meeting.alternativeHostIds?.includes(user.id)))
    );

    return (
        <div className = { `faceonn-dash-layout theme-${theme}` }>
            {/* Left Sidebar */}
            <aside className = 'faceonn-dash-sidebar'>
                <div className = 'faceonn-dash-sidebar-top'>
                    {/* Brand Wordmark */}
                    <a
                        className = 'faceonn-dash-brand'
                        href = '/dashboard'
                        onClick = { e => {
                            e.preventDefault();
                            setActiveTab('home');
                            setMeetingsViewMode('list');
                        } }>
                        <img
                            alt = ''
                            className = 'faceonn-dash-logo-mark'
                            src = 'images/app-icon-no-text.png' />
                        <div className = 'faceonn-dash-brand-text'>
                            <span className = 'faceonn-dash-wordmark'>Faceonn</span>
                            {user?.organizationName && (
                                <span className = 'faceonn-dash-org-sub'>{user.organizationName}</span>
                            )}
                        </div>
                    </a>

                    {/* Primary Navigation */}
                    <div className = 'faceonn-dash-nav-group'>
                        <div className = 'faceonn-dash-nav-label'>Workspace</div>
                        <nav className = 'faceonn-dash-nav'>
                            <button
                                className = { `faceonn-dash-nav-item ${activeTab === 'home' ? 'active' : ''}` }
                                onClick = { () => {
                                    setActiveTab('home');
                                    setMeetingsViewMode('list');
                                } }
                                type = 'button'>
                                <Home
                                    size = { 17 }
                                    strokeWidth = { 2 } />
                                <span>Home</span>
                            </button>

                            <button
                                className = { `faceonn-dash-nav-item ${activeTab === 'meetings' ? 'active' : ''}` }
                                onClick = { () => {
                                    setActiveTab('meetings');
                                    setMeetingsViewMode('list');
                                } }
                                type = 'button'>
                                <Calendar
                                    size = { 17 }
                                    strokeWidth = { 2 } />
                                <span>Meetings</span>
                                {upcomingMeetings.length > 0 && (
                                    <span className = 'faceonn-nav-count'>{upcomingMeetings.length}</span>
                                )}
                            </button>

                            <button
                                className = { `faceonn-dash-nav-item ${activeTab === 'whiteboards' ? 'active' : ''}` }
                                onClick = { () => {
                                    setActiveTab('whiteboards');
                                    setMeetingsViewMode('list');
                                } }
                                type = 'button'>
                                <LayoutGrid
                                    size = { 17 }
                                    strokeWidth = { 2 } />
                                <span>Whiteboards</span>
                            </button>

                            <button
                                className = { `faceonn-dash-nav-item ${activeTab === 'recordings' ? 'active' : ''}` }
                                onClick = { () => {
                                    setActiveTab('recordings');
                                    setMeetingsViewMode('list');
                                } }
                                type = 'button'>
                                <Film
                                    size = { 17 }
                                    strokeWidth = { 2 } />
                                <span>Recordings</span>
                            </button>
                        </nav>
                    </div>

                    {isAdmin && (
                        <div className = 'faceonn-dash-nav-group'>
                            <div className = 'faceonn-dash-nav-label'>Administration</div>
                            <nav className = 'faceonn-dash-nav'>
                                <a
                                    className = 'faceonn-dash-nav-item'
                                    href = '/admin'>
                                    <Shield
                                        size = { 17 }
                                        strokeWidth = { 2 } />
                                    <span>Admin Control Center</span>
                                </a>

                                <button
                                    className = { `faceonn-dash-nav-item ${activeTab === 'users' ? 'active' : ''}` }
                                    onClick = { () => {
                                        setActiveTab('users');
                                        setMeetingsViewMode('list');
                                    } }
                                    type = 'button'>
                                    <UserPlus
                                        size = { 17 }
                                        strokeWidth = { 2 } />
                                    <span>Onboard Users</span>
                                </button>
                            </nav>
                        </div>
                    )}

                    <div className = 'faceonn-dash-nav-group'>
                        <div className = 'faceonn-dash-nav-label'>Preferences</div>
                        <nav className = 'faceonn-dash-nav'>
                            <button
                                className = { `faceonn-dash-nav-item ${activeTab === 'settings' ? 'active' : ''}` }
                                onClick = { () => {
                                    setActiveTab('settings');
                                    setMeetingsViewMode('list');
                                } }
                                type = 'button'>
                                <Settings
                                    size = { 17 }
                                    strokeWidth = { 2 } />
                                <span>Settings</span>
                            </button>

                            <button
                                className = { `faceonn-dash-nav-item ${activeTab === 'profile' ? 'active' : ''}` }
                                onClick = { () => {
                                    setActiveTab('profile');
                                    setMeetingsViewMode('list');
                                } }
                                type = 'button'>
                                <User
                                    size = { 17 }
                                    strokeWidth = { 2 } />
                                <span>Profile</span>
                            </button>
                        </nav>
                    </div>
                </div>

                {/* Clean Sidebar Footer */}
                <div className = 'faceonn-dash-sidebar-bottom'>
                    <div className = 'faceonn-dash-pmi-chip'>
                        <div className = 'pmi-chip-row'>
                            <span className = 'pmi-chip-label'>Personal room</span>
                            <button
                                className = 'pmi-chip-copy'
                                onClick = { () => handleCopyText(`${window.location.origin}/${pmi}`, 'sidebar-pmi') }
                                title = 'Copy personal room URL'
                                type = 'button'>
                                {copiedId === 'sidebar-pmi' ? <Check size = { 13 } /> : <Copy size = { 13 } />}
                            </button>
                        </div>
                        <a
                            className = 'pmi-chip-code'
                            href = { `/${pmi}` }>{pmi}</a>
                    </div>

                    <div
                        aria-label = 'Color theme'
                        className = 'faceonn-dash-theme-toggle'
                        role = 'group'>
                        <button
                            aria-label = 'Light mode'
                            className = { `theme-pill-btn ${theme === 'light' ? 'active' : ''}` }
                            onClick = { () => setTheme('light') }
                            type = 'button'>
                            <Sun size = { 14 } />
                            <span>Light</span>
                        </button>
                        <button
                            aria-label = 'Dark mode'
                            className = { `theme-pill-btn ${theme === 'dark' ? 'active' : ''}` }
                            onClick = { () => setTheme('dark') }
                            type = 'button'>
                            <Moon size = { 14 } />
                            <span>Dark</span>
                        </button>
                    </div>
                </div>
            </aside>

            {/* Main Content Shell */}
            <main className = 'faceonn-dash-main'>
                {/* Top Header Bar */}
                <header className = 'faceonn-dash-topbar'>
                    <div className = 'faceonn-dash-topbar-left'>
                        <span className = 'topbar-breadcrumb-brand'>Faceonn</span>
                        <span className = 'topbar-breadcrumb-sep'>/</span>
                        <span className = 'topbar-breadcrumb-page'>{tabLabelMap[activeTab]}</span>
                        <span className = 'topbar-date-pill'>{todayFormatted}</span>
                    </div>

                    <div className = 'faceonn-dash-topbar-right'>
                        {/* Notifications Popover */}
                        <div
                            className = 'faceonn-dash-notif-wrap'
                            ref = { notificationsRef }>
                            <button
                                aria-label = 'Notifications'
                                className = 'faceonn-dash-bell-btn'
                                onClick = { () => setShowNotifications(prev => !prev) }
                                type = 'button'>
                                <Bell
                                    size = { 18 }
                                    strokeWidth = { 2 } />
                                {upcomingMeetings.length > 0 && <span className = 'bell-badge-dot' />}
                            </button>

                            {showNotifications && (
                                <div className = 'faceonn-dash-notif-popover'>
                                    <div className = 'notif-popover-header'>
                                        <span>Notifications</span>
                                        <span className = 'notif-popover-count'>{upcomingMeetings.length}</span>
                                    </div>
                                    {upcomingMeetings.length === 0 ? (
                                        <div className = 'notif-popover-empty'>
                                            You&apos;re all caught up. Scheduled meeting reminders will appear here.
                                        </div>
                                    ) : (
                                        <div className = 'notif-popover-list'>
                                            {upcomingMeetings.slice(0, 3).map(m => {
                                                const rel = getRelativeMeetingTime(m.scheduledAt, m.timezone);

                                                return (
                                                    <button
                                                        className = 'notif-popover-item'
                                                        key = { m.id }
                                                        onClick = { () => {
                                                            setShowNotifications(false);
                                                            handleOpenMeetingDetails(m.id);
                                                        } }
                                                        type = 'button'>
                                                        <div className = 'notif-item-title'>{m.title}</div>
                                                        <div className = 'notif-item-meta'>
                                                            <span>{rel.label}</span>
                                                            <span>·</span>
                                                            <span className = 'mono'>{m.roomId}</span>
                                                        </div>
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>

                        {/* User Profile Menu */}
                        <div
                            className = 'faceonn-dash-user-dropdown-wrapper'
                            ref = { userMenuRef }>
                            <button
                                className = 'faceonn-dash-user-pill'
                                onClick = { () => setShowUserDropdown(prev => !prev) }
                                type = 'button'>
                                <span className = 'faceonn-dash-user-avatar'>{userInitials}</span>
                                <span className = 'faceonn-dash-user-name'>{displayName}</span>
                                <ChevronDown
                                    className = 'chevron-icon'
                                    size = { 14 } />
                            </button>

                            {showUserDropdown && (
                                <div
                                    className = 'faceonn-dash-menu-dropdown'
                                    onClick = { () => setShowUserDropdown(false) }>
                                    <div className = 'faceonn-dash-menu-header'>
                                        <div className = 'menu-header-name'>{displayName}</div>
                                        <div className = 'menu-header-email'>{user?.email}</div>
                                        {user?.organizationName && (
                                            <div className = 'menu-header-org'>
                                                <Building2 size = { 12 } />
                                                <span>
                                                    {user.organizationName}
                                                    {user.orgRole ? ` · ${user.orgRole.replace('_', ' ')}` : ''}
                                                </span>
                                            </div>
                                        )}
                                    </div>
                                    {isAdmin && (
                                        <a
                                            className = 'faceonn-dash-menu-item admin-link'
                                            href = '/admin'>
                                            <Shield size = { 15 } />
                                            <span>Admin Control Center</span>
                                        </a>
                                    )}
                                    <button
                                        className = 'faceonn-dash-menu-item'
                                        onClick = { () => setActiveTab('profile') }
                                        type = 'button'>
                                        <User size = { 15 } />
                                        <span>My Profile</span>
                                    </button>
                                    <button
                                        className = 'faceonn-dash-menu-item'
                                        onClick = { () => setActiveTab('settings') }
                                        type = 'button'>
                                        <Settings size = { 15 } />
                                        <span>Settings</span>
                                    </button>
                                    <button
                                        className = 'faceonn-dash-menu-item logout'
                                        onClick = { handleLogout }
                                        type = 'button'>
                                        <LogOut size = { 15 } />
                                        <span>Sign Out</span>
                                    </button>
                                </div>
                            )}
                        </div>
                    </div>
                </header>

                {urlBannerError && (
                    <div
                        className = 'schedule-error-banner'
                        style = {{ margin: '20px 32px 0 32px' }}>
                        <AlertTriangle size = { 16 } />
                        <span>{urlBannerError}</span>
                    </div>
                )}

                {/* Tab: Home */}
                {activeTab === 'home' && (
                    <div className = 'faceonn-dash-body'>
                        {/* Clean Workspace Header */}
                        <div className = 'faceonn-dash-header-row'>
                            <div className = 'faceonn-dash-welcome'>
                                <h1>Welcome back, {displayName}</h1>
                                <p>Start an encrypted call, join a meeting by ID, or manage your schedule.</p>
                            </div>

                            <div className = 'faceonn-dash-header-actions'>
                                <button
                                    className = 'dash-btn-secondary'
                                    onClick = { handleOpenSchedule }
                                    type = 'button'>
                                    <CalendarPlus size = { 16 } />
                                    <span>Schedule</span>
                                </button>
                                <button
                                    className = 'dash-btn-primary'
                                    disabled = { isCreating }
                                    onClick = { handleCreateMeeting }
                                    type = 'button'>
                                    <Video size = { 16 } />
                                    <span>{isCreating ? 'Creating room...' : 'Start instant meeting'}</span>
                                </button>
                            </div>
                        </div>

                        {createError && (
                            <div
                                className = 'schedule-error-banner'
                                style = {{ marginBottom: '20px' }}>
                                <AlertTriangle size = { 16 } />
                                <span>{createError}</span>
                            </div>
                        )}

                        {/* Quick Action Grid */}
                        <div className = 'faceonn-dash-actions-grid'>
                            {/* Card 1: Host a Meeting */}
                            <div className = 'faceonn-dash-card'>
                                <div className = 'dash-action-card-top'>
                                    <div className = 'card-badge-icon blue'>
                                        <Video size = { 18 } />
                                    </div>
                                    <div>
                                        <h2>Host a meeting</h2>
                                        <p>Launch an instant room or send calendar invites for later.</p>
                                    </div>
                                </div>
                                <div className = 'dash-action-card-controls'>
                                    <button
                                        className = 'dash-btn-primary'
                                        disabled = { isCreating }
                                        onClick = { handleCreateMeeting }
                                        type = 'button'>
                                        <Zap size = { 15 } />
                                        <span>{isCreating ? 'Starting...' : 'Instant meeting'}</span>
                                    </button>
                                    <button
                                        className = 'dash-btn-secondary'
                                        onClick = { handleOpenSchedule }
                                        type = 'button'>
                                        <CalendarPlus size = { 15 } />
                                        <span>Schedule</span>
                                    </button>
                                </div>
                            </div>

                            {/* Card 2: Join via Link or ID (Inline Form) */}
                            <div className = 'faceonn-dash-card'>
                                <div className = 'dash-action-card-top'>
                                    <div className = 'card-badge-icon slate'>
                                        <Link2 size = { 18 } />
                                    </div>
                                    <div>
                                        <h2>Join a meeting</h2>
                                        <p>Paste an invitation link or enter a meeting ID to connect.</p>
                                    </div>
                                </div>
                                <form
                                    className = 'dash-inline-join-form'
                                    onSubmit = { handleJoinSubmit }>
                                    <input
                                        aria-label = 'Meeting link or room ID'
                                        className = 'dash-inline-join-input'
                                        onChange = { e => setJoinInput(e.target.value) }
                                        placeholder = 'Room ID or faceonn.com/...'
                                        type = 'text'
                                        value = { joinInput } />
                                    <button
                                        className = 'dash-btn-secondary-strong'
                                        disabled = { !joinInput.trim() }
                                        type = 'submit'>
                                        <LogIn size = { 15 } />
                                        <span>Join</span>
                                    </button>
                                </form>
                            </div>

                            {/* Card 3: Personal Meeting Room (PMI) */}
                            <div className = 'faceonn-dash-card'>
                                <div className = 'dash-action-card-top'>
                                    <div className = 'card-badge-icon emerald'>
                                        <KeyRound size = { 18 } />
                                    </div>
                                    <div>
                                        <h2>Personal room</h2>
                                        <p>Your permanent meeting link, always open for ad-hoc calls.</p>
                                    </div>
                                </div>
                                <div className = 'dash-pmi-controls'>
                                    <div className = 'dash-pmi-id-box'>
                                        <span className = 'mono'>{pmi}</span>
                                        <button
                                            className = 'dash-icon-copy-btn'
                                            onClick = { () => handleCopyText(`${window.location.origin}/${pmi}`, 'home-pmi') }
                                            title = 'Copy personal room link'
                                            type = 'button'>
                                            {copiedId === 'home-pmi' ? <Check size = { 14 } /> : <Copy size = { 14 } />}
                                        </button>
                                    </div>
                                    <button
                                        className = 'dash-btn-secondary'
                                        onClick = { () => {
                                            window.location.href = `/${pmi}`;
                                        } }
                                        type = 'button'>
                                        Open room
                                    </button>
                                </div>
                            </div>
                        </div>

                        {/* Main Workspace Grid: Upcoming Meetings & Recent Sessions */}
                        <div className = 'faceonn-dash-bottom-grid'>
                            {/* Upcoming Meetings */}
                            <section className = 'faceonn-dash-card-white upcoming-meetings-card'>
                                <div className = 'dash-card-header'>
                                    <div className = 'dash-card-title'>
                                        <Calendar size = { 18 } />
                                        <h3>Upcoming meetings</h3>
                                        {upcomingMeetings.length > 0 && (
                                            <span className = 'dash-count-badge'>{upcomingMeetings.length}</span>
                                        )}
                                    </div>
                                    <button
                                        className = 'dash-link-action'
                                        onClick = { () => {
                                            setActiveTab('meetings');
                                            setMeetingsSubTab('upcoming');
                                            setMeetingsViewMode('list');
                                        } }
                                        type = 'button'>
                                        View all
                                    </button>
                                </div>

                                <div className = 'dash-upcoming-body'>
                                    {loadingUpcoming ? (
                                        <div className = 'dash-skeleton-list'>
                                            <div className = 'dash-skeleton-row' />
                                            <div className = 'dash-skeleton-row' />
                                            <div className = 'dash-skeleton-row' />
                                        </div>
                                    ) : upcomingMeetings.length === 0 ? (
                                        <div className = 'dash-empty-state'>
                                            <div className = 'dash-empty-icon-ring'>
                                                <Calendar size = { 20 } />
                                            </div>
                                            <h4>No upcoming meetings</h4>
                                            <p>Schedule a meeting to invite attendees and generate calendar links.</p>
                                            <button
                                                className = 'dash-btn-secondary'
                                                onClick = { handleOpenSchedule }
                                                type = 'button'>
                                                <CalendarPlus size = { 15 } />
                                                <span>Schedule meeting</span>
                                            </button>
                                        </div>
                                    ) : (
                                        <div className = 'dash-meeting-items-list'>
                                            {upcomingMeetings.slice(0, 4).map(m => {
                                                const rel = getRelativeMeetingTime(m.scheduledAt, m.timezone);
                                                const dateObj = m.scheduledAt ? new Date(m.scheduledAt) : new Date(m.createdAt);
                                                const monthStr = dateObj.toLocaleString('en-US', { month: 'short' }).toUpperCase();
                                                const dayStr = dateObj.getDate();
                                                const timeStr = dateObj.toLocaleTimeString('en-US', {
                                                    hour: 'numeric',
                                                    minute: '2-digit'
                                                });
                                                const host = isMeetingHost(m);

                                                return (
                                                    <div
                                                        className = 'dash-meeting-item-row'
                                                        key = { m.id }>
                                                        <div className = 'meeting-row-date-box'>
                                                            <span className = 'date-month'>{monthStr}</span>
                                                            <span className = 'date-day'>{dayStr}</span>
                                                        </div>

                                                        <div className = 'meeting-row-info'>
                                                            <div className = 'meeting-row-title'>
                                                                <button
                                                                    className = 'meeting-row-title-link'
                                                                    onClick = { () => handleOpenMeetingDetails(m.id) }
                                                                    type = 'button'>
                                                                    {m.title}
                                                                </button>
                                                                <span className = { `time-pill ${rel.badgeClass}` }>{rel.label}</span>
                                                                {m.hasPasscode && (
                                                                    <span
                                                                        className = 'meeting-lock-pill'
                                                                        title = 'Passcode protected'>
                                                                        <Lock size = { 11 } />
                                                                    </span>
                                                                )}
                                                            </div>
                                                            <div className = 'meeting-row-room'>
                                                                <span>{timeStr}</span>
                                                                <span className = 'meta-dot'>·</span>
                                                                <span>{m.durationMinutes || 30}m</span>
                                                                <span className = 'meta-dot'>·</span>
                                                                <span className = 'mono'>{m.roomId}</span>
                                                            </div>
                                                        </div>

                                                        <div className = 'meeting-row-actions'>
                                                            <button
                                                                className = 'meeting-row-icon-btn'
                                                                onClick = { () => handleCopyMeetingLink(m.roomId, `up-${m.id}`) }
                                                                title = 'Copy invitation link'
                                                                type = 'button'>
                                                                {copiedId === `up-${m.id}` ? <Check size = { 14 } /> : <Copy size = { 14 } />}
                                                            </button>
                                                            <button
                                                                className = { m.status === 'active' ? 'meeting-row-btn primary' : 'meeting-row-btn' }
                                                                onClick = { () => handleStartOrJoinMeeting(m) }
                                                                type = 'button'>
                                                                {host
                                                                    ? (m.status === 'active' ? 'Rejoin' : 'Start')
                                                                    : 'Join'}
                                                            </button>
                                                        </div>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    )}
                                </div>
                            </section>

                            {/* Recent Sessions (Real Past Meetings) */}
                            <section className = 'faceonn-dash-card-white recent-sessions-card'>
                                <div className = 'dash-card-header'>
                                    <div className = 'dash-card-title'>
                                        <Clock size = { 18 } />
                                        <h3>Recent sessions</h3>
                                    </div>
                                    <button
                                        className = 'dash-link-action'
                                        onClick = { () => {
                                            setActiveTab('meetings');
                                            setMeetingsSubTab('previous');
                                            setMeetingsViewMode('list');
                                        } }
                                        type = 'button'>
                                        History
                                    </button>
                                </div>

                                {loadingPast ? (
                                    <div className = 'dash-skeleton-list'>
                                        <div className = 'dash-skeleton-row' />
                                        <div className = 'dash-skeleton-row' />
                                    </div>
                                ) : pastMeetings.length === 0 ? (
                                    <div className = 'dash-empty-state compact'>
                                        <div className = 'dash-empty-icon-ring'>
                                            <Clock size = { 20 } />
                                        </div>
                                        <h4>No recent sessions</h4>
                                        <p>Completed and cancelled meetings will appear here for quick review.</p>
                                    </div>
                                ) : (
                                    <div className = 'dash-recent-list'>
                                        {pastMeetings.slice(0, 4).map(m => {
                                            const dateObj = m.scheduledAt ? new Date(m.scheduledAt) : new Date(m.createdAt);
                                            const formattedDate = dateObj.toLocaleDateString('en-US', {
                                                month: 'short',
                                                day: 'numeric'
                                            });
                                            const formattedTime = dateObj.toLocaleTimeString('en-US', {
                                                hour: 'numeric',
                                                minute: '2-digit'
                                            });

                                            return (
                                                <button
                                                    className = 'dash-recent-row'
                                                    key = { m.id }
                                                    onClick = { () => handleOpenMeetingDetails(m.id) }
                                                    type = 'button'>
                                                    <div className = 'dash-recent-main'>
                                                        <div className = 'dash-recent-title'>{m.title}</div>
                                                        <div className = 'dash-recent-meta'>
                                                            <span>{formattedDate}, {formattedTime}</span>
                                                            <span className = 'meta-dot'>·</span>
                                                            <span className = 'mono'>{m.roomId}</span>
                                                        </div>
                                                    </div>
                                                    <span className = { `dash-status-tag ${m.status}` }>
                                                        {m.status}
                                                    </span>
                                                </button>
                                            );
                                        })}
                                    </div>
                                )}

                                <div className = 'dash-system-status-bar'>
                                    <span className = 'status-live-dot' />
                                    <span>Encrypted media &amp; calendar sync operational</span>
                                </div>
                            </section>
                        </div>
                    </div>
                )}

                {/* Tab: Meetings */}
                {activeTab === 'meetings' && (
                    <div className = 'faceonn-dash-body'>
                        {meetingsViewMode === 'schedule' && (
                            <ScheduleMeetingView
                                onBack = { () => setMeetingsViewMode('list') }
                                onScheduled = { res => {
                                    setScheduleResult(res);
                                    setMeetingsViewMode('confirmation');
                                    fetchUpcomingMeetings();
                                } } />
                        )}

                        {meetingsViewMode === 'confirmation' && scheduleResult && (
                            <ScheduleConfirmationView
                                onBackToMeetings = { () => setMeetingsViewMode('list') }
                                onViewDetails = { id => {
                                    setSelectedMeetingId(id);
                                    setMeetingsViewMode('details');
                                } }
                                result = { scheduleResult } />
                        )}

                        {meetingsViewMode === 'details' && selectedMeetingId && (
                            <MeetingDetailsView
                                meetingId = { selectedMeetingId }
                                onBack = { () => setMeetingsViewMode('list') }
                                onCancelled = { () => {
                                    setMeetingsViewMode('list');
                                    fetchUpcomingMeetings();
                                    fetchPastMeetings();
                                } }
                                onEdit = { id => {
                                    setSelectedMeetingId(id);
                                    setMeetingsViewMode('edit');
                                } } />
                        )}

                        {meetingsViewMode === 'edit' && selectedMeetingId && (
                            <EditMeetingView
                                meetingId = { selectedMeetingId }
                                onBack = { () => setMeetingsViewMode('details') }
                                onUpdated = { () => {
                                    setMeetingsViewMode('details');
                                    fetchUpcomingMeetings();
                                } } />
                        )}

                        {meetingsViewMode === 'list' && (
                            <>
                                <div
                                    className = 'faceonn-dash-header-row'
                                    style = {{ marginBottom: '20px' }}>
                                    <div
                                        className = 'faceonn-dash-welcome'
                                        style = {{ margin: 0 }}>
                                        <h1>Meetings</h1>
                                        <p>Manage and access all your hosted and scheduled meetings.</p>
                                    </div>

                                    <div style = {{ display: 'flex', gap: '10px', alignItems: 'center' }}>
                                        <button
                                            className = 'dash-btn-primary'
                                            onClick = { handleOpenSchedule }
                                            type = 'button'>
                                            <CalendarPlus size = { 16 } />
                                            <span>Schedule a Meeting</span>
                                        </button>

                                        <div
                                            className = 'new-meeting-dropdown-wrap'
                                            ref = { meetingsDropdownRef }>
                                            <button
                                                className = 'dash-btn-secondary'
                                                onClick = { () => setShowMeetingsTabDropdown(prev => !prev) }
                                                type = 'button'>
                                                <span>+ New Meeting</span>
                                                <ChevronDown size = { 14 } />
                                            </button>

                                            {showMeetingsTabDropdown && (
                                                <div
                                                    className = 'new-meeting-menu'
                                                    style = {{ right: 0, left: 'auto' }}>
                                                    <button
                                                        className = 'meeting-menu-item'
                                                        onClick = { () => {
                                                            setShowMeetingsTabDropdown(false);
                                                            handleOpenSchedule();
                                                        } }
                                                        type = 'button'>
                                                        <span className = 'menu-item-icon'><CalendarPlus size = { 16 } /></span>
                                                        <div className = 'menu-item-text'>
                                                            <strong>Schedule a Meeting</strong>
                                                            <span>Plan ahead and send calendar invites</span>
                                                        </div>
                                                    </button>
                                                    <div className = 'meeting-menu-divider' />
                                                    <button
                                                        className = 'meeting-menu-item'
                                                        disabled = { isCreating }
                                                        onClick = { () => {
                                                            setShowMeetingsTabDropdown(false);
                                                            handleCreateMeeting();
                                                        } }
                                                        type = 'button'>
                                                        <span className = 'menu-item-icon'><Zap size = { 16 } /></span>
                                                        <div className = 'menu-item-text'>
                                                            <strong>Start Instant Meeting</strong>
                                                            <span>{isCreating ? 'Creating Room...' : 'Start a meeting right now'}</span>
                                                        </div>
                                                    </button>
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                </div>

                                {/* Sub Tabs Navigation */}
                                <div className = 'faceonn-sub-tabs'>
                                    <button
                                        className = { `sub-tab-btn ${meetingsSubTab === 'upcoming' ? 'active' : ''}` }
                                        onClick = { () => setMeetingsSubTab('upcoming') }
                                        type = 'button'>
                                        Upcoming Meetings ({upcomingMeetings.length})
                                    </button>
                                    <button
                                        className = { `sub-tab-btn ${meetingsSubTab === 'previous' ? 'active' : ''}` }
                                        onClick = { () => setMeetingsSubTab('previous') }
                                        type = 'button'>
                                        Previous Meetings ({pastMeetings.length})
                                    </button>
                                    <button
                                        className = { `sub-tab-btn ${meetingsSubTab === 'personal' ? 'active' : ''}` }
                                        onClick = { () => setMeetingsSubTab('personal') }
                                        type = 'button'>
                                        Personal Meeting Room (PMI)
                                    </button>
                                </div>

                                {/* Sub-Tab 1: Upcoming Meetings */}
                                {meetingsSubTab === 'upcoming' && (
                                    <div
                                        className = 'faceonn-dash-card-white'
                                        style = {{ padding: '24px' }}>
                                        {loadingUpcoming ? (
                                            <p className = 'dash-muted-text'>Loading upcoming meetings...</p>
                                        ) : upcomingMeetings.length === 0 ? (
                                            <div
                                                className = 'dash-empty-state'
                                                style = {{ padding: '40px 0' }}>
                                                <div className = 'dash-empty-icon-ring'>
                                                    <Calendar size = { 22 } />
                                                </div>
                                                <h4>No upcoming meetings</h4>
                                                <p>Schedule a new meeting to invite colleagues or plan ahead.</p>
                                                <button
                                                    className = 'dash-btn-primary'
                                                    onClick = { handleOpenSchedule }
                                                    style = {{ marginTop: '12px' }}
                                                    type = 'button'>
                                                    Schedule a Meeting Now
                                                </button>
                                            </div>
                                        ) : (
                                            <div style = {{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                                                {upcomingMeetings.map(m => {
                                                    const rel = getRelativeMeetingTime(m.scheduledAt, m.timezone);
                                                    const dateObj = m.scheduledAt ? new Date(m.scheduledAt) : new Date(m.createdAt);
                                                    const monthStr = dateObj.toLocaleString('en-US', { month: 'short' });
                                                    const dayStr = dateObj.getDate();

                                                    return (
                                                        <div
                                                            className = 'dash-rich-meeting-card'
                                                            key = { m.id }>
                                                            <div className = 'meeting-card-left'>
                                                                <div className = 'card-calendar-badge'>
                                                                    <span className = 'badge-month'>{monthStr}</span>
                                                                    <span className = 'badge-day'>{dayStr}</span>
                                                                </div>

                                                                <div className = 'card-text-info'>
                                                                    <div className = 'card-title-row'>
                                                                        <h4
                                                                            onClick = { () => {
                                                                                setSelectedMeetingId(m.id);
                                                                                setMeetingsViewMode('details');
                                                                            } }>
                                                                            {m.title}
                                                                        </h4>
                                                                        <span className = { `time-pill ${rel.badgeClass}` }>{rel.label}</span>
                                                                        {m.hasPasscode && (
                                                                            <span className = 'summary-badge'>
                                                                                <Lock size = { 12 } /> Passcode
                                                                            </span>
                                                                        )}
                                                                        {m.recurrenceRule && (
                                                                            <span className = 'summary-badge'>
                                                                                <Repeat size = { 12 } /> Recurring
                                                                            </span>
                                                                        )}
                                                                    </div>

                                                                    <div className = 'card-meta-row'>
                                                                        <span className = 'meta-time'>
                                                                            {dateObj.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })} · {m.durationMinutes} min
                                                                        </span>
                                                                        <span className = 'meta-id'>ID: {m.roomId}</span>
                                                                    </div>
                                                                </div>
                                                            </div>

                                                            <div className = 'meeting-card-right'>
                                                                <button
                                                                    className = 'schedule-btn-action blue'
                                                                    onClick = { () => handleStartOrJoinMeeting(m) }
                                                                    type = 'button'>
                                                                    {isMeetingHost(m)
                                                                        ? (m.status === 'active' ? 'Rejoin' : 'Start')
                                                                        : 'Join'}
                                                                </button>
                                                                <button
                                                                    className = 'schedule-btn-secondary'
                                                                    onClick = { () => handleCopyMeetingLink(m.roomId, m.id) }
                                                                    type = 'button'>
                                                                    {copiedId === m.id ? 'Copied' : 'Copy Link'}
                                                                </button>
                                                                <button
                                                                    className = 'schedule-btn-secondary'
                                                                    onClick = { () => {
                                                                        setSelectedMeetingId(m.id);
                                                                        setMeetingsViewMode('details');
                                                                    } }
                                                                    type = 'button'>
                                                                    Details
                                                                </button>
                                                                {m.ownerId === user?.id && (
                                                                    <button
                                                                        className = 'schedule-btn-secondary'
                                                                        onClick = { () => {
                                                                            setSelectedMeetingId(m.id);
                                                                            setMeetingsViewMode('edit');
                                                                        } }
                                                                        type = 'button'>
                                                                        Edit
                                                                    </button>
                                                                )}
                                                                {m.ownerId === user?.id && (
                                                                    <button
                                                                        className = 'schedule-btn-danger'
                                                                        onClick = { () => setMeetingToCancel(m) }
                                                                        type = 'button'>
                                                                        Cancel
                                                                    </button>
                                                                )}
                                                            </div>
                                                        </div>
                                                    );
                                                })}
                                            </div>
                                        )}
                                    </div>
                                )}

                                {/* Sub-Tab 2: Previous Meetings */}
                                {meetingsSubTab === 'previous' && (
                                    <div
                                        className = 'faceonn-dash-card-white'
                                        style = {{ padding: '24px' }}>
                                        {loadingPast ? (
                                            <p className = 'dash-muted-text'>Loading historical meetings...</p>
                                        ) : pastMeetings.length === 0 ? (
                                            <div
                                                className = 'dash-empty-state'
                                                style = {{ padding: '40px 0' }}>
                                                <h4>No previous meetings</h4>
                                                <p>Completed and cancelled meetings will appear in your history.</p>
                                            </div>
                                        ) : (
                                            <div style = {{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                                                {pastMeetings.map(m => (
                                                    <div
                                                        className = 'dash-rich-meeting-card'
                                                        key = { m.id }>
                                                        <div className = 'meeting-card-left'>
                                                            <div className = 'card-text-info'>
                                                                <div className = 'card-title-row'>
                                                                    <h4>{m.title}</h4>
                                                                    <span className = { `status-pill ${m.status}` }>{m.status.toUpperCase()}</span>
                                                                </div>
                                                                <div className = 'card-meta-row'>
                                                                    <span>
                                                                        {m.scheduledAt
                                                                            ? new Date(m.scheduledAt).toLocaleString()
                                                                            : new Date(m.createdAt).toLocaleString()}
                                                                    </span>
                                                                    <span className = 'meta-id'>ID: {m.roomId}</span>
                                                                </div>
                                                            </div>
                                                        </div>

                                                        <div className = 'meeting-card-right'>
                                                            <button
                                                                className = 'schedule-btn-secondary'
                                                                onClick = { () => {
                                                                    setSelectedMeetingId(m.id);
                                                                    setMeetingsViewMode('details');
                                                                } }
                                                                type = 'button'>
                                                                View Details
                                                            </button>
                                                        </div>
                                                    </div>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                )}

                                {/* Sub-Tab 3: Personal Meeting Room */}
                                {meetingsSubTab === 'personal' && (
                                    <div
                                        className = 'faceonn-dash-card-white'
                                        style = {{ padding: '32px' }}>
                                        <h3 style = {{ margin: '0 0 8px 0' }}>Personal Meeting Room (PMI)</h3>
                                        <p
                                            className = 'dash-muted-text'
                                            style = {{ fontSize: '14px', margin: '0 0 24px 0' }}>
                                            Your personal meeting room is your permanent virtual office space that is always
                                            reserved with your unique ID.
                                        </p>

                                        <div
                                            className = 'confirm-details-box'
                                            style = {{ maxWidth: '540px' }}>
                                            <div className = 'confirm-detail-row'>
                                                <span className = 'detail-key'>PMI ID:</span>
                                                <span className = 'detail-val mono'>{pmi}</span>
                                            </div>
                                            <div className = 'confirm-detail-row'>
                                                <span className = 'detail-key'>Personal Link:</span>
                                                <span className = 'detail-val mono'>{window.location.origin}/{pmi}</span>
                                            </div>
                                            <div className = 'confirm-detail-row'>
                                                <span className = 'detail-key'>Host:</span>
                                                <span className = 'detail-val bold'>{displayName}</span>
                                            </div>
                                        </div>

                                        <div style = {{ display: 'flex', gap: '12px', marginTop: '20px' }}>
                                            <button
                                                className = 'dash-btn-primary'
                                                onClick = { () => {
                                                    window.location.href = `/${pmi}`;
                                                } }
                                                type = 'button'>
                                                Start Personal Room
                                            </button>
                                            <button
                                                className = 'schedule-btn-secondary'
                                                onClick = { () => handleCopyText(`${window.location.origin}/${pmi}`, 'pmi-tab') }
                                                type = 'button'>
                                                {copiedId === 'pmi-tab' ? 'Copied' : 'Copy Personal Link'}
                                            </button>
                                        </div>
                                    </div>
                                )}
                            </>
                        )}
                    </div>
                )}

                {/* Tab: Recordings */}
                {activeTab === 'recordings' && (
                    <div className = 'faceonn-dash-body'>
                        <div className = 'faceonn-dash-welcome'>
                            <h1>Cloud Recordings</h1>
                            <p>Access and download video recordings of your completed meetings.</p>
                        </div>
                        <div
                            className = 'faceonn-dash-card-white'
                            style = {{ padding: '56px 24px', textAlign: 'center' }}>
                            <div
                                className = 'dash-empty-icon-ring'
                                style = {{ margin: '0 auto 14px' }}>
                                <Film size = { 22 } />
                            </div>
                            <h4 style = {{ fontSize: '17px', fontWeight: 700, margin: '0 0 6px 0' }}>No recordings available</h4>
                            <p
                                className = 'dash-muted-text'
                                style = {{ fontSize: '14px', maxWidth: '400px', margin: '0 auto' }}>
                                Cloud recordings enabled during calls will automatically appear here once finalized.
                            </p>
                        </div>
                    </div>
                )}

                {/* Tab: Admin Participant Onboarding */}
                {activeTab === 'users' && isAdmin && (
                    <AdminOnboardingView />
                )}

                {/* Tab: Settings */}
                {activeTab === 'settings' && (
                    <div className = 'faceonn-dash-body'>
                        <div className = 'faceonn-dash-welcome'>
                            <h1>Settings</h1>
                            <p>Manage your account preferences, audio/video devices, and conferencing security.</p>
                        </div>
                        <div
                            className = 'faceonn-dash-card-white'
                            style = {{ padding: '28px' }}>
                            <h3 style = {{ margin: '0 0 16px 0', fontSize: '16px', fontWeight: 700 }}>Conferencing Preferences</h3>
                            <div className = 'settings-pills-wrap'>
                                <div className = 'settings-pill-box'>
                                    <span className = 'pill-title'>Audio Device</span>
                                    <span className = 'pill-value'>Default Microphone</span>
                                </div>
                                <div className = 'settings-pill-box'>
                                    <span className = 'pill-title'>Video Quality</span>
                                    <span className = 'pill-value'>HD (1080p)</span>
                                </div>
                                <div className = 'settings-pill-box'>
                                    <span className = 'pill-title'>Noise Suppression</span>
                                    <span className = 'pill-value'>Enabled</span>
                                </div>
                                <div className = 'settings-pill-box'>
                                    <span className = 'pill-title'>Default Timezone</span>
                                    <span className = 'pill-value'>{Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'}</span>
                                </div>
                            </div>
                        </div>
                    </div>
                )}

                {/* Tab: Whiteboards */}
                {activeTab === 'whiteboards' && (
                    <div className = 'faceonn-dash-body'>
                        <StandaloneWhiteboardsHub
                            onOpenBoard = { boardId => {
                                window.location.href = `/whiteboard/${boardId}`;
                            } } />
                    </div>
                )}

                {/* Tab: Profile */}
                {activeTab === 'profile' && (
                    <div className = 'faceonn-dash-body'>
                        <div className = 'faceonn-dash-welcome'>
                            <h1>Account Profile</h1>
                            <p>Manage your personal profile information and authentication security.</p>
                        </div>
                        <div
                            className = 'faceonn-dash-card-white'
                            style = {{ padding: '28px' }}>
                            <div style = {{ display: 'flex', alignItems: 'center', gap: '18px', marginBottom: '24px' }}>
                                <div className = 'profile-large-avatar'>{userInitials}</div>
                                <div>
                                    <h2 style = {{ margin: '0 0 4px 0', fontSize: '20px', fontWeight: 700 }}>{user?.name || 'Faceonn User'}</h2>
                                    <p
                                        className = 'dash-muted-text'
                                        style = {{ margin: 0, fontSize: '14px' }}>{user?.email}</p>
                                </div>
                            </div>
                            <div className = 'profile-details-grid'>
                                <div className = 'profile-detail-card'>
                                    <span className = 'profile-detail-label'>Account Status</span>
                                    <span className = 'profile-detail-val status-active'>Active</span>
                                </div>
                                <div className = 'profile-detail-card'>
                                    <span className = 'profile-detail-label'>Personal Meeting ID (PMI)</span>
                                    <span className = 'profile-detail-val mono'>{pmi}</span>
                                </div>
                                <div className = 'profile-detail-card'>
                                    <span className = 'profile-detail-label'>Account Role</span>
                                    <span className = { `profile-detail-val ${isAdmin ? 'role-admin' : 'role-user'}` }>
                                        {isAdmin ? 'Administrator' : 'Participant'}
                                    </span>
                                </div>
                            </div>
                        </div>
                    </div>
                )}

                {/* Join Meeting Modal (fallback if triggered) */}
                {showJoinModal && (
                    <div
                        className = 'faceonn-dash-modal-overlay'
                        onClick = { () => setShowJoinModal(false) }>
                        <div
                            className = 'faceonn-dash-modal-card'
                            onClick = { e => e.stopPropagation() }>
                            <div className = 'faceonn-dash-modal-header'>
                                <div className = 'modal-title-with-badge'>
                                    <div className = 'modal-badge-icon blue'>
                                        <Link2 size = { 16 } />
                                    </div>
                                    <h3>Join a Meeting</h3>
                                </div>
                                <button
                                    className = 'dash-modal-close'
                                    onClick = { () => setShowJoinModal(false) }
                                    type = 'button'>
                                    <X size = { 18 } />
                                </button>
                            </div>
                            <p className = 'dash-modal-desc'>
                                Enter the meeting room name, ID, or full invitation link to join.
                            </p>

                            <form
                                className = 'faceonn-dash-modal-form'
                                onSubmit = { handleJoinSubmit }>
                                <div className = 'faceonn-dash-input-group'>
                                    <label>Meeting Link or Room ID</label>
                                    <input
                                        autoFocus = { true }
                                        onChange = { e => setJoinInput(e.target.value) }
                                        placeholder = 'e.g. daily-standup or faceonn.com/daily-standup'
                                        required = { true }
                                        type = 'text'
                                        value = { joinInput } />
                                </div>

                                <div className = 'dash-modal-actions'>
                                    <button
                                        className = 'faceonn-dash-btn-cancel'
                                        onClick = { () => setShowJoinModal(false) }
                                        type = 'button'>
                                        Cancel
                                    </button>
                                    <button
                                        className = 'faceonn-dash-btn-action blue'
                                        disabled = { !joinInput.trim() }
                                        type = 'submit'>
                                        Join Room
                                    </button>
                                </div>
                            </form>
                        </div>
                    </div>
                )}

                {/* Cancellation Confirmation Modal */}
                {meetingToCancel && (
                    <div
                        className = 'faceonn-dash-modal-overlay'
                        onClick = { () => setMeetingToCancel(null) }>
                        <div
                            className = 'faceonn-dash-modal-card'
                            onClick = { e => e.stopPropagation() }>
                            <div className = 'faceonn-dash-modal-header'>
                                <h3>Cancel Meeting</h3>
                                <button
                                    className = 'dash-modal-close'
                                    onClick = { () => setMeetingToCancel(null) }
                                    type = 'button'>
                                    <X size = { 18 } />
                                </button>
                            </div>

                            <p className = 'dash-modal-desc'>
                                Are you sure you want to cancel <strong>{meetingToCancel.title}</strong>? Participants will no longer be able to join using this meeting invitation.
                            </p>

                            {meetingToCancel.recurrenceSeriesId && (
                                <div style = {{ margin: '16px 0' }}>
                                    <label className = 'schedule-radio-label'>
                                        <input
                                            checked = { cancelScope === 'occurrence' }
                                            name = 'listCancelScope'
                                            onChange = { () => setCancelScope('occurrence') }
                                            type = 'radio' />
                                        <span>Cancel only this occurrence</span>
                                    </label>
                                    <label
                                        className = 'schedule-radio-label'
                                        style = {{ marginTop: '8px' }}>
                                        <input
                                            checked = { cancelScope === 'series' }
                                            name = 'listCancelScope'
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
                                    onClick = { () => setMeetingToCancel(null) }
                                    type = 'button'>
                                    Keep Meeting
                                </button>
                                <button
                                    className = 'schedule-btn-danger'
                                    disabled = { cancelling }
                                    onClick = { handleConfirmCancelFromList }
                                    type = 'button'>
                                    {cancelling ? 'Cancelling...' : 'Yes, Cancel Meeting'}
                                </button>
                            </div>
                        </div>
                    </div>
                )}

                {/* Passcode Prompt Modal */}
                {passcodeModalRoom && (
                    <PasscodePromptModal
                        error = { passcodeModalError }
                        onClose = { () => setPasscodeModalRoom(null) }
                        onSubmit = { enteredPasscode => {
                            window.location.href = `/${passcodeModalRoom}?passcode=${encodeURIComponent(enteredPasscode)}`;
                        } }
                        roomId = { passcodeModalRoom } />
                )}
            </main>
        </div>
    );
}
