import type { WsClientMessage, WsServerMessage } from '@formula-typing/shared';

type MessageListener = (msg: WsServerMessage) => void;
type StatusListener = (status: 'disconnected' | 'connecting' | 'connected') => void;

function resolveWsUrl(): string {
  if (import.meta.env.VITE_WS_URL) {
    return import.meta.env.VITE_WS_URL.replace(/\/+$/, '');
  }
  if (import.meta.env.VITE_API_URL) {
    const apiBase = import.meta.env.VITE_API_URL.replace(/\/+$/, '');
    return apiBase.replace(/^https:/, 'wss:').replace(/^http:/, 'ws:') + '/ws';
  }
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${window.location.host}/ws`;
}

export class RaceWsClient {
  private ws: WebSocket | null = null;
  private listeners = new Set<MessageListener>();
  private statusListeners = new Set<StatusListener>();
  private reconnectToken: string | null = null;
  private shouldStayConnected = false;
  private pingTimer: number | null = null;
  public status: 'disconnected' | 'connecting' | 'connected' = 'disconnected';
  public latencyMs = 0;

  onMessage(cb: MessageListener): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  onStatus(cb: StatusListener): () => void {
    this.statusListeners.add(cb);
    cb(this.status);
    return () => this.statusListeners.delete(cb);
  }

  private setStatus(status: 'disconnected' | 'connecting' | 'connected') {
    this.status = status;
    for (const cb of this.statusListeners) cb(status);
  }

  connect(): void {
    this.shouldStayConnected = true;

    if (
      this.ws &&
      (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)
    ) {
      if (this.ws.readyState === WebSocket.OPEN) {
        this.send({ type: 'auth', reconnectToken: this.reconnectToken ?? undefined });
      }
      return;
    }

    this.setStatus('connecting');
    // Browser sends the signed HttpOnly ft_session cookie automatically on upgrade
    const ws = new WebSocket(resolveWsUrl());
    this.ws = ws;

    ws.onopen = () => {
      this.setStatus('connected');
      this.send({ type: 'auth', reconnectToken: this.reconnectToken ?? undefined });
      if (this.pingTimer) window.clearInterval(this.pingTimer);
      this.pingTimer = window.setInterval(() => {
        this.send({ type: 'ping', clientTs: Date.now() });
      }, 10000);
    };

    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(String(event.data)) as WsServerMessage;
        if (msg.type === 'pong') {
          this.latencyMs = Math.max(0, Date.now() - msg.clientTs);
        }
        if (msg.type === 'room_joined' && msg.reconnectToken) {
          this.reconnectToken = msg.reconnectToken;
        }
        if (msg.type === 'room_left' || msg.type === 'race_finished') {
          this.reconnectToken = null;
        }
        for (const cb of this.listeners) cb(msg);
      } catch {
        // ignore malformed packets
      }
    };

    ws.onclose = () => {
      if (this.pingTimer) {
        window.clearInterval(this.pingTimer);
        this.pingTimer = null;
      }
      this.ws = null;
      this.setStatus('disconnected');

      if (this.shouldStayConnected) {
        window.setTimeout(() => {
          if (this.shouldStayConnected) {
            this.connect();
          }
        }, 2000);
      }
    };
  }

  disconnect(): void {
    this.shouldStayConnected = false;
    this.reconnectToken = null;
    if (this.pingTimer) {
      window.clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
    this.ws?.close();
    this.ws = null;
    this.setStatus('disconnected');
  }

  send(msg: WsClientMessage): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    this.ws.send(JSON.stringify(msg));
  }
}

export const raceWs = new RaceWsClient();
