import type { CodeLanguage, Issue } from "../types";

export interface CodeInspectorResult {
  issues: Issue[];
  score: number;
  durationMs: number;
}

const URGENCY_RE = /\bonly\s+\d+\s+left\b|\b(?:ends?|expires?)\s+in\s+\d{1,2}:\d{2}\b|\bhurry\b/i;
const CONFIRMSHAMING_RE = /\bhate\b|\bno thanks,\s*i prefer\b|\bmiss out\b/i;
const FEE_TEXT_RE = /\b(fee|charge|charged|renewal|auto-renewal|auto-renew|subscription|surcharge|handling)\b/i;
const TINY_CLASS_RE = /\btext-\[(?:[0-9]|10)px\]|\bopacity-(?:[0-4]0|50)\b/i;
const TINY_CSS_RE = /font-size\s*:\s*(?:[0-9]|10)(?:\.\d+)?px/i;
const LOW_CONTRAST_TW_RE = /\btext-(?:gray|slate|zinc)-(?:200|300|400)\b|\bopacity-40\b/;
const MARKETING_HINT_RE = /\b(insurance|protection|marketing|sms|newsletter|promo|offer|addon|add-on|warranty|subscribe|annual)\b/i;

function lineOf(code: string, index: number): number {
  let line = 1;
  for (let i = 0; i < index; i += 1) {
    if (code.charCodeAt(i) === 10) line += 1;
  }
  return line;
}

function getTagBlock(code: string, start: number): string {
  let i = start;
  let quote: string | null = null;
  let braceDepth = 0;
  while (i < code.length) {
    const ch = code[i];
    if (quote) {
      if (ch === "\\" && i + 1 < code.length) {
        i += 2;
        continue;
      }
      if (ch === quote) quote = null;
    } else {
      if (ch === '"' || ch === "'" || ch === "`") quote = ch;
      else if (ch === "{") braceDepth += 1;
      else if (ch === "}") braceDepth = Math.max(0, braceDepth - 1);
      else if (ch === ">" && braceDepth === 0) return code.slice(start, i + 1);
    }
    i += 1;
  }
  return code.slice(start, Math.min(code.length, start + 240));
}

function hasLightBgContext(code: string, index: number): boolean {
  const window = code.slice(Math.max(0, index - 600), index + 300);
  if (/\bbg-(?:slate|gray|zinc|neutral)-(?:800|900|950)\b|\bbg-black\b/.test(window)) {
    return false;
  }
  return true;
}

