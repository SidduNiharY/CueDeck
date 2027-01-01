const API_BASE =
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api/v1";
const WS_URL = process.env.NEXT_PUBLIC_WS_URL ?? "ws://localhost:4000/ws";
const HEALTH_URL = API_BASE.replace(/\/api\/v1\/?$/, "") + "/healthz";

export function getStoredToken(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return localStorage.getItem("cuedeck.access_token");
  } catch {
    return null;
  }
}

export function setStoredToken(token: string | null): void {
  if (typeof window === "undefined") return;
  try {
    if (token) localStorage.setItem("cuedeck.access_token", token);
    else localStorage.removeItem("cuedeck.access_token");
  } catch {
    // ignore storage quota errors
  }
}

export async function probeApiHealth(timeoutMs = 900): Promise<boolean> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(HEALTH_URL, {
      method: "GET",
      signal: controller.signal,
    });
    return res.ok;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const token = getStoredToken();
  const headers = new Headers(options.headers);
  if (!headers.has("Content-Type") && options.body) {
    headers.set("Content-Type", "application/json");
  }
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }
  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });
  if (!res.ok) {
    throw new Error(`API ${res.status}: ${res.statusText}`);
  }
  if (res.status === 204) {
    return undefined as T;
  }
  return (await res.json()) as T;
}

export interface LiveEventPayload {
  type: string;
  userId?: string;
  itemId?: string;
  payload?: Record<string, unknown>;
  timestamp?: string;
}

export function connectLiveSocket(
  onEvent: (event: LiveEventPayload) => void,
  onStatus: (connected: boolean) => void
): () => void {
  if (typeof window === "undefined") return () => {};
  const token = getStoredToken();
  if (!token) {
    onStatus(false);
    return () => {};
  }

  let socket: WebSocket | null = null;
  let closed = false;

  try {
    socket = new WebSocket(`${WS_URL}?token=${encodeURIComponent(token)}`);
    socket.onopen = () => onStatus(true);
    socket.onclose = () => {
      if (!closed) onStatus(false);
    };
    socket.onerror = () => {
      if (!closed) onStatus(false);
    };
    socket.onmessage = (evt) => {
      try {
        const parsed = JSON.parse(String(evt.data)) as LiveEventPayload;
        onEvent(parsed);
      } catch {
        // ignore non-JSON frame
      }
    };
  } catch {
    onStatus(false);
  }

  return () => {
    closed = true;
    socket?.close();
  };
}

export const API_CONFIG = {
  apiBase: API_BASE,
  wsUrl: WS_URL,
  healthUrl: HEALTH_URL,
};
