import getStroke from 'perfect-freehand';

import { GRID_SNAP_SIZE } from './constants';
import { WhiteboardObject, WhiteboardPoint } from './types';

export function snapValue(value: number, enabled: boolean, gridSize = GRID_SNAP_SIZE): number {
    if (!enabled) return value;

    return Math.round(value / gridSize) * gridSize;
}

export function getSvgPathFromStroke(stroke: number[][]): string {
    if (!stroke.length) return '';
    const d = stroke.reduce<Array<string | number>>(
        (acc, [ x0, y0 ], i, arr) => {
            const [ x1, y1 ] = arr[(i + 1) % arr.length];

            acc.push(x0, y0, (x0 + x1) / 2, (y0 + y1) / 2);

            return acc;
        },
        [ 'M', ...stroke[0], 'Q' ]
    );

    d.push('Z');

    return d.join(' ');
}

export function buildFreehandOutlinePath(points: WhiteboardPoint[], strokeWidth: number, isHighlighter = false): string {
    if (!points || points.length === 0) return '';
    const input = points.map(p => [ p.x, p.y, p.pressure ?? 0.5 ]);
    const outline = getStroke(input, {
        size: strokeWidth,
        thinning: isHighlighter ? 0 : 0.45,
        smoothing: 0.5,
        streamline: 0.5,
        simulatePressure: !points.some(p => p.pressure !== undefined && p.pressure !== 0.5)
    });

    return getSvgPathFromStroke(outline);
}

export function computePointsBounds(points: WhiteboardPoint[]): { height: number; width: number; x: number; y: number; } {
    if (!points.length) {
        return { x: 0, y: 0, width: 1, height: 1 };
    }
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;

    for (const p of points) {
        if (p.x < minX) minX = p.x;
        if (p.y < minY) minY = p.y;
        if (p.x > maxX) maxX = p.x;
        if (p.y > maxY) maxY = p.y;
    }

    return {
        x: minX,
        y: minY,
        width: Math.max(1, maxX - minX),
        height: Math.max(1, maxY - minY)
    };
}

export function distancePointToSegment(
        px: number,
        py: number,
        ax: number,
        ay: number,
        bx: number,
        by: number
): number {
    const dx = bx - ax;
    const dy = by - ay;
    const lenSq = dx * dx + dy * dy;

    if (lenSq === 0) return Math.hypot(px - ax, py - ay);
    const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq));

    return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

export function isPointNearObject(obj: WhiteboardObject, wx: number, wy: number, tolerance = 12): boolean {
    if (obj.deletedAt) return false;

    if ((obj.type === 'pen' || obj.type === 'highlighter') && obj.points && obj.points.length > 0) {
        const hitTol = tolerance + (obj.style?.strokeWidth || 4) / 2;

        if (obj.points.length === 1) {
            return Math.hypot(wx - obj.points[0].x, wy - obj.points[0].y) <= hitTol;
        }
        for (let i = 1; i < obj.points.length; i++) {
            if (distancePointToSegment(
                wx, wy,
                obj.points[i - 1].x, obj.points[i - 1].y,
                obj.points[i].x, obj.points[i].y
            ) <= hitTol) {
                return true;
            }
        }

        return false;
    }

    return (
        wx >= obj.x - tolerance
        && wx <= obj.x + obj.width + tolerance
        && wy >= obj.y - tolerance
        && wy <= obj.y + obj.height + tolerance
    );
}

/**
 * Computes edge anchor points between two objects so connectors auto-adjust
 * cleanly as nodes move.
 *
 * @param {WhiteboardObject} conn - Connector object.
 * @param {Record} objectsMap - Map of all board objects.
 * @returns {Object} Anchor coordinates.
 */
