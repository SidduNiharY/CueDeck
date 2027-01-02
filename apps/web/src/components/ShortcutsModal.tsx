"use client";

import React, { useEffect } from "react";
import { X } from "lucide-react";
import { useCueDeck } from "@/lib/store";

const GROUPS = [
  {
    title: "Navigation",
    items: [
      { keys: ["⌘", "K"], label: "Instant search (titles, notes, checklists, excerpts)" },
      { keys: ["⌘", "↵"], label: "Open external link directly from search" },
      { keys: ["N"], label: "Save a new link" },
      { keys: ["T"], label: "Toggle Warm Paper / Obsidian Ink" },
      { keys: ["?"], label: "Toggle keyboard shortcuts guide" },
      { keys: ["Esc"], label: "Close active panel or modal" },
    ],
  },
  {
    title: "Deck Actions",
    items: [
      { keys: ["J", "K"], label: "Move card focus down / up" },
      { keys: ["Enter"], label: "Open Idea Panel for selected card" },
      { keys: ["O"], label: "Redirect straight to original URL" },
      { keys: ["I"], label: "Toggle Save as Idea to Build" },
      { keys: ["D"], label: "Done & Delete (with 5-second Undo)" },
    ],
  },
];

export function ShortcutsModal() {
  const { isShortcutsOpen, setShortcutsOpen } = useCueDeck();

  useEffect(() => {
    if (!isShortcutsOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setShortcutsOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isShortcutsOpen, setShortcutsOpen]);

  if (!isShortcutsOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-black/45 p-4 backdrop-blur-[3px]"
      onClick={() => setShortcutsOpen(false)}
      role="dialog"
      aria-modal="true"
      aria-label="Keyboard shortcuts"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          animation: "modalPop 180ms cubic-bezier(0.23, 1, 0.32, 1)",
        }}
        className="w-full max-w-lg rounded-[16px] bg-elevated p-6 shadow-floating border border-hairline"
      >
        <style jsx>{`
          @keyframes modalPop {
            from {
              opacity: 0;
              transform: scale(0.96);
            }
            to {
              opacity: 1;
              transform: scale(1);
            }
          }
        `}</style>
        <div className="flex items-center justify-between pb-4 border-b border-hairline">
          <div>
            <h2 className="font-serif text-[22px] font-medium leading-tight tracking-[-0.02em]">
              Keyboard Shortcuts
            </h2>
            <p className="mt-0.5 text-[12.5px] text-ink-secondary">
              Fast triage, direct redirect, and zero-friction idea capture.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShortcutsOpen(false)}
            aria-label="Close shortcuts guide"
            className="pressable rounded-[8px] p-1.5 text-ink-tertiary hover:bg-muted hover:text-ink-primary"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-5 grid gap-5">
          {GROUPS.map((group) => (
            <div key={group.title}>
              <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-tertiary">
                {group.title}
              </h3>
              <div className="space-y-1.5">
                {group.items.map((row) => (
                  <div
                    key={row.label}
                    className="flex items-center justify-between rounded-[8px] px-2 py-1.5 text-[13px] hover:bg-surface-hover"
                  >
                    <span className="text-ink-secondary">{row.label}</span>
                    <span className="flex items-center gap-1 shrink-0">
                      {row.keys.map((k) => (
                        <kbd
                          key={k}
                          className="inline-flex min-w-[22px] items-center justify-center rounded-[6px] border border-hairline bg-muted px-1.5 py-0.5 font-mono text-[11px] font-medium text-ink-primary tabular"
                        >
                          {k}
                        </kbd>
                      ))}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
