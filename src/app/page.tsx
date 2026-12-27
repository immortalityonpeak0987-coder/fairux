"use client";

import {
  AlertCircle,
  ArrowRight,
  ChevronDown,
  Code2,
  Columns2,
  Cpu,
  FileCode,
  Globe,
  KeyRound,
  ListChecks,
  Loader2,
  Play,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Timer,
  TrendingUp,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { AgentTrace } from "../components/AgentTrace";
import { CodeDiffView } from "../components/CodeDiffView";
import { Hero3D } from "../components/Hero3D";
import { Intro3D } from "../components/Intro3D";
import { IssueCards } from "../components/IssueCards";
import { PreviewCompare } from "../components/PreviewCompare";
import { TiltCard } from "../components/TiltCard";
import { SAMPLE_REACT_CHECKOUT_CODE } from "../lib/agents/codeInspector";
import { SAMPLES } from "../lib/samples";
import type { AgentStep, AuditResponse, CodeLanguage, SamplePage } from "../lib/types";

type InputMode = "sample" | "url" | "html" | "code";
type WorkspaceTab = "preview" | "issues" | "diff";

const CODE_LANG_OPTIONS: ReadonlyArray<{ id: CodeLanguage; label: string }> = [
  { id: "tsx", label: "React TSX" },
  { id: "jsx", label: "JSX" },
  { id: "css", label: "Tailwind/CSS" },
  { id: "vue", label: "Vue" },
];

function TrustScoreRing({ before, after }: { before: number; after: number }) {
  const [display, setDisplay] = useState(before);
  const radius = 26;
  const circumference = 2 * Math.PI * radius;

  useEffect(() => {
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduced || before === after) {
      setDisplay(after);
      return;
    }
    const start = performance.now();
    const duration = 850;
    let raf = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplay(Math.round(before + (after - before) * eased));
      if (t < 1) raf = window.requestAnimationFrame(tick);
    };
    raf = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(raf);
  }, [before, after]);

  const offset = circumference * (1 - Math.max(0, Math.min(100, display)) / 100);
  const strokeClass =
    display >= 85
      ? "text-emerald-400"
      : display >= 55
        ? "text-amber-400"
        : "text-rose-400";
  const glowFilter =
    display >= 85
      ? "drop-shadow(0 0 8px rgba(52, 211, 153, 0.58))"
      : display >= 55
        ? "drop-shadow(0 0 7px rgba(251, 191, 36, 0.45))"
        : "drop-shadow(0 0 7px rgba(244, 63, 94, 0.45))";

  return (
    <div className="relative flex h-16 w-16 shrink-0 items-center justify-center">
      <svg
        viewBox="0 0 64 64"
        style={{ filter: glowFilter }}
        className="h-16 w-16 -rotate-90"
        aria-hidden="true"
      >
        <circle cx="32" cy="32" r={radius} strokeWidth="6" fill="none" className="stroke-slate-800/90" />
        <circle
          cx="32"
          cy="32"
          r={radius}
          strokeWidth="6"
          fill="none"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          className={`${strokeClass} stroke-current transition-[stroke-dashoffset] duration-150 motion-reduce:transition-none`}
        />
      </svg>
      <span className="absolute font-mono text-sm font-bold text-slate-50">{display}</span>
    </div>
  );
}

