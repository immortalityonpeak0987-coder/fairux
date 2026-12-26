import { GoogleGenAI } from "@google/genai";
import * as cheerio from "cheerio";
import type { Issue } from "../types";

const MODEL = process.env.GEMINI_MODEL ?? "gemini-4-hydrogen";
const MAX_HTML_CHARS = 30_000;

function stripNoiseForAudit(html: string): string {
  const $ = cheerio.load(html);
  $("script, style, svg").remove();
  return $.html().replace(/\s{2,}/g, " ").trim().slice(0, MAX_HTML_CHARS);
}

const ISSUE_LIST_SCHEMA = {
  type: "array",
  items: {
    type: "object",
    properties: {
      id: { type: "string" },
      selector: { type: "string" },
      category: { type: "string", enum: ["dark-pattern", "accessibility"] },
      rule: { type: "string" },
      severity: { type: "string", enum: ["critical", "warning"] },
      message: { type: "string" },
      fixHint: { type: "string" },
    },
    required: ["id", "selector", "category", "rule", "severity", "message", "fixHint"],
  },
};

function isValidIssue(item: unknown): item is Issue {
  if (!item || typeof item !== "object") return false;
  const o = item as Record<string, unknown>;
  return (
    typeof o.id === "string" &&
    o.id.trim().length > 0 &&
    typeof o.selector === "string" &&
    o.selector.trim().length > 0 &&
    (o.category === "dark-pattern" || o.category === "accessibility") &&
    typeof o.rule === "string" &&
    o.rule.trim().length > 0 &&
    (o.severity === "critical" || o.severity === "warning") &&
    typeof o.message === "string" &&
    o.message.trim().length > 0 &&
    typeof o.fixHint === "string" &&
    o.fixHint.trim().length > 0
  );
}

export async function runAuditor(
  html: string,
  rawIssues: Issue[]
): Promise<{ issues: Issue[]; durationMs: number; engine: "gemini" | "rules" }> {
  const startedAt = performance.now();
  const apiKey = process.env.GEMINI_API_KEY;

  if (!apiKey) {
    return {
      issues: rawIssues,
      durationMs: Math.max(1, Math.round(performance.now() - startedAt)),
      engine: "rules",
    };
  }

  try {
    const ai = new GoogleGenAI({ apiKey });
    const truncatedHtml = stripNoiseForAudit(html);

    const interaction = await ai.interactions.create({
      model: MODEL,
      store: false,
      generation_config: { thinking_level: "low" },
      system_instruction:
        "You are a UX compliance and accessibility policy auditor specializing in India's CCPA Guidelines for Prevention and Regulation of Dark Patterns (2023) and WCAG 2.1 AA. Return only a valid JSON array matching the requested schema.",
      input: `Refine the detected issues below using the HTML snippet.
For every item in rawIssues:
- Preserve its id, selector, category, and severity unless clearly wrong.
- Refine "rule" to cite the exact Indian CCPA Dark Pattern guideline (e.g. "CCPA 2023 — Basket Sneaking", "False Urgency", "Confirmshaming", "Drip Pricing", "Interface Interference") or exact WCAG 2.1 AA criterion (e.g. "WCAG 2.1 AA 1.1.1 Non-text Content", "1.3.1 Info and Relationships", "1.4.3 Contrast (Minimum)", "4.1.2 Name, Role, Value").
- Make "message" concise and specific, and "fixHint" concrete and actionable.
Optionally append AT MOST 2 additional subtle dark patterns present in the HTML that regex missed (use ids "audit-extra-1", "audit-extra-2").

rawIssues:
${JSON.stringify(rawIssues, null, 2)}

HTML (truncated to ${MAX_HTML_CHARS} chars):
${truncatedHtml}`,
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: ISSUE_LIST_SCHEMA,
      },
    }, { timeout: 30_000, maxRetries: 0 });

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      throw new Error("Empty auditor response");
    }

    const parsed: unknown = JSON.parse(rawText);
    if (!Array.isArray(parsed)) {
      throw new Error("Auditor response is not an array");
    }

    const valid = parsed.filter(isValidIssue).slice(0, rawIssues.length + 2);
    if (valid.length === 0 && rawIssues.length > 0) {
      throw new Error("Auditor returned no valid issues");
    }

    const byId = new Map(valid.map((v) => [v.id, v]));
    const refined = rawIssues.map((r) => {
      const l = byId.get(r.id);
      return l ? { ...r, citation: l.rule, message: l.message, fixHint: l.fixHint } : r;
    });
    const extras = valid
      .filter((v) => v.id.startsWith("audit-extra-"))
      .slice(0, 2)
      .map((v) => ({ ...v, reviewTag: "needs human review" as const }));

    return {
      issues: [...refined, ...extras],
      durationMs: Math.max(1, Math.round(performance.now() - startedAt)),
      engine: "gemini",
    };
  } catch (err) {
    console.error("Auditor Gemini error:", err);
    return {
      issues: rawIssues,
      durationMs: Math.max(1, Math.round(performance.now() - startedAt)),
      engine: "rules",
    };
  }
}
