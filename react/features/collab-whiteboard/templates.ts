import { v4 as uuidv4 } from 'uuid';

import { KANBAN_DEFAULT_COLUMNS } from './constants';
import { createEmptyDocument, nextHlc } from './crdt';
import { SerializedWhiteboardDocument, WhiteboardObject, WhiteboardObjectType } from './types';

export interface IWhiteboardTemplateMeta {
    category: 'collaboration' | 'diagrams' | 'planning' | 'strategy';
    description: string;
    id: string;
    name: string;
}

export const WHITEBOARD_TEMPLATES: IWhiteboardTemplateMeta[] = [
    {
        id: 'brainstorming',
        name: 'Brainstorming',
        category: 'collaboration',
        description: 'Central topic, idea clusters, sticky notes & voting area'
    },
    {
        id: 'project_planning',
        name: 'Project Planning',
        category: 'planning',
        description: 'Objectives, milestones, deliverables & task owners'
    },
    {
        id: 'meeting_notes',
        name: 'Meeting Notes',
        category: 'collaboration',
        description: 'Agenda, discussion highlights, decisions & action items'
    },
    {
        id: 'product_roadmap',
        name: 'Product Roadmap',
        category: 'planning',
        description: 'Features, priorities, interactive timeline & status table'
    },
    {
        id: 'retrospective',
        name: 'Retrospective',
        category: 'collaboration',
        description: 'What went well, what to improve & team action items'
    },
    {
        id: 'swot',
        name: 'SWOT Analysis',
        category: 'strategy',
        description: 'Strengths, Weaknesses, Opportunities & Threats 2x2 matrix'
    },
    {
        id: 'user_journey',
        name: 'User Journey',
        category: 'strategy',
        description: 'Stages, user actions, touchpoints, emotions & opportunities'
    },
    {
        id: 'flowchart',
        name: 'Flowchart',
        category: 'diagrams',
        description: 'Editable login authentication flow with decision branches'
    },
    {
        id: 'mind_map',
        name: 'Mind Map',
        category: 'diagrams',
        description: 'Central topic with expandable branches and auto-layout'
    },
    {
        id: 'sprint_planning',
        name: 'Sprint Planning',
        category: 'planning',
        description: 'Sprint goals, Kanban board & team capacity tracker'
    },
    {
        id: 'architecture',
        name: 'Architecture Diagram',
        category: 'diagrams',
        description: 'Frontend, Backend, Database, APIs & External Services'
    }
];

function makeObj(
        actor: string,
        partial: Partial<WhiteboardObject> & { height: number; type: WhiteboardObjectType; width: number; x: number; y: number; }
): WhiteboardObject {
    const hlc = nextHlc(actor);

    return {
        id: partial.id || uuidv4(),
        type: partial.type,
        x: partial.x,
        y: partial.y,
        width: partial.width,
        height: partial.height,
        rotation: partial.rotation ?? 0,
        zIndex: partial.zIndex ?? 1,
        text: partial.text,
        style: partial.style,
        data: partial.data,
        createdBy: actor,
        updatedBy: actor,
        createdAt: hlc.ts,
        updatedAt: hlc.ts,
        deletedAt: null,
        _hlc: hlc
    };
}

function addObjs(doc: SerializedWhiteboardDocument, objs: WhiteboardObject[]) {
    for (const o of objs) {
        doc.objects[o.id] = o;
    }
}

