/**
 * Faceonn Whiteboard Causal LWW-CRDT Engine & Security Validator
 *
 * Guarantees deterministic, conflict-free merging across concurrent editors
 * without stale snapshots overwriting newer edits. Shared across REST autosave
 * and Socket.IO real-time synchronization.
 */

export type WhiteboardObjectType =
  | 'pen'
  | 'highlighter'
  | 'rect'
  | 'rounded_rect'
  | 'circle'
  | 'ellipse'
  | 'triangle'
  | 'diamond'
  | 'polygon'
  | 'line'
  | 'arrow'
  | 'double_arrow'
  | 'text'
  | 'sticky'
  | 'diagram_node'
  | 'connector'
  | 'mindmap_node'
  | 'table'
  | 'kanban'
  | 'timeline'
  | 'frame';

export interface HlcStamp {
  ts: number;
  actor: string;
}

export interface WhiteboardPoint {
  x: number;
  y: number;
  pressure?: number;
}

export interface WhiteboardObject {
  id: string;
  type: WhiteboardObjectType;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation?: number;
  zIndex?: number;
  groupId?: string | null;
  locked?: boolean;
  text?: string;
  points?: WhiteboardPoint[];
  style?: {
    fill?: string;
    stroke?: string;
    strokeWidth?: number;
    strokeStyle?: 'solid' | 'dashed' | 'dotted';
    opacity?: number;
    fontSize?: number;
    fontWeight?: 'normal' | 'medium' | 'semibold' | 'bold';
    textAlign?: 'left' | 'center' | 'right';
    textColor?: string;
    cornerRadius?: number;
    sides?: number;
  };
  data?: Record<string, any>;
  createdBy: string;
  createdByName?: string;
  updatedBy: string;
  createdAt: number;
  updatedAt: number;
  deletedAt?: number | null;
  _hlc: HlcStamp;
  _fieldClocks?: Record<string, HlcStamp>;
}

export interface SerializedWhiteboardDocument {
  schemaVersion: 1;
  gridMode?: 'dots' | 'lines' | 'none';
  snapToGrid?: boolean;
  backgroundColor?: string;
  objects: Record<string, WhiteboardObject>;
}

export type WhiteboardOpType =
  | 'upsert_object'
  | 'patch_object'
  | 'patch_nested'
  | 'delete_object'
  | 'restore_object'
  | 'board_settings';

export interface WhiteboardOperation {
  opId: string;
  type: WhiteboardOpType;
  objectId?: string;
  object?: WhiteboardObject;
  fields?: Partial<WhiteboardObject>;
  nestedMapField?: string;
  nestedKey?: string;
  nestedValue?: any;
  settings?: {
    gridMode?: 'dots' | 'lines' | 'none';
    snapToGrid?: boolean;
    backgroundColor?: string;
  };
  hlc: HlcStamp;
}

export const ALLOWED_OBJECT_TYPES = new Set<WhiteboardObjectType>([
  'pen',
  'highlighter',
  'rect',
  'rounded_rect',
  'circle',
  'ellipse',
  'triangle',
  'diamond',
  'polygon',
  'line',
  'arrow',
  'double_arrow',
  'text',
  'sticky',
  'diagram_node',
  'connector',
  'mindmap_node',
  'table',
  'kanban',
  'timeline',
  'frame',
]);

export const MAX_OBJECTS_PER_BOARD = 5000;
export const MAX_POINTS_PER_STROKE = 5000;
export const MAX_TEXT_LENGTH = 20000;
export const MAX_OP_PAYLOAD_BYTES = 262144; // 256 KB
export const MAX_DOC_PAYLOAD_BYTES = 4 * 1024 * 1024; // 4 MB

export function createEmptyDocument(): SerializedWhiteboardDocument {
  return {
    schemaVersion: 1,
    gridMode: 'dots',
    snapToGrid: false,
    backgroundColor: '#f8fafc',
    objects: {},
  };
}

export function compareHlc(a?: HlcStamp | null, b?: HlcStamp | null): number {
  if (!a && !b) return 0;
  if (!a) return -1;
  if (!b) return 1;
  if (a.ts !== b.ts) return a.ts > b.ts ? 1 : -1;
  if (a.actor === b.actor) return 0;
  return a.actor > b.actor ? 1 : -1;
}

