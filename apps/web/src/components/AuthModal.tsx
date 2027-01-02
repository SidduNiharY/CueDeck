"use client";

import React, { useEffect, useState } from "react";
import { ArrowRight, Lock, X } from "lucide-react";
import { getOAuthStartUrl, probeOAuthProviders } from "@/lib/api";
import { useCueDeck } from "@/lib/store";
import type { OAuthProvider } from "@/lib/types";
import { CueDeckMark } from "./BrandMarks";

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="h-[18px] w-[18px] shrink-0">
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
      />
    </svg>
  );
}

function GitHubIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      className="h-[18px] w-[18px] shrink-0 fill-current"
    >
      <path d="M12 1.5C6.2 1.5 1.5 6.2 1.5 12c0 4.64 3.01 8.58 7.18 9.97.53.1.72-.23.72-.51 0-.25-.01-1.08-.01-1.96-2.92.63-3.54-1.24-3.54-1.24-.48-1.21-1.17-1.54-1.17-1.54-.95-.65.07-.64.07-.64 1.05.07 1.61 1.08 1.61 1.08.94 1.61 2.46 1.14 3.06.87.1-.68.37-1.14.67-1.4-2.33-.26-4.78-1.17-4.78-5.19 0-1.15.41-2.09 1.08-2.82-.11-.26-.47-1.33.1-2.78 0 0 .88-.28 2.89 1.08a10.03 10.03 0 0 1 5.26 0c2-1.36 2.88-1.08 2.88-1.08.58 1.45.22 2.52.11 2.78.67.73 1.08 1.67 1.08 2.82 0 4.03-2.46 4.92-4.8 5.18.38.33.71.97.71 1.95 0 1.41-.01 2.55-.01 2.89 0 .28.19.62.73.51A10.51 10.51 0 0 0 22.5 12c0-5.8-4.7-10.5-10.5-10.5Z" />
    </svg>
  );
}

