/* eslint-disable react/jsx-no-bind */
import {
    AlertCircle,
    ArrowLeft,
    Calendar,
    Eye,
    EyeOff,
    LayoutGrid,
    Lock,
    ShieldCheck,
    Video
} from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';

import { IReduxState } from '../../app/types';
import { clearAuthError, login } from '../actions';
import { getAuthError, isAuthLoading } from '../functions';

export default function LoginPage() {
    const dispatch = useDispatch();
    const error = useSelector((state: IReduxState) => getAuthError(state));
    const isLoading = useSelector((state: IReduxState) => isAuthLoading(state));

    const [ email, setEmail ] = useState('');
    const [ password, setPassword ] = useState('');
    const [ showPassword, setShowPassword ] = useState(false);
    const [ localError, setLocalError ] = useState<string | null>(null);

    useEffect(() => {
        document.documentElement.classList.add('faceonn-auth-html');
        document.body.classList.add('faceonn-auth-body-active');
        document.title = 'Faceonn — Sign In';

        return () => {
            document.documentElement.classList.remove('faceonn-auth-html');
            document.body.classList.remove('faceonn-auth-body-active');
        };
    }, []);

    // Parse ?redirect= param from URL if present
    const searchParams = new URLSearchParams(window.location.search);
    const redirectUrl = searchParams.get('redirect');

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setLocalError(null);
        dispatch(clearAuthError());

        if (!email.trim()) {
            setLocalError('Please enter your email address');

            return;
        }

        if (!password) {
            setLocalError('Please enter your password');

            return;
        }

        try {
            await dispatch(login(email.trim(), password, redirectUrl) as any);
        } catch (_) {
            // Handled via Redux state
        }
    };

    const displayError = localError || error;

    return (
        <div className = 'faceonn-auth-page faceonn-login-split'>
            {/* Left Workspace: Brand + Sign-In Form */}
            <div className = 'faceonn-login-main'>
                <header className = 'faceonn-login-topbar'>
                    <a
                        className = 'faceonn-login-brand'
                        href = '/'>
                        <img
                            alt = ''
                            className = 'faceonn-login-brand-mark'
                            src = 'images/app-icon-no-text.png' />
                        <span className = 'faceonn-login-brand-name'>Faceonn</span>
                    </a>

                    <a
                        className = 'faceonn-login-home-link'
                        href = '/'>
                        <ArrowLeft size = { 14 } />
                        <span>Back to home</span>
                    </a>
                </header>

                <div className = 'faceonn-login-form-wrap'>
                    <div className = 'faceonn-login-form-box'>
                        <div className = 'faceonn-auth-header left'>
                            <h1 className = 'faceonn-auth-title'>Sign in to Faceonn</h1>
                            <p className = 'faceonn-auth-subtitle'>
                                Enter your workspace credentials to access meetings and rooms.
                            </p>
                        </div>

                        {displayError && (
                            <div
                                className = 'faceonn-auth-error'
                                role = 'alert'>
                                <AlertCircle size = { 16 } />
                                <span>{displayError}</span>
                            </div>
                        )}

                        <form onSubmit = { handleSubmit }>
                            <div className = 'faceonn-form-group'>
                                <label
                                    className = 'faceonn-form-label'
                                    htmlFor = 'faceonn-login-email'>
                                    Email address
                                </label>
                                <input
                                    autoComplete = 'email'
                                    autoFocus = { true }
                                    className = 'faceonn-input'
                                    disabled = { isLoading }
                                    id = 'faceonn-login-email'
                                    onChange = { e => setEmail(e.target.value) }
                                    placeholder = 'name@company.com'
                                    required = { true }
                                    type = 'email'
                                    value = { email } />
                            </div>

                            <div className = 'faceonn-form-group'>
                                <label
                                    className = 'faceonn-form-label'
                                    htmlFor = 'faceonn-login-password'>
                                    Password
                                </label>
                                <div className = 'faceonn-input-wrapper'>
                                    <input
                                        autoComplete = 'current-password'
                                        className = 'faceonn-input faceonn-input-with-icon'
                                        disabled = { isLoading }
                                        id = 'faceonn-login-password'
                                        onChange = { e => setPassword(e.target.value) }
                                        placeholder = 'Enter your password'
                                        required = { true }
                                        type = { showPassword ? 'text' : 'password' }
                                        value = { password } />
                                    <button
                                        aria-label = { showPassword ? 'Hide password' : 'Show password' }
                                        className = 'faceonn-input-icon-btn'
                                        onClick = { () => setShowPassword(!showPassword) }
                                        type = 'button'>
                                        {showPassword ? <EyeOff size = { 17 } /> : <Eye size = { 17 } />}
                                    </button>
                                </div>
                            </div>

                            <button
                                className = 'faceonn-btn-primary'
                                disabled = { isLoading }
                                type = 'submit'>
                                {isLoading ? 'Signing in...' : 'Sign in'}
                            </button>
                        </form>

                        <div className = 'faceonn-auth-footer left'>
                            Need an account? Contact your workspace administrator to be onboarded.
                        </div>
                    </div>
                </div>

                <footer className = 'faceonn-login-bottom-note'>
                    <span>Faceonn Conferencing</span>
                    <span className = 'dot'>·</span>
                    <span>Encrypted WebRTC Sessions</span>
                </footer>
            </div>

            {/* Right Panel: Structured Enterprise Context */}
            <aside className = 'faceonn-login-aside'>
                <div className = 'faceonn-login-aside-grid' />
                <div className = 'faceonn-login-aside-inner'>
                    <div className = 'faceonn-login-eyebrow'>FACEONN WORKSPACE</div>
                    <h2 className = 'faceonn-login-aside-title'>
                        Private video meetings built for focused teams.
                    </h2>
                    <p className = 'faceonn-login-aside-desc'>
                        Host instant rooms, manage recurring schedules, and collaborate on shared whiteboards from desktop or mobile.
                    </p>

                    <div className = 'faceonn-login-spec-card'>
                        <div className = 'spec-card-header'>
                            <span className = 'spec-dot' />
                            <span className = 'spec-card-label'>Platform capabilities</span>
                        </div>
                        <div className = 'spec-card-list'>
                            <div className = 'spec-card-item'>
                                <div className = 'spec-icon'>
                                    <Video size = { 16 } />
                                </div>
                                <div>
                                    <strong>Instant &amp; personal rooms</strong>
                                    <span>Launch encrypted HD calls or share your permanent PMI link.</span>
                                </div>
                            </div>
                            <div className = 'spec-card-item'>
                                <div className = 'spec-icon'>
                                    <Calendar size = { 16 } />
                                </div>
                                <div>
                                    <strong>Calendar scheduling</strong>
                                    <span>Recurring series, passcodes, and Google or Outlook invites.</span>
                                </div>
                            </div>
                            <div className = 'spec-card-item'>
                                <div className = 'spec-icon'>
                                    <LayoutGrid size = { 16 } />
                                </div>
                                <div>
                                    <strong>Interactive whiteboards</strong>
                                    <span>Real-time visual workspaces inside and outside meetings.</span>
                                </div>
                            </div>
                            <div className = 'spec-card-item'>
                                <div className = 'spec-icon'>
                                    <ShieldCheck size = { 16 } />
                                </div>
                                <div>
                                    <strong>Host-controlled access</strong>
                                    <span>Waiting rooms, role permissions, and room-level passcodes.</span>
                                </div>
                            </div>
                        </div>
                    </div>

                    <div className = 'faceonn-login-aside-footer'>
                        <Lock size = { 13 } />
                        <span>TLS signaling &amp; authenticated session tokens</span>
                    </div>
                </div>
            </aside>
        </div>
    );
}