export function resolveConnectorEndpoints(
        conn: WhiteboardObject,
        objectsMap: Record<string, WhiteboardObject>
): { x1: number; x2: number; y1: number; y2: number; } {
    const fromId = conn.data?.fromId;
    const toId = conn.data?.toId;
    const fromObj = fromId ? objectsMap[fromId] : undefined;
    const toObj = toId ? objectsMap[toId] : undefined;

    if (fromObj && !fromObj.deletedAt && toObj && !toObj.deletedAt) {
        const fx = fromObj.x + fromObj.width / 2;
        const fy = fromObj.y + fromObj.height / 2;
        const tx = toObj.x + toObj.width / 2;
        const ty = toObj.y + toObj.height / 2;
        const dx = tx - fx;
        const dy = ty - fy;

        if (Math.abs(dx) >= Math.abs(dy)) {
            return {
                x1: dx >= 0 ? fromObj.x + fromObj.width : fromObj.x,
                y1: fy,
                x2: dx >= 0 ? toObj.x : toObj.x + toObj.width,
                y2: ty
            };
        }

        return {
            x1: fx,
            y1: dy >= 0 ? fromObj.y + fromObj.height : fromObj.y,
            x2: tx,
            y2: dy >= 0 ? toObj.y : toObj.y + toObj.height
        };
    }

    return {
        x1: conn.data?.x1 ?? conn.x,
        y1: conn.data?.y1 ?? conn.y,
        x2: conn.data?.x2 ?? conn.x + conn.width,
        y2: conn.data?.y2 ?? conn.y + conn.height
    };
}

export interface IAlignmentGuide {
    orientation: 'horizontal' | 'vertical';
    position: number;
}

export function computeAlignmentGuides(
        movingRect: { height: number; width: number; x: number; y: number; },
        otherObjects: WhiteboardObject[],
        threshold = 6
): { dx: number; dy: number; guides: IAlignmentGuide[]; } {
    const guides: IAlignmentGuide[] = [];
    let snapDx = 0;
    let snapDy = 0;
    let bestDx = threshold + 1;
    let bestDy = threshold + 1;

    const mLeft = movingRect.x;
    const mCx = movingRect.x + movingRect.width / 2;
    const mRight = movingRect.x + movingRect.width;
    const mTop = movingRect.y;
    const mCy = movingRect.y + movingRect.height / 2;
    const mBottom = movingRect.y + movingRect.height;

    for (const o of otherObjects) {
        if (o.deletedAt || o.type === 'connector') continue;
        const oXs = [ o.x, o.x + o.width / 2, o.x + o.width ];
        const mXs = [ mLeft, mCx, mRight ];

        for (const mx of mXs) {
            for (const ox of oXs) {
                const diff = ox - mx;

                if (Math.abs(diff) <= threshold && Math.abs(diff) < bestDx) {
                    bestDx = Math.abs(diff);
                    snapDx = diff;
                }
            }
        }

        const oYs = [ o.y, o.y + o.height / 2, o.y + o.height ];
        const mYs = [ mTop, mCy, mBottom ];

        for (const my of mYs) {
            for (const oy of oYs) {
                const diff = oy - my;

                if (Math.abs(diff) <= threshold && Math.abs(diff) < bestDy) {
                    bestDy = Math.abs(diff);
                    snapDy = diff;
                }
            }
        }
    }

    if (bestDx <= threshold) {
        const finalXs = [ mLeft + snapDx, mCx + snapDx, mRight + snapDx ];

        for (const o of otherObjects) {
            if (o.deletedAt || o.type === 'connector') continue;
            for (const ox of [ o.x, o.x + o.width / 2, o.x + o.width ]) {
                if (finalXs.some(fx => Math.abs(fx - ox) < 0.5)) {
                    guides.push({ orientation: 'vertical', position: ox });
                }
            }
        }
    }

    if (bestDy <= threshold) {
        const finalYs = [ mTop + snapDy, mCy + snapDy, mBottom + snapDy ];

        for (const o of otherObjects) {
            if (o.deletedAt || o.type === 'connector') continue;
            for (const oy of [ o.y, o.y + o.height / 2, o.y + o.height ]) {
                if (finalYs.some(fy => Math.abs(fy - oy) < 0.5)) {
                    guides.push({ orientation: 'horizontal', position: oy });
                }
            }
        }
    }

    return {
        dx: bestDx <= threshold ? snapDx : 0,
        dy: bestDy <= threshold ? snapDy : 0,
        guides
    };
}

export type MindMapLayoutDirection = 'left-to-right' | 'right-to-left' | 'top-to-bottom' | 'radial';

/**
 * Reorganizes a mind map tree cleanly around its root node.
 *
 * @param {string} rootId - Root node ID.
 * @param {Record} objectsMap - Map of all board objects.
 * @param {MindMapLayoutDirection} direction - Target layout direction.
 * @returns {Record} Updated node positions.
 */
