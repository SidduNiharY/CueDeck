"use client";

import React, { useMemo, useState } from "react";
import { Check, Copy, Download, FileText, X } from "lucide-react";
import {
  downloadExportFile,
  formatIdeasExport,
  type IdeaExportFormat,
} from "@/lib/export";
import { useCueDeck } from "@/lib/store";
import type { MediaItem } from "@/lib/types";
import { cn } from "@/lib/utils";

export function ExportIdeasModal({
  ideas,
  onClose,
}: {
  ideas: MediaItem[];
  onClose: () => void;
}) {
  const { pushToast } = useCueDeck();
  const [format, setFormat] = useState<IdeaExportFormat>("obsidian");
  const [copied, setCopied] = useState(false);

  const preview = useMemo(
    () => formatIdeasExport(ideas, format),
    [ideas, format]
  );

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(preview);
      setCopied(true);
      pushToast(`Copied ${format} export to clipboard`, { tone: "accent" });
      setTimeout(() => setCopied(false), 1800);
    } catch {
      pushToast("Copy unavailable — download file instead", { tone: "error" });
    }
  };

  const handleDownload = () => {
    const ext = format === "json" ? "json" : "md";
    const mime =
      format === "json"
        ? "application/json;charset=utf-8"
        : "text/markdown;charset=utf-8";
    downloadExportFile(
      `cuedeck-ideas-${format}-${new Date().toISOString().slice(0, 10)}.${ext}`,
      preview,
      mime
    );
    pushToast(`Downloaded .${ext} export`, { tone: "accent" });
  };

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-black/50 p-4 backdrop-blur-[3px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Export Ideas to Build"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          animation: "exportPop 180ms cubic-bezier(0.23, 1, 0.32, 1)",
        }}
        className="flex max-h-[86vh] w-full max-w-2xl flex-col rounded-[16px] bg-elevated shadow-floating overflow-hidden border border-hairline"
      >
        <style jsx>{`
          @keyframes exportPop {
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
        <div className="flex items-center justify-between px-5 py-4 border-b border-hairline">
          <div className="flex items-center gap-2.5">
            <FileText className="h-4 w-4 text-accent" />
            <div>
              <h2 className="font-serif text-[20px] font-medium leading-tight">
                Export Ideas to Build
              </h2>
              <p className="text-[12px] text-ink-secondary">
                {ideas.length} ideas with status, priority, notes, checklists &amp; repo links.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close export modal"
            className="rounded-[8px] p-1.5 text-ink-tertiary hover:bg-muted"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex items-center justify-between gap-3 px-5 py-3 bg-sidebar border-b border-hairline">
          <div className="inline-flex rounded-[9px] bg-muted p-0.5">
            {(
              [
                { id: "obsidian", label: "Obsidian" },
                { id: "markdown", label: "Markdown" },
                { id: "notion", label: "Notion" },
                { id: "json", label: "JSON" },
              ] as const
            ).map((fmt) => (
              <button
                key={fmt.id}
                type="button"
                onClick={() => setFormat(fmt.id)}
                className={cn(
                  "pressable rounded-[7px] px-3 py-1 text-[12px] font-medium",
                  format === fmt.id
                    ? "bg-surface text-ink-primary shadow-sm"
                    : "text-ink-secondary hover:text-ink-primary"
                )}
              >
                {fmt.label}
              </button>
            ))}
          </div>
          <span className="hidden sm:inline font-mono text-[11px] text-ink-tertiary">
            {format === "obsidian"
              ? "YAML + callouts"
              : format === "json"
              ? "Structured array"
              : format === "notion"
              ? "Clean checkboxes"
              : "GFM headings"}
          </span>
        </div>

        <pre className="flex-1 overflow-y-auto quiet-scroll bg-[#141519] p-5 font-mono text-[12px] leading-[1.6] text-[#E6E4DF] whitespace-pre-wrap">
          {preview}
        </pre>

        <div className="flex items-center justify-end gap-2.5 px-5 py-3.5 border-t border-hairline bg-surface">
          <button
            type="button"
            onClick={handleCopy}
            className="pressable inline-flex items-center gap-1.5 rounded-[9px] border border-hairline bg-surface px-3.5 py-2 text-[12.5px] font-medium hover:bg-surface-hover"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-[#16A34A]" />
                Copied
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                Copy
              </>
            )}
          </button>
          <button
            type="button"
            onClick={handleDownload}
            className="pressable inline-flex items-center gap-1.5 rounded-[9px] bg-accent px-4 py-2 text-[12.5px] font-semibold text-white hover:bg-accent-hover"
          >
            <Download className="h-3.5 w-3.5" />
            Download {format === "json" ? ".json" : ".md"}
          </button>
        </div>
      </div>
    </div>
  );
}
