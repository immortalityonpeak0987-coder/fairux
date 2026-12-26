import { GoogleGenAI } from "@google/genai";
import * as cheerio from "cheerio";
import type { Issue } from "../types";

const MODEL = process.env.GEMINI_MODEL ?? "gemini-4-hydrogen";

const URGENCY_RE = /\bonly\s+\d+\s+left\b|\b(?:ends?|expires?)\s+in\s+\d{1,2}:\d{2}\b|\bhurry\b/i;
const CONFIRMSHAMING_RE = /\bhate\b|\bno thanks,\s*i prefer\b|\bmiss out\b/i;
const FEE_TEXT_RE = /\b(fee|charge|charged|renewal|auto-renewal|surcharge|handling)\b/i;
const LIGHT_GRAY_COLOR_RE =
  /#(?:999|aaa|bbb|ccc|ddd|999999|aaaaaa|bbbbbb|cccccc|dddddd)\b/gi;
const NON_LABELABLE_INPUTS = new Set(["hidden", "submit", "button", "reset", "image"]);
const SKIP_TEXT_TAGS = new Set(["html", "body", "head", "script", "style", "title", "noscript", "meta", "link"]);

function stripCodeFences(output: string): string {
  const trimmed = output.trim();
  const fenced = trimmed.match(/^```(?:html|xml)?\s*\r?\n([\s\S]*?)\r?\n```$/i);
  if (fenced) return fenced[1].trim();
  return trimmed
    .replace(/^```(?:html|xml)?\s*/i, "")
    .replace(/\s*```$/, "")
    .trim();
}

function parseStyle(styleAttr = ""): Record<string, string> {
  const map: Record<string, string> = {};
  for (const decl of styleAttr.split(";")) {
    const colonIdx = decl.indexOf(":");
    if (colonIdx === -1) continue;
    const prop = decl.slice(0, colonIdx).trim().toLowerCase();
    const val = decl.slice(colonIdx + 1).trim();
    if (prop && val) map[prop] = val;
  }
  return map;
}

function serializeStyle(map: Record<string, string>): string {
  return Object.entries(map)
    .map(([k, v]) => `${k}: ${v}`)
    .join("; ");
}

function parseFontSizePx(raw?: string): number | null {
  if (!raw) return null;
  const match = raw.trim().match(/^(\d+(?:\.\d+)?)(px|pt|rem|em)?$/i);
  if (!match) return null;
  const value = Number.parseFloat(match[1]);
  const unit = (match[2] ?? "px").toLowerCase();
  if (unit === "pt") return value * (4 / 3);
  if (unit === "rem" || unit === "em") return value * 16;
  return value;
}

function parseOpacity(raw?: string): number | null {
  if (!raw) return null;
  const value = Number.parseFloat(raw.trim());
  return Number.isFinite(value) ? value : null;
}

function normalizeText(raw: string): string {
  return raw.replace(/\s+/g, " ").trim();
}

