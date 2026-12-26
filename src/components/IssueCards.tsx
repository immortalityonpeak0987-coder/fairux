"use client";

import {
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  EyeOff,
  Lightbulb,
  ShieldAlert,
} from "lucide-react";
import { useMemo, useState } from "react";
import type { Issue } from "../lib/types";

interface IssueCardsProps {
  beforeIssues: Issue[];
  afterIssues: Issue[];
  onSelectIssue?: (selector: string) => void;
}

type FilterId = "all" | "dark-pattern" | "accessibility" | "critical";

function isStillOpen(issue: Issue, afterIssues: Issue[]): boolean {
  return afterIssues.some(
    (after) => after.selector === issue.selector && after.rule === issue.rule
  );
}

export function IssueCards({ beforeIssues, afterIssues, onSelectIssue }: IssueCardsProps) {
  const [filter, setFilter] = useState<FilterId>("all");

  const counts = useMemo(
    () => ({
      all: beforeIssues.length,
      "dark-pattern": beforeIssues.filter((i) => i.category === "dark-pattern").length,
      accessibility: beforeIssues.filter((i) => i.category === "accessibility").length,
      critical: beforeIssues.filter((i) => i.severity === "critical").length,
    }),
    [beforeIssues]
  );

  const filtered = useMemo(() => {
    switch (filter) {
      case "dark-pattern":
        return beforeIssues.filter((i) => i.category === "dark-pattern");
      case "accessibility":
        return beforeIssues.filter((i) => i.category === "accessibility");
      case "critical":
        return beforeIssues.filter((i) => i.severity === "critical");
      default:
        return beforeIssues;
    }
  }, [beforeIssues, filter]);

  const filters: { id: FilterId; label: string }[] = [
    { id: "all", label: "All" },
    { id: "dark-pattern", label: "Dark Patterns" },
    { id: "accessibility", label: "Accessibility" },
    { id: "critical", label: "Critical" },
  ];

  if (beforeIssues.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-2xl border border-emerald-500/20 bg-emerald-500/5 px-6 py-16 text-center">
        <CheckCircle2 className="h-10 w-10 text-emerald-400" />
        <h3 className="mt-3 text-base font-semibold text-slate-100">
          Zero violations detected
        </h3>
        <p className="mt-1 max-w-md text-sm text-slate-400">
          No CCPA dark patterns or WCAG 2.1 AA issues were found in the submitted HTML.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {filters.map(({ id, label }) => {
          const active = filter === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setFilter(id)}
              className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 ${
                active
                  ? "border-indigo-500/50 bg-indigo-500/15 text-indigo-100"
                  : "border-slate-800 bg-slate-900/70 text-slate-300 hover:border-slate-700 hover:text-slate-100"
              }`}
            >
              <span>{label}</span>
              <span
                className={`rounded-full px-1.5 py-0.5 text-xs font-semibold ${
                  active ? "bg-indigo-500/30 text-indigo-100" : "bg-slate-800 text-slate-300"
                }`}
              >
                {counts[id]}
              </span>
            </button>
          );
        })}
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-slate-800 bg-slate-900/40 px-4 py-10 text-center text-sm text-slate-400">
          No issues match this filter.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {filtered.map((issue) => {
            const open = isStillOpen(issue, afterIssues);
            const isCritical = issue.severity === "critical";
            const isDarkPattern = issue.category === "dark-pattern";

            return (
              <article
                key={issue.id}
                role={onSelectIssue ? "button" : undefined}
                tabIndex={onSelectIssue ? 0 : undefined}
                onClick={() => onSelectIssue?.(issue.selector)}
                onKeyDown={(e) => {
                  if (onSelectIssue && (e.key === "Enter" || e.key === " ")) {
                    e.preventDefault();
                    onSelectIssue(issue.selector);
                  }
                }}
                className={`flex min-w-0 flex-col justify-between rounded-2xl border border-slate-800/90 bg-slate-900/60 p-4 text-left transition-colors hover:border-indigo-500/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 ${
                  onSelectIssue ? "cursor-pointer" : ""
                }`}
              >
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold uppercase ${
                          isCritical
                            ? "border-rose-500/30 bg-rose-500/10 text-rose-300"
                            : "border-amber-500/30 bg-amber-500/10 text-amber-300"
                        }`}
                      >
                        {isCritical ? (
                          <AlertOctagon className="h-3 w-3" />
                        ) : (
                          <AlertTriangle className="h-3 w-3" />
                        )}
                        {issue.severity}
                      </span>

                      <span
                        className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium ${
                          isDarkPattern
                            ? "border-indigo-500/30 bg-indigo-500/10 text-indigo-300"
                            : "border-sky-500/30 bg-sky-500/10 text-sky-300"
                        }`}
                      >
                        {isDarkPattern ? (
                          <ShieldAlert className="h-3 w-3" />
                        ) : (
                          <EyeOff className="h-3 w-3" />
                        )}
                        {isDarkPattern ? "Dark Pattern" : "Accessibility"}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {(issue.reviewTag === "needs human review" || issue.id.startsWith("audit-extra-")) && (
                        <span className="inline-flex items-center rounded-full border border-violet-500/30 bg-violet-500/10 px-2 py-0.5 text-[11px] font-medium text-violet-300">
                          needs human review
                        </span>
                      )}
                      {issue.reviewTag === "needs developer fix" && (
                        <span className="inline-flex items-center rounded-full border border-orange-500/30 bg-orange-500/10 px-2 py-0.5 text-[11px] font-medium text-orange-300">
                          needs developer fix
                        </span>
                      )}
                      <span
                        className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium ${
                          open
                            ? "border-amber-500/30 bg-amber-500/10 text-amber-300"
                            : "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                        }`}
                      >
                        <CheckCircle2 className="h-3 w-3" />
                        {open ? "Still Open" : "Resolved"}
                      </span>
                    </div>
                  </div>

                  <h3 className="mt-3 text-sm font-semibold text-slate-100">
                    {issue.citation ?? issue.rule}
                  </h3>
                  {issue.citation && issue.citation !== issue.rule && (
                    <p className="mt-0.5 text-[11px] text-slate-400">Rule: {issue.rule}</p>
                  )}

                  <code className="mt-2 inline-block max-w-full truncate rounded-md border border-slate-800 bg-slate-950 px-2 py-1 font-mono text-xs text-indigo-300">
                    {issue.selector}
                  </code>

                  <p className="mt-2.5 text-sm leading-relaxed text-slate-300">
                    {issue.message}
                  </p>
                </div>

                <div className="mt-4 flex items-start gap-2 rounded-xl border border-slate-800/80 bg-slate-950/70 p-3">
                  <Lightbulb className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                  <p className="text-xs leading-relaxed text-slate-400">
                    <span className="font-medium text-slate-200">Fix: </span>
                    {issue.fixHint}
                  </p>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
