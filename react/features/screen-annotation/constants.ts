import { AnnotationPermissionMode, AnnotationTool } from './types';

/**
 * Namespace identifier embedded in all screen-annotation wire messages.
 */
export const SCREEN_ANNOTATION_NAMESPACE = 'faceonn.screen-annotation';

/**
 * Metadata key used with Jitsi RoomMetadata when available.
 */
export const SCREEN_ANNOTATION_METADATA_KEY = 'screenAnnotation';

/**
 * Reference width (in CSS pixels) used to scale stroke widths and font sizes consistently
 * across participants viewing at different resolutions.
 */
export const REFERENCE_CANVAS_WIDTH = 1280;

/**
 * Default annotation palette matching Zoom-style primary colors plus custom color support.
 */
export const ANNOTATION_COLORS: Array<{ hex: string; key: string; label: string; }> = [
    { hex: '#FF3B30', key: 'red', label: 'Red' },
    { hex: '#0A84FF', key: 'blue', label: 'Blue' },
    { hex: '#30D158', key: 'green', label: 'Green' },
    { hex: '#FFD60A', key: 'yellow', label: 'Yellow' },
    { hex: '#FF9F0A', key: 'orange', label: 'Orange' },
    { hex: '#FFFFFF', key: 'white', label: 'White' },
    { hex: '#111111', key: 'black', label: 'Black' }
];

export const DEFAULT_ANNOTATION_COLOR = '#FF3B30';
export const DEFAULT_HIGHLIGHTER_COLOR = '#FFD60A';
export const DEFAULT_STROKE_WIDTH = 4;
export const DEFAULT_FONT_SIZE = 22;

/**
 * Preset stroke thicknesses (in reference 1280px coordinates).
 */
export const STROKE_WIDTH_OPTIONS = [
    { label: 'Fine', value: 2 },
    { label: 'Medium', value: 4 },
    { label: 'Bold', value: 8 },
    { label: 'Heavy', value: 14 }
];

/**
 * Preset text font sizes (in reference 1280px coordinates).
 */
export const TEXT_SIZE_OPTIONS = [
    { label: 'Small', value: 16 },
    { label: 'Medium', value: 22 },
    { label: 'Large', value: 32 },
    { label: 'Extra Large', value: 44 }
];

export const DEFAULT_PERMISSION_MODE: AnnotationPermissionMode = 'presenter_only';

/**
 * Shape tools grouped under the shape selector.
 */
export const SHAPE_TOOLS: AnnotationTool[] = [ 'arrow', 'line', 'rect', 'ellipse' ];

/**
 * Security & performance bounds.
 */
export const MAX_POINTS_PER_MESSAGE = 120;
export const MAX_POINTS_PER_STROKE = 2000;
export const MAX_ANNOTATIONS_PER_SESSION = 500;
export const MAX_TEXT_LENGTH = 500;
export const MAX_HISTORY_DEPTH = 100;
export const MIN_STROKE_WIDTH = 1;
export const MAX_STROKE_WIDTH = 32;
export const MIN_FONT_SIZE = 10;
export const MAX_FONT_SIZE = 72;
export const SNAPSHOT_CHUNK_SIZE = 25;

/**
 * Real-time batching / throttling intervals (milliseconds).
 */
export const STROKE_BATCH_INTERVAL_MS = 32;
export const LASER_THROTTLE_INTERVAL_MS = 36;
export const LASER_FADE_TIMEOUT_MS = 1800;

/**
 * Per-participant incoming rate limits.
 */
export const RATE_LIMIT_WINDOW_MS = 1000;
export const MAX_STREAM_EVENTS_PER_SECOND = 100;
export const MAX_COMMIT_EVENTS_PER_SECOND = 25;