export function buildTemplateDocument(templateId: string, actorId: string): SerializedWhiteboardDocument {
    const doc = createEmptyDocument();
    const objs: WhiteboardObject[] = [];

    switch (templateId) {
    case 'brainstorming': {
        objs.push(
            makeObj(actorId, {
                type: 'text', x: 80, y: 40, width: 420, height: 48,
                text: 'Product Brainstorming Session',
                style: { fontSize: 28, fontWeight: 'bold', textColor: '#0f172a' }
            }),
            makeObj(actorId, {
                type: 'rounded_rect', x: 420, y: 140, width: 240, height: 90,
                text: 'Central Topic: Q1 Growth',
                style: { fill: '#eff6ff', stroke: '#2563eb', strokeWidth: 2, fontSize: 18, fontWeight: 'semibold', textColor: '#1e3a8a', cornerRadius: 16 }
            }),
            makeObj(actorId, {
                type: 'sticky', x: 100, y: 280, width: 210, height: 170,
                text: 'Idea 1: Self-serve onboarding checklist',
                style: { fill: '#fef08a', stroke: '#eab308', textColor: '#422006', fontSize: 15 }
            }),
            makeObj(actorId, {
                type: 'sticky', x: 340, y: 280, width: 210, height: 170,
                text: 'Idea 2: Interactive meeting templates',
                style: { fill: '#bae6fd', stroke: '#38bdf8', textColor: '#0c4a6e', fontSize: 15 }
            }),
            makeObj(actorId, {
                type: 'sticky', x: 580, y: 280, width: 210, height: 170,
                text: 'Idea 3: One-click summary & action export',
                style: { fill: '#bbf7d0', stroke: '#4ade80', textColor: '#052e16', fontSize: 15 }
            }),
            makeObj(actorId, {
                type: 'rect', x: 830, y: 260, width: 280, height: 220,
                text: 'Voting Area — Drag top ideas here',
                style: { fill: '#f8fafc', stroke: '#7c3aed', strokeWidth: 2, strokeStyle: 'dashed', fontSize: 15, fontWeight: 'semibold', textColor: '#5b21b6' }
            })
        );
        break;
    }

    case 'meeting_notes': {
        objs.push(
            makeObj(actorId, {
                type: 'text', x: 80, y: 40, width: 420, height: 48,
                text: 'Meeting Notes — Weekly Sync',
                style: { fontSize: 28, fontWeight: 'bold', textColor: '#0f172a' }
            }),
            makeObj(actorId, {
                type: 'rounded_rect', x: 80, y: 120, width: 320, height: 240,
                text: 'Agenda\n• Review sprint progress\n• Unblock design specs\n• Release readiness',
                style: { fill: '#eff6ff', stroke: '#3b82f6', strokeWidth: 2, fontSize: 15, textAlign: 'left', textColor: '#1e293b', cornerRadius: 12 }
            }),
            makeObj(actorId, {
                type: 'rounded_rect', x: 430, y: 120, width: 320, height: 240,
                text: 'Discussion\n• Performance benchmarks look solid\n• Need Safari QA pass before release',
                style: { fill: '#f5f3ff', stroke: '#8b5cf6', strokeWidth: 2, fontSize: 15, textAlign: 'left', textColor: '#1e293b', cornerRadius: 12 }
            }),
            makeObj(actorId, {
                type: 'rounded_rect', x: 80, y: 390, width: 320, height: 220,
                text: 'Decisions\n• Ship v2.4 on Thursday\n• Enable collaborative whiteboard by default',
                style: { fill: '#ecfdf5', stroke: '#10b981', strokeWidth: 2, fontSize: 15, textAlign: 'left', textColor: '#064e3b', cornerRadius: 12 }
            }),
            makeObj(actorId, {
                type: 'sticky', x: 430, y: 390, width: 320, height: 220,
                text: 'Action Items\n@Alice: Finalize API docs\n@Bob: Run cross-browser tests\n@Carol: Update release notes',
                style: { fill: '#fef08a', stroke: '#eab308', textColor: '#422006', fontSize: 15 }
            })
        );
        break;
    }

    case 'swot': {
        objs.push(
            makeObj(actorId, {
                type: 'text', x: 80, y: 40, width: 360, height: 48,
                text: 'SWOT Analysis',
                style: { fontSize: 28, fontWeight: 'bold', textColor: '#0f172a' }
            }),
            makeObj(actorId, {
                type: 'rounded_rect', x: 80, y: 120, width: 360, height: 230,
                text: 'Strengths\n• Integrated video + whiteboard\n• Low-latency WebRTC & CRDT sync',
                style: { fill: '#ecfdf5', stroke: '#10b981', strokeWidth: 2, fontSize: 15, textAlign: 'left', textColor: '#064e3b', cornerRadius: 12 }
            }),
            makeObj(actorId, {
                type: 'rounded_rect', x: 470, y: 120, width: 360, height: 230,
                text: 'Weaknesses\n• Onboarding tour still manual\n• Limited third-party import formats',
                style: { fill: '#fef2f2', stroke: '#ef4444', strokeWidth: 2, fontSize: 15, textAlign: 'left', textColor: '#7f1d1d', cornerRadius: 12 }
            }),
            makeObj(actorId, {
                type: 'rounded_rect', x: 80, y: 380, width: 360, height: 230,
                text: 'Opportunities\n• Enterprise remote workshops\n• AI-assisted diagramming',
                style: { fill: '#eff6ff', stroke: '#3b82f6', strokeWidth: 2, fontSize: 15, textAlign: 'left', textColor: '#1e3a8a', cornerRadius: 12 }
            }),
            makeObj(actorId, {
                type: 'rounded_rect', x: 470, y: 380, width: 360, height: 230,
                text: 'Threats\n• Incumbent suite bundling\n• Strict enterprise compliance audits',
                style: { fill: '#fff7ed', stroke: '#f97316', strokeWidth: 2, fontSize: 15, textAlign: 'left', textColor: '#7c2d12', cornerRadius: 12 }
            })
        );
        break;
    }

    case 'retrospective': {
        objs.push(
            makeObj(actorId, {
                type: 'text', x: 80, y: 40, width: 380, height: 48,
                text: 'Sprint Retrospective',
                style: { fontSize: 28, fontWeight: 'bold', textColor: '#0f172a' }
            }),
            makeObj(actorId, {
                type: 'rounded_rect', x: 80, y: 110, width: 260, height: 50,
                text: 'What Went Well',
                style: { fill: '#dcfce7', stroke: '#16a34a', strokeWidth: 2, fontSize: 16, fontWeight: 'bold', textColor: '#14532d', cornerRadius: 10 }
            }),
            makeObj(actorId, {
                type: 'sticky', x: 95, y: 185, width: 230, height: 150,
                text: 'Zero downtime during deployment!',
                style: { fill: '#bbf7d0', stroke: '#4ade80', textColor: '#052e16', fontSize: 14 }
            }),
            makeObj(actorId, {
                type: 'rounded_rect', x: 380, y: 110, width: 260, height: 50,
                text: 'To Improve',
                style: { fill: '#fee2e2', stroke: '#dc2626', strokeWidth: 2, fontSize: 16, fontWeight: 'bold', textColor: '#7f1d1d', cornerRadius: 10 }
            }),
            makeObj(actorId, {
                type: 'sticky', x: 395, y: 185, width: 230, height: 150,
                text: 'Clarify acceptance criteria earlier in grooming',
                style: { fill: '#fbcfe8', stroke: '#f472b6', textColor: '#500724', fontSize: 14 }
            }),
            makeObj(actorId, {
                type: 'rounded_rect', x: 680, y: 110, width: 260, height: 50,
                text: 'Action Items',
                style: { fill: '#dbeafe', stroke: '#2563eb', strokeWidth: 2, fontSize: 16, fontWeight: 'bold', textColor: '#1e3a8a', cornerRadius: 10 }
            }),
            makeObj(actorId, {
                type: 'sticky', x: 695, y: 185, width: 230, height: 150,
                text: 'Add automated E2E checks in CI',
                style: { fill: '#fef08a', stroke: '#eab308', textColor: '#422006', fontSize: 14 }
            })
        );
        break;
    }

    case 'flowchart': {
        const nStart = makeObj(actorId, {
            type: 'diagram_node', x: 320, y: 60, width: 180, height: 64,
            text: 'Start',
            data: { shape: 'terminator' },
            style: { fill: '#ecfdf5', stroke: '#10b981', strokeWidth: 2, fontSize: 16, fontWeight: 'semibold', textColor: '#065f46' }
        });
        const nLogin = makeObj(actorId, {
            type: 'diagram_node', x: 310, y: 180, width: 200, height: 70,
            text: 'User Login',
            data: { shape: 'process' },
            style: { fill: '#eff6ff', stroke: '#2563eb', strokeWidth: 2, fontSize: 16, fontWeight: 'semibold', textColor: '#1e3a8a' }
        });
        const nDecision = makeObj(actorId, {
            type: 'diagram_node', x: 310, y: 310, width: 200, height: 100,
            text: 'Valid Credentials?',
            data: { shape: 'decision' },
            style: { fill: '#fefce8', stroke: '#d97706', strokeWidth: 2, fontSize: 15, fontWeight: 'semibold', textColor: '#78350f' }
        });
        const nDash = makeObj(actorId, {
            type: 'diagram_node', x: 620, y: 325, width: 200, height: 70,
            text: 'Dashboard',
            data: { shape: 'process' },
            style: { fill: '#ecfdf5', stroke: '#059669', strokeWidth: 2, fontSize: 16, fontWeight: 'semibold', textColor: '#064e3b' }
        });
        const nErr = makeObj(actorId, {
            type: 'diagram_node', x: 310, y: 480, width: 200, height: 70,
            text: 'Error Message',
            data: { shape: 'io' },
            style: { fill: '#fef2f2', stroke: '#dc2626', strokeWidth: 2, fontSize: 16, fontWeight: 'semibold', textColor: '#7f1d1d' }
        });

        objs.push(
            nStart, nLogin, nDecision, nDash, nErr,
            makeObj(actorId, {
                type: 'connector', x: 0, y: 0, width: 10, height: 10,
                data: { fromId: nStart.id, toId: nLogin.id, arrowEnd: true, label: '' },
                style: { stroke: '#475569', strokeWidth: 2 }
            }),
            makeObj(actorId, {
                type: 'connector', x: 0, y: 0, width: 10, height: 10,
                data: { fromId: nLogin.id, toId: nDecision.id, arrowEnd: true, label: '' },
                style: { stroke: '#475569', strokeWidth: 2 }
            }),
            makeObj(actorId, {
                type: 'connector', x: 0, y: 0, width: 10, height: 10,
                data: { fromId: nDecision.id, toId: nDash.id, arrowEnd: true, label: 'Yes' },
                style: { stroke: '#059669', strokeWidth: 2 }
            }),
            makeObj(actorId, {
                type: 'connector', x: 0, y: 0, width: 10, height: 10,
                data: { fromId: nDecision.id, toId: nErr.id, arrowEnd: true, label: 'No' },
                style: { stroke: '#dc2626', strokeWidth: 2 }
            })
        );
        break;
    }

    case 'mind_map': {
        const root = makeObj(actorId, {
            type: 'mindmap_node', x: 180, y: 260, width: 200, height: 64,
            text: 'Central Topic',
            data: { rootId: 'root', parentId: null, layout: 'left-to-right', collapsed: false, isRoot: true },
            style: { fill: '#2563eb', stroke: '#1d4ed8', strokeWidth: 2, textColor: '#ffffff', fontSize: 16, fontWeight: 'bold' }
        });
        const c1 = makeObj(actorId, {
            type: 'mindmap_node', x: 460, y: 140, width: 180, height: 52,
            text: 'Research & Discovery',
            data: { rootId: root.id, parentId: root.id, collapsed: false },
            style: { fill: '#eff6ff', stroke: '#3b82f6', strokeWidth: 2, textColor: '#1e3a8a', fontSize: 14, fontWeight: 'semibold' }
        });
        const c2 = makeObj(actorId, {
            type: 'mindmap_node', x: 460, y: 266, width: 180, height: 52,
            text: 'Design & Architecture',
            data: { rootId: root.id, parentId: root.id, collapsed: false },
            style: { fill: '#f5f3ff', stroke: '#8b5cf6', strokeWidth: 2, textColor: '#4c1d95', fontSize: 14, fontWeight: 'semibold' }
        });
        const c3 = makeObj(actorId, {
            type: 'mindmap_node', x: 460, y: 392, width: 180, height: 52,
            text: 'Launch & Feedback',
            data: { rootId: root.id, parentId: root.id, collapsed: false },
            style: { fill: '#ecfdf5', stroke: '#10b981', strokeWidth: 2, textColor: '#064e3b', fontSize: 14, fontWeight: 'semibold' }
        });

        objs.push(
            root, c1, c2, c3,
            makeObj(actorId, {
                type: 'connector', x: 0, y: 0, width: 10, height: 10,
                data: { fromId: root.id, toId: c1.id, curved: true, arrowEnd: false },
                style: { stroke: '#3b82f6', strokeWidth: 2 }
            }),
            makeObj(actorId, {
                type: 'connector', x: 0, y: 0, width: 10, height: 10,
                data: { fromId: root.id, toId: c2.id, curved: true, arrowEnd: false },
                style: { stroke: '#8b5cf6', strokeWidth: 2 }
            }),
            makeObj(actorId, {
                type: 'connector', x: 0, y: 0, width: 10, height: 10,
                data: { fromId: root.id, toId: c3.id, curved: true, arrowEnd: false },
                style: { stroke: '#10b981', strokeWidth: 2 }
            })
        );
        break;
    }

    case 'product_roadmap': {
        objs.push(
            makeObj(actorId, {
                type: 'text', x: 60, y: 35, width: 400, height: 48,
                text: 'Product Roadmap — H1',
                style: { fontSize: 28, fontWeight: 'bold', textColor: '#0f172a' }
            }),
            makeObj(actorId, {
                type: 'timeline', x: 60, y: 100, width: 880, height: 320,
                text: 'Release Schedule',
                data: {
                    zoomDays: 30,
                    tasks: {
                        't1': { id: 't1', title: 'CRDT Collaboration Engine', startDay: 0, durationDays: 10, owner: 'Alice', status: 'done', color: '#10b981', dependsOn: [] },
                        't2': { id: 't2', title: 'Diagram & Mind Map Studio', startDay: 8, durationDays: 12, owner: 'Bob', status: 'in_progress', color: '#2563eb', dependsOn: [ 't1' ] },
                        't3': { id: 't3', title: 'Data Tables & Kanban Sync', startDay: 16, durationDays: 10, owner: 'Carol', status: 'planned', color: '#7c3aed', dependsOn: [ 't2' ] }
                    }
                }
            }),
            makeObj(actorId, {
                type: 'table', x: 60, y: 450, width: 880, height: 240,
                text: 'Feature Priorities',
                data: {
                    columns: [
                        { id: 'c1', title: 'Feature', width: 260 },
                        { id: 'c2', title: 'Priority', width: 160 },
                        { id: 'c3', title: 'Status', width: 180 },
                        { id: 'c4', title: 'Owner', width: 180 }
                    ],
                    rows: [ 'r1', 'r2', 'r3' ],
                    cells: {
                        'r1:c1': { value: 'Infinite Canvas & Drawing' },
                        'r1:c2': { value: 'P0' },
                        'r1:c3': { value: 'Shipped' },
                        'r1:c4': { value: 'Core Team' },
                        'r2:c1': { value: 'Real-time Cursors & Presence' },
                        'r2:c2': { value: 'P0' },
                        'r2:c3': { value: 'In Progress' },
                        'r2:c4': { value: 'Realtime Team' },
                        'r3:c1': { value: 'Enterprise Permissions' },
                        'r3:c2': { value: 'P1' },
                        'r3:c3': { value: 'Planned' },
                        'r3:c4': { value: 'Security Team' }
                    }
                }
            })
        );
        break;
    }

    case 'sprint_planning': {
        const cols: Record<string, any> = {};

        for (const c of KANBAN_DEFAULT_COLUMNS) {
            cols[c.id] = { id: c.id, title: c.title, color: c.color, order: KANBAN_DEFAULT_COLUMNS.indexOf(c) };
        }
        objs.push(
            makeObj(actorId, {
                type: 'text', x: 60, y: 35, width: 420, height: 48,
                text: 'Sprint Planning Board',
                style: { fontSize: 28, fontWeight: 'bold', textColor: '#0f172a' }
            }),
            makeObj(actorId, {
                type: 'sticky', x: 60, y: 100, width: 320, height: 110,
                text: 'Sprint Goal: Launch Faceonn Whiteboard Beta with real-time sync & templates.',
                style: { fill: '#fef08a', stroke: '#eab308', textColor: '#422006', fontSize: 14 }
            }),
            makeObj(actorId, {
                type: 'kanban', x: 60, y: 235, width: 1080, height: 430,
                text: 'Sprint Board',
                data: {
                    columns: cols,
                    cards: {
                        'k1': { id: 'k1', columnId: 'backlog', title: 'Offline queue recovery', description: 'Replay pending ops on reconnect', priority: 'medium', assignee: 'Alice', dueDate: '2026-12-28', labels: [ 'Sync' ], order: 0 },
                        'k2': { id: 'k2', columnId: 'todo', title: 'SVG export polish', description: 'Preserve sticky shadows', priority: 'low', assignee: 'Bob', dueDate: '2026-12-26', labels: [ 'UI' ], order: 0 },
                        'k3': { id: 'k3', columnId: 'in_progress', title: 'Mind map radial layout', description: 'Support collapse/expand', priority: 'high', assignee: 'Carol', dueDate: '2026-12-24', labels: [ 'Diagrams' ], order: 0 },
                        'k4': { id: 'k4', columnId: 'done', title: 'CRDT conflict tests', description: 'Multi-user field merge', priority: 'high', assignee: 'Dave', dueDate: '2026-12-22', labels: [ 'QA' ], order: 0 }
                    }
                }
            })
        );
        break;
    }

    case 'project_planning': {
        objs.push(
            makeObj(actorId, {
                type: 'text', x: 60, y: 35, width: 400, height: 48,
                text: 'Project Plan & Milestones',
                style: { fontSize: 28, fontWeight: 'bold', textColor: '#0f172a' }
            }),
            makeObj(actorId, {
                type: 'table', x: 60, y: 110, width: 780, height: 280,
                text: 'Deliverables Tracker',
                data: {
                    columns: [
                        { id: 'c1', title: 'Milestone', width: 240 },
                        { id: 'c2', title: 'Owner', width: 160 },
                        { id: 'c3', title: 'Target Date', width: 160 },
                        { id: 'c4', title: 'Status', width: 160 }
                    ],
                    rows: [ 'r1', 'r2', 'r3' ],
                    cells: {
                        'r1:c1': { value: 'Architecture Sign-off' },
                        'r1:c2': { value: 'Tech Lead' },
                        'r1:c3': { value: 'Week 1' },
                        'r1:c4': { value: 'Complete' },
                        'r2:c1': { value: 'Core Workspace Beta' },
                        'r2:c2': { value: 'Frontend' },
                        'r2:c3': { value: 'Week 3' },
                        'r2:c4': { value: 'In Progress' },
                        'r3:c1': { value: 'Load & Security Audit' },
                        'r3:c2': { value: 'Platform' },
                        'r3:c3': { value: 'Week 4' },
                        'r3:c4': { value: 'Scheduled' }
                    }
                }
            }),
            makeObj(actorId, {
                type: 'sticky', x: 60, y: 420, width: 240, height: 150,
                text: 'Key Risk: High-density rooms (>50 editors) — mitigate with throttled cursors',
                style: { fill: '#fed7aa', stroke: '#fb923c', textColor: '#431407', fontSize: 14 }
            })
        );
        break;
    }

    case 'user_journey': {
        const stages = [ 'Awareness', 'Onboarding', 'Collaboration', 'Retention', 'Advocacy' ];
        const colors = [ '#eff6ff', '#f5f3ff', '#ecfdf5', '#fefce8', '#fff7ed' ];

        objs.push(
            makeObj(actorId, {
                type: 'text', x: 60, y: 30, width: 380, height: 48,
                text: 'Customer User Journey Map',
                style: { fontSize: 28, fontWeight: 'bold', textColor: '#0f172a' }
            })
        );

        stages.forEach((stage, i) => {
            const x = 60 + i * 210;

            objs.push(
                makeObj(actorId, {
                    type: 'rounded_rect', x, y: 100, width: 190, height: 54,
                    text: stage,
                    style: { fill: '#1e293b', stroke: '#0f172a', textColor: '#ffffff', fontSize: 15, fontWeight: 'bold', cornerRadius: 10 }
                }),
                makeObj(actorId, {
                    type: 'sticky', x, y: 175, width: 190, height: 130,
                    text: `Actions:\nUser explores ${stage.toLowerCase()} flow`,
                    style: { fill: colors[i], stroke: '#94a3b8', textColor: '#1e293b', fontSize: 13 }
                }),
                makeObj(actorId, {
                    type: 'sticky', x, y: 325, width: 190, height: 120,
                    text: 'Opportunity:\nStreamline step & add tooltip',
                    style: { fill: '#fef08a', stroke: '#eab308', textColor: '#422006', fontSize: 13 }
                })
            );
        });
        break;
    }

    case 'architecture': {
        const fe = makeObj(actorId, {
            type: 'diagram_node', x: 80, y: 200, width: 190, height: 80,
            text: 'Frontend\n(React + Canvas)',
            data: { shape: 'process' },
            style: { fill: '#eff6ff', stroke: '#2563eb', strokeWidth: 2, fontSize: 15, fontWeight: 'semibold', textColor: '#1e3a8a' }
        });
        const api = makeObj(actorId, {
            type: 'diagram_node', x: 350, y: 200, width: 190, height: 80,
            text: 'APIs & Socket.IO\n(Express + WS)',
            data: { shape: 'process' },
            style: { fill: '#f5f3ff', stroke: '#7c3aed', strokeWidth: 2, fontSize: 15, fontWeight: 'semibold', textColor: '#4c1d95' }
        });
        const be = makeObj(actorId, {
            type: 'diagram_node', x: 620, y: 110, width: 190, height: 80,
            text: 'Backend Services\n(CRDT + RBAC)',
            data: { shape: 'process' },
            style: { fill: '#ecfdf5', stroke: '#059669', strokeWidth: 2, fontSize: 15, fontWeight: 'semibold', textColor: '#064e3b' }
        });
        const db = makeObj(actorId, {
            type: 'diagram_node', x: 620, y: 280, width: 190, height: 90,
            text: 'PostgreSQL DB',
            data: { shape: 'database' },
            style: { fill: '#fefce8', stroke: '#d97706', strokeWidth: 2, fontSize: 15, fontWeight: 'semibold', textColor: '#78350f' }
        });
        const ext = makeObj(actorId, {
            type: 'diagram_node', x: 350, y: 360, width: 190, height: 75,
            text: 'External Services\n(Jitsi / Media)',
            data: { shape: 'io' },
            style: { fill: '#fff7ed', stroke: '#ea580c', strokeWidth: 2, fontSize: 14, fontWeight: 'semibold', textColor: '#7c2d12' }
        });

        objs.push(
            fe, api, be, db, ext,
            makeObj(actorId, {
                type: 'connector', x: 0, y: 0, width: 10, height: 10,
                data: { fromId: fe.id, toId: api.id, arrowEnd: true, label: 'REST / WS' },
                style: { stroke: '#475569', strokeWidth: 2 }
            }),
            makeObj(actorId, {
                type: 'connector', x: 0, y: 0, width: 10, height: 10,
                data: { fromId: api.id, toId: be.id, arrowEnd: true, label: 'Auth + Ops' },
                style: { stroke: '#475569', strokeWidth: 2 }
            }),
            makeObj(actorId, {
                type: 'connector', x: 0, y: 0, width: 10, height: 10,
                data: { fromId: be.id, toId: db.id, arrowEnd: true, label: 'Persist' },
                style: { stroke: '#475569', strokeWidth: 2 }
            }),
            makeObj(actorId, {
                type: 'connector', x: 0, y: 0, width: 10, height: 10,
                data: { fromId: api.id, toId: ext.id, arrowEnd: true, label: 'JWT' },
                style: { stroke: '#475569', strokeWidth: 2 }
            })
        );
        break;
    }

    default:
        break;
    }

    addObjs(doc, objs);

    return doc;
}