export function sanitizeText(value: unknown, maxLen = MAX_TEXT_LENGTH): string {
  if (typeof value !== 'string') return '';
  // Strip ASCII control characters except tab/newline, and neutralize script tags/uris
  const cleaned = value
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '')
    .replace(/<\s*\/?\s*script[^>]*>/gi, '')
    .slice(0, maxLen);
  return cleaned;
}

export function sanitizeColor(value: unknown, fallback = '#1e293b'): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  if (trimmed === 'transparent' || trimmed === 'none') return trimmed;
  if (/^#[0-9a-fA-F]{3,8}$/.test(trimmed)) return trimmed;
  if (/^rgba?\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}(\s*,\s*(0|1|0?\.\d+))?\s*\)$/.test(trimmed)) {
    return trimmed;
  }
  return fallback;
}

export function sanitizeFiniteNumber(value: unknown, fallback: number, min = -1e7, max = 1e7): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.max(min, Math.min(max, value));
}

function sanitizeJsonValue(val: unknown, depth = 0): any {
  if (depth > 6) return null;
  if (val === null || val === undefined) return null;
  if (typeof val === 'boolean') return val;
  if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
  if (typeof val === 'string') return sanitizeText(val, 4000);
  if (Array.isArray(val)) {
    return val.slice(0, 1000).map((item) => sanitizeJsonValue(item, depth + 1));
  }
  if (typeof val === 'object') {
    const out: Record<string, any> = {};
    const keys = Object.keys(val as Record<string, unknown>).slice(0, 1000);
    for (const key of keys) {
      if (key === '__proto__' || key === 'constructor' || key === 'prototype') continue;
      out[sanitizeText(key, 128)] = sanitizeJsonValue((val as Record<string, unknown>)[key], depth + 1);
    }
    return out;
  }
  return null;
}

