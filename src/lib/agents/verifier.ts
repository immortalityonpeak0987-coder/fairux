import * as cheerio from "cheerio";
import type { AgentStep, AuditResponse, CodeLanguage, Issue } from "../types";
import { runAuditor } from "./auditor";
import { applyDeterministicCodeFixes, runCodeInspector } from "./codeInspector";
import { runInspector } from "./inspector";
import { callLlm } from "./llm";
import { runPatcher } from "./patcher";

export async function runClosedLoopAudit(
  html: string,
  sourceLabel: string,
  onStep?: (step: AgentStep) => void,
  geminiApiKey?: string
): Promise<AuditResponse> {
  const steps: AgentStep[] = [];
  const pushStep = (step: AgentStep) => {
    steps.push(step);
    onStep?.(step);
  };

  // Step 1: Deterministic DOM inspection
  const initialScan = runInspector(html);
  const beforeIssues = initialScan.issues;
  const beforeScore = initialScan.score;
  pushStep({
    agent: "Inspector Agent",
    status: beforeIssues.length > 0 ? "warn" : "done",
    durationMs: initialScan.durationMs,
    engine: "rules",
    summary: `Found ${beforeIssues.length} issue(s) (initial score: ${beforeScore}/100).`,
  });

  // Step 2: Policy & WCAG audit refinement
  const audited = await runAuditor(html, beforeIssues, geminiApiKey);
  const auditedIssues = audited.issues;
  const addedCount = Math.max(0, auditedIssues.length - beforeIssues.length);
  pushStep({
    agent: "Policy Auditor",
    status: audited.engine === "gemini" ? "done" : "warn",
    durationMs: audited.durationMs,
    engine: audited.engine,
    summary:
      audited.engine === "gemini"
        ? `Refined ${auditedIssues.length} issue(s) with CCPA/WCAG citations via Gemini${addedCount > 0 ? ` (+${addedCount} subtle dark pattern${addedCount === 1 ? "" : "s"})` : ""}.`
        : `Kept deterministic rule citations for ${auditedIssues.length} issue(s) (Gemini unavailable or fallback).`,
  });

  // LLM-only findings stay open until their element actually changes
  const extras = auditedIssues.filter((i) => i.id.startsWith("audit-extra-"));
  const unchanged = (i: Issue, out: string) => {
    try {
      const a = cheerio.load(out)(i.selector);
      return a.length > 0 && a.toString() === cheerio.load(html)(i.selector).toString();
    } catch {
      return true;
    }
  };
  const scan = (out: string) => {
    const s = runInspector(out);
    const open = extras.filter((i) => unchanged(i, out));
    const penalty = open.reduce((n, i) => n + (i.severity === "critical" ? 14 : 7), 0);
    return { ...s, issues: [...s.issues, ...open], score: Math.max(10, s.score - penalty) };
  };

  // Step 3: Automated HTML patching (with 1 rejection retry if Gemini patch fails safety check)
  let patchResult = await runPatcher(html, auditedIssues, false, undefined, false, geminiApiKey);
  let selfCorrected = false;

  if (patchResult.rejectedReason) {
    selfCorrected = true;
    pushStep({
      agent: "Patch Agent",
      status: "warn",
      durationMs: patchResult.durationMs,
      engine: "gemini",
      summary: `Rejected Gemini patch: ${patchResult.rejectedReason}.`,
    });

    const retryRejectPatch = await runPatcher(
      html,
      auditedIssues,
      false,
      patchResult.rejectedReason,
      true,
      geminiApiKey
    );
    pushStep({
      agent: "Patch Retry",
      status: retryRejectPatch.engine === "gemini" ? "fixed" : "warn",
      durationMs: retryRejectPatch.durationMs,
      engine: retryRejectPatch.engine,
      summary:
        retryRejectPatch.engine === "gemini"
          ? "Retry accepted after feeding rejection reason back to Gemini."
          : `Retry still rejected/failed (${retryRejectPatch.rejectedReason ?? "error"}); applied deterministic fallback rules.`,
    });
    patchResult = retryRejectPatch;
  } else {
    const patchChanged = patchResult.patchedHtml !== html;
    pushStep({
      agent: "Patch Agent",
      status: auditedIssues.length === 0 ? "done" : patchChanged ? "fixed" : "warn",
      durationMs: patchResult.durationMs,
      engine: patchResult.engine,
      summary:
        auditedIssues.length === 0
          ? "No patches required."
          : patchChanged
            ? patchResult.engine === "gemini"
              ? `Applied Gemini remediation pass targeting ${auditedIssues.length} issue(s).`
              : `Applied deterministic fallback rules targeting ${auditedIssues.length} issue(s).`
            : "No HTML modifications were produced.",
    });
  }

  let afterHtml = patchResult.patchedHtml;

  // Step 4: Verification scan
  const firstVerify = scan(afterHtml);
  let afterIssues = firstVerify.issues;
  let afterScore = firstVerify.score;
  const fixableAfter = afterIssues.filter((i) => i.reviewTag !== "needs developer fix");
  pushStep({
    agent: "Verifier Agent",
    status: fixableAfter.length === 0 ? (afterIssues.length === 0 ? "done" : "warn") : "warn",
    durationMs: firstVerify.durationMs,
    engine: "rules",
    summary:
      afterIssues.length === 0
        ? `Verified 0 remaining issues (score: ${afterScore}/100).`
        : fixableAfter.length === 0
          ? `${afterIssues.length} issue(s) flagged for developer fix (score: ${afterScore}/100).`
          : `${fixableAfter.length} auto-fixable issue(s) remain (score: ${afterScore}/100). Triggering self-correction.`,
  });

  // Step 5: Closed-loop self-correction (single retry only for auto-fixable remaining issues)
  if (fixableAfter.length > 0) {
    selfCorrected = true;
    const prevCount = afterIssues.length;
    const retryPatch = await runPatcher(afterHtml, fixableAfter, true, undefined, true, geminiApiKey);
    const retryVerify = scan(retryPatch.patchedHtml);

    afterHtml = retryPatch.patchedHtml;
    afterIssues = retryVerify.issues;
    afterScore = retryVerify.score;

    pushStep({
      agent: "Verifier Self-Correction",
      status: afterIssues.length === 0 ? "fixed" : "warn",
      durationMs: retryPatch.durationMs + retryVerify.durationMs,
      engine: retryPatch.engine,
      summary: `Retry pass reduced remaining issues from ${prevCount} to ${afterIssues.length} (final score: ${afterScore}/100).`,
    });
  }

  return {
    sourceLabel,
    beforeHtml: html,
    afterHtml,
    beforeIssues: auditedIssues,
    afterIssues,
    beforeScore: scan(html).score,
    afterScore,
    steps,
    selfCorrected,
  };
}

