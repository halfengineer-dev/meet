export const COLLAB_WHITEBOARD_NAMESPACE = 'faceonn.collab-whiteboard';
export const COLLAB_WHITEBOARD_METADATA_KEY = 'collabWhiteboard';

export const MIN_ZOOM = 0.1;
export const MAX_ZOOM = 4.0;
export const ZOOM_STEP = 0.15;
export const GRID_SNAP_SIZE = 20;

export const STICKY_PALETTE = [
    { name: 'Yellow', fill: '#fef08a', border: '#eab308', text: '#422006' },
    { name: 'Light Blue', fill: '#bae6fd', border: '#38bdf8', text: '#0c4a6e' },
    { name: 'Pink', fill: '#fbcfe8', border: '#f472b6', text: '#500724' },
    { name: 'Green', fill: '#bbf7d0', border: '#4ade80', text: '#052e16' },
    { name: 'Purple', fill: '#ddd6fe', border: '#a78bfa', text: '#2e1065' },
    { name: 'Orange', fill: '#fed7aa', border: '#fb923c', text: '#431407' },
    { name: 'Neutral', fill: '#f1f5f9', border: '#cbd5e1', text: '#0f172a' }
] as const;

export const STROKE_PALETTE = [
    '#0f172a',
    '#2563eb',
    '#dc2626',
    '#059669',
    '#d97706',
    '#7c3aed',
    '#db2777',
    '#0891b2',
    '#64748b',
    '#ffffff'
];

export const FILL_PALETTE = [
    'transparent',
    '#ffffff',
    '#eff6ff',
    '#fef2f2',
    '#ecfdf5',
    '#fefce8',
    '#f5f3ff',
    '#fff7ed',
    '#f1f5f9',
    '#1e293b'
];

export const HIGHLIGHTER_PALETTE = [
    '#fde047',
    '#86efac',
    '#7dd3fc',
    '#f9a8d4',
    '#fdba74',
    '#c4b5fd'
];

export const REACTION_EMOJIS = [ '👍', '❤️', '🎉', '💡', '👀', '✅' ];

export const STROKE_WIDTHS = [ 2, 4, 6, 10, 16 ];
export const HIGHLIGHTER_WIDTHS = [ 14, 22, 32 ];
export const FONT_SIZES = [ 12, 14, 16, 20, 24, 32, 44 ];

export const KANBAN_DEFAULT_COLUMNS = [
    { id: 'backlog', title: 'Backlog', color: '#64748b' },
    { id: 'todo', title: 'To do', color: '#2563eb' },
    { id: 'in_progress', title: 'In progress', color: '#d97706' },
    { id: 'review', title: 'Review', color: '#7c3aed' },
    { id: 'done', title: 'Done', color: '#059669' }
];

export const KEYBOARD_SHORTCUTS = [
    { keys: 'V', description: 'Select tool' },
    { keys: 'H', description: 'Hand / Pan tool' },
    { keys: 'P', description: 'Pen tool' },
    { keys: 'N', description: 'Sticky note' },
    { keys: 'T', description: 'Text tool' },
    { keys: 'R', description: 'Rectangle shape' },
    { keys: 'E', description: 'Eraser tool' },
    { keys: 'Space + Drag', description: 'Pan canvas temporarily' },
    { keys: 'Ctrl / Cmd + Z', description: 'Undo' },
    { keys: 'Ctrl / Cmd + Shift + Z', description: 'Redo' },
    { keys: 'Ctrl / Cmd + D', description: 'Duplicate selected' },
    { keys: 'Ctrl / Cmd + A', description: 'Select all objects' },
    { keys: 'Delete / Backspace', description: 'Delete selected' },
    { keys: 'Esc', description: 'Exit tool / clear selection' }
];
