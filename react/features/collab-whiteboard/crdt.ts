import { v4 as uuidv4 } from 'uuid';

import {
    HlcStamp,
    SerializedWhiteboardDocument,
    WhiteboardObject,
    WhiteboardOperation
} from './types';

let lastClockTs = 0;

export function nextHlc(actor: string): HlcStamp {
    const now = Date.now();

    lastClockTs = now > lastClockTs ? now : lastClockTs + 1;

    return { ts: lastClockTs, actor };
}

export function compareHlc(a?: HlcStamp | null, b?: HlcStamp | null): number {
    if (!a && !b) return 0;
    if (!a) return -1;
    if (!b) return 1;
    if (a.ts !== b.ts) return a.ts > b.ts ? 1 : -1;
    if (a.actor === b.actor) return 0;

    return a.actor > b.actor ? 1 : -1;
}

export function createEmptyDocument(): SerializedWhiteboardDocument {
    return {
        schemaVersion: 1,
        gridMode: 'dots',
        snapToGrid: false,
        backgroundColor: '#f8fafc',
        objects: {}
    };
}

function mergeObjectWithFieldClocks(existing: WhiteboardObject, incoming: WhiteboardObject): WhiteboardObject {
    const merged: WhiteboardObject = {
        ...existing,
        _fieldClocks: { ...(existing._fieldClocks || {}) }
    };

    if (compareHlc(incoming._hlc, existing._hlc) > 0) {
        merged._hlc = incoming._hlc;
        merged.updatedBy = incoming.updatedBy;
        merged.updatedAt = Math.max(existing.updatedAt, incoming.updatedAt);
    }

    const delKey = '__deletedAt';
    const exDelClock = existing._fieldClocks?.[delKey] || existing._hlc;
    const inDelClock = incoming._fieldClocks?.[delKey] || incoming._hlc;

    if (compareHlc(inDelClock, exDelClock) >= 0) {
        merged.deletedAt = incoming.deletedAt ?? null;
        merged._fieldClocks![delKey] = inDelClock;
    }

    const mutableKeys: Array<keyof WhiteboardObject> = [
        'x', 'y', 'width', 'height', 'rotation', 'zIndex', 'groupId', 'locked', 'text', 'points', 'style', 'data'
    ];

    for (const key of mutableKeys) {
        const inClock = incoming._fieldClocks?.[key] || incoming._hlc;
        const exClock = existing._fieldClocks?.[key] || existing._hlc;

        if (incoming[key] !== undefined && compareHlc(inClock, exClock) >= 0) {
            if (key === 'data' && existing.data && incoming.data) {
                const mergedData = { ...incoming.data };

                for (const mapField of [ 'cells', 'cards', 'columns', 'tasks', 'nodes', 'votes' ]) {
                    if (existing.data[mapField] && typeof existing.data[mapField] === 'object') {
                        const mergedMap = { ...(incoming.data[mapField] || {}) };

                        for (const [ nKey, nVal ] of Object.entries(existing.data[mapField])) {
                            const nestedClockKey = `nested:${mapField}:${nKey}`;
                            const exNestedClock = existing._fieldClocks?.[nestedClockKey];
                            const inNestedClock = incoming._fieldClocks?.[nestedClockKey] || inClock;

                            if (exNestedClock && compareHlc(exNestedClock, inNestedClock) > 0) {
                                mergedMap[nKey] = nVal;
                                merged._fieldClocks![nestedClockKey] = exNestedClock;
                            }
                        }
                        mergedData[mapField] = mergedMap;
                    }
                }
                (merged as any)[key] = mergedData;
            } else {
                (merged as any)[key] = incoming[key];
            }
            merged._fieldClocks![key] = inClock;
        }
    }

    return merged;
}

