import { ISubtitle } from './types';

const MAX_SUBTITLE_HISTORY = 500;

/**
 * Normalized caption cue ready for on-video subtitle rendering.
 */
export interface IStageCaptionCue {
    id: string;
    isInterim: boolean;
    language?: string;
    participantId: string;
    speakerName: string;
    text: string;
}

/**
 * Returns selectable spoken-language ISO codes for transcription, prioritizing English, Hindi, and Punjabi.
 *
 * @param {Array<string> | undefined} configuredLanguages - Configured translation/transcription languages.
 * @returns {Array<string>} Ordered list of spoken language codes (excluding 'auto').
 */
export function orderSpokenLanguages(configuredLanguages?: Array<string>): Array<string> {
    const base = configuredLanguages ?? [ 'en', 'hi', 'es', 'fr', 'de', 'it', 'pt', 'ru', 'ar', 'ja' ];
    const merged = [ 'en', 'hi', 'pa', ...base ];
    const seen = new Set<string>();
    const result: Array<string> = [];

    for (const raw of merged) {
        const normalized = String(raw || '').trim().toLowerCase().replace(/[-_].*/, '');

        if (normalized && !seen.has(normalized)) {
            seen.add(normalized);
            result.push(normalized);
        }
    }

    return result;
}

/**
 * Inserts or updates a subtitle entry in chronological timestamp order without creating duplicates.
 *
 * @param {Array<ISubtitle>} history - Existing subtitle history.
 * @param {ISubtitle} incoming - Incoming interim or final subtitle item.
 * @returns {Array<ISubtitle>} Updated chronological subtitle history.
 */
export function mergeSubtitleHistory(history: Array<ISubtitle>, incoming: ISubtitle): Array<ISubtitle> {
    const existingIndex = history.findIndex(item => item.id === incoming.id);
    const next = [ ...history ];

    if (existingIndex >= 0) {
        const existing = next[existingIndex];

        // Do not overwrite an already finalized entry with an out-of-order interim chunk
        // for the same utterance ID.
        if (!existing.interim && incoming.interim) {
            return history;
        }
        next[existingIndex] = {
            ...existing,
            ...incoming
        };
    } else {
        // Insert sorted chronologically by timestamp so out-of-order delivery never jumps cards.
        let insertIdx = next.length;

        while (insertIdx > 0 && next[insertIdx - 1].timestamp > incoming.timestamp) {
            insertIdx -= 1;
        }
        next.splice(insertIdx, 0, incoming);
    }

    if (next.length > MAX_SUBTITLE_HISTORY) {
        return next.slice(next.length - MAX_SUBTITLE_HISTORY);
    }

    return next;
}

/**
 * Selects, deduplicates, and caps active caption cues for on-video rendering.
 *
 * @param {Map<string, any>} transcriptMessages - Active transcript message map keyed by utterance ID.
 * @param {Function} resolveDisplayName - Function mapping participantId to human display name.
 * @param {number} maxCues - Maximum number of concurrent subtitle cues to show.
 * @returns {Array<IStageCaptionCue>} Ordered active caption cues.
 */
export function buildStageCaptionCues(
        transcriptMessages: Map<string, {
            final?: string;
            language?: string;
            participant?: { id?: string; name?: string; };
            stable?: string;
            unstable?: string;
        }> | undefined,
        resolveDisplayName: (participantId: string, fallbackName?: string) => string,
        maxCues: number = 2
): Array<IStageCaptionCue> {
    if (!transcriptMessages) {
        return [];
    }

    const cues: Array<IStageCaptionCue> = [];

    for (const [ id, msg ] of transcriptMessages) {
        if (!msg) {
            continue;
        }
        const rawText = (msg.final ?? `${msg.stable || ''}${msg.unstable || ''}`).trim();

        if (!rawText) {
            continue;
        }
        const participantId = msg.participant?.id ?? '';
        const speakerName = resolveDisplayName(participantId, msg.participant?.name);
        const prev = cues[cues.length - 1];

        // Avoid stacked identical duplicate phrases from the same speaker.
        if (prev && prev.participantId === participantId && prev.text.toLowerCase() === rawText.toLowerCase()) {
            cues[cues.length - 1] = {
                id,
                isInterim: !msg.final,
                language: msg.language,
                participantId,
                speakerName,
                text: rawText
            };
            continue;
        }

        cues.push({
            id,
            isInterim: !msg.final,
            language: msg.language,
            participantId,
            speakerName,
            text: rawText
        });
    }

    if (cues.length > maxCues) {
        return cues.slice(cues.length - maxCues);
    }

    return cues;
}
