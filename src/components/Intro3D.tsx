"use client";

import { useEffect, useRef, useState } from "react";

interface Intro3DProps {
  replayKey?: number;
}

interface SweepSpec {
  yFrac: number;
  startDelay: number; // ms
  duration: number; // ms
  color: string;
  accent: string;
  width: number;
  waveAmp: number;
  direction: 1 | -1;
}

const SWEEPS: readonly SweepSpec[] = [
  { yFrac: 0.36, startDelay: 40, duration: 920, color: "#6366f1", accent: "#818cf8", width: 42, waveAmp: 22, direction: 1 },
  { yFrac: 0.50, startDelay: 180, duration: 960, color: "#06b6d4", accent: "#67e8f9", width: 52, waveAmp: 26, direction: -1 },
  { yFrac: 0.64, startDelay: 320, duration: 940, color: "#10b981", accent: "#6ee7b7", width: 44, waveAmp: 20, direction: 1 },
];

function drawStylizedBrush(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  dir: 1 | -1,
  color: string,
  accent: string
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(dir === 1 ? -0.55 : 0.55);

  // Soft contact shadow
  ctx.fillStyle = "rgba(0, 0, 0, 0.45)";
  ctx.beginPath();
  ctx.ellipse(6, -18, 12, 34, 0, 0, Math.PI * 2);
  ctx.fill();

  // Bristles
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(-9, -18);
  ctx.quadraticCurveTo(-11, -4, -6, 4);
  ctx.lineTo(6, 4);
  ctx.quadraticCurveTo(11, -4, 9, -18);
  ctx.closePath();
  ctx.fill();

  // Wet highlight on bristle tip
  ctx.fillStyle = accent;
  ctx.globalAlpha = 0.7;
  ctx.fillRect(-5, -2, 10, 5);
  ctx.globalAlpha = 1;

  // Metallic ferrule
  const fg = ctx.createLinearGradient(-11, 0, 11, 0);
  fg.addColorStop(0, "#475569");
  fg.addColorStop(0.35, "#f8fafc");
  fg.addColorStop(1, "#334155");
  ctx.fillStyle = fg;
  ctx.fillRect(-10, -32, 20, 14);

  // Lacquered handle
  const hg = ctx.createLinearGradient(-8, 0, 8, 0);
  hg.addColorStop(0, "#0f172a");
  hg.addColorStop(0.4, accent);
  hg.addColorStop(0.75, color);
  hg.addColorStop(1, "#020617");
  ctx.fillStyle = hg;
  ctx.beginPath();
  ctx.moveTo(-8, -32);
  ctx.lineTo(-5, -86);
  ctx.quadraticCurveTo(0, -94, 5, -86);
  ctx.lineTo(8, -32);
  ctx.closePath();
  ctx.fill();

  ctx.restore();
}