export function applyOperationToDocument(
        doc: SerializedWhiteboardDocument,
        op: WhiteboardOperation
): SerializedWhiteboardDocument {
    const nextDoc: SerializedWhiteboardDocument = {
        schemaVersion: 1,
        gridMode: doc.gridMode || 'dots',
        snapToGrid: Boolean(doc.snapToGrid),
        backgroundColor: doc.backgroundColor || '#f8fafc',
        objects: { ...(doc.objects || {}) }
    };

    if (op.type === 'board_settings' && op.settings) {
        if (op.settings.gridMode) nextDoc.gridMode = op.settings.gridMode;
        if (op.settings.snapToGrid !== undefined) nextDoc.snapToGrid = op.settings.snapToGrid;
        if (op.settings.backgroundColor) nextDoc.backgroundColor = op.settings.backgroundColor;

        return nextDoc;
    }

    if (op.type === 'upsert_object' && op.object) {
        const existing = nextDoc.objects[op.object.id];

        nextDoc.objects[op.object.id] = existing
            ? mergeObjectWithFieldClocks(existing, op.object)
            : op.object;

        return nextDoc;
    }

    if (op.type === 'patch_object' && op.objectId && op.fields) {
        const existing = nextDoc.objects[op.objectId];

        if (!existing) return nextDoc;
        const clocks = { ...(existing._fieldClocks || {}) };
        const updated: WhiteboardObject = { ...existing, _fieldClocks: clocks };
        let changed = false;

        for (const [ k, v ] of Object.entries(op.fields)) {
            if (v === undefined) continue;
            const exClock = clocks[k] || existing._hlc;

            if (compareHlc(op.hlc, exClock) >= 0) {
                if (k === 'style' && existing.style && typeof v === 'object') {
                    updated.style = { ...existing.style, ...(v as any) };
                } else if (k === 'data' && existing.data && typeof v === 'object') {
                    updated.data = { ...existing.data, ...(v as any) };
                } else {
                    (updated as any)[k] = v;
                }
                clocks[k] = op.hlc;
                changed = true;
            }
        }

        if (changed) {
            if (compareHlc(op.hlc, existing._hlc) > 0) {
                updated._hlc = op.hlc;
            }
            updated.updatedBy = op.hlc.actor;
            updated.updatedAt = Math.max(existing.updatedAt, op.hlc.ts);
            nextDoc.objects[op.objectId] = updated;
        }

        return nextDoc;
    }

    if (op.type === 'patch_nested' && op.objectId && op.nestedMapField && op.nestedKey) {
        const existing = nextDoc.objects[op.objectId];

        if (!existing) return nextDoc;
        const clockKey = `nested:${op.nestedMapField}:${op.nestedKey}`;
        const clocks = { ...(existing._fieldClocks || {}) };
        const exClock = clocks[clockKey] || existing._hlc;

        if (compareHlc(op.hlc, exClock) < 0) return nextDoc;

        const nextData = { ...(existing.data || {}) };
        const nextMap = { ...((nextData[op.nestedMapField] as Record<string, any>) || {}) };

        if (op.nestedValue === null || op.nestedValue === undefined) {
            delete nextMap[op.nestedKey];
        } else {
            nextMap[op.nestedKey] = op.nestedValue;
        }
        nextData[op.nestedMapField] = nextMap;
        clocks[clockKey] = op.hlc;

        nextDoc.objects[op.objectId] = {
            ...existing,
            data: nextData,
            _fieldClocks: clocks,
            _hlc: compareHlc(op.hlc, existing._hlc) > 0 ? op.hlc : existing._hlc,
            updatedBy: op.hlc.actor,
            updatedAt: Math.max(existing.updatedAt, op.hlc.ts)
        };

        return nextDoc;
    }

    if (op.type === 'delete_object' && op.objectId) {
        const existing = nextDoc.objects[op.objectId];

        if (!existing) return nextDoc;
        const exDel = existing._fieldClocks?.__deletedAt || existing._hlc;

        if (compareHlc(op.hlc, exDel) < 0) return nextDoc;
        nextDoc.objects[op.objectId] = {
            ...existing,
            deletedAt: op.hlc.ts,
            updatedBy: op.hlc.actor,
            updatedAt: Math.max(existing.updatedAt, op.hlc.ts),
            _hlc: compareHlc(op.hlc, existing._hlc) > 0 ? op.hlc : existing._hlc,
            _fieldClocks: { ...(existing._fieldClocks || {}), __deletedAt: op.hlc }
        };

        return nextDoc;
    }

    if (op.type === 'restore_object' && op.objectId) {
        const existing = nextDoc.objects[op.objectId];

        if (!existing) return nextDoc;
        const exDel = existing._fieldClocks?.__deletedAt || existing._hlc;

        if (compareHlc(op.hlc, exDel) < 0) return nextDoc;
        nextDoc.objects[op.objectId] = {
            ...existing,
            deletedAt: null,
            updatedBy: op.hlc.actor,
            updatedAt: Math.max(existing.updatedAt, op.hlc.ts),
            _hlc: compareHlc(op.hlc, existing._hlc) > 0 ? op.hlc : existing._hlc,
            _fieldClocks: { ...(existing._fieldClocks || {}), __deletedAt: op.hlc }
        };

        return nextDoc;
    }

    return nextDoc;
}

export function buildInverseOperation(
        prevDoc: SerializedWhiteboardDocument,
        op: WhiteboardOperation,
        actorId: string
): WhiteboardOperation | null {
    const hlc = nextHlc(actorId);

    if (op.type === 'upsert_object' && op.object) {
        const prev = prevDoc.objects[op.object.id];

        if (!prev) {
            return { opId: uuidv4(), type: 'delete_object', objectId: op.object.id, hlc };
        }

        return { opId: uuidv4(), type: 'upsert_object', objectId: prev.id, object: { ...prev, _hlc: hlc }, hlc };
    }

    if (op.type === 'patch_object' && op.objectId && op.fields) {
        const prev = prevDoc.objects[op.objectId];

        if (!prev) return null;
        const prevFields: Partial<WhiteboardObject> = {};

        for (const k of Object.keys(op.fields) as Array<keyof WhiteboardObject>) {
            (prevFields as any)[k] = prev[k];
        }

        return { opId: uuidv4(), type: 'patch_object', objectId: op.objectId, fields: prevFields, hlc };
    }

    if (op.type === 'patch_nested' && op.objectId && op.nestedMapField && op.nestedKey) {
        const prev = prevDoc.objects[op.objectId];
        const prevValue = prev?.data?.[op.nestedMapField]?.[op.nestedKey] ?? null;

        return {
            opId: uuidv4(),
            type: 'patch_nested',
            objectId: op.objectId,
            nestedMapField: op.nestedMapField,
            nestedKey: op.nestedKey,
            nestedValue: prevValue,
            hlc
        };
    }

    if (op.type === 'delete_object' && op.objectId) {
        return { opId: uuidv4(), type: 'restore_object', objectId: op.objectId, hlc };
    }

    if (op.type === 'restore_object' && op.objectId) {
        return { opId: uuidv4(), type: 'delete_object', objectId: op.objectId, hlc };
    }

    return null;
}

export function refreshOpsTimestamps(ops: WhiteboardOperation[], actorId: string): WhiteboardOperation[] {
    return ops.map(op => {
        const hlc = nextHlc(actorId);

        return {
            ...op,
            opId: uuidv4(),
            hlc,
            ...(op.object ? { object: { ...op.object, _hlc: hlc, updatedBy: actorId, updatedAt: hlc.ts } } : {})
        };
    });
}
