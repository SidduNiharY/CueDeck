import type {
  LiveEvent,
  LiveEventType,
  WsClientMessage,
  WsServerMessage,
} from '@cuedeck/types';

export type RealtimeConnectionState =
  | 'disconnected'
  | 'connecting'
  | 'connected'
  | 'reconnecting';

export interface WebSocketLike {
  readonly readyState: number;
  onopen: ((event: unknown) => void) | null;
  onmessage: ((event: { data: unknown }) => void) | null;
  onerror: ((event: unknown) => void) | null;
  onclose: ((event: { code?: number; reason?: string }) => void) | null;
  send(data: string): void;
  close(code?: number, reason?: string): void;
}

export type WebSocketConstructor = new (url: string) => WebSocketLike;

export interface CueDeckRealtimeConfig {
  wsUrl?: string;
  getAccessToken?: () => string | null | Promise<string | null>;
  heartbeatIntervalMs?: number;
  baseReconnectDelayMs?: number;
  maxReconnectDelayMs?: number;
  maxReconnectAttempts?: number;
  WebSocketCtor?: WebSocketConstructor;
}

type EventListener = (event: LiveEvent) => void;
type StateListener = (state: RealtimeConnectionState) => void;

const WS_OPEN = 1;

export class CueDeckRealtimeClient {
  private readonly wsUrl: string;
  private readonly config: CueDeckRealtimeConfig;
  private readonly heartbeatIntervalMs: number;
  private readonly baseReconnectDelayMs: number;
  private readonly maxReconnectDelayMs: number;
  private readonly maxReconnectAttempts: number;

  private socket: WebSocketLike | null = null;
  private state: RealtimeConnectionState = 'disconnected';
  private reconnectAttempts = 0;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  private manuallyClosed = false;

  private readonly eventListeners = new Set<EventListener>();
  private readonly typedListeners = new Map<LiveEventType, Set<EventListener>>();
  private readonly stateListeners = new Set<StateListener>();

  constructor(config: CueDeckRealtimeConfig = {}) {
    this.wsUrl = config.wsUrl ?? 'ws://localhost:4000/ws';
    this.config = config;
    this.heartbeatIntervalMs = config.heartbeatIntervalMs ?? 25_000;
    this.baseReconnectDelayMs = config.baseReconnectDelayMs ?? 1_000;
    this.maxReconnectDelayMs = config.maxReconnectDelayMs ?? 30_000;
    this.maxReconnectAttempts = config.maxReconnectAttempts ?? Infinity;
  }

  public getState(): RealtimeConnectionState {
    return this.state;
  }

  public onEvent(listener: EventListener): () => void {
    this.eventListeners.add(listener);
    return () => {
      this.eventListeners.delete(listener);
    };
  }

  public onEventType(type: LiveEventType, listener: EventListener): () => void {
    let set = this.typedListeners.get(type);
    if (!set) {
      set = new Set<EventListener>();
      this.typedListeners.set(type, set);
    }
    set.add(listener);
    return () => {
      set?.delete(listener);
    };
  }

  public onStateChange(listener: StateListener): () => void {
    this.stateListeners.add(listener);
    return () => {
      this.stateListeners.delete(listener);
    };
  }

  public async connect(): Promise<void> {
    this.manuallyClosed = false;
    this.clearTimers();

    const WsCtor =
      this.config.WebSocketCtor ??
      (globalThis.WebSocket as unknown as WebSocketConstructor | undefined);
    if (!WsCtor) {
      throw new Error('No WebSocket implementation available in this runtime');
    }

    const token = (await this.config.getAccessToken?.()) ?? null;
    const url = token
      ? `${this.wsUrl}${this.wsUrl.includes('?') ? '&' : '?'}token=${encodeURIComponent(token)}`
      : this.wsUrl;

    this.setState(
      this.reconnectAttempts > 0 ? 'reconnecting' : 'connecting',
    );

    const ws = new WsCtor(url);
    this.socket = ws;

    ws.onopen = () => {
      this.reconnectAttempts = 0;
      this.setState('connected');
      if (token) {
        this.send({ type: 'auth', token });
      }
      this.startHeartbeat();
    };

    ws.onmessage = (msg) => {
      this.handleRawMessage(msg.data);
    };

    ws.onerror = () => {
      // onclose handles reconnect scheduling
    };

    ws.onclose = () => {
      this.stopHeartbeat();
      this.socket = null;
      if (this.manuallyClosed) {
        this.setState('disconnected');
        return;
      }
      this.scheduleReconnect();
    };
  }

  public disconnect(): void {
    this.manuallyClosed = true;
    this.clearTimers();
    if (this.socket) {
      try {
        this.socket.close(1000, 'client_disconnect');
      } catch {
        // Ignore close errors
      }
      this.socket = null;
    }
    this.setState('disconnected');
  }

  public send(message: WsClientMessage): boolean {
    if (!this.socket || this.socket.readyState !== WS_OPEN) {
      return false;
    }
    this.socket.send(JSON.stringify(message));
    return true;
  }

  public requestResume(cursor: number): boolean {
    return this.send({ type: 'sync.resume', cursor });
  }

  private setState(next: RealtimeConnectionState): void {
    if (this.state === next) return;
    this.state = next;
    for (const listener of this.stateListeners) {
      listener(next);
    }
  }

  private handleRawMessage(raw: unknown): void {
    if (typeof raw !== 'string') return;
    let parsed: WsServerMessage | LiveEvent;
    try {
      parsed = JSON.parse(raw) as WsServerMessage | LiveEvent;
    } catch {
      return;
    }

    if ('type' in parsed && parsed.type === 'event' && 'event' in parsed) {
      this.dispatchEvent(parsed.event);
      return;
    }

    // Support direct LiveEvent payloads when bridged directly from Socket.IO/WS gateways
    if ('type' in parsed && 'userId' in parsed && 'payload' in parsed) {
      this.dispatchEvent(parsed as LiveEvent);
    }
  }

  private dispatchEvent(event: LiveEvent): void {
    for (const listener of this.eventListeners) {
      listener(event);
    }
    const typed = this.typedListeners.get(event.type);
    if (typed) {
      for (const listener of typed) {
        listener(event);
      }
    }
  }

  private startHeartbeat(): void {
    this.stopHeartbeat();
    this.heartbeatTimer = setInterval(() => {
      this.send({ type: 'ping', ts: Date.now() });
    }, this.heartbeatIntervalMs);
  }

  private stopHeartbeat(): void {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }

  private scheduleReconnect(): void {
    if (this.reconnectAttempts >= this.maxReconnectAttempts) {
      this.setState('disconnected');
      return;
    }
    this.reconnectAttempts += 1;
    this.setState('reconnecting');

    const exp = Math.min(
      this.maxReconnectDelayMs,
      this.baseReconnectDelayMs * Math.pow(2, this.reconnectAttempts - 1),
    );
    const jitter = Math.floor(Math.random() * Math.min(500, exp * 0.25));
    this.reconnectTimer = setTimeout(() => {
      void this.connect();
    }, exp + jitter);
  }

  private clearTimers(): void {
    this.stopHeartbeat();
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }
}

export function createCueDeckRealtimeClient(
  config?: CueDeckRealtimeConfig,
): CueDeckRealtimeClient {
  return new CueDeckRealtimeClient(config);
}
