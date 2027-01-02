import type { OAuthProvider, OAuthProvidersStatus } from "./types";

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

export async function probeOAuthProviders(
  timeoutMs = 1200
): Promise<OAuthProvidersStatus["providers"]> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${API_BASE}/auth/oauth/providers`, {
      method: "GET",
      signal: controller.signal,
    });
    if (!res.ok) return { google: false, github: false };
    const data = (await res.json()) as Partial<OAuthProvidersStatus>;
    return {
      google: Boolean(data.providers?.google),
      github: Boolean(data.providers?.github),
    };
  } catch {
    return { google: false, github: false };
  } finally {
    clearTimeout(timer);
  }
}

export function getOAuthStartUrl(
  provider: OAuthProvider,
  redirectUri: string,
  platform = "web"
): string {
  const params = new URLSearchParams({ redirectUri, platform });
  return `${API_BASE}/auth/oauth/${provider}?${params.toString()}`;
}

export async function exchangeOAuthCode(code: string): Promise<{
  accessToken?: string;
  tokens?: { accessToken: string; refreshToken?: string };
  user: {
    id: string;
    email: string;
    displayName: string;
    avatarUrl?: string | null;
    linkedProviders?: OAuthProvider[];
    hasPassword?: boolean;
  };
}> {
  return apiFetch("/auth/oauth/exchange", {
    method: "POST",
    body: JSON.stringify({
      code,
      platform: "web",
      deviceName: "CueDeck Web",
    }),
  });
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
