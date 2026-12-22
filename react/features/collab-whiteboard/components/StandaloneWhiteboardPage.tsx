/* eslint-disable react/jsx-no-bind */
import React, { useEffect } from 'react';
import { useSelector } from 'react-redux';

import { IReduxState } from '../../app/types';
import { isAuthenticated } from '../../auth/functions';

import { StandaloneWhiteboardsHub } from './StandaloneWhiteboardsHub';
import { WhiteboardWorkspace } from './WhiteboardWorkspace';

/**
 * Standalone route page for `/whiteboards` and `/whiteboard/:id`.
 * Keeps boards accessible before, during, and after live meetings.
 *
 * @returns {JSX.Element | null}
 */
export default function StandaloneWhiteboardPage() {
    const isAuth = useSelector((state: IReduxState) => isAuthenticated(state));

    const pathname = typeof window !== 'undefined' ? window.location.pathname : '/whiteboards';
    const match = pathname.match(/^\/whiteboard\/([0-9a-f-]+)/i);
    const boardId = match ? match[1] : null;
    const shareToken = typeof window !== 'undefined'
        ? new URLSearchParams(window.location.search).get('token')
        : null;

    useEffect(() => {
        document.documentElement.classList.add('faceonn-dash-html');
        document.body.classList.add('faceonn-dash-body');
        document.title = boardId ? 'Whiteboard — Faceonn' : 'Whiteboards — Faceonn';

        return () => {
            document.documentElement.classList.remove('faceonn-dash-html');
            document.body.classList.remove('faceonn-dash-body');
        };
    }, [ boardId ]);

    if (!isAuth && typeof window !== 'undefined') {
        window.location.href = `/login?redirect=${encodeURIComponent(window.location.pathname + window.location.search)}`;

        return null;
    }

    if (!boardId) {
        return (
            <div className = 'wb-standalone-page'>
                <header className = 'wb-standalone-nav'>
                    <a
                        className = 'wb-brand-pill'
                        href = '/dashboard'>
                        <span className = 'wb-brand-dot' />
                        <span>Faceonn</span>
                    </a>
                    <a
                        className = 'wb-standalone-back'
                        href = '/dashboard'>← Back to Dashboard</a>
                </header>
                <StandaloneWhiteboardsHub
                    onOpenBoard = { id => {
                        window.location.href = `/whiteboard/${id}`;
                    } } />
            </div>
        );
    }

    return (
        <div className = 'wb-standalone-workspace-wrap'>
            <WhiteboardWorkspace
                boardId = { boardId }
                onBackToDashboard = { () => {
                    window.location.href = '/whiteboards';
                } }
                shareToken = { shareToken } />
        </div>
    );
}
