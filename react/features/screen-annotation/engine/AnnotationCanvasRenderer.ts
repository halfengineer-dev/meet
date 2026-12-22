import { REFERENCE_CANVAS_WIDTH } from '../constants';
import { normalizedToCanvasPoint } from '../functions';
import {
    AnnotationItem,
    IAnnotationPoint,
    IShapeAnnotation,
    IStrokeAnnotation,
    ITextAnnotation,
    IVideoContentRect
} from '../types';

export interface ILiveStrokePreview {
    color: string;
    id: string;
    points: IAnnotationPoint[];
    tool: 'pen' | 'highlighter';
    width: number;
}

export interface ILiveShapePreview {
    color: string;
    end: IAnnotationPoint;
    start: IAnnotationPoint;
    tool: 'arrow' | 'line' | 'rect' | 'ellipse';
    width: number;
}

/**
 * Distance from point P to segment AB in CSS pixel coordinates.
 *
 * @param {number} px - Point X coordinate.
 * @param {number} py - Point Y coordinate.
 * @param {number} ax - Segment start X.
 * @param {number} ay - Segment start Y.
 * @param {number} bx - Segment end X.
 * @param {number} by - Segment end Y.
 * @returns {number}
 */
function distanceToSegment( // eslint-disable-line max-params
        px: number,
        py: number,
        ax: number,
        ay: number,
        bx: number,
        by: number
): number {
    const dx = bx - ax;
    const dy = by - ay;
    const lenSq = (dx * dx) + (dy * dy);

    if (lenSq === 0) {
        return Math.hypot(px - ax, py - ay);
    }

    const t = Math.max(0, Math.min(1, (((px - ax) * dx) + ((py - ay) * dy)) / lenSq));
    const projX = ax + (t * dx);
    const projY = ay + (t * dy);

    return Math.hypot(px - projX, py - projY);
}

/**
 * Canvas 2D rendering engine for screen annotations.
 * Designed for zero-React-rerender high-frequency drawing with DPR scaling and smooth Bezier curves.
 */
export class AnnotationCanvasRenderer {
    /**
     * Renders all committed annotations plus any in-progress local/remote strokes and shape previews.
     *
     * @param {CanvasRenderingContext2D} ctx - Canvas 2D context.
     * @param {IVideoContentRect} rect - Visible video content rect.
     * @param {AnnotationItem[]} items - Committed annotation items.
     * @param {Iterable<ILiveStrokePreview>} liveStrokes - In-progress strokes.
     * @param {ILiveShapePreview | null} liveShape - In-progress shape preview.
     * @returns {void}
     */
    static renderScene( // eslint-disable-line max-params
            ctx: CanvasRenderingContext2D,
            rect: IVideoContentRect,
            items: AnnotationItem[],
            liveStrokes: Iterable<ILiveStrokePreview>,
            liveShape: ILiveShapePreview | null
    ): void {
        const width = rect.contentWidth;
        const height = rect.contentHeight;

        ctx.clearRect(0, 0, width, height);

        const scale = Math.max(0.35, rect.renderedWidth / REFERENCE_CANVAS_WIDTH);

        for (const item of items) {
            if (item.kind === 'stroke') {
                AnnotationCanvasRenderer.drawStroke(ctx, item, rect, scale);
            } else if (item.kind === 'shape') {
                AnnotationCanvasRenderer.drawShape(ctx, item, rect, scale);
            } else if (item.kind === 'text') {
                AnnotationCanvasRenderer.drawText(ctx, item, rect, scale);
            }
        }

        for (const stroke of liveStrokes) {
            AnnotationCanvasRenderer.drawStroke(ctx, stroke, rect, scale);
        }

        if (liveShape) {
            AnnotationCanvasRenderer.drawShape(ctx, liveShape, rect, scale);
        }
    }