function stripCodeFences(output: string): string {
  const trimmed = output.trim();
  const fenced = trimmed.match(/^```(?:tsx|jsx|ts|js|css|vue|html)?\s*\r?\n([\s\S]*?)\r?\n```$/i);
  if (fenced) return fenced[1].trim();
  return trimmed
    .replace(/^```(?:tsx|jsx|ts|js|css|vue|html)?\s*/i, "")
    .replace(/\s*```$/, "")
    .trim();
}

async function patchFrontendCode(
  code: string,
  issues: Issue[],
  language: CodeLanguage,
  isRetry: boolean,
  geminiApiKey?: string
): Promise<{ patchedCode: string; durationMs: number; engine: "gemini" | "rules" }> {
  const startedAt = performance.now();
  if (issues.length === 0) {
    return {
      patchedCode: code,
      durationMs: Math.max(1, Math.round(performance.now() - startedAt)),
      engine: "rules",
    };
  }

  const llmResult = await callLlm({
    geminiApiKey,
    systemPrompt: `You are an automated ${language.toUpperCase()} remediation agent. Return ONLY the complete, valid patched component/stylesheet code. Do NOT include markdown code fences, backticks, or commentary.`,
    userPrompt: `${isRetry ? "CRITICAL RETRY: Some issues remained after the previous pass. Fix every listed issue completely.\n" : ""}Patch the ${language.toUpperCase()} code below to fix EVERY listed issue while preserving component logic, props, and legitimate content. Do NOT silently change prices.

Fixes:
- Remove defaultChecked / checked={true} from marketing/insurance/add-on checkboxes.
- Remove fake urgency countdown/scarcity banners.
- Replace confirmshaming text with neutral copy (e.g. "No thanks, continue").
- Upgrade hidden/tiny fee or auto-renewal text (text-[8px..10px] / opacity-40 / font-size <= 10px) to text-sm text-slate-900 opacity-100.
- Add alt="" or descriptive alt to <img> missing alt.
- Add aria-label or matching <label htmlFor> to unlabeled inputs/selects/textareas.
- Add role="button" and tabIndex={0} (or convert to <button>) on clickable <div>/<span>.
- Upgrade low-contrast Tailwind text classes (text-gray-300, text-slate-300, text-zinc-300) on light backgrounds to text-slate-700.
- Fix skipped heading levels (e.g. h1 -> h4 becomes h1 -> h2).

Issues:
${JSON.stringify(issues, null, 2)}

Code:
${code}`,
  });

  if (llmResult && llmResult.text && llmResult.status === "completed") {
    const cleaned = stripCodeFences(llmResult.text);
    if (cleaned.length >= Math.max(10, code.length * 0.4)) {
      return {
        patchedCode: isRetry ? applyDeterministicCodeFixes(cleaned, language) : cleaned,
        durationMs: Math.max(1, Math.round(performance.now() - startedAt)),
        engine: llmResult.engine,
      };
    }
  }

  return {
    patchedCode: applyDeterministicCodeFixes(code, language),
    durationMs: Math.max(1, Math.round(performance.now() - startedAt)),
    engine: "rules",
  };
}