export function AuthCard({
  onClose,
  standalone = false,
}: {
  onClose?: () => void;
  standalone?: boolean;
}) {
  const { signInDemo, signInDemoOAuth, signInWithApi, connectionState } =
    useCueDeck();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [providers, setProviders] = useState<{
    google: boolean;
    github: boolean;
  }>({ google: false, github: false });

  useEffect(() => {
    let active = true;
    probeOAuthProviders().then((res) => {
      if (active) setProviders(res);
    });
    return () => {
      active = false;
    };
  }, []);

  const handleOAuth = (provider: OAuthProvider) => {
    setError(null);
    if (providers[provider]) {
      const redirectUri = `${window.location.origin}/auth/callback`;
      window.location.href = getOAuthStartUrl(provider, redirectUri, "web");
      return;
    }
    // Seamless Demo fallback when API/OAuth keys aren't configured yet
    signInDemoOAuth(provider);
    onClose?.();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await signInWithApi(email, password, mode, displayName);
      onClose?.();
    } catch {
      setError(
        "Live NestJS API is not reachable right now. Use Google, GitHub, or Demo Studio above to explore instantly."
      );
    } finally {
      setLoading(false);
    }
  };

  const anyLiveOAuth = providers.google || providers.github;

  return (
    <div className="relative w-full max-w-[432px] rounded-[18px] bg-elevated p-7 shadow-floating border border-hairline">
      {!standalone && onClose && (
        <button
          type="button"
          onClick={onClose}
          aria-label="Close sign in dialog"
          className="absolute right-4 top-4 rounded-[8px] p-1.5 text-ink-tertiary hover:bg-muted"
        >
          <X className="h-4 w-4" />
        </button>
      )}

      <div className="flex items-center gap-2.5">
        <CueDeckMark className="h-7 w-7" />
        <span className="font-sans text-[15.5px] font-semibold tracking-[-0.02em]">
          CueDeck
        </span>
      </div>

      <h2 className="mt-5 font-serif text-[28px] font-medium leading-[1.12] tracking-[-0.026em]">
        {mode === "login" ? "Welcome back" : "Create your studio"}
      </h2>
      <p className="mt-1.5 text-[13px] text-ink-secondary">
        Sync saved links, visual covers &amp; Ideas to Build across Mac, Windows, iOS &amp; Web.
      </p>

      {/* Google & GitHub OAuth 2.0 Buttons */}
      <div className="mt-5 space-y-2.5">
        <button
          type="button"
          onClick={() => handleOAuth("google")}
          className="pressable flex w-full items-center justify-center gap-2.5 rounded-[11px] border border-hairline bg-surface px-4 py-2.5 text-[13.5px] font-medium text-ink-primary shadow-[0_1px_2px_rgba(28,25,23,0.04)] hover:border-border-strong hover:bg-surface-hover"
        >
          <GoogleIcon />
          <span>Continue with Google</span>
          {providers.google && (
            <span className="ml-auto rounded-full bg-[#16A34A]/15 px-2 py-0.5 font-mono text-[10px] font-medium text-[#16A34A]">
              Live
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => handleOAuth("github")}
          className="pressable flex w-full items-center justify-center gap-2.5 rounded-[11px] border border-hairline bg-surface px-4 py-2.5 text-[13.5px] font-medium text-ink-primary shadow-[0_1px_2px_rgba(28,25,23,0.04)] hover:border-border-strong hover:bg-surface-hover"
        >
          <GitHubIcon />
          <span>Continue with GitHub</span>
          {providers.github && (
            <span className="ml-auto rounded-full bg-[#16A34A]/15 px-2 py-0.5 font-mono text-[10px] font-medium text-[#16A34A]">
              Live
            </span>
          )}
        </button>

        {!anyLiveOAuth && (
          <p className="text-center text-[11px] leading-relaxed text-ink-tertiary">
            Demo Mode active. Set{" "}
            <code className="rounded bg-muted px-1 py-0.5 font-mono text-[10px] text-ink-secondary">
              GOOGLE_CLIENT_ID
            </code>{" "}
            or{" "}
            <code className="rounded bg-muted px-1 py-0.5 font-mono text-[10px] text-ink-secondary">
              GITHUB_CLIENT_ID
            </code>{" "}
            on the API for live OAuth.
          </p>
        )}
      </div>

      <div className="my-5 flex items-center gap-3 text-[11px] uppercase tracking-[0.08em] text-ink-tertiary">
        <span className="h-px flex-1 bg-hairline" />
        <span>or continue with email</span>
        <span className="h-px flex-1 bg-hairline" />
      </div>

      <form onSubmit={handleSubmit} className="space-y-3">
        {mode === "register" && (
          <div>
            <label className="mb-1 block text-[12px] font-medium text-ink-secondary">
              Display name
            </label>
            <input
              type="text"
              required
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Alex Rivera"
              className="w-full rounded-[10px] border border-hairline bg-canvas px-3.5 py-2 text-[13.5px] focus:border-accent focus:outline-none"
            />
          </div>
        )}
        <div>
          <label className="mb-1 block text-[12px] font-medium text-ink-secondary">
            Email
          </label>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@domain.dev"
            className="w-full rounded-[10px] border border-hairline bg-canvas px-3.5 py-2 text-[13.5px] focus:border-accent focus:outline-none"
          />
        </div>
        <div>
          <label className="mb-1 block text-[12px] font-medium text-ink-secondary">
            Password
          </label>
          <input
            type="password"
            required
            minLength={6}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
            className="w-full rounded-[10px] border border-hairline bg-canvas px-3.5 py-2 text-[13.5px] focus:border-accent focus:outline-none"
          />
        </div>

        {error && (
          <p className="rounded-[9px] border border-[#DC2626]/25 bg-[#DC2626]/10 px-3 py-2 text-[12px] text-[#B91C1C] dark:text-[#FCA5A5]">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={loading}
          className="pressable flex w-full items-center justify-center gap-2 rounded-[10px] bg-accent px-4 py-2.5 text-[13.5px] font-semibold text-white shadow-sm hover:bg-accent-hover disabled:opacity-60"
        >
          <Lock className="h-3.5 w-3.5" />
          {loading
            ? "Connecting…"
            : mode === "login"
            ? "Sign in with Email"
            : "Create Account"}
        </button>
      </form>

      <div className="mt-4 flex items-center justify-between text-[12px] text-ink-secondary">
        <button
          type="button"
          onClick={() => {
            setMode(mode === "login" ? "register" : "login");
            setError(null);
          }}
          className="font-semibold text-accent hover:underline"
        >
          {mode === "login" ? "Create account" : "Sign in instead"}
        </button>

        {connectionState === "demo" && (
          <button
            type="button"
            onClick={() => {
              signInDemo();
              onClose?.();
            }}
            className="inline-flex items-center gap-1 font-medium text-ink-secondary hover:text-ink-primary"
          >
            Demo Studio
            <ArrowRight className="h-3 w-3" />
          </button>
        )}
      </div>
    </div>
  );
}

export function AuthModal() {
  const { isAuthOpen, setAuthOpen } = useCueDeck();
  if (!isAuthOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[85] flex items-center justify-center bg-black/50 p-4 backdrop-blur-[3px]"
      onClick={() => setAuthOpen(false)}
      role="dialog"
      aria-modal="true"
      aria-label="Sign in"
    >
      <div onClick={(e) => e.stopPropagation()}>
        <AuthCard onClose={() => setAuthOpen(false)} />
      </div>
    </div>
  );
}