export function computeMindMapLayoutPositions(
        rootId: string,
        objectsMap: Record<string, WhiteboardObject>,
        direction: MindMapLayoutDirection
): Record<string, { x: number; y: number; }> {
    const root = objectsMap[rootId];

    if (!root || root.deletedAt) return {};

    const nodes = Object.values(objectsMap).filter(
        o => !o.deletedAt && o.type === 'mindmap_node'
    );
    const childrenByParent = new Map<string, WhiteboardObject[]>();

    for (const n of nodes) {
        const pId = n.data?.parentId;

        if (pId) {
            const list = childrenByParent.get(pId) || [];

            list.push(n);
            childrenByParent.set(pId, list);
        }
    }

    const positions: Record<string, { x: number; y: number; }> = {
        [root.id]: { x: root.x, y: root.y }
    };

    const hGap = 80;
    const vGap = 28;

    const getSubtreeSpan = (nodeId: string, vertical: boolean): number => {
        const node = objectsMap[nodeId];

        if (!node || node.data?.collapsed) {
            return node ? (vertical ? node.height : node.width) : 60;
        }
        const kids = childrenByParent.get(nodeId) || [];

        if (kids.length === 0) {
            return vertical ? node.height : node.width;
        }
        const kidsSpan = kids.reduce((sum, k) => sum + getSubtreeSpan(k.id, vertical), 0) + (kids.length - 1) * vGap;

        return Math.max(vertical ? node.height : node.width, kidsSpan);
    };

    if (direction === 'radial') {
        const firstLevel = childrenByParent.get(root.id) || [];
        const cx = root.x + root.width / 2;
        const cy = root.y + root.height / 2;

        const placeRadial = (parent: WhiteboardObject, kids: WhiteboardObject[], baseAngle: number, spread: number, depth: number) => {
            if (!kids.length || parent.data?.collapsed) return;
            const radius = 210 * depth;
            const step = spread / Math.max(1, kids.length);

            kids.forEach((child, idx) => {
                const angle = baseAngle - spread / 2 + step * (idx + 0.5);
                const x = cx + Math.cos(angle) * radius - child.width / 2;
                const y = cy + Math.sin(angle) * radius - child.height / 2;

                positions[child.id] = { x, y };
                const grandKids = childrenByParent.get(child.id) || [];

                placeRadial(child, grandKids, angle, Math.max(Math.PI / 4, step * 0.9), depth + 0.85);
            });
        };

        placeRadial(root, firstLevel, 0, Math.PI * 2, 1);

        return positions;
    }

    if (direction === 'top-to-bottom') {
        const placeTB = (node: WhiteboardObject, centerX: number, topY: number) => {
            positions[node.id] = { x: centerX - node.width / 2, y: topY };
            if (node.data?.collapsed) return;
            const kids = childrenByParent.get(node.id) || [];

            if (!kids.length) return;
            const totalW = kids.reduce((s, k) => s + getSubtreeSpan(k.id, false), 0) + (kids.length - 1) * vGap;
            let curX = centerX - totalW / 2;

            for (const kid of kids) {
                const span = getSubtreeSpan(kid.id, false);

                placeTB(kid, curX + span / 2, topY + node.height + hGap);
                curX += span + vGap;
            }
        };

        placeTB(root, root.x + root.width / 2, root.y);

        return positions;
    }

    // left-to-right or right-to-left
    const dirSign = direction === 'right-to-left' ? -1 : 1;
    const placeHorizontal = (node: WhiteboardObject, x: number, centerY: number) => {
        positions[node.id] = { x, y: centerY - node.height / 2 };
        if (node.data?.collapsed) return;
        const kids = childrenByParent.get(node.id) || [];

        if (!kids.length) return;
        const totalH = kids.reduce((s, k) => s + getSubtreeSpan(k.id, true), 0) + (kids.length - 1) * vGap;
        let curY = centerY - totalH / 2;

        for (const kid of kids) {
            const span = getSubtreeSpan(kid.id, true);
            const nextX = dirSign > 0
                ? x + node.width + hGap
                : x - hGap - kid.width;

            placeHorizontal(kid, nextX, curY + span / 2);
            curY += span + vGap;
        }
    };

    placeHorizontal(root, root.x, root.y + root.height / 2);

    return positions;
}
