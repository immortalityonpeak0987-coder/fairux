"use client";

import { ArrowDown, CheckCircle2, Play, ShieldAlert, ShieldCheck, Sparkles, TriangleAlert } from "lucide-react";
import { useEffect, useRef, useState } from "react";

interface Hero3DProps {
  onRunDemo: () => void;
  onJumpToStudio: () => void;
}

export function Hero3D({ onRunDemo, onJumpToStudio }: Hero3DProps) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [tilt, setTilt] = useState({ rx: 7, ry: -10, active: false });

  useEffect(() => {
    const mq = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    if (!mq) return;
    setReducedMotion(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  const handleMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (reducedMotion || !stageRef.current) return;
    const rect = stageRef.current.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width;
    const y = (e.clientY - rect.top) / rect.height;
    const ry = (x - 0.5) * 20; // ±10deg
    const rx = (0.5 - y) * 20; // ±10deg
    setTilt({ rx, ry, active: true });
  };

  const handleLeave = () => {
    setTilt({ rx: 7, ry: -10, active: false });
  };

  return (
    <section
      aria-label="FairUX introduction"
      className="relative mb-10 flex min-h-[78vh] w-full items-center overflow-hidden rounded-3xl border border-slate-800/80 bg-slate-950/55 px-5 py-12 shadow-[0_20px_70px_rgba(0,0,0,0.45)] backdrop-blur-sm sm:px-8 lg:px-12 lg:py-16"
    >
      {/* Hero-scoped 3D perspective floor + ambient glow orbs */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <div
          className="hero-grid-floor absolute inset-x-[-30%] bottom-[-24%] h-[68%]"
          style={{
            backgroundImage:
              "linear-gradient(to right, rgba(99,102,241,0.34) 1px, transparent 1px), linear-gradient(to bottom, rgba(16,185,129,0.28) 1px, transparent 1px)",
            backgroundSize: "52px 52px",
            transform: "perspective(520px) rotateX(65deg)",
            transformOrigin: "center top",
            WebkitMaskImage:
              "radial-gradient(ellipse 75% 75% at 50% 45%, rgba(0,0,0,0.95) 0%, transparent 78%)",
            maskImage:
              "radial-gradient(ellipse 75% 75% at 50% 45%, rgba(0,0,0,0.95) 0%, transparent 78%)",
          }}
        />
        <div className="absolute -top-24 -left-24 h-80 w-80 rounded-full bg-indigo-500/25 blur-3xl" />
        <div className="absolute -right-24 bottom-0 h-80 w-80 rounded-full bg-emerald-500/20 blur-3xl" />
      </div>

      <div className="relative z-10 grid w-full grid-cols-1 items-center gap-12 lg:grid-cols-12 lg:gap-10">
        {/* Left Column: Copy & CTAs */}
        <div className="lg:col-span-6">
          <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/35 bg-emerald-500/10 px-3.5 py-1.5 text-xs font-medium text-emerald-200 backdrop-blur-md">
            <span className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_10px_rgba(52,211,153,0.95)] animate-pulse motion-reduce:animate-none" />
            Autonomous Dark-Pattern &amp; WCAG 2.1 AA Web Agent
          </div>

          <h2 className="mt-6 text-4xl font-bold tracking-tight text-slate-50 sm:text-5xl lg:text-6xl lg:leading-[1.06]">
            Catch Dark Patterns. Patch the DOM.{" "}
            <span className="bg-gradient-to-r from-emerald-300 via-cyan-300 to-indigo-300 bg-clip-text text-transparent">
              Prove the Fix.
            </span>
          </h2>

          <p className="mt-5 max-w-xl text-sm leading-relaxed text-slate-300 sm:text-base">
            FairUX audits live HTML against India&apos;s CCPA 2023 dark-pattern guidelines and WCAG
            2.1 AA standards, patches violations autonomously, and closes the loop with Gemini
            self-verification.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-3.5">
            <div className="shimmer-border inline-flex rounded-xl p-[1px] shadow-[0_0_28px_rgba(16,185,129,0.28)] transition-shadow hover:shadow-[0_0_36px_rgba(52,211,153,0.45)]">
              <button
                type="button"
                onClick={onRunDemo}
                className="inline-flex items-center gap-2 rounded-[11px] bg-emerald-600 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-emerald-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
              >
                <Play className="h-4 w-4 fill-current" />
                Run Instant Demo
              </button>
            </div>

            <button
              type="button"
              onClick={onJumpToStudio}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-700/90 bg-slate-900/75 px-5 py-3 text-sm font-semibold text-slate-100 backdrop-blur-md transition-colors hover:border-slate-500 hover:bg-slate-800/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
            >
              Open Audit Studio
              <ArrowDown className="h-4 w-4 text-emerald-300" />
            </button>
          </div>

          <div className="mt-7 flex flex-wrap items-center gap-x-3 gap-y-2 text-xs font-medium text-slate-300">
            <span className="inline-flex items-center gap-1.5">
              <Sparkles className="h-3.5 w-3.5 text-indigo-300" />
              4-Agent Closed Loop
            </span>
            <span aria-hidden="true" className="text-slate-600">•</span>
            <span>CCPA 2023 + WCAG 2.1 AA</span>
            <span aria-hidden="true" className="text-slate-600">•</span>
            <span>Sandboxed Before/After Diff</span>
          </div>
        </div>

        {/* Right Column: Interactive 3D Floating Stage */}
        <div
          ref={stageRef}
          onMouseMove={handleMove}
          onMouseLeave={handleLeave}
          style={{ perspective: "1400px" }}
          className="relative flex min-h-[340px] items-center justify-center sm:min-h-[390px] lg:col-span-6"
        >
          <div
            style={{
              transformStyle: "preserve-3d",
              transform: reducedMotion
                ? "none"
                : `rotateX(${tilt.rx.toFixed(2)}deg) rotateY(${tilt.ry.toFixed(2)}deg)`,
              transition: tilt.active
                ? "transform 110ms ease-out"
                : "transform 650ms cubic-bezier(0.22, 1, 0.36, 1)",
            }}
            className="relative w-full max-w-[440px]"
          >
            {/* Base 3D tilted browser window mockup */}
            <div
              style={{ transform: "translateZ(0px)" }}
              className="relative overflow-hidden rounded-2xl border border-slate-700/80 bg-slate-900/90 shadow-[0_30px_80px_rgba(0,0,0,0.65)] backdrop-blur-xl"
            >
              {/* Laser scanner sweeping top-to-bottom */}
              <div
                aria-hidden="true"
                className="laser-scan pointer-events-none absolute inset-x-0 top-0 z-20 h-16 bg-gradient-to-b from-transparent via-emerald-400/25 to-cyan-300/45"
              >
                <div className="h-[2px] w-full bg-gradient-to-r from-transparent via-emerald-300 to-transparent shadow-[0_0_16px_rgba(52,211,153,0.95)]" />
              </div>

              {/* Browser top chrome */}
              <div className="flex items-center justify-between border-b border-slate-800 bg-slate-950/90 px-4 py-2.5">
                <div className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-rose-500/80" />
                  <span className="h-2.5 w-2.5 rounded-full bg-amber-400/80" />
                  <span className="h-2.5 w-2.5 rounded-full bg-emerald-400/80" />
                </div>
                <div className="rounded-md border border-slate-800 bg-slate-900 px-3 py-0.5 font-mono text-[11px] text-slate-300">
                  checkout.demo/express
                </div>
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
              </div>

              {/* Mini checkout mockup */}
              <div className="space-y-3.5 p-5">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-sm font-semibold text-slate-100">Express Checkout</div>
                    <div className="text-xs text-slate-400">Wireless Earbuds Pro</div>
                  </div>
                  <div className="font-mono text-base font-bold text-slate-50">₹2,499</div>
                </div>

                {/* Fake urgency bar placeholder */}
                <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs font-medium text-rose-200">
                  Hurry! Only 2 left — 01:49 remaining
                </div>

                {/* Pre-checked insurance row */}
                <div className="flex items-center justify-between rounded-lg border border-rose-500/45 bg-slate-950/80 px-3 py-2.5">
                  <div className="flex items-center gap-2 text-xs text-slate-200">
                    <span className="flex h-4 w-4 items-center justify-center rounded border border-indigo-400 bg-indigo-500/30 text-[10px] font-bold text-indigo-100">
                      ✓
                    </span>
                    <span>Add ₹199 Protection</span>
                  </div>
                  <span className="font-mono text-xs text-rose-300">pre-checked</span>
                </div>

                {/* Mini hidden fee / low contrast line */}
                <div className="rounded-lg border border-amber-500/35 bg-slate-950/70 px-3 py-2 text-xs text-slate-400">
                  *₹99 handling fee applies at final step
                </div>

                <div className="flex items-center justify-between rounded-xl bg-indigo-600/85 px-4 py-2.5 text-xs font-semibold text-white">
                  <span>Complete Order</span>
                  <span className="font-mono">₹2,797 →</span>
                </div>
              </div>
            </div>

            {/* Floating Callout 1: Top-left red pill (translateZ 45px) */}
            <div
              style={{ transform: "translateZ(45px)" }}
              className="float-slow absolute -top-5 -left-3 z-30 flex items-center gap-1.5 rounded-full border border-rose-400/50 bg-rose-950/90 px-3 py-1.5 text-xs font-semibold text-rose-200 shadow-[0_12px_28px_rgba(225,29,72,0.35)] backdrop-blur-md sm:-left-8"
            >
              <ShieldAlert className="h-3.5 w-3.5 text-rose-400" />
              CCPA 2023 • Basket Sneaking
            </div>

            {/* Floating Callout 2: Bottom-left amber pill (translateZ 38px) */}
            <div
              style={{ transform: "translateZ(38px)" }}
              className="float-delayed absolute -bottom-5 -left-2 z-30 flex items-center gap-1.5 rounded-full border border-amber-400/50 bg-amber-950/90 px-3 py-1.5 text-xs font-semibold text-amber-200 shadow-[0_12px_28px_rgba(217,119,6,0.32)] backdrop-blur-md sm:-left-6"
            >
              <TriangleAlert className="h-3.5 w-3.5 text-amber-400" />
              WCAG 1.4.3 • Low Contrast
            </div>

            {/* Floating Callout 3: Top-right emerald card (translateZ 65px) */}
            <div
              style={{ transform: "translateZ(65px)" }}
              className="float-delayed absolute top-14 -right-3 z-30 rounded-2xl border border-emerald-400/50 bg-slate-950/92 p-3 shadow-[0_18px_40px_rgba(16,185,129,0.32)] backdrop-blur-xl sm:-right-8"
            >
              <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-300">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Verified Fixed
              </div>
              <div className="mt-1 flex items-baseline gap-1.5 font-mono">
                <span className="text-xs text-slate-300">Trust Score</span>
                <span className="text-sm font-bold text-slate-50">30 → 93</span>
                <span className="rounded-full bg-emerald-500/20 px-1.5 py-0.5 text-[11px] font-bold text-emerald-300">
                  +63
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
