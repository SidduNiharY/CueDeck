"use client";

import React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Moon, Sun } from "lucide-react";
import { AuthCard } from "@/components/AuthModal";
import { useCueDeck } from "@/lib/store";

export default function AuthPage() {
  const router = useRouter();
  const { theme, toggleTheme } = useCueDeck();

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center bg-canvas px-4 py-12 text-ink-primary">
      <div className="absolute left-5 top-5 right-5 flex items-center justify-between">
        <Link
          href="/"
          className="pressable inline-flex items-center gap-1.5 rounded-[9px] border border-hairline bg-surface px-3 py-1.5 text-[12.5px] font-medium text-ink-secondary hover:text-ink-primary"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to CueDeck
        </Link>
        <button
          type="button"
          onClick={toggleTheme}
          aria-label="Toggle theme"
          className="pressable rounded-[9px] border border-hairline bg-surface p-2 text-ink-secondary hover:text-ink-primary"
        >
          {theme === "light" ? (
            <Moon className="h-4 w-4" />
          ) : (
            <Sun className="h-4 w-4" />
          )}
        </button>
      </div>

      <AuthCard standalone onClose={() => router.push("/")} />
    </div>
  );
}
