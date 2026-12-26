import * as cheerio from "cheerio";
import type { Issue } from "../types";

export interface InspectorResult {
  issues: Issue[];
  score: number;
  durationMs: number;
}

type DomNode = Parameters<cheerio.CheerioAPI>[0];

const URGENCY_RE = /\bonly\s+\d+\s+left\b|\b(?:ends?|expires?)\s+in\s+\d{1,2}:\d{2}\b|\bhurry\b/i;
const CONFIRMSHAMING_RE = /\bhate\b|\bno thanks,\s*i prefer\b|\bmiss out\b/i;
const FEE_TEXT_RE = /\b(fee|charge|charged|renewal|auto-renewal|surcharge|handling)\b/i;
const LIGHT_GRAY_HEX_RE = /^#(?:aaa|bbb|ccc|ddd|aaaaaa|bbbbbb|cccccc|dddddd)$/i;
const NON_LABELABLE_INPUTS = new Set(["hidden", "submit", "button", "reset", "image"]);
const SKIP_TEXT_TAGS = new Set(["script", "style", "head", "title", "noscript", "meta", "link"]);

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

function isDarkColor(raw?: string): boolean {
  if (!raw) return false;
  const value = raw.trim().toLowerCase();
  const hex = value.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (hex) {
    const h = hex[1];
    const r = Number.parseInt(h.length === 3 ? h[0] + h[0] : h.slice(0, 2), 16);
    const g = Number.parseInt(h.length === 3 ? h[1] + h[1] : h.slice(2, 4), 16);
    const b = Number.parseInt(h.length === 3 ? h[2] + h[2] : h.slice(4, 6), 16);
    return (0.299 * r + 0.587 * g + 0.114 * b) < 128;
  }
  const rgb = value.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
  if (rgb) {
    return (
      0.299 * Number(rgb[1]) +
      0.587 * Number(rgb[2]) +
      0.114 * Number(rgb[3])
    ) < 128;
  }
  return ["black", "navy", "darkblue", "midnightblue", "darkslategray", "dimgray"].includes(value);
}

function hasLightBackground($: cheerio.CheerioAPI, node: DomNode): boolean {
  let current = $(node);
  while (current.length > 0) {
    const style = parseStyle(current.attr("style"));
    const bg = style["background-color"] ?? style["background"];
    if (bg) return !isDarkColor(bg);
    current = current.parent();
  }
  return true;
}

function getSelector($: cheerio.CheerioAPI, el: DomNode): string {
  const parts: string[] = [];
  let current = $(el);

  while (current.length > 0) {
    const node = current.get(0);
    if (!node || !("tagName" in node) || !node.tagName) break;
    const tag = node.tagName.toLowerCase();
    const id = current.attr("id")?.trim();

    if (id) {
      parts.unshift(`#${id}`);
      break;
    }

    const classes = (current.attr("class") ?? "")
      .trim()
      .split(/\s+/)
      .filter(Boolean);

    const parent = current.parent();
    const sameTagSiblings = parent.length > 0 ? parent.children(tag) : current;
    const nth =
      sameTagSiblings.length > 1
        ? `:nth-of-type(${sameTagSiblings.index(current) + 1})`
        : "";

    const classSuffix = classes.length > 0 ? `.${classes.slice(0, 2).join(".")}` : "";
    parts.unshift(`${tag}${nth}`);

    if (tag === "body" || tag === "html") break;
    current = parent;
  }

  return parts.join(" > ");
}

function normalizeText(raw: string): string {
  return raw.replace(/\s+/g, " ").trim();
}

function hasDirectText(raw: string): boolean {
  return normalizeText(raw).length > 0;
}