export function Intro3D({ replayKey = 0 }: Intro3DProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [exiting, setExiting] = useState(false);
  const [done, setDone] = useState(false);
  const [revealPct, setRevealPct] = useState(0);

  useEffect(() => {
    const mq = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    if (mq?.matches) {
      setDone(true);
      setExiting(false);
      return;
    }

    setDone(false);
    setExiting(false);
    setRevealPct(0);

    const startTime = performance.now();
    let rafId = 0;

    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d") ?? null;
    const resize = () => {
      if (!canvas) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(window.innerWidth * dpr));
      canvas.height = Math.max(1, Math.floor(window.innerHeight * dpr));
    };
    resize();
    window.addEventListener("resize", resize);

    const renderFrame = (now: number) => {
      const elapsed = now - startTime;
      const pct = Math.min(100, Math.round((elapsed / 1450) * 100));
      setRevealPct(pct);

      if (canvas && ctx) {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const w = window.innerWidth;
        const h = window.innerHeight;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, w, h);

        // Draw layered textured brush strokes
        for (const s of SWEEPS) {
          const local = elapsed - s.startDelay;
          if (local <= 0) continue;
          const t = Math.min(1, local / s.duration);
          const eased = 1 - Math.pow(1 - t, 2.2);

          const startX = s.direction === 1 ? w * 0.06 : w * 0.94;
          const endX = s.direction === 1 ? w * 0.94 : w * 0.06;
          const baseY = h * s.yFrac;

          const segments = Math.max(2, Math.floor(eased * 44));
          const strokePts: Array<{ x: number; y: number }> = [];
          for (let i = 0; i <= segments; i += 1) {
            const p = (i / 44) * Math.min(1, eased / Math.max(0.01, eased));
            const x = startX + (endX - startX) * p;
            const y = baseY + Math.sin(p * Math.PI * 2.2) * s.waveAmp;
            strokePts.push({ x, y });
          }

          // Multi-strand bristle wash
          ctx.lineCap = "round";
          ctx.lineJoin = "round";
          ctx.beginPath();
          strokePts.forEach((pt, i) => {
            if (i === 0) ctx.moveTo(pt.x, pt.y);
            else ctx.lineTo(pt.x, pt.y);
          });
          ctx.strokeStyle = s.color;
          ctx.globalAlpha = 0.24;
          ctx.lineWidth = s.width;
          ctx.stroke();

          // Textured ridge highlight strands
          ctx.strokeStyle = s.accent;
          ctx.globalAlpha = 0.26;
          ctx.lineWidth = 4;
          ctx.stroke();

          ctx.beginPath();
          strokePts.forEach((pt, i) => {
            if (i === 0) ctx.moveTo(pt.x, pt.y - s.width * 0.28);
            else ctx.lineTo(pt.x, pt.y - s.width * 0.28);
          });
          ctx.strokeStyle = "rgba(248, 250, 252, 0.35)";
          ctx.globalAlpha = 0.3;
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.globalAlpha = 1;

          // Active brush tip gliding across stroke head
          if (t < 1 && strokePts.length > 0) {
            const head = strokePts[strokePts.length - 1];
            drawStylizedBrush(ctx, head.x, head.y, s.direction, s.color, s.accent);
          }
        }
      }

      if (elapsed < 1700) {
        rafId = window.requestAnimationFrame(renderFrame);
      }
    };

    rafId = window.requestAnimationFrame(renderFrame);
    const tExit = window.setTimeout(() => setExiting(true), 1700);
    const tDone = window.setTimeout(() => setDone(true), 2200);

    return () => {
      window.removeEventListener("resize", resize);
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(tExit);
      window.clearTimeout(tDone);
    };
  }, [replayKey]);

  const handleSkip = () => {
    if (exiting) return;
    setExiting(true);
    window.setTimeout(() => setDone(true), 420);
  };

  if (done) return null;

  return (
    <div
      role="status"
      aria-label="Loading FairUX"
      style={{
        transform: exiting ? "scale(1.06)" : "scale(1)",
        opacity: exiting ? 0 : 1,
        filter: exiting ? "blur(6px)" : "blur(0px)",
        transition: "transform 480ms cubic-bezier(0.22, 1, 0.36, 1), opacity 480ms ease, filter 480ms ease",
      }}
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-center overflow-hidden bg-slate-950 ${
        exiting ? "pointer-events-none" : ""
      }`}
    >
      {/* Subtle studio grid texture */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-35"
        style={{
          backgroundImage:
            "linear-gradient(to right, rgba(99,102,241,0.16) 1px, transparent 1px), linear-gradient(to bottom, rgba(16,185,129,0.12) 1px, transparent 1px)",
          backgroundSize: "48px 48px",
        }}
      />

      {/* 60fps Canvas 2D sweeping paint brushes */}
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full"
      />

      {/* Progressively unmasked logo emblem & FAIRUX title */}
      <div
        style={{
          clipPath: `inset(0 ${Math.max(0, 100 - revealPct)}% 0 0)`,
          transition: "clip-path 80ms linear",
        }}
        className="relative z-10 flex flex-col items-center px-6 text-center"
      >
        <div className="flex h-20 w-20 items-center justify-center overflow-hidden rounded-2xl border border-emerald-400/50 bg-slate-950/90 p-1.5 shadow-[0_0_40px_rgba(16,185,129,0.45)] sm:h-24 sm:w-24">
          <img
            src="/logo.png"
            alt="FairUX logo"
            className="h-full w-full rounded-xl object-contain"
          />
        </div>
        <h2 className="mt-5 bg-gradient-to-r from-emerald-300 via-cyan-200 to-indigo-300 bg-clip-text text-4xl font-extrabold tracking-[0.22em] text-transparent sm:text-5xl">
          FAIRUX
        </h2>
        <p className="mt-2 text-xs font-medium tracking-widest text-slate-300 uppercase">
          Autonomous Dark-Pattern &amp; WCAG Audit Studio
        </p>
      </div>

      {/* Skip button */}
      <button
        type="button"
        onClick={handleSkip}
        className="absolute right-6 bottom-6 z-20 rounded-lg border border-slate-700/80 bg-slate-900/80 px-3.5 py-1.5 text-xs font-medium text-slate-200 backdrop-blur-md transition-colors hover:border-emerald-400/60 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
      >
        Skip →
      </button>
    </div>
  );
}