    /**
     * Draws a freehand pen or highlighter stroke using quadratic Bezier midpoint smoothing.
     * Drawing the entire stroke in a single path prevents self-overlap opacity artifacts on highlighters.
     *
     * @param {CanvasRenderingContext2D} ctx - Canvas 2D context.
     * @param {Object} stroke - Stroke properties and points.
     * @param {IVideoContentRect} rect - Visible video content rect.
     * @param {number} scale - Responsive scale factor.
     * @returns {void}
     */
    static drawStroke( // eslint-disable-line max-params
            ctx: CanvasRenderingContext2D,
            stroke: Pick<IStrokeAnnotation, 'color' | 'points' | 'tool' | 'width'>,
            rect: IVideoContentRect,
            scale: number
    ): void {
        const { points, color, tool, width } = stroke;

        if (!points.length) {
            return;
        }

        const isHighlighter = tool === 'highlighter';
        const baseWidth = Math.max(1, width * scale * (isHighlighter ? 2.8 : 1));

        ctx.save();
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.strokeStyle = color;
        ctx.fillStyle = color;
        ctx.globalAlpha = isHighlighter ? 0.38 : 1;

        if (points.length === 1) {
            const p = normalizedToCanvasPoint(points[0], rect);

            ctx.beginPath();
            ctx.arc(p.x, p.y, baseWidth / 2, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();

            return;
        }

        const hasStylusPressure = !isHighlighter && points.some(p => typeof p.pressure === 'number');

        if (hasStylusPressure && points.length > 2) {
            for (let i = 1; i < points.length; i++) {
                const p0 = normalizedToCanvasPoint(points[i - 1], rect);
                const p1 = normalizedToCanvasPoint(points[i], rect);
                const pressure = points[i].pressure ?? 0.5;
                const segWidth = Math.max(1, baseWidth * (0.55 + (pressure * 0.9)));

                ctx.beginPath();
                ctx.lineWidth = segWidth;
                ctx.moveTo(p0.x, p0.y);
                ctx.lineTo(p1.x, p1.y);
                ctx.stroke();
            }
            ctx.restore();

            return;
        }

        ctx.lineWidth = baseWidth;
        ctx.beginPath();

        const first = normalizedToCanvasPoint(points[0], rect);

        ctx.moveTo(first.x, first.y);

        if (points.length === 2) {
            const second = normalizedToCanvasPoint(points[1], rect);

            ctx.lineTo(second.x, second.y);
        } else {
            for (let i = 1; i < points.length - 1; i++) {
                const curr = normalizedToCanvasPoint(points[i], rect);
                const next = normalizedToCanvasPoint(points[i + 1], rect);
                const midX = (curr.x + next.x) / 2;
                const midY = (curr.y + next.y) / 2;

                ctx.quadraticCurveTo(curr.x, curr.y, midX, midY);
            }

            const last = normalizedToCanvasPoint(points[points.length - 1], rect);

            ctx.lineTo(last.x, last.y);
        }

        ctx.stroke();
        ctx.restore();
    }

    /**
     * Draws an arrow, straight line, rectangle, or ellipse.
     *
     * @param {CanvasRenderingContext2D} ctx - Canvas 2D context.
     * @param {Object} shape - Shape properties.
     * @param {IVideoContentRect} rect - Visible video content rect.
     * @param {number} scale - Responsive scale factor.
     * @returns {void}
     */
    static drawShape( // eslint-disable-line max-params
            ctx: CanvasRenderingContext2D,
            shape: Pick<IShapeAnnotation, 'color' | 'end' | 'start' | 'tool' | 'width'>,
            rect: IVideoContentRect,
            scale: number
    ): void {
        const start = normalizedToCanvasPoint(shape.start, rect);
        const end = normalizedToCanvasPoint(shape.end, rect);
        const lineWidth = Math.max(1.5, shape.width * scale);

        ctx.save();
        ctx.strokeStyle = shape.color;
        ctx.fillStyle = shape.color;
        ctx.lineWidth = lineWidth;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        switch (shape.tool) {
        case 'line': {
            ctx.beginPath();
            ctx.moveTo(start.x, start.y);
            ctx.lineTo(end.x, end.y);
            ctx.stroke();
            break;
        }

        case 'arrow': {
            const dx = end.x - start.x;
            const dy = end.y - start.y;
            const length = Math.hypot(dx, dy);

            if (length < 1) {
                break;
            }

            const angle = Math.atan2(dy, dx);
            const headLength = Math.max(12, Math.min(34, lineWidth * 3.8));
            const headAngle = Math.PI / 6.5;

            const shaftEndX = end.x - ((headLength * 0.65) * Math.cos(angle));
            const shaftEndY = end.y - ((headLength * 0.65) * Math.sin(angle));

            ctx.beginPath();
            ctx.moveTo(start.x, start.y);
            ctx.lineTo(shaftEndX, shaftEndY);
            ctx.stroke();

            ctx.beginPath();
            ctx.moveTo(end.x, end.y);
            ctx.lineTo(
                end.x - (headLength * Math.cos(angle - headAngle)),
                end.y - (headLength * Math.sin(angle - headAngle))
            );
            ctx.lineTo(
                end.x - (headLength * Math.cos(angle + headAngle)),
                end.y - (headLength * Math.sin(angle + headAngle))
            );
            ctx.closePath();
            ctx.fill();
            break;
        }

        case 'rect': {
            const x = Math.min(start.x, end.x);
            const y = Math.min(start.y, end.y);
            const w = Math.abs(end.x - start.x);
            const h = Math.abs(end.y - start.y);

            ctx.strokeRect(x, y, w, h);
            break;
        }

        case 'ellipse': {
            const cx = (start.x + end.x) / 2;
            const cy = (start.y + end.y) / 2;
            const rx = Math.abs(end.x - start.x) / 2;
            const ry = Math.abs(end.y - start.y) / 2;

            ctx.beginPath();
            ctx.ellipse(cx, cy, Math.max(0.5, rx), Math.max(0.5, ry), 0, 0, Math.PI * 2);
            ctx.stroke();
            break;
        }
        }

        ctx.restore();
    }

    /**
     * Draws multi-line plain-text annotation safely onto Canvas 2D.
     *
     * @param {CanvasRenderingContext2D} ctx - Canvas 2D context.
     * @param {Object} item - Text annotation item.
     * @param {IVideoContentRect} rect - Visible video content rect.
     * @param {number} scale - Responsive scale factor.
     * @returns {void}
     */
    static drawText( // eslint-disable-line max-params
            ctx: CanvasRenderingContext2D,
            item: Pick<ITextAnnotation, 'color' | 'fontSize' | 'position' | 'text'>,
            rect: IVideoContentRect,
            scale: number
    ): void {
        const pos = normalizedToCanvasPoint(item.position, rect);
        const pxSize = Math.max(11, Math.round(item.fontSize * scale));
        const lineHeight = Math.round(pxSize * 1.25);
        const lines = item.text.split('\n');

        ctx.save();
        ctx.font = `600 ${pxSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;
        ctx.textBaseline = 'top';
        ctx.fillStyle = item.color;
        ctx.shadowColor = item.color.toUpperCase() === '#111111' ? 'rgba(255,255,255,0.65)' : 'rgba(0,0,0,0.65)';
        ctx.shadowBlur = 3;
        ctx.shadowOffsetX = 0;
        ctx.shadowOffsetY = 1;

        lines.forEach((line, idx) => {
            ctx.fillText(line, pos.x, pos.y + (idx * lineHeight));
        });

        ctx.restore();
    }

    /**
     * Hit-tests annotation items against a normalized point for eraser selection.
     *
     * @param {IAnnotationPoint} point - Normalized pointer coordinate.
     * @param {AnnotationItem[]} items - Committed annotation items.
     * @param {IVideoContentRect} rect - Visible video content rect.
     * @param {number} eraserRadiusPx - Hit radius in CSS pixels.
     * @returns {AnnotationItem[]}
     */
    static hitTest( // eslint-disable-line max-params
            point: IAnnotationPoint,
            items: AnnotationItem[],
            rect: IVideoContentRect,
            eraserRadiusPx = 14
    ): AnnotationItem[] {
        const scale = Math.max(0.35, rect.renderedWidth / REFERENCE_CANVAS_WIDTH);
        const target = normalizedToCanvasPoint(point, rect);
        const hits: AnnotationItem[] = [];

        for (const item of items) {
            if (item.kind === 'stroke') {
                const halfWidth = (item.width * scale * (item.tool === 'highlighter' ? 2.8 : 1)) / 2;
                const threshold = eraserRadiusPx + halfWidth;

                if (item.points.length === 1) {
                    const p = normalizedToCanvasPoint(item.points[0], rect);

                    if (Math.hypot(target.x - p.x, target.y - p.y) <= threshold) {
                        hits.push(item);
                    }
                    continue;
                }

                for (let i = 1; i < item.points.length; i++) {
                    const a = normalizedToCanvasPoint(item.points[i - 1], rect);
                    const b = normalizedToCanvasPoint(item.points[i], rect);

                    if (distanceToSegment(target.x, target.y, a.x, a.y, b.x, b.y) <= threshold) {
                        hits.push(item);
                        break;
                    }
                }
            } else if (item.kind === 'shape') {
                const a = normalizedToCanvasPoint(item.start, rect);
                const b = normalizedToCanvasPoint(item.end, rect);
                const threshold = eraserRadiusPx + ((item.width * scale) / 2);

                if (item.tool === 'line' || item.tool === 'arrow') {
                    if (distanceToSegment(target.x, target.y, a.x, a.y, b.x, b.y) <= threshold) {
                        hits.push(item);
                    }
                } else if (item.tool === 'rect') {
                    const minX = Math.min(a.x, b.x);
                    const maxX = Math.max(a.x, b.x);
                    const minY = Math.min(a.y, b.y);
                    const maxY = Math.max(a.y, b.y);

                    const nearEdge
                        = distanceToSegment(target.x, target.y, minX, minY, maxX, minY) <= threshold
                        || distanceToSegment(target.x, target.y, maxX, minY, maxX, maxY) <= threshold
                        || distanceToSegment(target.x, target.y, maxX, maxY, minX, maxY) <= threshold
                        || distanceToSegment(target.x, target.y, minX, maxY, minX, minY) <= threshold;

                    if (nearEdge) {
                        hits.push(item);
                    }
                } else if (item.tool === 'ellipse') {
                    const cx = (a.x + b.x) / 2;
                    const cy = (a.y + b.y) / 2;
                    const rx = Math.max(1, Math.abs(b.x - a.x) / 2);
                    const ry = Math.max(1, Math.abs(b.y - a.y) / 2);
                    const normDist = Math.hypot((target.x - cx) / rx, (target.y - cy) / ry);
                    const pxTolerance = threshold / Math.min(rx, ry);

                    if (Math.abs(normDist - 1) <= Math.max(0.18, pxTolerance)) {
                        hits.push(item);
                    }
                }
            } else if (item.kind === 'text') {
                const pos = normalizedToCanvasPoint(item.position, rect);
                const pxSize = Math.max(11, Math.round(item.fontSize * scale));
                const lines = item.text.split('\n');
                const maxChars = lines.reduce((m, l) => Math.max(m, l.length), 1);
                const boxW = Math.max(24, maxChars * pxSize * 0.62);
                const boxH = Math.max(pxSize * 1.25, lines.length * pxSize * 1.25);

                if (
                    target.x >= pos.x - eraserRadiusPx
                    && target.x <= pos.x + boxW + eraserRadiusPx
                    && target.y >= pos.y - eraserRadiusPx
                    && target.y <= pos.y + boxH + eraserRadiusPx
                ) {
                    hits.push(item);
                }
            }
        }

        return hits;
    }
}
