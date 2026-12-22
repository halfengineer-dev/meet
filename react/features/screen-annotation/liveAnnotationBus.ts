import { MAX_POINTS_PER_STROKE } from './constants';
import { ILiveStrokePreview } from './engine/AnnotationCanvasRenderer';
import { IAnnotationPoint } from './types';

type LiveBusListener = () => void;

interface IRemoteLiveStroke extends ILiveStrokePreview {
    authorId: string;
    sessionId: string;
    updatedAt: number;
}

/**
 * In-memory pub/sub store for high-frequency remote stroke previews so 30Hz+ pointer deltas
 * render smoothly on the Canvas via requestAnimationFrame without Redux or React overhead.
 */
class LiveAnnotationBus {
    private listeners = new Set<LiveBusListener>();
    private remoteStrokes = new Map<string, IRemoteLiveStroke>();

    subscribe(listener: LiveBusListener): () => void {
        this.listeners.add(listener);

        return () => {
            this.listeners.delete(listener);
        };
    }

    private emit(): void {
        for (const listener of this.listeners) {
            listener();
        }
    }

    startRemoteStroke(stroke: Omit<IRemoteLiveStroke, 'updatedAt'>): void {
        this.remoteStrokes.set(stroke.id, {
            ...stroke,
            points: stroke.points.slice(0, MAX_POINTS_PER_STROKE),
            updatedAt: Date.now()
        });
        this.emit();
    }

    appendRemoteStrokePoints(strokeId: string, authorId: string, sessionId: string, points: IAnnotationPoint[]): void {
        const existing = this.remoteStrokes.get(strokeId);

        if (!existing || existing.authorId !== authorId || existing.sessionId !== sessionId) {
            return;
        }

        const remaining = MAX_POINTS_PER_STROKE - existing.points.length;

        if (remaining <= 0) {
            return;
        }

        existing.points.push(...points.slice(0, remaining));
        existing.updatedAt = Date.now();
        this.emit();
    }

    finishRemoteStroke(strokeId: string): void {
        if (this.remoteStrokes.delete(strokeId)) {
            this.emit();
        }
    }

    clearParticipant(participantId: string): void {
        let changed = false;

        for (const [ strokeId, stroke ] of this.remoteStrokes.entries()) {
            if (stroke.authorId === participantId) {
                this.remoteStrokes.delete(strokeId);
                changed = true;
            }
        }

        if (changed) {
            this.emit();
        }
    }

    clearAll(): void {
        if (this.remoteStrokes.size > 0) {
            this.remoteStrokes.clear();
            this.emit();
        }
    }

    getRemoteStrokes(sessionId: string | null): ILiveStrokePreview[] {
        if (!sessionId) {
            return [];
        }

        const now = Date.now();
        const active: ILiveStrokePreview[] = [];

        for (const [ strokeId, stroke ] of this.remoteStrokes.entries()) {
            // Auto-expire orphaned live strokes after 20s if a sender disconnected mid-stroke.
            if (now - stroke.updatedAt > 20000) {
                this.remoteStrokes.delete(strokeId);
                continue;
            }
            if (stroke.sessionId === sessionId) {
                active.push(stroke);
            }
        }

        return active;
    }
}

export const liveAnnotationBus = new LiveAnnotationBus();