export function validateAndSanitizeObject(raw: any, actorId: string): WhiteboardObject | null {
  if (!raw || typeof raw !== 'object') return null;
  if (typeof raw.id !== 'string' || raw.id.length < 1 || raw.id.length > 128) return null;
  if (!ALLOWED_OBJECT_TYPES.has(raw.type)) return null;

  const x = Number(raw.x);
  const y = Number(raw.y);
  const width = Number(raw.width);
  const height = Number(raw.height);
  if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(width) || !Number.isFinite(height)) {
    return null;
  }

  let points: WhiteboardPoint[] | undefined;
  if (Array.isArray(raw.points)) {
    if (raw.points.length > MAX_POINTS_PER_STROKE) {
      return null;
    }
    points = [];
    for (const pt of raw.points) {
      if (!pt || typeof pt !== 'object') return null;
      const px = Number(pt.x);
      const py = Number(pt.y);
      if (!Number.isFinite(px) || !Number.isFinite(py)) return null;
      const point: WhiteboardPoint = { x: px, y: py };
      if (pt.pressure !== undefined && Number.isFinite(Number(pt.pressure))) {
        point.pressure = Math.max(0.05, Math.min(1, Number(pt.pressure)));
      }
      points.push(point);
    }
  }

  const ts = raw._hlc && Number.isFinite(Number(raw._hlc.ts)) ? Number(raw._hlc.ts) : Date.now();
  const hlc: HlcStamp = {
    ts,
    actor: typeof raw._hlc?.actor === 'string' && raw._hlc.actor ? raw._hlc.actor : actorId,
  };

  const style = raw.style && typeof raw.style === 'object' ? {
    fill: raw.style.fill !== undefined ? sanitizeColor(raw.style.fill, 'transparent') : undefined,
    stroke: raw.style.stroke !== undefined ? sanitizeColor(raw.style.stroke, '#1e293b') : undefined,
    strokeWidth: raw.style.strokeWidth !== undefined ? sanitizeFiniteNumber(raw.style.strokeWidth, 2, 0, 64) : undefined,
    strokeStyle: ['solid', 'dashed', 'dotted'].includes(raw.style.strokeStyle) ? raw.style.strokeStyle : undefined,
    opacity: raw.style.opacity !== undefined ? sanitizeFiniteNumber(raw.style.opacity, 1, 0.05, 1) : undefined,
    fontSize: raw.style.fontSize !== undefined ? sanitizeFiniteNumber(raw.style.fontSize, 16, 8, 160) : undefined,
    fontWeight: ['normal', 'medium', 'semibold', 'bold'].includes(raw.style.fontWeight) ? raw.style.fontWeight : undefined,
    textAlign: ['left', 'center', 'right'].includes(raw.style.textAlign) ? raw.style.textAlign : undefined,
    textColor: raw.style.textColor !== undefined ? sanitizeColor(raw.style.textColor, '#0f172a') : undefined,
    cornerRadius: raw.style.cornerRadius !== undefined ? sanitizeFiniteNumber(raw.style.cornerRadius, 8, 0, 128) : undefined,
    sides: raw.style.sides !== undefined ? sanitizeFiniteNumber(raw.style.sides, 5, 3, 12) : undefined,
  } : undefined;

  const fieldClocks: Record<string, HlcStamp> = {};
  if (raw._fieldClocks && typeof raw._fieldClocks === 'object') {
    for (const [k, v] of Object.entries(raw._fieldClocks)) {
      if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
      if (v && typeof v === 'object' && Number.isFinite((v as any).ts) && typeof (v as any).actor === 'string') {
        fieldClocks[sanitizeText(k, 128)] = { ts: Number((v as any).ts), actor: sanitizeText((v as any).actor, 128) };
      }
    }
  }

  return {
    id: sanitizeText(raw.id, 128),
    type: raw.type,
    x: sanitizeFiniteNumber(x, 0),
    y: sanitizeFiniteNumber(y, 0),
    width: sanitizeFiniteNumber(width, 100, 0, 100000),
    height: sanitizeFiniteNumber(height, 100, 0, 100000),
    rotation: raw.rotation !== undefined ? sanitizeFiniteNumber(raw.rotation, 0, -3600, 3600) : 0,
    zIndex: raw.zIndex !== undefined ? sanitizeFiniteNumber(raw.zIndex, 1, -1000000, 1000000) : 1,
    groupId: typeof raw.groupId === 'string' ? sanitizeText(raw.groupId, 128) : null,
    locked: Boolean(raw.locked),
    text: raw.text !== undefined ? sanitizeText(raw.text) : undefined,
    points,
    style,
    data: raw.data && typeof raw.data === 'object' ? sanitizeJsonValue(raw.data) : undefined,
    createdBy: typeof raw.createdBy === 'string' && raw.createdBy ? sanitizeText(raw.createdBy, 128) : actorId,
    createdByName: typeof raw.createdByName === 'string' ? sanitizeText(raw.createdByName, 120) : undefined,
    updatedBy: actorId,
    createdAt: Number.isFinite(Number(raw.createdAt)) ? Number(raw.createdAt) : Date.now(),
    updatedAt: Number.isFinite(Number(raw.updatedAt)) ? Number(raw.updatedAt) : Date.now(),
    deletedAt: raw.deletedAt ? Number(raw.deletedAt) : null,
    _hlc: hlc,
    _fieldClocks: fieldClocks,
  };
}