export async function runClosedLoopCodeAudit(
  code: string,
  language: CodeLanguage,
  sourceLabel: string,
  onStep?: (step: AgentStep) => void,
  geminiApiKey?: string
): Promise<AuditResponse> {
  const steps: AgentStep[] = [];
  const pushStep = (step: AgentStep) => {
    steps.push(step);
    onStep?.(step);
  };

  // Step 1: Deterministic static code inspection
  const initialScan = runCodeInspector(code, language);
  const beforeIssues = initialScan.issues;
  const beforeScore = initialScan.score;
  pushStep({
    agent: "Inspector Agent",
    status: beforeIssues.length > 0 ? "warn" : "done",
    durationMs: initialScan.durationMs,
    engine: "rules",
    summary: `Scanned ${language.toUpperCase()} code: ${beforeIssues.length} issue(s) (score: ${beforeScore}/100).`,
  });

  // Step 2: Policy Auditor
  const audited = await runAuditor(code, beforeIssues, geminiApiKey);
  const auditedIssues = audited.issues;
  pushStep({
    agent: "Policy Auditor",
    status: audited.engine === "gemini" ? "done" : "warn",
    durationMs: audited.durationMs,
    engine: audited.engine,
    summary:
      audited.engine === "gemini"
        ? `Refined ${auditedIssues.length} issue(s) with CCPA/WCAG citations via Gemini.`
        : `Kept deterministic rule citations for ${auditedIssues.length} issue(s) (Gemini unavailable or fallback).`,
  });

  // Step 3: Patch Agent (Gemini with deterministic fallback)
  const firstPatch = await patchFrontendCode(code, auditedIssues, language, false, geminiApiKey);
  let afterCode = firstPatch.patchedCode;
  const changed = afterCode !== code;
  pushStep({
    agent: "Patch Agent",
    status: auditedIssues.length === 0 ? "done" : changed ? "fixed" : "warn",
    durationMs: firstPatch.durationMs,
    engine: firstPatch.engine,
    summary:
      auditedIssues.length === 0
        ? "No patches required."
        : changed
          ? firstPatch.engine === "gemini"
            ? `Applied Gemini ${language.toUpperCase()} patch targeting ${auditedIssues.length} issue(s).`
            : `Applied deterministic ${language.toUpperCase()} fixes targeting ${auditedIssues.length} issue(s).`
          : "No code modifications were produced.",
  });

  // Step 4: Verifier re-inspection
  const firstVerify = runCodeInspector(afterCode, language);
  let afterIssues = firstVerify.issues;
  let afterScore = firstVerify.score;
  pushStep({
    agent: "Verifier Agent",
    status: afterIssues.length === 0 ? "done" : "warn",
    durationMs: firstVerify.durationMs,
    engine: "rules",
    summary:
      afterIssues.length === 0
        ? `Verified 0 remaining issues (score: ${afterScore}/100).`
        : `${afterIssues.length} issue(s) remain after patch (score: ${afterScore}/100). Triggering self-correction.`,
  });

  // Step 5: Self-correction retry if issues remain
  let selfCorrected = false;
  if (afterIssues.length > 0) {
    selfCorrected = true;
    const prevCount = afterIssues.length;
    const retryPatch = await patchFrontendCode(afterCode, afterIssues, language, true, geminiApiKey);
    const retryVerify = runCodeInspector(retryPatch.patchedCode, language);
    afterCode = retryPatch.patchedCode;
    afterIssues = retryVerify.issues;
    afterScore = retryVerify.score;
    pushStep({
      agent: "Verifier Self-Correction",
      status: afterIssues.length === 0 ? "fixed" : "warn",
      durationMs: retryPatch.durationMs + retryVerify.durationMs,
      engine: retryPatch.engine,
      summary: `Retry pass reduced remaining issues from ${prevCount} to ${afterIssues.length} (final score: ${afterScore}/100).`,
    });
  }

  return {
    sourceLabel,
    mode: "code",
    language,
    beforeHtml: code,
    afterHtml: afterCode,
    beforeIssues: auditedIssues,
    afterIssues,
    beforeScore,
    afterScore,
    steps,
    selfCorrected,
  };
}
