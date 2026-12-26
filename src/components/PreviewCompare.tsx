"use client";

import { Columns2, Eye, ShieldAlert, ShieldCheck } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Issue } from "../lib/types";

interface PreviewCompareProps {
  beforeHtml: string;
  afterHtml: string;
  beforeIssues: Issue[];
  afterIssues: Issue[];
  focusSelector?: string | null;
  focusNonce?: number;
}

type ViewMode = "split" | "before" | "after";

function isSafeCssSelector(selector: string): boolean {
  const s = selector.trim();
  if (!s || s.length > 260) return false;
  return !/[{}<>]/.test(s) && !s.includes(";");
}

function injectHighlightStyles(html: string, issues: Issue[]): string {
  const uniqueSelectors = Array.from(
    new Set(issues.map((i) => i.selector).filter(isSafeCssSelector))
  );
  if (uniqueSelectors.length === 0) return html;

  // Emit one rule per selector so a single exotic selector never invalidates the rest.
  const rules = uniqueSelectors
    .map(
      (sel) =>
        `${sel} { outline: 3px solid #ef4444 !important; outline-offset: 2px !important; background: rgba(239, 68, 68, 0.08) !important; }`
    )
    .join("\n");

  const styleBlock = `<style data-fairux-highlight="true">\n${rules}\n</style>`;

  if (/<\/head>/i.test(html)) {
    return html.replace(/<\/head>/i, `${styleBlock}\n</head>`);
  }
  if (/<body\b[^>]*>/i.test(html)) {
    return html.replace(/<body\b[^>]*>/i, (match) => `${styleBlock}\n${match}`);
  }
  return `${styleBlock}\n${html}`;
}

export function PreviewCompare({
  beforeHtml,
  afterHtml,
  beforeIssues,
  afterIssues,
  focusSelector,
  focusNonce = 0,
}: PreviewCompareProps) {
  const [viewMode, setViewMode] = useState<ViewMode>("split");
  const beforeIframeRef = useRef<HTMLIFrameElement | null>(null);

  const highlightedBefore = useMemo(
    () => injectHighlightStyles(beforeHtml, beforeIssues),
    [beforeHtml, beforeIssues]
  );

  useEffect(() => {
    if (!focusSelector || !isSafeCssSelector(focusSelector)) return;
    if (viewMode === "after") setViewMode("split");

    let timer: number | undefined;
    const runFlash = () => {
      const doc = beforeIframeRef.current?.contentDocument;
      if (!doc) return;
      let target: HTMLElement | null = null;
      try {
        target = doc.querySelector<HTMLElement>(focusSelector);
      } catch {
        return;
      }
      if (!target) return;
      const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
      target.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "center" });
      const prevShadow = target.style.boxShadow;
      const prevOutline = target.style.outline;
      const prevOffset = target.style.outlineOffset;
      target.style.boxShadow = "0 0 0 6px rgba(245, 158, 11, 0.55)";
      target.style.outline = "3px solid #f59e0b";
      target.style.outlineOffset = "3px";
      timer = window.setTimeout(() => {
        if (!target) return;
        target.style.boxShadow = prevShadow;
        target.style.outline = prevOutline;
        target.style.outlineOffset = prevOffset;
      }, 1800);
    };

    const delay = window.setTimeout(runFlash, 80);
    return () => {
      window.clearTimeout(delay);
      if (timer) window.clearTimeout(timer);
    };
  }, [focusSelector, focusNonce, viewMode]);

  const buttons: { id: ViewMode; label: string; icon: typeof Columns2 }[] = [
    { id: "split", label: "Side-by-Side", icon: Columns2 },
    { id: "before", label: "Before Only", icon: ShieldAlert },
    { id: "after", label: "After Only", icon: ShieldCheck },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs text-slate-300">
          <Eye className="h-3.5 w-3.5 shrink-0 text-slate-400" />
          <span>
            Red outlines highlight{" "}
            <strong className="font-semibold text-rose-300">
              {beforeIssues.length} detected issue{beforeIssues.length === 1 ? "" : "s"}
            </strong>{" "}
            in the original DOM inside sandboxed previews.
          </span>
        </div>

        <div className="inline-flex flex-wrap rounded-xl border border-slate-800 bg-slate-900 p-1">
          {buttons.map(({ id, label, icon: Icon }) => {
            const active = viewMode === id;
            return (
              <button
                key={id}
                type="button"
                aria-pressed={active}
                onClick={() => setViewMode(id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 ${
                  active
                    ? "bg-indigo-500/20 text-indigo-100 ring-1 ring-indigo-500/40"
                    : "text-slate-300 hover:bg-slate-800/70 hover:text-slate-100"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {label}
              </button>
            );
          })}
        </div>
      </div>

      <div
        className={`grid gap-4 ${
          viewMode === "split" ? "grid-cols-1 lg:grid-cols-2" : "grid-cols-1"
        }`}
      >
        {(viewMode === "split" || viewMode === "before") && (
          <div className="overflow-hidden rounded-2xl border border-rose-500/25 bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-800 bg-slate-900/90 px-4 py-2.5">
              <div className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-rose-500" />
                <span className="text-xs font-semibold text-slate-200">
                  Before (Issues Highlighted)
                </span>
              </div>
              <span className="rounded-full border border-rose-500/30 bg-rose-500/10 px-2 py-0.5 text-xs font-medium text-rose-300">
                {beforeIssues.length} flagged
              </span>
            </div>
            <iframe
              ref={beforeIframeRef}
              title="Before remediation preview"
              sandbox="allow-same-origin"
              srcDoc={highlightedBefore}
              className="h-[520px] w-full bg-white"
            />
          </div>
        )}

        {(viewMode === "split" || viewMode === "after") && (
          <div className="overflow-hidden rounded-2xl border border-emerald-500/25 bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-800 bg-slate-900/90 px-4 py-2.5">
              <div className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-emerald-400" />
                <span className="text-xs font-semibold text-slate-200">
                  After (Verified Fixed)
                </span>
              </div>
              <span
                className={`rounded-full border px-2 py-0.5 text-xs font-medium ${
                  afterIssues.length === 0
                    ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                    : "border-amber-500/30 bg-amber-500/10 text-amber-300"
                }`}
              >
                {afterIssues.length === 0
                  ? "0 remaining"
                  : `${afterIssues.length} remaining`}
              </span>
            </div>
            <iframe
              title="After remediation preview"
              sandbox="allow-same-origin"
              srcDoc={afterHtml}
              className="h-[520px] w-full bg-white"
            />
          </div>
        )}
      </div>
    </div>
  );
}
