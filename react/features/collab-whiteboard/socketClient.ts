import { API_BASE_URL } from '../auth/constants';

type EventHandler = (payload: any) => void;

/**
 * Lightweight Engine.IO v4 / Socket.IO v4 WebSocket client compatible with
 * Faceonn's authenticated Socket.IO server (`/socket.io/`).
 * Eliminates external `socket.io-client` bundling conflicts while supporting
 * JWT handshake auth, acknowledgements, heartbeats, and automatic reconnect.
 */
export class WhiteboardSocketClient {
    private ws: WebSocket | null = null;
    private connected = false;
    private destroyed = false;
    private token = '';
    private ackSeq = 1;
    private pendingAcks = new Map<number, { reject: (err: Error) => void; resolve: (val: any) => void; timer: number; }>();
    private listeners = new Map<string, Set<EventHandler>>();
    private reconnectAttempts = 0;
    private reconnectTimer: number | null = null;
    private onConnectionChange?: (isConnected: boolean) => void;

    constructor(onConnectionChange?: (isConnected: boolean) => void) {
        this.onConnectionChange = onConnectionChange;
    }

    private getWebSocketUrl(): string {
        const base = API_BASE_URL || (typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000');
        const wsBase = base.replace(/^http/, 'ws').replace(/\/+$/, '');

        return `${wsBase}/socket.io/?EIO=4&transport=websocket`;
    }

    public connect(accessToken: string): void {
        if (!accessToken) return;
        this.token = accessToken;
        this.destroyed = false;

        if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
            return;
        }

        try {
            const ws = new WebSocket(this.getWebSocketUrl());

            this.ws = ws;

            ws.onmessage = ev => this.handleRawMessage(String(ev.data || ''));
            ws.onclose = () => {
                const wasConnected = this.connected;

                this.connected = false;
                if (wasConnected) {
                    this.onConnectionChange?.(false);
                }
                this.rejectAllPending('Socket disconnected');
                if (!this.destroyed) {
                    this.scheduleReconnect();
                }
            };
            ws.onerror = () => {
                // Handled by onclose
            };
        } catch {
            if (!this.destroyed) {
                this.scheduleReconnect();
            }
        }
    }

    private scheduleReconnect(): void {
        if (this.reconnectTimer !== null || this.destroyed) return;
        const delay = Math.min(10000, 600 * Math.pow(1.6, this.reconnectAttempts));

        this.reconnectAttempts += 1;
        this.reconnectTimer = window.setTimeout(() => {
            this.reconnectTimer = null;
            if (!this.destroyed && this.token) {
                this.connect(this.token);
            }
        }, delay);
    }

    private handleRawMessage(raw: string): void {
        if (!raw) return;
        const eioType = raw[0];

        if (eioType === '0') {
            // Engine.IO open -> send Socket.IO connect with JWT auth payload
            this.sendRaw(`40${JSON.stringify({ token: `Bearer ${this.token}` })}`);

            return;
        }
        if (eioType === '2') {
            // Engine.IO ping -> respond pong
            this.sendRaw('3');

            return;
        }
        if (eioType !== '4') return;

        const sioType = raw[1];
        const body = raw.slice(2);

        if (sioType === '0') {
            // Socket.IO connected
            this.connected = true;
            this.reconnectAttempts = 0;
            this.onConnectionChange?.(true);
            this.emitLocal('connect', {});

            return;
        }
        if (sioType === '4') {
            // Socket.IO connect_error
            this.connected = false;
            this.onConnectionChange?.(false);
            this.emitLocal('connect_error', body);

            return;
        }
        if (sioType === '2') {
            // Event packet: optional ackId before JSON array
            const bracketIdx = body.indexOf('[');

            if (bracketIdx === -1) return;
            try {
                const args = JSON.parse(body.slice(bracketIdx));
                const eventName = args[0];
                const payload = args[1];

                if (typeof eventName === 'string') {
                    this.emitLocal(eventName, payload);
                }
            } catch {
                // Ignore malformed packet
            }

            return;
        }
        if (sioType === '3') {
            // Ack packet: <ackId>[response]
            const bracketIdx = body.indexOf('[');

            if (bracketIdx === -1) return;
            const ackId = Number(body.slice(0, bracketIdx));
            const pending = this.pendingAcks.get(ackId);

            if (pending) {
                window.clearTimeout(pending.timer);
                this.pendingAcks.delete(ackId);
                try {
                    const args = JSON.parse(body.slice(bracketIdx));

                    pending.resolve(args[0]);
                } catch {
                    pending.resolve(undefined);
                }
            }
        }
    }

    private sendRaw(data: string): boolean {
        if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return false;
        this.ws.send(data);

        return true;
    }

    private emitLocal(event: string, payload: any): void {
        const set = this.listeners.get(event);

        if (!set) return;
        for (const fn of set) {
            try {
                fn(payload);
            } catch {
                // Isolate listener failures
            }
        }
    }

    private rejectAllPending(reason: string): void {
        for (const [ id, p ] of this.pendingAcks.entries()) {
            window.clearTimeout(p.timer);
            p.reject(new Error(reason));
            this.pendingAcks.delete(id);
        }
    }

    public on(event: string, handler: EventHandler): () => void {
        if (!this.listeners.has(event)) {
            this.listeners.set(event, new Set());
        }
        this.listeners.get(event)!.add(handler);

        return () => {
            this.listeners.get(event)?.delete(handler);
        };
    }

    public emit(event: string, payload?: any): boolean {
        if (!this.connected) return false;

        return this.sendRaw(`42${JSON.stringify([ event, payload ])}`);
    }

    public emitWithAck<T = any>(event: string, payload?: any, timeoutMs = 8000): Promise<T> {
        if (!this.connected) {
            return Promise.reject(new Error('Socket not connected'));
        }
        const id = this.ackSeq++;

        return new Promise<T>((resolve, reject) => {
            const timer = window.setTimeout(() => {
                this.pendingAcks.delete(id);
                reject(new Error(`Socket acknowledgement timed out for ${event}`));
            }, timeoutMs);

            this.pendingAcks.set(id, { resolve, reject, timer });
            const sent = this.sendRaw(`42${id}${JSON.stringify([ event, payload ])}`);

            if (!sent) {
                window.clearTimeout(timer);
                this.pendingAcks.delete(id);
                reject(new Error('Socket send failed'));
            }
        });
    }

    public isConnected(): boolean {
        return this.connected;
    }

    public disconnect(): void {
        this.destroyed = true;
        if (this.reconnectTimer !== null) {
            window.clearTimeout(this.reconnectTimer);
            this.reconnectTimer = null;
        }
        this.rejectAllPending('Client disconnected');
        if (this.ws) {
            try {
                this.ws.close();
            } catch {
                // Ignore
            }
            this.ws = null;
        }
        this.connected = false;
    }
}
