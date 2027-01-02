"use client";

import React, { useState } from "react";
import { ArrowRight, Lock, X } from "lucide-react";
import { useCueDeck } from "@/lib/store";
import { CueDeckMark } from "./BrandMarks";

export function AuthCard({
  onClose,
  standalone = false,
}: {
  onClose?: () => void;
  standalone?: boolean;
}) {
  const { signInDemo, signInWithApi } = useCueDeck();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await signInWithApi(email, password, mode, displayName);
      onClose?.();
    } catch {
      setError(
        "Live NestJS API is not reachable right now. Use Demo Studio below to explore instantly."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative w-full max-w-[420px] rounded-[18px] bg-elevated p-7 shadow-floating border border-hairline">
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

      {/* Instant Demo Workspace Entry */}
      <button
        type="button"
        onClick={() => {
          signInDemo();
          onClose?.();
        }}
        className="pressable mt-5 flex w-full items-center justify-between rounded-[11px] bg-accent px-4 py-2.5 text-[13.5px] font-semibold text-white shadow-sm hover:bg-accent-hover"
      >
        <span>Continue in Demo Studio</span>
        <ArrowRight className="h-4 w-4" />
      </button>

      <div className="my-5 flex items-center gap-3 text-[11px] uppercase tracking-[0.08em] text-ink-tertiary">
        <span className="h-px flex-1 bg-hairline" />
        <span>or live account</span>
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
          className="pressable flex w-full items-center justify-center gap-2 rounded-[10px] border border-hairline bg-surface px-4 py-2 text-[13px] font-semibold text-ink-primary hover:bg-surface-hover disabled:opacity-60"
        >
          <Lock className="h-3.5 w-3.5 text-ink-tertiary" />
          {loading
            ? "Connecting…"
            : mode === "login"
            ? "Sign in to NestJS API"
            : "Register account"}
        </button>
      </form>

      <p className="mt-4 text-center text-[12.5px] text-ink-secondary">
        {mode === "login" ? "New to CueDeck?" : "Already have an account?"}{" "}
        <button
          type="button"
          onClick={() => {
            setMode(mode === "login" ? "register" : "login");
            setError(null);
          }}
          className="font-semibold text-accent hover:underline"
        >
          {mode === "login" ? "Create account" : "Sign in"}
        </button>
      </p>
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
