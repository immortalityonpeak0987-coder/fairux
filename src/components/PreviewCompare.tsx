"use client";

import { Columns2, Eye, ShieldAlert, ShieldCheck, Tag } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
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

interface CalloutEntry {
  selector: string;
  label: string;
  tooltip: string;
  bg: string;
  outlineCss?: string;
}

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

function groupBySelector(issues: Issue[]): Map<string, Issue[]> {
  const map = new Map<string, Issue[]>();
  for (const issue of issues) {
    if (!isSafeCssSelector(issue.selector)) continue;
    const list = map.get(issue.selector);
    if (list) list.push(issue);
    else map.set(issue.selector, [issue]);
  }
  return map;
}

function uniqueRules(issues: Issue[]): string {
  return Array.from(new Set(issues.map((i) => i.rule))).join(" + ");
}

function uniqueTooltip(issues: Issue[]): string {
  return Array.from(new Set(issues.map((i) => i.message))).join("\n");
}

function renderAnnotations(
  iframe: HTMLIFrameElement | null,
  entries: CalloutEntry[],
  show: boolean
): void {
  const doc = iframe?.contentDocument;
  const win = iframe?.contentWindow;
  if (!doc || !doc.body || !win) return;

  doc.querySelectorAll('[data-fairux-annotations="true"]').forEach((n) => n.remove());
  doc.querySelectorAll('style[data-fairux-after-outline="true"]').forEach((n) => n.remove());

  if (!show || entries.length === 0) return;

  if (win.getComputedStyle(doc.body).position === "static") {
    doc.body.style.position = "relative";
  }

  const outlineRules = entries
    .filter((e) => e.outlineCss)
    .map((e) => `${e.selector} { ${e.outlineCss} }`)
    .join("\n");
  if (outlineRules) {
    const styleEl = doc.createElement("style");
    styleEl.setAttribute("data-fairux-after-outline", "true");
    styleEl.textContent = outlineRules;
    (doc.head ?? doc.body).appendChild(styleEl);
  }

  const overlay = doc.createElement("div");
  overlay.setAttribute("data-fairux-annotations", "true");
  overlay.style.cssText =
    "position:absolute;top:0;left:0;width:100%;height:100%;pointer-events:none;z-index:99999;";
  doc.body.appendChild(overlay);

  const bodyRect = doc.body.getBoundingClientRect();
  const maxWidth = Math.max(doc.documentElement.clientWidth, doc.body.clientWidth, 300);
  const placed: { left: number; right: number; top: number }[] = [];

  for (const entry of entries) {
    let target: Element | null = null;
    try {
      target = doc.querySelector(entry.selector);
    } catch {
      continue;
    }
    if (!target) continue;

    const rect = target.getBoundingClientRect();
    const relTop = rect.top - bodyRect.top;
    const relLeft = rect.left - bodyRect.left;

    const wrap = doc.createElement("div");
    wrap.style.cssText = "position:absolute;pointer-events:auto;z-index:99999;";

    const pill = doc.createElement("div");
    pill.textContent = entry.label;
    pill.title = entry.tooltip;
    pill.style.cssText = [
      `background:${entry.bg}`,
      "color:#ffffff",
      "font-family:system-ui,-apple-system,sans-serif",
      "font-size:10px",
      "font-weight:700",
      "line-height:1.4",
      "padding:2px 8px",
      "border-radius:999px",
      "box-shadow:0 2px 8px rgba(0,0,0,0.28)",
      "max-width:240px",
      "white-space:nowrap",
      "overflow:hidden",
      "text-overflow:ellipsis",
      "pointer-events:auto",
      "cursor:help",
    ].join(";");

    const placeBelow = relTop < 26;
    const arrow = doc.createElement("div");
    arrow.style.cssText = [
      "width:0",
      "height:0",
      "border-left:5px solid transparent",
      "border-right:5px solid transparent",
      placeBelow
        ? `border-bottom:5px solid ${entry.bg}`
        : `border-top:5px solid ${entry.bg}`,
      "position:absolute",
      placeBelow ? "top:-4px" : "bottom:-4px",
      "left:12px",
    ].join(";");

    wrap.appendChild(pill);
    wrap.appendChild(arrow);
    overlay.appendChild(wrap);

    const pillWidth = Math.min(wrap.getBoundingClientRect().width || 120, 240);
    const pillHeight = wrap.getBoundingClientRect().height || 18;
    const clampedLeft = Math.max(4, Math.min(relLeft, maxWidth - pillWidth - 4));
    let top = placeBelow
      ? rect.bottom - bodyRect.top + 6
      : relTop - pillHeight - 6;

    // Nudge vertically by 24px if two callouts collide.
    for (const prev of placed) {
      const overlapsX = clampedLeft < prev.right + 4 && clampedLeft + pillWidth > prev.left - 4;
      const overlapsY = Math.abs(top - prev.top) < 22;
      if (overlapsX && overlapsY) {
        top += 24;
      }
    }
    top = Math.max(4, top);

    const anchorX = Math.max(8, Math.min(pillWidth - 16, relLeft - clampedLeft + Math.min(rect.width / 2, 20)));
    arrow.style.left = `${anchorX}px`;
    wrap.style.left = `${clampedLeft}px`;
    wrap.style.top = `${top}px`;

    placed.push({ left: clampedLeft, right: clampedLeft + pillWidth, top });
  }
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
  const [showLabels, setShowLabels] = useState(true);
  const [wipeActive, setWipeActive] = useState(false);
  const [wipeKey, setWipeKey] = useState(0);
  const beforeIframeRef = useRef<HTMLIFrameElement | null>(null);
  const afterIframeRef = useRef<HTMLIFrameElement | null>(null);

  useEffect(() => {
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (!afterHtml || reduced) return;
    setWipeKey((k) => k + 1);
    setWipeActive(true);
    const timer = window.setTimeout(() => setWipeActive(false), 950);
    return () => window.clearTimeout(timer);
  }, [afterHtml]);

  const highlightedBefore = useMemo(
    () => injectHighlightStyles(beforeHtml, beforeIssues),
    [beforeHtml, beforeIssues]
  );

  const beforeEntries = useMemo<CalloutEntry[]>(() => {
    const grouped = groupBySelector(beforeIssues);
    return Array.from(grouped.entries()).map(([selector, list]) => ({
      selector,
      label: uniqueRules(list),
      tooltip: uniqueTooltip(list),
      bg: "#dc2626",
    }));
  }, [beforeIssues]);

  const afterEntries = useMemo<CalloutEntry[]>(() => {
    const beforeMap = groupBySelector(beforeIssues);
    const afterMap = groupBySelector(afterIssues);
    const entries: CalloutEntry[] = [];

    for (const [selector, list] of beforeMap.entries()) {
      if (afterMap.has(selector)) continue;
      entries.push({
        selector,
        label: `✓ Fixed: ${uniqueRules(list)}`,
        tooltip: `Resolved:\n${uniqueTooltip(list)}`,
        bg: "#059669",
        outlineCss: "outline: 2px dashed #10b981 !important; outline-offset: 2px !important;",
      });
    }

    for (const [selector, list] of afterMap.entries()) {
      const labelText = Array.from(
        new Set(list.map((i) => i.reviewTag ?? i.rule))
      ).join(" + ");
      entries.push({
        selector,
        label: `⚠ ${labelText}`,
        tooltip: uniqueTooltip(list),
        bg: "#d97706",
        outlineCss: "outline: 2px solid #f59e0b !important; outline-offset: 2px !important;",
      });
    }

    return entries;
  }, [beforeIssues, afterIssues]);

  const syncBeforeAnnotations = useCallback(() => {
    renderAnnotations(beforeIframeRef.current, beforeEntries, showLabels);
  }, [beforeEntries, showLabels]);

  const syncAfterAnnotations = useCallback(() => {
    renderAnnotations(afterIframeRef.current, afterEntries, showLabels);
  }, [afterEntries, showLabels]);

  useEffect(() => {
    const id = window.setTimeout(() => {
      syncBeforeAnnotations();
      syncAfterAnnotations();
    }, 30);
    return () => window.clearTimeout(id);
  }, [syncBeforeAnnotations, syncAfterAnnotations, viewMode, beforeHtml, afterHtml]);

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

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            aria-pressed={showLabels}
            onClick={() => setShowLabels((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 ${
              showLabels
                ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-200"
                : "border-slate-800 bg-slate-900 text-slate-300 hover:bg-slate-800/70 hover:text-slate-100"
            }`}
          >
            <Tag className="h-3.5 w-3.5" />
            Labels
          </button>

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
              onLoad={syncBeforeAnnotations}
              title="Before remediation preview"
              sandbox="allow-same-origin"
              srcDoc={highlightedBefore}
              className="h-[520px] w-full bg-white"
            />
          </div>
        )}

        {(viewMode === "split" || viewMode === "after") && (
          <div className="relative overflow-hidden rounded-2xl border border-emerald-500/25 bg-slate-900">
            {wipeActive && (
              <div
                key={wipeKey}
                aria-hidden="true"
                className="brush-wipe-overlay pointer-events-none absolute inset-y-[-20%] left-0 z-30 flex w-[55%] items-center justify-end bg-gradient-to-r from-transparent via-emerald-400/25 to-emerald-300/45"
              >
                <div className="h-full w-1 bg-gradient-to-b from-cyan-300 via-emerald-300 to-emerald-500 shadow-[0_0_24px_rgba(52,211,153,0.9)]" />
                <svg
                  viewBox="0 0 64 64"
                  className="-mr-7 h-14 w-14 rotate-[28deg] drop-shadow-[0_6px_14px_rgba(0,0,0,0.55)]"
                  fill="none"
                >
                  <rect x="27" y="4" width="10" height="28" rx="4" fill="#065f46" stroke="#6ee7b7" strokeWidth="1.5" />
                  <rect x="24" y="30" width="16" height="10" rx="2" fill="#cbd5e1" />
                  <path d="M25 40 Q24 54 32 60 Q40 54 39 40 Z" fill="#10b981" />
                  <path d="M28 43 Q29 52 32 56 Q35 52 36 43 Z" fill="#a7f3d0" opacity="0.7" />
                </svg>
              </div>
            )}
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
              ref={afterIframeRef}
              onLoad={syncAfterAnnotations}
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
