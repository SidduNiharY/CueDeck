"use client";

import React, { useEffect, useRef } from "react";
import { Moon, Calendar, Sun, Coffee } from "lucide-react";

interface SnoozeOption {
  id: string;
  label: string;
  hint: string;
  icon: React.ReactNode;
  getIso: () => string;
}

const OPTIONS: SnoozeOption[] = [
  {
    id: "tonight",
    label: "Later today",
    hint: "7:00 PM",
    icon: <Coffee className="h-3.5 w-3.5" />,
    getIso: () => {
      const d = new Date();
      d.setHours(19, 0, 0, 0);
      if (d.getTime() < Date.now()) d.setDate(d.getDate() + 1);
      return d.toISOString();
    },
  },
  {
    id: "tomorrow",
    label: "Tomorrow morning",
    hint: "9:00 AM",
    icon: <Sun className="h-3.5 w-3.5" />,
    getIso: () => {
      const d = new Date();
      d.setDate(d.getDate() + 1);
      d.setHours(9, 0, 0, 0);
      return d.toISOString();
    },
  },
  {
    id: "weekend",
    label: "This weekend",
    hint: "Sat 10 AM",
    icon: <Moon className="h-3.5 w-3.5" />,
    getIso: () => {
      const d = new Date();
      const daysUntilSat = ((6 - d.getDay() + 7) % 7) || 7;
      d.setDate(d.getDate() + daysUntilSat);
      d.setHours(10, 0, 0, 0);
      return d.toISOString();
    },
  },
  {
    id: "nextweek",
    label: "Next week",
    hint: "+7 days",
    icon: <Calendar className="h-3.5 w-3.5" />,
    getIso: () => {
      const d = new Date();
      d.setDate(d.getDate() + 7);
      d.setHours(9, 0, 0, 0);
      return d.toISOString();
    },
  },
];

export function SnoozePopover({
  onSelect,
  onClose,
  align = "right",
}: {
  onSelect: (iso: string) => void;
  onClose: () => void;
  align?: "left" | "right";
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        onClose();
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("mousedown", handleClick);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleClick);
      document.removeEventListener("keydown", handleKey);
    };
  }, [onClose]);

  return (
    <div
      ref={ref}
      role="menu"
      aria-label="Snooze options"
      onClick={(e) => e.stopPropagation()}
      style={{
        transformOrigin: align === "right" ? "top right" : "top left",
        animation: "popoverIn 150ms cubic-bezier(0.23, 1, 0.32, 1)",
      }}
      className={`absolute top-full mt-1.5 z-40 w-52 rounded-[12px] bg-elevated p-1.5 shadow-popover ${
        align === "right" ? "right-0" : "left-0"
      }`}
    >
      <style jsx>{`
        @keyframes popoverIn {
          from {
            opacity: 0;
            transform: scale(0.95) translateY(-2px);
          }
          to {
            opacity: 1;
            transform: scale(1) translateY(0);
          }
        }
      `}</style>
      <p className="px-2 py-1 text-[10.5px] font-medium uppercase tracking-[0.08em] text-ink-tertiary">
        Resurface
      </p>
      {OPTIONS.map((opt) => (
        <button
          key={opt.id}
          type="button"
          role="menuitem"
          onClick={() => {
            onSelect(opt.getIso());
            onClose();
          }}
          className="pressable flex w-full items-center justify-between rounded-[8px] px-2 py-1.5 text-left text-[12.5px] text-ink-primary hover:bg-surface-hover"
        >
          <span className="flex items-center gap-2">
            <span className="text-ink-tertiary">{opt.icon}</span>
            {opt.label}
          </span>
          <span className="font-mono text-[10.5px] text-ink-tertiary tabular">
            {opt.hint}
          </span>
        </button>
      ))}
    </div>
  );
}