export function applyDeterministicFixes(html: string): string {
  const $ = cheerio.load(html);

  // 1. Remove `checked` attribute from pre-checked checkboxes
  $('input[type="checkbox"][checked]').removeAttr("checked");

  // 2. Remove leaf-most elements containing fake urgency countdown text
  const toRemove: ReturnType<typeof $>[] = [];
  $("*").each((_, el) => {
    if (!("tagName" in el) || !el.tagName) return;
    const tag = el.tagName.toLowerCase();
    if (SKIP_TEXT_TAGS.has(tag)) return;

    const $el = $(el);
    const text = normalizeText($el.text());
    if (!text || !URGENCY_RE.test(text)) return;

    const hasMatchingChild = $el
      .children()
      .toArray()
      .some((child) => URGENCY_RE.test(normalizeText($(child).text())));
    if (hasMatchingChild) return;

    toRemove.push($el);
  });
  for (const $el of toRemove) {
    $el.remove();
  }

  // 3. Replace confirmshaming button/link text with neutral opt-out copy
  $('a, button, [role="button"], input[type="submit"], input[type="button"]').each((_, el) => {
    const $el = $(el);
    const tag = "tagName" in el && el.tagName ? el.tagName.toLowerCase() : "";
    const text = normalizeText(tag === "input" ? $el.attr("value") || "" : $el.text());
    if (!text || !CONFIRMSHAMING_RE.test(text)) return;

    if (tag === "input") {
      $el.attr("value", "No thanks, continue");
    } else {
      $el.text("No thanks, continue");
    }
  });

  // 4. Reveal hidden/tiny fee, charge, or renewal text clearly
  $("[style]").each((_, el) => {
    if (!("tagName" in el) || !el.tagName) return;
    if (SKIP_TEXT_TAGS.has(el.tagName.toLowerCase())) return;

    const $el = $(el);
    const style = parseStyle($el.attr("style"));
    const fontSizePx = parseFontSizePx(style["font-size"]);
    const opacity = parseOpacity(style["opacity"]);
    const isTinyOrFaded =
      (fontSizePx !== null && fontSizePx <= 10) ||
      (opacity !== null && opacity < 0.6);

    if (!isTinyOrFaded) return;
    if (!FEE_TEXT_RE.test(normalizeText($el.text()))) return;

    style["font-size"] = "14px";
    style["color"] = "#0f172a";
    style["opacity"] = "1";
    style["font-weight"] = "600";
    $el.attr("style", serializeStyle(style));
  });

  // 5. Add descriptive alt attribute to images missing alt
  $("img:not([alt])").attr("alt", "Product visual");

  // 6. Add aria-label to unlabeled input/select/textarea elements
  $("input, select, textarea").each((_, el) => {
    const $el = $(el);
    const type = ($el.attr("type") ?? "text").toLowerCase();
    if (NON_LABELABLE_INPUTS.has(type)) return;

    const ariaLabel = $el.attr("aria-label")?.trim();
    const ariaLabelledBy = $el.attr("aria-labelledby")?.trim();
    const id = $el.attr("id")?.trim();
    const hasForLabel = Boolean(id && $(`label[for="${id.replace(/"/g, '\\"')}"]`).length > 0);
    const wrappedInLabel = $el.closest("label").length > 0;

    if (ariaLabel || ariaLabelledBy || hasForLabel || wrappedInLabel) return;

    const placeholder = $el.attr("placeholder")?.trim();
    $el.attr("aria-label", placeholder || "Input field");
  });

  // 7. Replace low-contrast light-gray inline colors (#aaa, #bbb, #ccc, #ddd, #999) with #1e293b
  $("[style]").each((_, el) => {
    const $el = $(el);
    const style = parseStyle($el.attr("style"));
    if (!style["color"]) return;
    const updated = style["color"].replace(LIGHT_GRAY_COLOR_RE, "#1e293b");
    if (updated !== style["color"]) {
      style["color"] = updated;
      $el.attr("style", serializeStyle(style));
    }
  });

  // 8. Add aria-label to icon-only / unlabeled buttons
  $("button").each((_, el) => {
    const $el = $(el);
    const ariaLabel = $el.attr("aria-label")?.trim();
    const ariaLabelledBy = $el.attr("aria-labelledby")?.trim();
    const text = normalizeText($el.text());
    if (ariaLabel || ariaLabelledBy || /[a-zA-Z0-9]/.test(text)) return;

    const label = text === "×" || text === "✕" || text === "x"
      ? "Close dialog"
      : text === "?"
        ? "Help"
        : "Action button";
    $el.attr("aria-label", label);
  });

  // 9. Fix skipped heading levels (e.g. h1 -> h4 becomes h1 -> h2)
  let prevLevel = 0;
  $("h1, h2, h3, h4, h5, h6").each((_, el) => {
    if (!("tagName" in el) || !el.tagName) return;
    const level = Number.parseInt(el.tagName.slice(1), 10);
    if (prevLevel > 0 && level > prevLevel + 1) {
      const targetLevel = prevLevel + 1;
      const attrs = Object.entries(el.attribs ?? {})
        .map(([k, v]) => ` ${k}="${v.replace(/"/g, "&quot;")}"`)
        .join("");
      $(el).replaceWith(`<h${targetLevel}${attrs}>${$(el).html() ?? ""}</h${targetLevel}>`);
      prevLevel = targetLevel;
      return;
    }
    prevLevel = level;
  });

  return $.html();
}

function getPatchRejectionReason(original: string, output: string, status?: string): string | null {
  if (status !== "completed") return `incomplete interaction status (${status ?? "unknown"})`;
  const trimmed = output.trim();
  if (!trimmed || !/<[a-z][\s\S]*>/i.test(trimmed)) return "non-HTML or empty response";
  if (/<body\b/i.test(original) && !/<\/body>/i.test(trimmed)) return "missing closing </body> tag";
  if (/<\/html>/i.test(original) && !/<\/html>\s*$/i.test(trimmed)) return "truncated HTML (missing </html>)";
  const a = cheerio.load(original);
  const b = cheerio.load(trimmed);
  const controls = "input,select,textarea,button,a";
  if (b(controls).length < a(controls).length) {
    return `removed interactive controls (${b(controls).length} < ${a(controls).length})`;
  }
  const len = ($: cheerio.CheerioAPI) => normalizeText($("body").text()).length;
  if (len(b) < len(a) * 0.6) {
    return `dropped too much body text (${len(b)}/${len(a)} chars)`;
  }
  return null;
}

