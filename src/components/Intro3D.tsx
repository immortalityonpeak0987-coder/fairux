"use client";

import { useEffect, useState } from "react";

const STATUS_STEPS = ["Inspector", "CCPA + WCAG", "Gemini Loop Ready"] as const;

export function Intro3D() {
  const [exiting, setExiting] = useState(false);
  const [done, setDone] = useState(false);
  const [stepIdx, setStepIdx] = useState(0);

  useEffect(() => {
    const mq = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    if (mq?.matches) {
      setDone(true);
      return;
    }

    const t1 = window.setTimeout(() => setStepIdx(1), 520);
    const t2 = window.setTimeout(() => setStepIdx(2), 1060);
    const tExit = window.setTimeout(() => setExiting(true), 1650);
    const tDone = window.setTimeout(() => setDone(true), 2200);

    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(tExit);
      window.clearTimeout(tDone);
    };
  }, []);

  const handleSkip = () => {
    if (exiting) return;
    setExiting(true);
    window.setTimeout(() => setDone(true), 520);
  };

  if (done) return null;

  return (
    <div
      role="status"
      aria-label="Loading FairUX"
      style={{
        transform: exiting ? "scale(1.12)" : "scale(1)",
        opacity: exiting ? 0 : 1,
        filter: exiting ? "blur(8px)" : "blur(0px)",
        transition: "transform 500ms cubic-bezier(0.22, 1, 0.36, 1), opacity 500ms ease, filter 500ms ease",
      }}
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-center overflow-hidden bg-slate-950 ${
        exiting ? "pointer-events-none" : ""
      }`}
    >
      {/* Subtle radial glow backdrop */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          backgroundImage:
            "radial-gradient(460px circle at 50% 44%, rgba(16, 185, 129, 0.18), transparent 65%), radial-gradient(540px circle at 50% 56%, rgba(99, 102, 241, 0.18), transparent 70%)",
        }}
      />

      {/* 3D Centerpiece */}
      <div
        style={{ perspective: "1200px" }}
        className="relative flex flex-col items-center"
      >
        <div
          style={{ transformStyle: "preserve-3d" }}
          className="relative flex h-44 w-44 items-center justify-center sm:h-52 sm:w-52"
        >
          {/* Outer rotating glassmorphic ring */}
          <div
            aria-hidden="true"
            className="intro-ring-outer absolute inset-0 rounded-full border border-indigo-400/45 bg-indigo-500/5 shadow-[0_0_32px_rgba(99,102,241,0.25)] backdrop-blur-sm"
          />

          {/* Middle tilted ring */}
          <div
            aria-hidden="true"
            className="intro-ring-mid absolute inset-4 rounded-full border border-cyan-400/55 bg-cyan-500/5 shadow-[0_0_24px_rgba(34,211,238,0.28)]"
          />

          {/* Inner floating glass plate */}
          <div
            aria-hidden="true"
            className="intro-ring-inner absolute inset-8 rounded-3xl border border-emerald-400/45 bg-emerald-500/10 shadow-[0_0_28px_rgba(16,185,129,0.28)] backdrop-blur-md"
          />

          {/* Core glowing logo emblem with vertical laser scan */}
          <div
            style={{ transform: "translateZ(30px)" }}
            className="relative flex h-20 w-20 items-center justify-center overflow-hidden rounded-2xl border border-emerald-400/50 bg-slate-950/90 p-1.5 shadow-[0_0_40px_rgba(16,185,129,0.45)]"
          >
            <img
              src="/logo.png"
              alt="FairUX logo"
              className="relative z-10 h-full w-full rounded-xl object-contain drop-shadow-[0_0_14px_rgba(52,211,153,0.6)]"
            />
            <div
              aria-hidden="true"
              className="intro-shield-scan pointer-events-none absolute inset-x-0 top-0 h-8 bg-gradient-to-b from-transparent via-emerald-300/45 to-cyan-300/55"
            />
          </div>
        </div>

        {/* Kinetic Typography */}
        <h2 className="intro-title-shimmer mt-6 bg-gradient-to-r from-slate-50 via-emerald-300 to-indigo-300 bg-[length:200%_100%] bg-clip-text text-3xl font-bold tracking-tight text-transparent sm:text-4xl">
          FairUX
        </h2>

        {/* 3-step micro-status ticker */}
        <div className="mt-3 flex items-center gap-2 text-xs font-medium text-slate-300">
          {STATUS_STEPS.map((label, idx) => (
            <span key={label} className="inline-flex items-center gap-2">
              {idx > 0 && <span aria-hidden="true" className="text-slate-600">→</span>}
              <span
                className={`transition-colors duration-200 ${
                  idx <= stepIdx ? "text-emerald-300" : "text-slate-500"
                }`}
              >
                {label}
              </span>
            </span>
          ))}
        </div>

        {/* Thin 1.6s progress bar */}
        <div className="mt-4 h-[3px] w-56 overflow-hidden rounded-full bg-slate-800/90 sm:w-64">
          <div className="intro-progress-bar h-full rounded-full bg-gradient-to-r from-emerald-400 via-cyan-300 to-indigo-400 shadow-[0_0_12px_rgba(52,211,153,0.8)]" />
        </div>
      </div>

      {/* Skip button */}
      <button
        type="button"
        onClick={handleSkip}
        className="absolute right-6 bottom-6 rounded-lg border border-slate-700/80 bg-slate-900/75 px-3 py-1.5 text-xs font-medium text-slate-300 backdrop-blur-md transition-colors hover:border-slate-500 hover:text-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
      >
        Skip →
      </button>
    </div>
  );
}
