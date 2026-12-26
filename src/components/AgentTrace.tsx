"use client";

import {
  AlertTriangle,
  CheckCircle2,
  ChevronRight,
  Clock,
  Loader2,
  RefreshCw,
  Scale,
  SearchCode,
  ShieldCheck,
  Wrench,
} from "lucide-react";
import type { AgentStep } from "../lib/types";

interface AgentTraceProps {
  steps: AgentStep[];
  loading: boolean;
  selfCorrected: boolean;
}

const CORE_AGENTS = [
  { name: "Inspector Agent", icon: SearchCode, role: "Deterministic DOM scan" },
  { name: "Policy Auditor", icon: Scale, role: "CCPA & WCAG citation pass" },
  { name: "Patch Agent", icon: Wrench, role: "Autonomous HTML remediation" },
  { name: "Verifier Agent", icon: ShieldCheck, role: "Closed-loop re-inspection" },
] as const;

export function AgentTrace({ steps, loading, selfCorrected }: AgentTraceProps) {
  const stepMap = new Map(steps.map((s) => [s.agent, s]));
  const extraSteps = steps.filter(
    (s) => !CORE_AGENTS.some((a) => a.name === s.agent)
  );

  return (
    <section
      aria-label="Autonomous agent pipeline trace"
      className="rounded-2xl border border-slate-800/80 bg-slate-900/55 p-4 shadow-[0_12px_40px_rgba(0,0,0,0.35)] backdrop-blur-md sm:p-5"
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span
            className={`h-2 w-2 rounded-full ${
              loading
                ? "animate-pulse motion-reduce:animate-none bg-indigo-400 shadow-[0_0_8px_rgba(129,140,248,0.8)]"
                : "bg-emerald-400"
            }`}
          />
          <h2 className="text-xs font-semibold tracking-wider text-slate-300 uppercase">
            Agent Execution Pipeline
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {selfCorrected && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-0.5 text-xs font-medium text-amber-300">
              <RefreshCw className="h-3 w-3" />
              Self-Correction Triggered
            </span>
          )}
          {loading && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-500/30 bg-indigo-500/10 px-2.5 py-0.5 text-xs font-medium text-indigo-300">
              <Loader2 className="h-3 w-3 animate-spin" />
              Running closed-loop audit…
            </span>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-4 lg:gap-5">
        {CORE_AGENTS.map(({ name, icon: Icon, role }, idx) => {
          const step = stepMap.get(name);
          const isCompleted = Boolean(step);
          const isWarn = step?.status === "warn";
          const isPendingNow = loading && !step;

          return (
            <div
              key={name}
              style={{ animationDelay: `${idx * 85}ms` }}
              className="step-enter relative flex min-w-0 items-stretch"
            >
              <div
                className={`flex w-full min-w-0 flex-col justify-between rounded-xl border p-3.5 shadow-[0_8px_28px_rgba(0,0,0,0.35)] backdrop-blur-md transition-all motion-reduce:transition-none ${
                  isPendingNow
                    ? "animate-pulse motion-reduce:animate-none border-indigo-500/40 bg-slate-950/75"
                    : isCompleted
                      ? isWarn
                        ? "border-amber-500/35 bg-slate-950/80 shadow-[0_8px_28px_rgba(245,158,11,0.08)]"
                        : "border-emerald-500/30 bg-slate-950/80 shadow-[0_8px_28px_rgba(16,185,129,0.10)]"
                      : "border-slate-800 bg-slate-950/50"
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <span
                        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border ${
                          isPendingNow
                            ? "border-indigo-500/30 bg-indigo-500/10 text-indigo-300"
                            : isWarn
                              ? "border-amber-500/30 bg-amber-500/10 text-amber-300"
                              : "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5" />
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-slate-100">{name}</p>
                        <p className="truncate text-xs text-slate-300">{role}</p>
                      </div>
                    </div>

                    {isPendingNow ? (
                      <Loader2 className="h-4 w-4 shrink-0 animate-spin motion-reduce:animate-none text-indigo-400" />
                    ) : step ? (
                      isWarn ? (
                        <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />
                      ) : (
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                      )
                    ) : null}
                  </div>

                  <p className="mt-2.5 line-clamp-2 text-xs leading-relaxed text-slate-300">
                    {isPendingNow ? "Waiting for step…" : step?.summary ?? "Pending"}
                  </p>
                </div>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/80 pt-2">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-medium tracking-wider text-slate-400 uppercase">
                      Step {idx + 1}
                    </span>
                    {step?.engine && (
                      <span
                        className={`rounded px-1.5 py-0.5 text-xs font-semibold uppercase ${
                          step.engine === "gemini"
                            ? "border border-indigo-500/30 bg-indigo-500/15 text-indigo-200"
                            : "border border-slate-700 bg-slate-800 text-slate-200"
                        }`}
                      >
                        {step.engine}
                      </span>
                    )}
                  </div>
                  {step ? (
                    <span className="inline-flex items-center gap-1 rounded-md bg-slate-800/80 px-1.5 py-0.5 font-mono text-xs font-medium text-slate-200">
                      <Clock className="h-3 w-3 text-slate-300" />
                      {step.durationMs}ms
                    </span>
                  ) : (
                    <span className="h-4 w-12 rounded bg-slate-800/60" />
                  )}
                </div>
              </div>

              {idx < CORE_AGENTS.length - 1 && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute top-1/2 -right-5 hidden h-1 w-5 -translate-y-1/2 items-center lg:flex"
                >
                  <span className="connector-beam h-[3px] w-full rounded-full bg-gradient-to-r from-emerald-500/50 via-indigo-400/65 to-cyan-400/50 shadow-[0_0_10px_rgba(52,211,153,0.45)]" />
                  <ChevronRight className="absolute -right-1 h-4 w-4 text-emerald-300" />
                </div>
              )}
            </div>
          );
        })}
      </div>

      {extraSteps.length > 0 && !loading && (
        <div className="mt-3 space-y-2">
          {extraSteps.map((extra, i) => (
            <div
              key={`${extra.agent}-${i}`}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/25 bg-amber-500/5 px-3.5 py-2.5 text-xs"
            >
              <div className="flex flex-wrap items-center gap-2 text-amber-200">
                <RefreshCw className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                <span className="font-semibold">{extra.agent}:</span>
                <span className="text-amber-100/80">{extra.summary}</span>
                {extra.engine && (
                  <span
                    className={`rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
                      extra.engine === "gemini"
                        ? "border border-indigo-500/30 bg-indigo-500/15 text-indigo-300"
                        : "border border-slate-700 bg-slate-800 text-slate-300"
                    }`}
                  >
                    {extra.engine}
                  </span>
                )}
              </div>
              <span className="inline-flex items-center gap-1 rounded-md border border-amber-500/25 bg-amber-500/10 px-1.5 py-0.5 font-mono text-[10px] text-amber-300">
                <Clock className="h-2.5 w-2.5" />
                {extra.durationMs}ms
              </span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