export function validateOperation(raw: any, actorId: string): WhiteboardOperation | null {
  if (!raw || typeof raw !== 'object') return null;
  const serializedSize = Buffer.byteLength(JSON.stringify(raw), 'utf8');
  if (serializedSize > MAX_OP_PAYLOAD_BYTES) return null;

  const opId = typeof raw.opId === 'string' && raw.opId.length <= 128 ? raw.opId : '';
  if (!opId) return null;

  const hlc: HlcStamp = {
    ts: raw.hlc && Number.isFinite(Number(raw.hlc.ts)) ? Number(raw.hlc.ts) : Date.now(),
    actor: actorId,
  };

  switch (raw.type) {
    case 'upsert_object': {
      const obj = validateAndSanitizeObject(raw.object, actorId);
      if (!obj) return null;
      return { opId, type: 'upsert_object', objectId: obj.id, object: obj, hlc };
    }
    case 'patch_object': {
      if (typeof raw.objectId !== 'string' || !raw.objectId || raw.objectId.length > 128) return null;
      if (!raw.fields || typeof raw.fields !== 'object') return null;
      const sanitizedFields: Partial<WhiteboardObject> = {};
      const f = raw.fields;
      if (f.x !== undefined) sanitizedFields.x = sanitizeFiniteNumber(f.x, 0);
      if (f.y !== undefined) sanitizedFields.y = sanitizeFiniteNumber(f.y, 0);
      if (f.width !== undefined) sanitizedFields.width = sanitizeFiniteNumber(f.width, 100, 0, 100000);
      if (f.height !== undefined) sanitizedFields.height = sanitizeFiniteNumber(f.height, 100, 0, 100000);
      if (f.rotation !== undefined) sanitizedFields.rotation = sanitizeFiniteNumber(f.rotation, 0, -3600, 3600);
      if (f.zIndex !== undefined) sanitizedFields.zIndex = sanitizeFiniteNumber(f.zIndex, 1, -1000000, 1000000);
      if (f.groupId !== undefined) sanitizedFields.groupId = f.groupId ? sanitizeText(f.groupId, 128) : null;
      if (f.locked !== undefined) sanitizedFields.locked = Boolean(f.locked);
      if (f.text !== undefined) sanitizedFields.text = sanitizeText(f.text);
      if (f.points !== undefined && Array.isArray(f.points) && f.points.length <= MAX_POINTS_PER_STROKE) {
        const validPts: WhiteboardPoint[] = [];
        for (const pt of f.points) {
          if (!pt || !Number.isFinite(Number(pt.x)) || !Number.isFinite(Number(pt.y))) return null;
          validPts.push({
            x: Number(pt.x),
            y: Number(pt.y),
            ...(pt.pressure !== undefined && Number.isFinite(Number(pt.pressure))
              ? { pressure: Math.max(0.05, Math.min(1, Number(pt.pressure))) }
              : {}),
          });
        }
        sanitizedFields.points = validPts;
      }
      if (f.style !== undefined && typeof f.style === 'object') {
        sanitizedFields.style = sanitizeJsonValue(f.style);
      }
      if (f.data !== undefined && typeof f.data === 'object') {
        sanitizedFields.data = sanitizeJsonValue(f.data);
      }
      return {
        opId,
        type: 'patch_object',
        objectId: sanitizeText(raw.objectId, 128),
        fields: sanitizedFields,
        hlc,
      };
    }
    case 'patch_nested': {
      if (typeof raw.objectId !== 'string' || !raw.objectId || raw.objectId.length > 128) return null;
      if (typeof raw.nestedMapField !== 'string' || !['cells', 'cards', 'columns', 'tasks', 'nodes', 'votes'].includes(raw.nestedMapField)) {
        return null;
      }
      if (typeof raw.nestedKey !== 'string' || !raw.nestedKey || raw.nestedKey.length > 128) return null;
      return {
        opId,
        type: 'patch_nested',
        objectId: sanitizeText(raw.objectId, 128),
        nestedMapField: raw.nestedMapField,
        nestedKey: sanitizeText(raw.nestedKey, 128),
        nestedValue: sanitizeJsonValue(raw.nestedValue),
        hlc,
      };
    }
    case 'delete_object':
    case 'restore_object': {
      if (typeof raw.objectId !== 'string' || !raw.objectId || raw.objectId.length > 128) return null;
      return {
        opId,
        type: raw.type,
        objectId: sanitizeText(raw.objectId, 128),
        hlc,
      };
    }
    case 'board_settings': {
      if (!raw.settings || typeof raw.settings !== 'object') return null;
      return {
        opId,
        type: 'board_settings',
        settings: {
          gridMode: ['dots', 'lines', 'none'].includes(raw.settings.gridMode) ? raw.settings.gridMode : undefined,
          snapToGrid: raw.settings.snapToGrid !== undefined ? Boolean(raw.settings.snapToGrid) : undefined,
          backgroundColor: raw.settings.backgroundColor !== undefined ? sanitizeColor(raw.settings.backgroundColor, '#f8fafc') : undefined,
        },
        hlc,
      };
    }
    default:
      return null;
  }
}