export function runInspector(html: string): InspectorResult {
  const startedAt = performance.now();
  const $ = cheerio.load(html);
  const issues: Issue[] = [];
  const seen = new Set<string>();

  const addIssue = (issue: Omit<Issue, "id">) => {
    const key = `${issue.rule}::${issue.selector}`;
    if (seen.has(key)) return;
    seen.add(key);
    issues.push({
      id: `issue-${issues.length + 1}`,
      ...issue,
    });
  };

  // 1. Pre-checked checkboxes -> CCPA Basket Sneaking
  $('input[type="checkbox"][checked]').each((_, el) => {
    addIssue({
      selector: getSelector($, el),
      category: "dark-pattern",
      rule: "CCPA Basket Sneaking",
      severity: "critical",
      message: "Pre-checked checkbox silently opts users into an extra item, fee, or marketing consent.",
      fixHint: "Remove the default `checked` attribute so the user must actively opt in.",
    });
  });

  // 2. Fake urgency timers -> CCPA False Urgency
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

    addIssue({
      selector: getSelector($, el),
      category: "dark-pattern",
      rule: "CCPA False Urgency",
      severity: "warning",
      message: `Pressure/countdown copy detected: "${text.slice(0, 80)}".`,
      fixHint: "Remove fabricated timers or scarcity cues; only display verified, real-time inventory deadlines.",
    });
  });

  // 3. Confirmshaming text -> CCPA Confirmshaming
  $('a, button, [role="button"], input[type="submit"], input[type="button"]').each((_, el) => {
    const $el = $(el);
    const text = normalizeText($el.text() || $el.attr("value") || "");
    if (!text || !CONFIRMSHAMING_RE.test(text)) return;

    addIssue({
      selector: getSelector($, el),
      category: "dark-pattern",
      rule: "CCPA Confirmshaming",
      severity: "critical",
      message: `Guilt-inducing decline copy detected: "${text.slice(0, 80)}".`,
      fixHint: "Replace manipulative wording with neutral text such as \"No thanks\" or \"Maybe later\".",
    });
  });

  // 4. Hidden / tiny fee text -> CCPA Drip Pricing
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

    const text = normalizeText($el.text());
    if (!text || !FEE_TEXT_RE.test(text)) return;

    const childAlsoMatches = $el
      .children("[style]")
      .toArray()
      .some((child) => {
        const cs = parseStyle($(child).attr("style"));
        const cfs = parseFontSizePx(cs["font-size"]);
        const cop = parseOpacity(cs["opacity"]);
        return (
          ((cfs !== null && cfs <= 10) || (cop !== null && cop < 0.6)) &&
          FEE_TEXT_RE.test(normalizeText($(child).text()))
        );
      });
    if (childAlsoMatches) return;

    const isSubscription = /\b(renewal|auto-renewal|auto-renew|subscription|recurring)\b/i.test(text);
    addIssue({
      selector: getSelector($, el),
      category: "dark-pattern",
      rule: isSubscription ? "CCPA Subscription Trap" : "CCPA Drip Pricing",
      severity: "critical",
      message: `${isSubscription ? "Auto-renewal / subscription" : "Fee or surcharge"} terms obscured with tiny/faded styling: "${text.slice(0, 80)}".`,
      fixHint: "Display all mandatory fees and renewal terms clearly at >=14px font size, opacity 1, and in the primary price summary.",
    });
  });

  // 5. Missing img[alt] -> WCAG 1.1.1
  $("img:not([alt])").each((_, el) => {
    addIssue({
      selector: getSelector($, el),
      category: "accessibility",
      rule: "WCAG 1.1.1",
      severity: "warning",
      message: "Image is missing an `alt` attribute for screen readers.",
      fixHint: "Add a descriptive `alt` attribute (or `alt=\"\"` if strictly decorative).",
    });
  });

  // 6. Inputs without matching label or aria-label -> WCAG 1.3.1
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

    addIssue({
      selector: getSelector($, el),
      category: "accessibility",
      rule: "WCAG 1.3.1",
      severity: "warning",
      message: "Form control lacks an associated `<label>`, `aria-label`, or `aria-labelledby`.",
      fixHint: "Add a matching `<label for=\"...\">` element or a clear `aria-label` attribute.",
    });
  });

  // 7. Low-contrast inline styles -> WCAG 1.4.3
  $("[style]").each((_, el) => {
    const $el = $(el);
    const style = parseStyle($el.attr("style"));
    const color = style["color"]?.trim();
    if (!color || !LIGHT_GRAY_HEX_RE.test(color)) return;
    if (!hasLightBackground($, el)) return;

    addIssue({
      selector: getSelector($, el),
      category: "accessibility",
      rule: "WCAG 1.4.3",
      severity: "warning",
      message: `Low-contrast text color (${color}) on a light background reduces readability.`,
      fixHint: "Use a darker text color such as `#334155` or `#475569` to meet the 4.5:1 WCAG AA contrast ratio.",
    });
  });

  // 8. Icon-only / unlabeled buttons -> WCAG 4.1.2
  $("button").each((_, el) => {
    const $el = $(el);
    const ariaLabel = $el.attr("aria-label")?.trim();
    const ariaLabelledBy = $el.attr("aria-labelledby")?.trim();
    const text = normalizeText($el.text());
    const alphanumericText = text.replace(/[^a-zA-Z0-9]/g, "");

    if (ariaLabel || ariaLabelledBy || hasDirectText(alphanumericText)) return;

    addIssue({
      selector: getSelector($, el),
      category: "accessibility",
      rule: "WCAG 4.1.2",
      severity: "warning",
      message: `Button "${text || "(empty)"}" lacks an accessible name.`,
      fixHint: "Add a descriptive `aria-label` attribute (e.g. `aria-label=\"Close dialog\"`).",
    });
  });

  // 9. Broken heading hierarchy (best practice)
  let prevLevel = 0;
  $("h1, h2, h3, h4, h5, h6").each((_, el) => {
    if (!("tagName" in el) || !el.tagName) return;
    const level = Number.parseInt(el.tagName.slice(1), 10);
    if (prevLevel > 0 && level > prevLevel + 1) {
      addIssue({
        selector: getSelector($, el),
        category: "accessibility",
        rule: "Best Practice — Heading Order",
        severity: "warning",
        message: `Heading level skipped from <h${prevLevel}> to <h${level}> (best practice for screen-reader navigation).`,
        fixHint: `Use <h${prevLevel + 1}> to preserve a logical document outline.`,
      });
    }
    prevLevel = level;
  });

  // 10. Static checkout total coupled with optional paid checkbox add-on
  const hasDynamicScript = $("script").length > 0;
  if (!hasDynamicScript) {
    $('input[type="checkbox"]').each((_, el) => {
      const $cb = $(el);
      const id = $cb.attr("id")?.trim();
      const labelText = normalizeText(
        (id ? $(`label[for="${id.replace(/"/g, '\\"')}"]`).text() : "") ||
          $cb.closest("label").text()
      );
      const priceMatch = labelText.match(/(₹|\$)\s?[\d,]+/);
      const isPaidAddon = /\b(insurance|protection|add-?on|warranty|cover)\b/i.test(labelText);
      if (!priceMatch || !isPaidAddon) return;

      const payBtn = $('button[type="submit"], input[type="submit"]')
        .filter((__, btn) => /\bpay\s*(₹|\$)\s?[\d,]+/i.test(normalizeText($(btn).text() || $(btn).attr("value") || "")))
        .first();
      if (!payBtn.length) return;

      addIssue({
        selector: getSelector($, payBtn.get(0)),
        category: "dark-pattern",
        rule: "Static Checkout Total",
        severity: "warning",
        reviewTag: "needs developer fix",
        message: `Total "${normalizeText(payBtn.text())}" is hardcoded without JS/backend recalculation, so unchecking ${priceMatch[0]} add-on leaves it included. FairUX will not silently alter prices.`,
        fixHint: "Recalculate the order total dynamically in application logic/backend whenever optional add-ons are toggled.",
      });
    });
  }

  let critical = 0;
  let warning = 0;
  for (const issue of issues) {
    if (issue.severity === "critical") critical += 1;
    else warning += 1;
  }

  const score = Math.max(10, 100 - critical * 14 - warning * 7);
  const durationMs = Math.max(1, Math.round(performance.now() - startedAt));

  return { issues, score, durationMs };
}
