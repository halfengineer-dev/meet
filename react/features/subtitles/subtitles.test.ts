import assert from 'node:assert/strict';
import test from 'node:test';

import {
    buildStageCaptionCues,
    mergeSubtitleHistory,
    orderSpokenLanguages
} from './captionHelpers';
import { ISubtitle } from './types';

test('buildStageCaptionCues updates interim to final smoothly without duplicate lines', () => {
    const messages = new Map([
        [ 'utt-1', {
            participant: { id: 'p1', name: 'Sourav' },
            stable: 'Actually, मुझे ये feature ',
            unstable: 'deploy'
        } ],
        [ 'utt-2', {
            participant: { id: 'p2', name: 'Alex' },
            final: 'Looks great on staging.'
        } ],
        [ 'utt-3', {
            participant: { id: 'p2', name: 'Alex' },
            final: 'Looks great on staging.'
        } ]
    ]);

    const cues = buildStageCaptionCues(messages, (id, fallback) => {
        if (id === 'p1') {
            return 'Sourav Dubey';
        }

        return fallback || id;
    }, 2);

    assert.equal(cues.length, 2);
    assert.deepEqual(cues[0], {
        id: 'utt-1',
        isInterim: true,
        language: undefined,
        participantId: 'p1',
        speakerName: 'Sourav Dubey',
        text: 'Actually, मुझे ये feature deploy'
    });
    assert.deepEqual(cues[1], {
        id: 'utt-3',
        isInterim: false,
        language: undefined,
        participantId: 'p2',
        speakerName: 'Alex',
        text: 'Looks great on staging.'
    });
});

test('mergeSubtitleHistory inserts out-of-order entries chronologically and blocks stale interim overwrites', () => {
    let history: Array<ISubtitle> = [];

    history = mergeSubtitleHistory(history, {
        id: 'u-2',
        participantId: 'p2',
        text: 'Second utterance final',
        interim: false,
        timestamp: 2000
    });
    history = mergeSubtitleHistory(history, {
        id: 'u-1',
        participantId: 'p1',
        text: 'First utterance interim',
        interim: true,
        timestamp: 1000
    });
    // Late stale interim for already finalized u-2 must not overwrite final
    history = mergeSubtitleHistory(history, {
        id: 'u-2',
        participantId: 'p2',
        text: 'Second utterance partial',
        interim: true,
        timestamp: 2000
    });
    // Replacing u-1 interim with final keeps chronological order
    history = mergeSubtitleHistory(history, {
        id: 'u-1',
        participantId: 'p1',
        text: 'First utterance final',
        interim: false,
        timestamp: 1000
    });

    assert.deepEqual(history.map(item => [ item.id, item.text, item.interim ]), [
        [ 'u-1', 'First utterance final', false ],
        [ 'u-2', 'Second utterance final', false ]
    ]);
});

test('orderSpokenLanguages prioritizes English, Hindi, Punjabi without duplicates', () => {
    const langs = orderSpokenLanguages([ 'en', 'es', 'fr', 'hi' ]);

    assert.deepEqual(langs, [ 'en', 'hi', 'pa', 'es', 'fr' ]);
});