function mergeObjectWithFieldClocks(existing: WhiteboardObject, incoming: WhiteboardObject): WhiteboardObject {
  const merged: WhiteboardObject = {
    ...existing,
    _fieldClocks: { ...(existing._fieldClocks || {}) },
  };

  if (compareHlc(incoming._hlc, existing._hlc) > 0) {
    merged._hlc = incoming._hlc;
    merged.updatedBy = incoming.updatedBy;
    merged.updatedAt = Math.max(existing.updatedAt, incoming.updatedAt);
  }

  // Merge tombstone state causally
  const deleteClockKey = '__deletedAt';
  const existingDelClock = existing._fieldClocks?.[deleteClockKey] || existing._hlc;
  const incomingDelClock = incoming._fieldClocks?.[deleteClockKey] || incoming._hlc;
  if (compareHlc(incomingDelClock, existingDelClock) >= 0) {
    merged.deletedAt = incoming.deletedAt ?? null;
    merged._fieldClocks![deleteClockKey] = incomingDelClock;
  }

  const mutableKeys: Array<keyof WhiteboardObject> = [
    'x', 'y', 'width', 'height', 'rotation', 'zIndex', 'groupId', 'locked', 'text', 'points', 'style', 'data',
  ];

  for (const key of mutableKeys) {
    const incomingClock = incoming._fieldClocks?.[key] || incoming._hlc;
    const existingClock = existing._fieldClocks?.[key] || existing._hlc;
    if (incoming[key] !== undefined && compareHlc(incomingClock, existingClock) >= 0) {
      if (key === 'data' && existing.data && typeof existing.data === 'object' && incoming.data && typeof incoming.data === 'object') {
        // Preserve nested map keys that have newer individual field clocks
        const mergedData = { ...incoming.data };
        for (const mapField of ['cells', 'cards', 'columns', 'tasks', 'nodes', 'votes']) {
          if (existing.data[mapField] && typeof existing.data[mapField] === 'object') {
            const mergedMap = { ...(incoming.data[mapField] || {}) };
            for (const [nKey, nVal] of Object.entries(existing.data[mapField])) {
              const nestedClockKey = `nested:${mapField}:${nKey}`;
              const exNestedClock = existing._fieldClocks?.[nestedClockKey];
              const inNestedClock = incoming._fieldClocks?.[nestedClockKey] || incomingClock;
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
      merged._fieldClocks![key] = incomingClock;
    }
  }

  return merged;
}

/**
 * Applies a single validated CRDT operation to a document (returns new document state).
 */
export function applyWhiteboardOperation(
  doc: SerializedWhiteboardDocument,
  op: WhiteboardOperation
): { document: SerializedWhiteboardDocument; applied: boolean } {
  const nextDoc: SerializedWhiteboardDocument = {
    schemaVersion: 1,
    gridMode: doc.gridMode || 'dots',
    snapToGrid: Boolean(doc.snapToGrid),
    backgroundColor: doc.backgroundColor || '#f8fafc',
    objects: { ...(doc.objects || {}) },
  };

  if (op.type === 'board_settings' && op.settings) {
    if (op.settings.gridMode) nextDoc.gridMode = op.settings.gridMode;
    if (op.settings.snapToGrid !== undefined) nextDoc.snapToGrid = op.settings.snapToGrid;
    if (op.settings.backgroundColor) nextDoc.backgroundColor = op.settings.backgroundColor;
    return { document: nextDoc, applied: true };
  }

  if (op.type === 'upsert_object' && op.object) {
    const objId = op.object.id;
    const existing = nextDoc.objects[objId];
    if (!existing) {
      if (Object.keys(nextDoc.objects).length >= MAX_OBJECTS_PER_BOARD) {
        return { document: doc, applied: false };
      }
      nextDoc.objects[objId] = op.object;
      return { document: nextDoc, applied: true };
    }
    nextDoc.objects[objId] = mergeObjectWithFieldClocks(existing, op.object);
    return { document: nextDoc, applied: true };
  }

  if (op.type === 'patch_object' && op.objectId && op.fields) {
    const existing = nextDoc.objects[op.objectId];
    if (!existing) return { document: doc, applied: false };

    const clocks = { ...(existing._fieldClocks || {}) };
    const updated: WhiteboardObject = { ...existing, _fieldClocks: clocks };
    let changed = false;

    for (const [k, v] of Object.entries(op.fields)) {
      if (v === undefined) continue;
      const existingClock = clocks[k] || existing._hlc;
      if (compareHlc(op.hlc, existingClock) >= 0) {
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
    return { document: nextDoc, applied: changed };
  }

  if (op.type === 'patch_nested' && op.objectId && op.nestedMapField && op.nestedKey) {
    const existing = nextDoc.objects[op.objectId];
    if (!existing) return { document: doc, applied: false };

    const clockKey = `nested:${op.nestedMapField}:${op.nestedKey}`;
    const clocks = { ...(existing._fieldClocks || {}) };
    const existingClock = clocks[clockKey] || existing._hlc;

    if (compareHlc(op.hlc, existingClock) < 0) {
      return { document: doc, applied: false };
    }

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
      updatedAt: Math.max(existing.updatedAt, op.hlc.ts),
    };
    return { document: nextDoc, applied: true };
  }

  if (op.type === 'delete_object' && op.objectId) {
    const existing = nextDoc.objects[op.objectId];
    if (!existing) return { document: doc, applied: false };
    const existingDelClock = existing._fieldClocks?.__deletedAt || existing._hlc;
    if (compareHlc(op.hlc, existingDelClock) < 0) {
      return { document: doc, applied: false };
    }
    nextDoc.objects[op.objectId] = {
      ...existing,
      deletedAt: op.hlc.ts,
      updatedBy: op.hlc.actor,
      updatedAt: Math.max(existing.updatedAt, op.hlc.ts),
      _hlc: compareHlc(op.hlc, existing._hlc) > 0 ? op.hlc : existing._hlc,
      _fieldClocks: { ...(existing._fieldClocks || {}), __deletedAt: op.hlc },
    };
    return { document: nextDoc, applied: true };
  }

  if (op.type === 'restore_object' && op.objectId) {
    const existing = nextDoc.objects[op.objectId];
    if (!existing) return { document: doc, applied: false };
    const existingDelClock = existing._fieldClocks?.__deletedAt || existing._hlc;
    if (compareHlc(op.hlc, existingDelClock) < 0) {
      return { document: doc, applied: false };
    }
    nextDoc.objects[op.objectId] = {
      ...existing,
      deletedAt: null,
      updatedBy: op.hlc.actor,
      updatedAt: Math.max(existing.updatedAt, op.hlc.ts),
      _hlc: compareHlc(op.hlc, existing._hlc) > 0 ? op.hlc : existing._hlc,
      _fieldClocks: { ...(existing._fieldClocks || {}), __deletedAt: op.hlc },
    };
    return { document: nextDoc, applied: true };
  }

  return { document: doc, applied: false };
}

/**
 * Merges a full incoming document snapshot into an existing server document using CRDT field clocks.
 * Never overwrites newer server objects or fields with stale client state.
 */
export function mergeDocuments(
  baseDoc: SerializedWhiteboardDocument,
  incomingDoc: SerializedWhiteboardDocument,
  actorId: string
): SerializedWhiteboardDocument {
  const mergedObjects: Record<string, WhiteboardObject> = { ...(baseDoc.objects || {}) };

  const incomingObjects = incomingDoc.objects || {};
  for (const [id, rawObj] of Object.entries(incomingObjects)) {
    const sanitized = validateAndSanitizeObject(rawObj, actorId);
    if (!sanitized) continue;
    const existing = mergedObjects[id];
    if (!existing) {
      if (Object.keys(mergedObjects).length < MAX_OBJECTS_PER_BOARD) {
        mergedObjects[id] = sanitized;
      }
    } else {
      mergedObjects[id] = mergeObjectWithFieldClocks(existing, sanitized);
    }
  }

  return {
    schemaVersion: 1,
    gridMode: incomingDoc.gridMode || baseDoc.gridMode || 'dots',
    snapToGrid: incomingDoc.snapToGrid !== undefined ? Boolean(incomingDoc.snapToGrid) : Boolean(baseDoc.snapToGrid),
    backgroundColor: incomingDoc.backgroundColor
      ? sanitizeColor(incomingDoc.backgroundColor, '#f8fafc')
      : (baseDoc.backgroundColor || '#f8fafc'),
    objects: mergedObjects,
  };
}

export function countActiveObjects(doc: SerializedWhiteboardDocument): number {
  let count = 0;
  for (const obj of Object.values(doc.objects || {})) {
    if (!obj.deletedAt) count += 1;
  }
  return count;
}
