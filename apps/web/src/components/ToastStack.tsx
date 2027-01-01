"use client";

import React from "react";
import { X, CheckCircle2, AlertCircle } from "lucide-react";
import { useCueDeck } from "@/lib/store";

export function ToastStack() {
  const { toasts, dismissToast } = useCueDeck();
  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="fixed bottom-5 right-5 z-[100] flex flex-col gap-2 max-w-[340px] w-[calc(100vw-2.5rem)] sm:w-auto pointer-events-none"
    >
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className="pointer-events-auto flex items-center justify-between gap-3 rounded-[12px] bg-elevated px-3.5 py-2.5 text-[13px] text-ink-primary shadow-floating"
          style={{
            animation: "toastSlideIn 190ms cubic-bezier(0.23, 1, 0.32, 1)",
          }}
        >
          <style jsx>{`
            @keyframes toastSlideIn {
              from {
                opacity: 0;
                transform: translateY(8px) scale(0.97);
              }
              to {
                opacity: 1;
                transform: translateY(0) scale(1);
              }
            }
          `}</style>
          <span className="flex items-center gap-2 min-w-0">
            {toast.tone === "error" ? (
              <AlertCircle className="h-3.5 w-3.5 shrink-0 text-[#DC2626]" />
            ) : (
              <CheckCircle2
                className="h-3.5 w-3.5 shrink-0"
                style={{
                  color:
                    toast.tone === "accent"
                      ? "var(--accent)"
                      : "var(--status-live)",
                }}
              />
            )}
            <span className="truncate font-medium">{toast.message}</span>
          </span>
          <span className="flex items-center gap-1.5 shrink-0">
            {toast.actionLabel && toast.onAction && (
              <button
                type="button"
                onClick={() => {
                  toast.onAction?.();
                  dismissToast(toast.id);
                }}
                className="pressable rounded-[6px] px-2 py-0.5 text-[12px] font-semibold text-accent hover:bg-accent-soft"
              >
                {toast.actionLabel}
              </button>
            )}
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              aria-label="Dismiss notification"
              className="rounded-md p-0.5 text-ink-tertiary hover:text-ink-primary hover:bg-muted"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </span>
        </div>
      ))}
    </div>
  );
}