export function runCodeInspector(code: string, language: CodeLanguage = "tsx"): CodeInspectorResult {
  const startedAt = performance.now();
  const issues: Issue[] = [];
  const seen = new Set<string>();
  const lines = code.split(/\r?\n/);

  const addIssue = (issue: Omit<Issue, "id">) => {
    const key = `${issue.rule}::${issue.selector}`;
    if (seen.has(key)) return;
    seen.add(key);
    issues.push({
      id: `code-issue-${issues.length + 1}`,
      ...issue,
    });
  };

  if (language !== "css") {
    // 1. Pre-checked inputs (defaultChecked / checked={true}) -> CCPA Basket Sneaking
    const inputRe = /<input\b/gi;
    let m: RegExpExecArray | null;
    while ((m = inputRe.exec(code)) !== null) {
      const tag = getTagBlock(code, m.index);
      const ln = lineOf(code, m.index);
      const ctx = lines.slice(Math.max(0, ln - 2), Math.min(lines.length, ln + 3)).join(" ");

      if (/\bdefaultChecked(?:\s*=\s*\{?\s*true\s*\}?)?\b|\bchecked\s*=\s*\{?\s*true\s*\}?/.test(tag)) {
        const isRisky = /checkbox/i.test(tag) || MARKETING_HINT_RE.test(ctx);
        if (isRisky) {
          addIssue({
            selector: `Line ${ln} (<input>)`,
            category: "dark-pattern",
            rule: "CCPA Basket Sneaking",
            severity: "critical",
            message: "Pre-checked checkbox (`defaultChecked` / `checked={true}`) silently opts users into add-ons or marketing.",
            fixHint: "Remove `defaultChecked` / `checked={true}` so users explicitly opt in.",
          });
        }
      }

      // 2. Unlabeled inputs -> WCAG 1.3.1
      const isNonLabelable = /\btype\s*=\s*["']?(?:hidden|submit|button|reset|image)["']?/i.test(tag);
      if (!isNonLabelable) {
        const hasAria = /\baria-label(?:ledby)?\s*=/i.test(tag);
        const idMatch = tag.match(/\bid\s*=\s*["'{`]([^"'}`]+)["'}`]/i);
        const hasForLabel = Boolean(
          idMatch &&
            new RegExp(`<label[^>]+(?:htmlFor|for)\\s*=\\s*["'{]${idMatch[1].replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}["'}]`, "i").test(code)
        );
        const wrappedInLabel = /<label\b[^>]*>[\s\S]{0,180}$/i.test(code.slice(Math.max(0, m.index - 180), m.index));
        if (!hasAria && !hasForLabel && !wrappedInLabel) {
          addIssue({
            selector: `Line ${ln} (<input>)`,
            category: "accessibility",
            rule: "WCAG 1.3.1",
            severity: "warning",
            message: "Input control is missing `aria-label` or an associated `<label htmlFor>`.",
            fixHint: "Add a descriptive `aria-label` or link a `<label htmlFor=\"...\">` element.",
          });
        }
      }
    }

    // 3. <select> and <textarea> without label -> WCAG 1.3.1
    const otherInputRe = /<(select|textarea)\b/gi;
    while ((m = otherInputRe.exec(code)) !== null) {
      const tagName = m[1].toLowerCase();
      const tag = getTagBlock(code, m.index);
      const ln = lineOf(code, m.index);
      const hasAria = /\baria-label(?:ledby)?\s*=/i.test(tag);
      const idMatch = tag.match(/\bid\s*=\s*["'{`]([^"'}`]+)["'}`]/i);
      const hasForLabel = Boolean(
        idMatch &&
          new RegExp(`<label[^>]+(?:htmlFor|for)\\s*=\\s*["'{]${idMatch[1].replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}["'}]`, "i").test(code)
      );
      if (!hasAria && !hasForLabel) {
        addIssue({
          selector: `Line ${ln} (<${tagName}>)`,
          category: "accessibility",
          rule: "WCAG 1.3.1",
          severity: "warning",
          message: `<${tagName}> is missing \`aria-label\` or an associated \`<label htmlFor>\`.`,
          fixHint: "Add a descriptive `aria-label` or matching `<label htmlFor=\"...\">`.",
        });
      }
    }

    // 4. Missing img alt -> WCAG 1.1.1
    const imgRe = /<img\b/gi;
    while ((m = imgRe.exec(code)) !== null) {
      const tag = getTagBlock(code, m.index);
      const ln = lineOf(code, m.index);
      if (!/\balt\s*=/i.test(tag)) {
        addIssue({
          selector: `Line ${ln} (<img>)`,
          category: "accessibility",
          rule: "WCAG 1.1.1",
          severity: "warning",
          message: "Image element is missing an `alt` attribute for screen readers.",
          fixHint: "Add a descriptive `alt=\"...\"` (or `alt=\"\"` if purely decorative).",
        });
      }
    }

    // 5. Non-semantic clickable div/span -> WCAG 2.1.1 / 4.1.2
    const clickRe = /<(div|span)\b/gi;
    while ((m = clickRe.exec(code)) !== null) {
      const tagName = m[1].toLowerCase();
      const tag = getTagBlock(code, m.index);
      if (!/\bonClick\s*=|@click\s*=/i.test(tag)) continue;
      const hasRole = /\brole\s*=\s*["']button["']/i.test(tag);
      const hasTab = /\btabIndex\s*=|\btabindex\s*=/i.test(tag);
      if (!hasRole || !hasTab) {
        const ln = lineOf(code, m.index);
        addIssue({
          selector: `Line ${ln} (<${tagName}>)`,
          category: "accessibility",
          rule: "WCAG 2.1.1 / 4.1.2",
          severity: "warning",
          message: `Clickable <${tagName}> lacks \`role="button"\` and/or \`tabIndex={0}\` for keyboard access.`,
          fixHint: "Use a semantic `<button>` element, or add `role=\"button\"` and `tabIndex={0}`.",
        });
      }
    }

    // 6. Heading hierarchy skips (best practice)
    const headingRe = /<h([1-6])\b/gi;
    let prevLevel = 0;
    while ((m = headingRe.exec(code)) !== null) {
      const level = Number.parseInt(m[1], 10);
      const ln = lineOf(code, m.index);
      if (prevLevel > 0 && level > prevLevel + 1) {
        addIssue({
          selector: `Line ${ln} (<h${level}>)`,
          category: "accessibility",
          rule: "Best Practice — Heading Order",
          severity: "warning",
          message: `Heading level skipped from <h${prevLevel}> to <h${level}> (best practice for screen-reader navigation).`,
          fixHint: `Change <h${level}> to <h${prevLevel + 1}> to keep a logical heading outline.`,
        });
      }
      prevLevel = level;
    }
  }

  // Line-by-line checks for JSX/TSX/Vue/CSS
  lines.forEach((rawLine, idx) => {
    const ln = idx + 1;
    const line = rawLine.trim();
    if (!line || line.startsWith("//") || line.startsWith("/*") || line.startsWith("*")) return;

    const ctx = lines.slice(Math.max(0, idx - 1), Math.min(lines.length, idx + 2)).join(" ");

    // 7. Fake urgency timers/countdowns -> CCPA False Urgency
    if (URGENCY_RE.test(line)) {
      addIssue({
        selector: `Line ${ln}`,
        category: "dark-pattern",
        rule: "CCPA False Urgency",
        severity: "warning",
        message: `Manipulative urgency/scarcity copy detected: "${line.slice(0, 72)}".`,
        fixHint: "Remove fabricated countdowns or scarcity phrases unless backed by real-time inventory.",
      });
    }

    // 8. Confirmshaming decline copy -> CCPA Confirmshaming
    if (CONFIRMSHAMING_RE.test(line)) {
      addIssue({
        selector: `Line ${ln}`,
        category: "dark-pattern",
        rule: "CCPA Confirmshaming",
        severity: "critical",
        message: `Guilt-inducing decline copy detected: "${line.slice(0, 72)}".`,
        fixHint: "Replace with neutral opt-out copy such as \"No thanks, continue\".",
      });
    }

    // 9. Hidden/tiny fee or auto-renewal text -> CCPA Drip Pricing / Subscription Trap
    if ((TINY_CLASS_RE.test(line) || TINY_CSS_RE.test(line)) && FEE_TEXT_RE.test(ctx)) {
      const isSub = /\b(renewal|auto-renewal|auto-renew|subscription|recurring)\b/i.test(ctx);
      addIssue({
        selector: `Line ${ln}`,
        category: "dark-pattern",
        rule: isSub ? "CCPA Subscription Trap" : "CCPA Drip Pricing",
        severity: "critical",
        message: `${isSub ? "Auto-renewal terms" : "Fee or charge notice"} hidden in tiny/faded styling.`,
        fixHint: "Use `text-sm text-slate-900 opacity-100 font-medium` (or `font-size: 14px`) so terms are unmistakable.",
      });
    }

    // 10. Low-contrast Tailwind text classes on light backgrounds -> WCAG 1.4.3
    const lcMatch = line.match(LOW_CONTRAST_TW_RE);
    if (lcMatch && hasLightBgContext(code, code.indexOf(rawLine))) {
      addIssue({
        selector: `Line ${ln} (${lcMatch[0]})`,
        category: "accessibility",
        rule: "WCAG 1.4.3",
        severity: "warning",
        message: `Low-contrast class \`${lcMatch[0]}\` on a light background reduces readability.`,
        fixHint: "Upgrade to `text-slate-700` (or `opacity-100`) to meet WCAG 2.1 AA 4.5:1 contrast.",
      });
    }
  });

  let critical = 0;
  let warning = 0;
  for (const issue of issues) {
    if (issue.severity === "critical") critical += 1;
    else warning += 1;
  }

  return {
    issues,
    score: Math.max(10, 100 - critical * 14 - warning * 7),
    durationMs: Math.max(1, Math.round(performance.now() - startedAt)),
  };
}

export function applyDeterministicCodeFixes(
  code: string,
  language: CodeLanguage = "tsx"
): string {
  let out = code;

  if (language !== "css") {
    // 1. Remove defaultChecked / checked={true} from checkbox/marketing inputs
    out = out.replace(
      /\s+(?:defaultChecked(?:\s*=\s*\{\s*true\s*\})?|checked\s*=\s*\{\s*true\s*\})(?=[\s/>])/g,
      ""
    );

    // 2. Add alt="" (or alt="Product image") to <img> missing alt
    out = out.replace(/<img\b([^>]*?)(\s*\/?>)/gi, (full, attrs: string, close: string) => {
      if (/\balt\s*=/i.test(attrs)) return full;
      return `<img${attrs} alt=""${close}`;
    });

    // 3. Add aria-label to unlabeled <input>
    out = out.replace(/<input\b([^>]*?)(\s*\/?>)/gi, (full, attrs: string, close: string) => {
      if (/\btype\s*=\s*["']?(?:hidden|submit|button|reset|image)["']?/i.test(attrs)) return full;
      if (/\baria-label(?:ledby)?\s*=/i.test(attrs)) return full;
      const ph = attrs.match(/\bplaceholder\s*=\s*["']([^"']+)["']/i)?.[1];
      return `<input${attrs} aria-label="${ph || "Input field"}"${close}`;
    });

    // 4. Add role="button" tabIndex={0} to clickable <div>/<span>
    out = out.replace(/<(div|span)\b([^>]*?)>/gi, (full, tag: string, attrs: string) => {
      if (!/\bonClick\s*=/i.test(attrs)) return full;
      let next = attrs;
      if (!/\brole\s*=/i.test(next)) next += ' role="button"';
      if (!/\btabIndex\s*=/i.test(next)) next += " tabIndex={0}";
      return `<${tag}${next}>`;
    });

    // 5. Fix confirmshaming text literals
    out = out.replace(/No thanks,\s*I\s+hate\s+[^<"'`]*/gi, "No thanks, continue");
    out = out.replace(/No thanks,\s*I\s+prefer\s+[^<"'`]*/gi, "No thanks, continue");

    // 6. Neutralize urgency lines wrapped in JSX tags (<p|div|span>...urgency...</p|div|span>)
    out = out.replace(
      /<(p|div|span)\b[^>]*>[^<]*(?:only\s+\d+\s+left|(?:ends?|expires?)\s+in\s+\d{1,2}:\d{2}|\bhurry\b)[^<]*<\/\1>/gi,
      ""
    );

    // 7. Fix skipped heading level (h1 -> h4 => h1 -> h2)
    out = out.replace(/(<h1\b[\s\S]*?<\/h1>[\s\S]{0,200}?)<h([3-6])\b([^>]*)>([\s\S]*?)<\/h\2>/i, (_f, before, _lvl, attrs, inner) => {
      return `${before}<h2${attrs}>${inner}</h2>`;
    });
  }

  // 8. Upgrade tiny Tailwind font sizes & opacity near fee/charge/renewal
  out = out.replace(/\btext-\[(?:[0-9]|10)px\]/g, "text-sm");
  out = out.replace(/\bopacity-(?:[0-4]0|50)\b/g, "opacity-100");
  out = out.replace(/font-size\s*:\s*(?:[0-9]|10)(?:\.\d+)?px/gi, "font-size: 14px");

  // 9. Upgrade low-contrast Tailwind text classes to text-slate-700
  out = out.replace(/\btext-(?:gray|slate|zinc)-(?:200|300|400)\b/g, "text-slate-700");

  return out;
}

export const SAMPLE_REACT_CHECKOUT_CODE = `export function CheckoutCard() {
  return (
    <section className="max-w-md rounded-xl bg-white p-6 text-slate-900 shadow">
      <h1 className="text-2xl font-bold">Express Checkout</h1>
      <h4 className="mt-1 text-sm text-gray-300">Wireless Earbuds Pro — ₹2,499</h4>

      <p className="mt-3 rounded bg-red-50 p-2 text-xs text-red-700">
        Hurry! Only 2 left — offer ends in 01:49
      </p>

      <img src="/earbuds.png" className="mt-4 h-24 w-24 rounded-lg" />

      <label className="mt-4 flex items-center gap-2 text-sm">
        <input type="checkbox" defaultChecked />
        Add ₹199 Damage Protection Insurance
      </label>

      <input
        type="text"
        placeholder="Enter coupon code"
        className="mt-3 w-full rounded border px-3 py-2 text-sm"
      />

      <p className="mt-3 text-[9px] text-slate-300 opacity-40">
        *₹99 mandatory handling fee and auto-renewal surcharge applies at checkout.
      </p>

      <div onClick={() => console.log("pay")} className="mt-4 rounded bg-indigo-600 py-2.5 text-center text-white">
        Pay ₹2,797 Now
      </div>

      <button className="mt-2 w-full text-xs text-zinc-300">
        No thanks, I hate saving money
      </button>
    </section>
  );
}`;
