import * as cheerio from "cheerio";
import type { AgentStep, AuditResponse, Issue } from "../types";
import { runAuditor } from "./auditor";
import { runInspector } from "./inspector";
import { runPatcher } from "./patcher";

export async function runClosedLoopAudit(
  html: string,
  sourceLabel: string,
  onStep?: (step: AgentStep) => void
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
  const audited = await runAuditor(html, beforeIssues);
  const auditedIssues = audited.issues;
  const addedCount = Math.max(0, auditedIssues.length - beforeIssues.length);
  pushStep({
    agent: "Policy Auditor",
    status: audited.engine === "gemini" ? "done" : "warn",
    durationMs: audited.durationMs,
    engine: audited.engine,
    summary:
      audited.engine === "gemini"
        ? `Refined ${auditedIssues.length} issue(s) with CCPA/WCAG citations${addedCount > 0 ? ` (+${addedCount} subtle dark pattern${addedCount === 1 ? "" : "s"})` : ""}.`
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
  let patchResult = await runPatcher(html, auditedIssues, false, undefined, false);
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
      true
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
    const retryPatch = await runPatcher(afterHtml, fixableAfter, true);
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