export async function runPatcher(
  html: string,
  issues: Issue[],
  isRetry = false,
  rejectionReason?: string,
  fallbackOnReject = true
): Promise<{
  patchedHtml: string;
  durationMs: number;
  engine: "gemini" | "rules";
  rejectedReason?: string;
}> {
  const startedAt = performance.now();
  const apiKey = process.env.GEMINI_API_KEY;

  if (issues.length === 0) {
    return {
      patchedHtml: html,
      durationMs: Math.max(1, Math.round(performance.now() - startedAt)),
      engine: "rules",
    };
  }

  if (!apiKey) {
    return {
      patchedHtml: applyDeterministicFixes(html),
      durationMs: Math.max(1, Math.round(performance.now() - startedAt)),
      engine: "rules",
    };
  }

  try {
    const ai = new GoogleGenAI({ apiKey });
    const retryNote = rejectionReason
      ? `\nPREVIOUS PATCH REJECTED: ${rejectionReason}. Return a COMPLETE valid HTML document that keeps all controls and body text while fixing the issues below.\n`
      : isRetry
        ? "\nCRITICAL RETRY: The issues below persisted after the previous patch pass. Fix every single one strictly without introducing new issues or removing legitimate content.\n"
        : "";

    const interaction = await ai.interactions.create({
      model: MODEL,
      store: false,
      generation_config: { thinking_level: "low" },
      system_instruction:
        "You are an automated HTML remediation agent. Return ONLY the complete, valid patched HTML document. Do NOT include markdown code fences, backticks, or any commentary.",
      input: `${retryNote}Patch the HTML document below to fix EVERY listed issue while preserving layout, visual polish, and legitimate functionality. Do NOT silently change prices or totals.

Mandatory fixes:
- Remove the \`checked\` attribute from pre-checked non-essential checkboxes.
- Remove fake urgency countdowns, timers, and manipulative scarcity phrases (e.g. "Hurry", "Only 2 left", "ends in 01:49"). Preserve normal text like opening hours.
- Replace confirmshaming button/link text with neutral opt-out copy (e.g. "No thanks, continue").
- Make hidden/tiny fee, surcharge, or auto-renewal text clearly visible (font-size: 14px, color: #0f172a, opacity: 1, font-weight: 600).
- Add descriptive \`alt\` attributes to every \`<img>\` missing one.
- Add a matching \`<label for="...">\` or \`aria-label\` to every unlabeled input/select/textarea and icon-only button.
- Fix skipped heading hierarchy so levels increment by at most 1 (e.g. h1 -> h2).
- Replace low-contrast inline text colors (#999, #aaa, #bbb, #ccc, #ddd) on light backgrounds with high-contrast color (#1e293b).

Issues to fix:
${JSON.stringify(issues, null, 2)}

Original HTML:
${html}`,
    }, { timeout: 45_000, maxRetries: 1 });

    const cleaned = stripCodeFences(interaction.output_text ?? "");
    const reason = getPatchRejectionReason(html, cleaned, interaction.status);
    if (reason) {
      if (!fallbackOnReject) {
        return {
          patchedHtml: html,
          durationMs: Math.max(1, Math.round(performance.now() - startedAt)),
          engine: "gemini",
          rejectedReason: reason,
        };
      }
      console.error("Patcher rejected output, using deterministic fallback:", reason);
      return {
        patchedHtml: applyDeterministicFixes(html),
        durationMs: Math.max(1, Math.round(performance.now() - startedAt)),
        engine: "rules",
        rejectedReason: reason,
      };
    }

    const patchedHtml = isRetry ? applyDeterministicFixes(cleaned) : cleaned;
    return {
      patchedHtml,
      durationMs: Math.max(1, Math.round(performance.now() - startedAt)),
      engine: "gemini",
    };
  } catch (err) {
    console.error("Patcher Gemini error:", err);
    return {
      patchedHtml: applyDeterministicFixes(html),
      durationMs: Math.max(1, Math.round(performance.now() - startedAt)),
      engine: "rules",
    };
  }
}
