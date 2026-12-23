/**
 * Determines whether a page unload/hide event represents a transient freeze or
 * app switch (e.g. a persisted {@code pagehide} entering BFCache on mobile browsers)
 * rather than an actual page termination, so active calls are not terminated.
 *
 * @param {Object} [event] - The DOM unload or pagehide event.
 * @returns {boolean} True when the event should be ignored to keep the session active.
 */
export function shouldIgnorePageUnloadEvent(event?: { persisted?: boolean; type?: string; }): boolean {
    return Boolean(event?.type === 'pagehide' && event?.persisted);
}
