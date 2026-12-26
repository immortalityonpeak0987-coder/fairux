import * as cheerio from "cheerio";
import type { AgentStep, AuditResponse, Issue } from "../types";
import { runAuditor } from "./auditor";
import { runInspector } from "./inspector";
import { runPatcher } from "./patcher";

export async function runClosedLoopAudit(
  html: string,
  sourceLabel: string
): Promise<AuditResponse> {
  const steps: AgentStep[] = [];

  // Step 1: Deterministic DOM inspection
  const initialScan = runInspector(html);
  const beforeIssues = initialScan.issues;
  const beforeScore = initialScan.score;
  steps.push({
    agent: "Inspector Agent",
    status: beforeIssues.length > 0 ? "warn" : "done",
    durationMs: initialScan.durationMs,
    summary: `Found ${beforeIssues.length} issue(s) (initial score: ${beforeScore}/100).`,
  });

  // Step 2: Policy & WCAG audit refinement
  const audited = await runAuditor(html, beforeIssues);
  const auditedIssues = audited.issues;
  const addedCount = Math.max(0, auditedIssues.length - beforeIssues.length);
  steps.push({
    agent: "Policy Auditor",
    status: "done",
    durationMs: audited.durationMs,
    summary: `Refined ${auditedIssues.length} issue(s) with CCPA/WCAG citations${addedCount > 0 ? ` (+${addedCount} subtle dark pattern${addedCount === 1 ? "" : "s"})` : ""}.`,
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

  // Step 3: Automated HTML patching
  const firstPatch = await runPatcher(html, auditedIssues, false);
  let afterHtml = firstPatch.patchedHtml;
  const patchChanged = afterHtml !== html;
  steps.push({
    agent: "Patch Agent",
    status: auditedIssues.length === 0 ? "done" : patchChanged ? "fixed" : "warn",
    durationMs: firstPatch.durationMs,
    summary:
      auditedIssues.length === 0
        ? "No patches required."
        : patchChanged
          ? `Applied remediation pass targeting ${auditedIssues.length} issue(s).`
          : "No HTML modifications were produced.",
  });

  // Step 4: Verification scan
  const firstVerify = scan(afterHtml);
  let afterIssues = firstVerify.issues;
  let afterScore = firstVerify.score;
  steps.push({
    agent: "Verifier Agent",
    status: afterIssues.length === 0 ? "done" : "warn",
    durationMs: firstVerify.durationMs,
    summary:
      afterIssues.length === 0
        ? `Verified 0 remaining issues (score: ${afterScore}/100).`
        : `${afterIssues.length} issue(s) remain after patch (score: ${afterScore}/100). Triggering self-correction.`,
  });

  // Step 5: Closed-loop self-correction (single retry)
  let selfCorrected = false;
  if (afterIssues.length > 0) {
    selfCorrected = true;
    const prevCount = afterIssues.length;
    const retryPatch = await runPatcher(afterHtml, afterIssues, true);
    const retryVerify = scan(retryPatch.patchedHtml);

    afterHtml = retryPatch.patchedHtml;
    afterIssues = retryVerify.issues;
    afterScore = retryVerify.score;

    steps.push({
      agent: "Verifier Self-Correction",
      status: afterIssues.length === 0 ? "fixed" : "warn",
      durationMs: retryPatch.durationMs + retryVerify.durationMs,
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
