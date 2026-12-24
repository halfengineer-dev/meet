import { shouldIgnorePageUnloadEvent } from '../conference/unload';
import { isMobileBrowser } from '../environment/utils.web';

import logger from './logger';

const MAX_MOBILE_RESUME_ATTEMPTS = 6;

const installedConnections = new WeakSet<object>();

/**
 * No-op helper for ignored promises and fallback callbacks.
 *
 * @returns {void}
 */
const noop = (): void => undefined;

/**
 * Installs web connection resilience wrappers on a {@code JitsiConnection} instance
 * so mobile app switching and iOS BFCache transitions do not terminate active meetings:
 *
 * 1. Guards {@code xmpp._unloadHandler} so persisted {@code pagehide} events (BFCache)
 *    do not disconnect XMPP.
 * 2. On mobile browsers, prevents backgrounded XMPP ping timeouts while
 *    {@code document.hidden} is true from killing the WebSocket, and defers XEP-0198
 *    stream resumption retries until the page becomes visible again so the retry
 *    budget is not exhausted while suspended by the OS.
 *
 * @param {any} connection - The JitsiConnection instance.
 * @returns {Function} Cleanup callback to remove visibility/page listeners.
 */
export function installMobileConnectionResilience(connection: any): () => void {
    const xmpp = connection?.xmpp;

    if (!xmpp || installedConnections.has(xmpp)) {
        return noop;
    }

    installedConnections.add(xmpp);

    // 1. Always ignore persisted pagehide events on unload handler (matches shouldIgnorePageUnloadEvent).
    if (typeof xmpp._unloadHandler === 'function' && Array.isArray(xmpp._unloadEventTypes)) {
        const originalUnloadHandler = xmpp._unloadHandler;
        const wrappedUnloadHandler = (ev?: PageTransitionEvent) => {
            if (shouldIgnorePageUnloadEvent(ev)) {
                return;
            }

            return originalUnloadHandler(ev);
        };

        for (const eventType of xmpp._unloadEventTypes) {
            window.removeEventListener(eventType, originalUnloadHandler);
            window.addEventListener(eventType, wrappedUnloadHandler);
        }
        xmpp._unloadHandler = wrappedUnloadHandler;
    }

    if (!isMobileBrowser()) {
        return noop;
    }

    const xmppConn = xmpp.connection;

    if (!xmppConn) {
        return noop;
    }

    let pendingBackgroundPingCheck = false;
    let pendingBackgroundResume = false;
    let totalResumeAttempts = 0;

    // 2. Prevent XMPP ping timeouts while backgrounded from closing the WebSocket.
    if (typeof xmppConn._onPingErrorThresholdExceeded === 'function') {
        const originalPingThresholdExceeded = xmppConn._onPingErrorThresholdExceeded.bind(xmppConn);

        xmppConn._onPingErrorThresholdExceeded = () => {
            if (typeof document !== 'undefined' && document.hidden) {
                logger.info('Ignoring XMPP ping threshold while app is in background');
                if (xmppConn.ping) {
                    xmppConn.ping.failedPings = 0;
                }
                pendingBackgroundPingCheck = true;

                return;
            }

            originalPingThresholdExceeded();
        };
    }

    // 3. Pause XEP-0198 stream resumption retries while backgrounded and resume immediately on return.
    const resumeTask = xmppConn._resumeTask;

    if (resumeTask && typeof resumeTask.schedule === 'function') {
        const originalSchedule = resumeTask.schedule.bind(resumeTask);

        resumeTask.schedule = () => {
            if (typeof document !== 'undefined' && document.hidden) {
                logger.info('Deferring XMPP stream resume while app is in background');
                resumeTask.cancelResume?.();
                pendingBackgroundResume = true;

                return;
            }

            totalResumeAttempts += 1;
            originalSchedule();

            // Allow extra resume attempts for slow mobile network handoffs without hitting
            // lib-jitsi-meet's hardcoded MAX_CONNECTION_RETRIES (3) prematurely.
            if (totalResumeAttempts <= MAX_MOBILE_RESUME_ATTEMPTS && resumeTask._resumeRetryN > 2) {
                resumeTask._resumeRetryN = 2;
            }
        };
    }

    const onForeground = () => {
        if (typeof document !== 'undefined' && document.visibilityState !== 'visible') {
            return;
        }

        if (xmppConn.connected) {
            totalResumeAttempts = 0;
            pendingBackgroundResume = false;

            if (pendingBackgroundPingCheck && xmppConn.ping) {
                pendingBackgroundPingCheck = false;
                xmppConn.ping.failedPings = 0;
                const pingDomain = xmppConn.pingDomain || xmppConn.domain;

                if (pingDomain && typeof xmppConn.ping.ping === 'function') {
                    xmppConn.ping.ping(
                        pingDomain,
                        () => {
                            if (xmppConn.ping) {
                                xmppConn.ping.failedPings = 0;
                            }
                        },
                        () => {
                            // If the socket actually died while backgrounded, let ping/resume recover it.
                            if (!xmppConn.connected && !xmppConn.disconnecting) {
                                xmppConn._tryResumingConnection?.();
                            }
                        },
                        xmppConn.ping.pingTimeout ?? 5000
                    );
                }
            }

            return;
        }

        if (pendingBackgroundResume && !xmppConn.disconnecting) {
            pendingBackgroundResume = false;
            pendingBackgroundPingCheck = false;
            totalResumeAttempts = 0;

            const hasResumeToken = Boolean(xmppConn._stropheConn?.streamManagement?.getResumeToken?.());

            if (hasResumeToken && resumeTask) {
                logger.info('App returned to foreground; resuming XMPP stream immediately');
                resumeTask._resumeRetryN = 0;
                resumeTask.cancelResume?.();
                resumeTask.resumeConnection?.();
            }
        }
    };

    document.addEventListener('visibilitychange', onForeground);
    window.addEventListener('pageshow', onForeground);
    window.addEventListener('focus', onForeground);

    return () => {
        document.removeEventListener('visibilitychange', onForeground);
        window.removeEventListener('pageshow', onForeground);
        window.removeEventListener('focus', onForeground);
    };
}