export default function HomePage() {
  const [mode, setMode] = useState<InputMode>("sample");
  const [selectedSampleId, setSelectedSampleId] = useState<SamplePage["id"] | null>(null);
  const [urlInput, setUrlInput] = useState("");
  const [htmlInput, setHtmlInput] = useState("");
  const [codeInput, setCodeInput] = useState("");
  const [codeLang, setCodeLang] = useState<CodeLanguage>("tsx");
  const [loading, setLoading] = useState(false);
  const [liveSteps, setLiveSteps] = useState<AgentStep[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<AuditResponse | null>(null);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>("preview");
  const [focusSelector, setFocusSelector] = useState<string | null>(null);
  const [focusNonce, setFocusNonce] = useState(0);
  const [introReplayKey, setIntroReplayKey] = useState(0);
  const [engineOpen, setEngineOpen] = useState(false);
  const [byokKey, setByokKey] = useState("");

  useEffect(() => {
    try {
      const savedKey = sessionStorage.getItem("fairux_gemini_byok_key") ?? "";
      if (savedKey) setByokKey(savedKey);
    } catch {
      // sessionStorage unavailable
    }
  }, []);

  const updateByokKey = (next: string) => {
    setByokKey(next);
    try {
      if (next) sessionStorage.setItem("fairux_gemini_byok_key", next);
      else sessionStorage.removeItem("fairux_gemini_byok_key");
    } catch {
      // ignore
    }
  };

  const runAudit = async (payload: {
    mode: InputMode;
    sampleId?: string;
    url?: string;
    html?: string;
    code?: string;
    language?: CodeLanguage;
  }) => {
    setError(null);
    setLiveSteps([]);
    setFocusSelector(null);
    setLoading(true);
    try {
      const requestBody = byokKey.trim()
        ? { ...payload, geminiApiKey: byokKey.trim() }
        : payload;

      const res = await fetch("/api/audit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(requestBody),
      });

      const contentType = res.headers.get("content-type") ?? "";
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setError(data.error ?? `Audit request failed (HTTP ${res.status}).`);
        return;
      }

      if (contentType.includes("application/x-ndjson") && res.body) {
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        let finalResult: AuditResponse | null = null;
        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n");
          buffer = lines.pop() ?? "";
          for (const line of lines) {
            const trimmed = line.trim();
            if (!trimmed) continue;
            const event = JSON.parse(trimmed) as
              | { type: "step"; step: AgentStep }
              | { type: "result"; data: AuditResponse }
              | { type: "error"; error: string };
            if (event.type === "step") {
              setLiveSteps((prev) => [...prev, event.step]);
            } else if (event.type === "result") {
              finalResult = event.data;
            } else if (event.type === "error") {
              setError(event.error);
              return;
            }
          }
        }
        if (finalResult) {
          setResult(finalResult);
          setActiveTab(finalResult.mode === "code" ? "diff" : "preview");
        } else {
          setError("Audit stream ended without a final result.");
        }
        return;
      }

      const data = (await res.json()) as AuditResponse;
      setResult(data);
      setActiveTab(data.mode === "code" ? "diff" : "preview");
    } catch {
      setError("Network error while contacting the audit API. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleSelectIssue = (selector: string) => {
    setFocusSelector(selector);
    setFocusNonce((n) => n + 1);
    setActiveTab("preview");
  };

  const handleSampleClick = (sampleId: SamplePage["id"]) => {
    setSelectedSampleId(sampleId);
    void runAudit({ mode: "sample", sampleId });
  };

  const handleRunManual = () => {
    if (mode === "url") {
      if (!urlInput.trim()) {
        setError("Enter a valid http:// or https:// URL to audit.");
        return;
      }
      void runAudit({ mode: "url", url: urlInput.trim() });
    } else if (mode === "html") {
      if (!htmlInput.trim()) {
        setError("Paste HTML markup before running the audit.");
        return;
      }
      void runAudit({ mode: "html", html: htmlInput });
    } else if (mode === "code") {
      if (!codeInput.trim()) {
        setError("Paste JSX/TSX/CSS/Vue code before running the audit.");
        return;
      }
      void runAudit({ mode: "code", code: codeInput, language: codeLang });
    }
  };

  const totalLatencyMs = useMemo(
    () => (result ? result.steps.reduce((acc, s) => acc + s.durationMs, 0) : 0),
    [result]
  );

  const scoreDelta = result ? result.afterScore - result.beforeScore : 0;
  const fixedCount = result
    ? Math.max(0, result.beforeIssues.length - result.afterIssues.length)
    : 0;

  return (
    <>
      <Intro3D replayKey={introReplayKey} />
      <div className="mx-auto flex min-h-screen w-full max-w-7xl flex-col px-4 py-6 sm:px-6 lg:px-8">
      {/* Studio Header */}
      <header className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-slate-800/80 pb-5">
        <div className="flex items-center gap-3">
          <img
            src="/logo.png"
            alt="FairUX logo"
            className="h-8 w-8 rounded-lg object-contain ring-1 ring-emerald-400/30 shadow-md shadow-emerald-500/20"
          />
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-bold tracking-tight text-slate-50">FairUX</h1>
              <span className="rounded-md border border-slate-700 bg-slate-900 px-1.5 py-0.5 font-mono text-xs font-medium text-slate-300">
                STUDIO
              </span>
            </div>
            <p className="text-xs text-slate-400">
              Autonomous Dark-Pattern &amp; WCAG 2.1 AA Compliance Agent
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setIntroReplayKey((k) => k + 1)}
            title="Replay brush-paint intro"
            className="inline-flex items-center gap-1.5 rounded-full border border-slate-700/90 bg-slate-900/75 px-3 py-1 text-xs font-medium text-slate-200 transition-colors hover:border-emerald-400/50 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
          >
            <RotateCcw className="h-3.5 w-3.5 text-emerald-300" />
            Replay Intro
          </button>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-500/30 bg-indigo-500/10 px-3 py-1 text-xs font-medium text-indigo-200">
            <Sparkles className="h-3.5 w-3.5 text-indigo-300" />
            Closed-Loop Autonomous Agent
          </span>
        </div>
      </header>

      {/* 3D Animated Landing Hero */}
      <Hero3D
        onJumpToStudio={() => {
          document.getElementById("audit-studio")?.scrollIntoView({ behavior: "smooth" });
        }}
        onRunDemo={() => {
          setMode("sample");
          setSelectedSampleId("ecommerce");
          document.getElementById("audit-studio")?.scrollIntoView({ behavior: "smooth" });
          void runAudit({ mode: "sample", sampleId: "ecommerce" });
        }}
      />

      {/* Input Control Bar */}
      <section
        id="audit-studio"
        className="scroll-mt-6 rounded-2xl border border-slate-800/90 bg-slate-900/65 p-4 shadow-xl shadow-slate-950/50 backdrop-blur-sm sm:p-5"
      >
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div
            role="tablist"
            aria-label="Audit input mode"
            className="inline-flex flex-wrap rounded-xl border border-slate-800 bg-slate-950 p-1"
          >
            {[
              { id: "sample" as const, label: "Sample Demos", icon: Sparkles },
              { id: "url" as const, label: "Live URL", icon: Globe },
              { id: "html" as const, label: "Paste HTML", icon: FileCode },
              { id: "code" as const, label: "Frontend Code (JSX/TSX/CSS)", icon: Code2 },
            ].map(({ id, label, icon: Icon }) => {
              const active = mode === id;
              return (
                <button
                  key={id}
                  id={`mode-tab-${id}`}
                  role="tab"
                  aria-selected={active}
                  type="button"
                  onClick={() => {
                    setMode(id);
                    setError(null);
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 ${
                    active
                      ? "bg-slate-800 text-slate-50 shadow-sm ring-1 ring-slate-700"
                      : "text-slate-300 hover:text-slate-100"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              aria-expanded={engineOpen}
              onClick={() => setEngineOpen((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 ${
                byokKey.trim()
                  ? "border-indigo-500/45 bg-indigo-500/15 text-indigo-200"
                  : "border-slate-700 bg-slate-950/90 text-slate-200 hover:border-indigo-500/50"
              }`}
            >
              <Cpu className="h-3.5 w-3.5 text-emerald-300" />
              <span>
                Engine: Gemini 3.5 Flash-Lite{byokKey.trim() ? " (BYOK)" : ""}
              </span>
              <ChevronDown
                className={`h-3.5 w-3.5 transition-transform ${engineOpen ? "rotate-180" : ""}`}
              />
            </button>

            {result && !loading && (
              <span className="text-xs text-slate-400">
                Last audit:{" "}
                <strong className="font-medium text-slate-200">{result.sourceLabel}</strong>
              </span>
            )}
          </div>
        </div>

        {engineOpen && (
          <div className="mb-4 rounded-xl border border-slate-800 bg-slate-950/90 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-medium text-slate-200">
                Optional Gemini API Key (leave blank to use built-in Gemini)
              </p>
              {byokKey.trim() && (
                <button
                  type="button"
                  onClick={() => updateByokKey("")}
                  className="text-xs font-medium text-indigo-300 hover:text-indigo-200"
                >
                  Reset to Built-in
                </button>
              )}
            </div>
            <div className="relative mt-2.5">
              <KeyRound className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="password"
                autoComplete="off"
                value={byokKey}
                onChange={(e) => updateByokKey(e.target.value)}
                placeholder="AIza... (optional BYOK Gemini key)"
                aria-label="Optional Gemini API key"
                maxLength={256}
                className="w-full rounded-lg border border-slate-800 bg-slate-900 py-2 pr-3 pl-8 text-xs text-slate-100 placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
              />
            </div>
            <p className="mt-2 text-xs text-slate-400">
              Key stays in your browser session only — never stored on server.
            </p>
          </div>
        )}

        {mode === "sample" && (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            {SAMPLES.map((sample) => {
              const isSelected = selectedSampleId === sample.id;
              return (
                <TiltCard key={sample.id} className="rounded-xl">
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => handleSampleClick(sample.id)}
                    className={`group flex h-full w-full min-w-0 flex-col items-start rounded-xl border p-3.5 text-left backdrop-blur-md transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 disabled:cursor-not-allowed disabled:opacity-60 ${
                      isSelected
                        ? "border-indigo-500/50 bg-indigo-500/10 ring-1 ring-indigo-500/20"
                        : "border-slate-800/90 bg-slate-950/75 hover:border-slate-700 hover:bg-slate-900/90"
                    }`}
                  >
                    <div className="flex w-full items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-slate-100 group-hover:text-white">
                        {sample.label}
                      </span>
                      {loading && isSelected ? (
                        <Loader2 className="h-4 w-4 shrink-0 animate-spin motion-reduce:animate-none text-indigo-400" />
                      ) : (
                        <Play className="h-3.5 w-3.5 shrink-0 text-slate-400 transition-colors group-hover:text-emerald-400" />
                      )}
                    </div>
                    <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-slate-300">
                      {sample.description}
                    </p>
                  </button>
                </TiltCard>
              );
            })}
          </div>
        )}

        {mode === "url" && (
          <div className="flex flex-col gap-3 sm:flex-row">
            <div className="relative flex-1">
              <Globe className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="url"
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") handleRunManual();
                }}
                placeholder="https://example.com/checkout"
                aria-label="Target webpage URL"
                className="w-full rounded-xl border border-slate-800 bg-slate-950 py-2.5 pr-4 pl-10 text-sm text-slate-100 placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
              />
            </div>
            <div className="shimmer-border inline-flex shrink-0 rounded-xl p-[1px] shadow-[0_0_20px_rgba(16,185,129,0.22)]">
              <button
                type="button"
                disabled={loading}
                onClick={handleRunManual}
                className={`${loading ? "scan-beam" : ""} inline-flex w-full items-center justify-center gap-2 rounded-[11px] bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-emerald-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 disabled:cursor-not-allowed disabled:opacity-90`}
              >
                {loading ? (
                  <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" />
                ) : (
                  <Play className="h-4 w-4" />
                )}
                {loading ? "Scanning…" : "Run Autonomous Audit"}
              </button>
            </div>
          </div>
        )}

        {mode === "html" && (
          <div className="space-y-3">
            <textarea
              value={htmlInput}
              onChange={(e) => setHtmlInput(e.target.value)}
              placeholder="<!DOCTYPE html><html><body>...</body></html>"
              aria-label="HTML markup to audit"
              rows={6}
              className="w-full rounded-xl border border-slate-800 bg-slate-950 p-3.5 font-mono text-xs text-slate-200 placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
            />
            <div className="flex justify-end">
              <div className="shimmer-border inline-flex rounded-xl p-[1px] shadow-[0_0_20px_rgba(16,185,129,0.22)]">
                <button
                  type="button"
                  disabled={loading}
                  onClick={handleRunManual}
                  className={`${loading ? "scan-beam" : ""} inline-flex items-center gap-2 rounded-[11px] bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-emerald-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 disabled:cursor-not-allowed disabled:opacity-90`}
                >
                  {loading ? (
                    <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" />
                  ) : (
                    <Play className="h-4 w-4" />
                  )}
                  {loading ? "Scanning…" : "Run Autonomous Audit"}
                </button>
              </div>
            </div>
          </div>
        )}

        {mode === "code" && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex flex-wrap items-center gap-1.5" role="radiogroup" aria-label="Frontend code language">
                {CODE_LANG_OPTIONS.map((lang) => {
                  const selected = codeLang === lang.id;
                  return (
                    <button
                      key={lang.id}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => setCodeLang(lang.id)}
                      className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 ${
                        selected
                          ? "border-indigo-500/50 bg-indigo-500/20 text-indigo-100"
                          : "border-slate-800 bg-slate-950 text-slate-300 hover:border-slate-700 hover:text-slate-100"
                      }`}
                    >
                      {lang.label}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => {
                  setCodeLang("tsx");
                  setCodeInput(SAMPLE_REACT_CHECKOUT_CODE);
                  setError(null);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-3 py-1.5 text-xs font-medium text-emerald-200 transition-colors hover:bg-emerald-500/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Load Sample React Checkout.tsx
              </button>
            </div>

            <textarea
              value={codeInput}
              onChange={(e) => setCodeInput(e.target.value)}
              placeholder={`Paste your ${codeLang.toUpperCase()} component or stylesheet code here…`}
              aria-label="Frontend component code to audit"
              rows={9}
              className="w-full rounded-xl border border-slate-800 bg-slate-950 p-3.5 font-mono text-xs text-slate-200 placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
            />

            <div className="flex justify-end">
              <div className="shimmer-border inline-flex rounded-xl p-[1px] shadow-[0_0_20px_rgba(16,185,129,0.22)]">
                <button
                  type="button"
                  disabled={loading}
                  onClick={handleRunManual}
                  className={`${loading ? "scan-beam" : ""} inline-flex items-center gap-2 rounded-[11px] bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-emerald-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 disabled:cursor-not-allowed disabled:opacity-90`}
                >
                  {loading ? (
                    <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" />
                  ) : (
                    <Play className="h-4 w-4" />
                  )}
                  {loading ? "Scanning…" : "Run Autonomous Audit"}
                </button>
              </div>
            </div>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="mt-4 flex items-start justify-between gap-3 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-200"
          >
            <div className="flex items-start gap-2">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
              <span>{error}</span>
            </div>
            <button
              type="button"
              onClick={() => setError(null)}
              className="shrink-0 font-medium text-rose-300 hover:text-rose-100"
            >
              Dismiss
            </button>
          </div>
        )}
      </section>

      {/* Main Content */}
      <main className="mt-6 flex-1 space-y-6">
        {loading && (
          <AgentTrace
            steps={liveSteps}
            loading={true}
            selfCorrected={liveSteps.some((s) => s.agent === "Patch Retry" || s.agent === "Verifier Self-Correction")}
          />
        )}

        {!loading && !result && (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-800 bg-slate-900/30 px-6 py-16 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-slate-800 bg-slate-900">
              <ShieldCheck className="h-6 w-6 text-emerald-400" />
            </div>
            <h2 className="mt-4 text-base font-semibold text-slate-100">
              Select a sample demo to launch the closed-loop audit
            </h2>
            <p className="mt-1.5 max-w-lg text-sm text-slate-400">
              FairUX deterministically inspects DOM violations, refines CCPA &amp; WCAG 2.1 AA
              citations, patches the HTML, and verifies the remediation automatically.
            </p>
          </div>
        )}

        {result && !loading && (
          <>
            {/* KPI Strip */}
            <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <TiltCard className="rounded-2xl">
                <div className="flex h-full items-center gap-3.5 rounded-2xl border border-slate-800/90 bg-slate-900/65 p-4 backdrop-blur-md">
                  <TrustScoreRing before={result.beforeScore} after={result.afterScore} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between text-xs text-slate-300">
                      <span>Trust Score</span>
                      <TrendingUp className="h-4 w-4 text-emerald-400" />
                    </div>
                    <div className="mt-1 flex flex-wrap items-baseline gap-1.5">
                      <span className="text-lg font-bold text-slate-300">
                        {result.beforeScore}
                      </span>
                      <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
                      <span className="text-lg font-bold text-slate-50">
                        {result.afterScore}
                      </span>
                      <span
                        className={`ml-auto rounded-full border px-2 py-0.5 text-xs font-semibold ${
                          scoreDelta > 0
                            ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                            : "border-slate-700 bg-slate-800 text-slate-200"
                        }`}
                      >
                        {scoreDelta >= 0 ? `+${scoreDelta}` : scoreDelta}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-300">
                      {result.beforeIssues.length} issues → {result.afterIssues.length}
                    </p>
                  </div>
                </div>
              </TiltCard>

              <TiltCard className="rounded-2xl">
                <div className="flex h-full flex-col justify-between rounded-2xl border border-slate-800/90 bg-slate-900/65 p-4 backdrop-blur-md">
                  <div className="flex items-center justify-between text-xs text-slate-300">
                    <span>Violations Fixed</span>
                    <ShieldCheck className="h-4 w-4 text-indigo-400" />
                  </div>
                  <div className="mt-2 flex items-baseline gap-2">
                    <span className="text-2xl font-bold text-rose-300">
                      {result.beforeIssues.length}
                    </span>
                    <ArrowRight className="h-4 w-4 text-slate-400" />
                    <span className="text-2xl font-bold text-emerald-300">
                      {result.afterIssues.length}
                    </span>
                    <span className="ml-auto rounded-full border border-indigo-500/30 bg-indigo-500/10 px-2 py-0.5 text-xs font-medium text-indigo-200">
                      {fixedCount} fixed
                    </span>
                  </div>
                </div>
              </TiltCard>

              <TiltCard className="rounded-2xl">
                <div className="flex h-full flex-col justify-between rounded-2xl border border-slate-800/90 bg-slate-900/65 p-4 backdrop-blur-md">
                  <div className="flex items-center justify-between text-xs text-slate-300">
                    <span>Self-Correction Status</span>
                    <RefreshCw
                      className={`h-4 w-4 ${
                        result.selfCorrected ? "text-amber-400" : "text-emerald-400"
                      }`}
                    />
                  </div>
                  <div className="mt-2 flex items-center gap-2">
                    <span
                      className={`text-lg font-bold ${
                        result.selfCorrected ? "text-amber-300" : "text-emerald-300"
                      }`}
                    >
                      {result.selfCorrected ? "Retry Executed" : "Clean First Pass"}
                    </span>
                  </div>
                </div>
              </TiltCard>

              <TiltCard className="rounded-2xl">
                <div className="flex h-full flex-col justify-between rounded-2xl border border-slate-800/90 bg-slate-900/65 p-4 backdrop-blur-md">
                  <div className="flex items-center justify-between text-xs text-slate-300">
                    <span>Total Agent Latency</span>
                    <Timer className="h-4 w-4 text-sky-400" />
                  </div>
                  <div className="mt-2 flex flex-wrap items-baseline gap-1.5">
                    <span className="font-mono text-2xl font-bold text-slate-50">
                      {totalLatencyMs >= 1000
                        ? `${(totalLatencyMs / 1000).toFixed(2)}s`
                        : `${totalLatencyMs}ms`}
                    </span>
                    <span className="text-xs text-slate-300">
                      across {result.steps.length} steps
                    </span>
                  </div>
                </div>
              </TiltCard>
            </section>

            {/* Agent Stepper */}
            <AgentTrace
              steps={result.steps}
              loading={false}
              selfCorrected={result.selfCorrected}
            />

            {/* Workspace Tabs */}
            <section className="space-y-4">
              <div
                role="tablist"
                aria-label="Audit results views"
                className="flex flex-wrap items-center gap-2 border-b border-slate-800 pb-3"
              >
                {(result.mode === "code"
                  ? [
                      {
                        id: "diff" as const,
                        label: "Verified Code Diff",
                        icon: Code2,
                      },
                      {
                        id: "issues" as const,
                        label: `Issues Breakdown (${result.beforeIssues.length})`,
                        icon: ListChecks,
                      },
                    ]
                  : [
                      {
                        id: "preview" as const,
                        label: "Visual Preview (Before vs After)",
                        icon: Columns2,
                      },
                      {
                        id: "issues" as const,
                        label: `Issues Breakdown (${result.beforeIssues.length})`,
                        icon: ListChecks,
                      },
                      {
                        id: "diff" as const,
                        label: "Verified Code Diff",
                        icon: Code2,
                      },
                    ]
                ).map(({ id, label, icon: Icon }) => {
                  const active = activeTab === id;
                  return (
                    <button
                      key={id}
                      id={`workspace-tab-${id}`}
                      role="tab"
                      aria-selected={active}
                      aria-controls={`workspace-panel-${id}`}
                      type="button"
                      onClick={() => setActiveTab(id)}
                      className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 ${
                        active
                          ? "bg-indigo-500/20 text-indigo-100 ring-1 ring-indigo-500/40"
                          : "text-slate-300 hover:bg-slate-900 hover:text-slate-100"
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      {label}
                    </button>
                  );
                })}
                {result.mode === "code" && (
                  <span className="ml-auto text-xs text-slate-400">
                    Visual iframe preview applies to HTML/URL audits.
                  </span>
                )}
              </div>

              <div
                id={`workspace-panel-${activeTab}`}
                role="tabpanel"
                aria-labelledby={`workspace-tab-${activeTab}`}
              >
                {result.mode !== "code" && activeTab === "preview" && (
                  <PreviewCompare
                    beforeHtml={result.beforeHtml}
                    afterHtml={result.afterHtml}
                    beforeIssues={result.beforeIssues}
                    afterIssues={result.afterIssues}
                    focusSelector={focusSelector}
                    focusNonce={focusNonce}
                  />
                )}

                {activeTab === "issues" && (
                  <IssueCards
                    beforeIssues={result.beforeIssues}
                    afterIssues={result.afterIssues}
                    onSelectIssue={result.mode === "code" ? undefined : handleSelectIssue}
                  />
                )}

                {activeTab === "diff" && (
                  <CodeDiffView
                    beforeHtml={result.beforeHtml}
                    afterHtml={result.afterHtml}
                    filename={result.mode === "code" ? `fixed.${result.language ?? "tsx"}` : "fixed.html"}
                    title={
                      result.mode === "code"
                        ? `Unified ${(result.language ?? "tsx").toUpperCase()} Diff`
                        : "Unified HTML Diff"
                    }
                  />
                )}
              </div>
            </section>
          </>
        )}
      </main>
    </div>
    </>
  );
}
