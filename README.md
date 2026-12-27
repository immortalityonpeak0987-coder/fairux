<p align="center">
  <img src="./public/logo.png" alt="FairUX logo" width="72" />
</p>

<h1 align="center">FairUX</h1>

<p align="center">
  Closed-loop auditor and patcher for Indian CCPA 2023 dark patterns and WCAG 2.1 AA violations in HTML and frontend component code.
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Next.js-15-000000?style=flat-square&logo=next.js" alt="Next.js 15" />
  <img src="https://img.shields.io/badge/TypeScript-5.8-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript 5.8" />
  <img src="https://img.shields.io/badge/Tailwind_CSS-v4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white" alt="Tailwind CSS v4" />
  <img src="https://img.shields.io/badge/Model-gemini--3.5--flash--lite-4285F4?style=flat-square&logo=google&logoColor=white" alt="Gemini 3.5 Flash-Lite" />
  <img src="https://img.shields.io/badge/License-Not_Specified-64748B?style=flat-square" alt="License not specified" />
</p>

<p align="center">
  <a href="https://fairux-pi.vercel.app/">Live App</a> ·
  <!-- Replace with YouTube/Loom link -->
  <a href="#demo-video">Demo Video</a> ·
  <a href="https://github.com/immortalityonpeak0987-coder/fairux">GitHub Repo</a>
</p>

## Why This Exists

Manual UX compliance and accessibility audits take days and are easy to skip before a release. Asking a general-purpose chat model to "review this page" produces advice without checking whether any suggested edit actually removes the violation or breaks the markup. FairUX runs a closed loop instead: it inspects the DOM or source code with deterministic rules, asks Gemini to attach guideline citations and propose minimal patches, validates the output for structural safety, and re-runs the scanner to measure what changed.

## How the 4-Agent Loop Works

```mermaid
flowchart LR
  Input["HTML / Live URL / Sample / JSX-TSX-CSS"] --> Inspector
  Inspector["1. Inspector<br/>(inspector.ts / codeInspector.ts)"] --> Auditor
  Auditor["2. Policy Auditor<br/>(auditor.ts · gemini-3.5-flash-lite)"] --> Patcher
  Patcher["3. Patch Agent<br/>(patcher.ts · safety guard + fallback)"] --> Verifier
  Verifier["4. Verifier<br/>(verifier.ts · re-scan & retry)"] --> Output["NDJSON Trace + Diff + Preview"]
  Verifier -. "auto-fixable issues remain" .-> Patcher
```

1. **Inspector (`src/lib/agents/inspector.ts` & `src/lib/agents/codeInspector.ts`)** — Deterministic static analysis with no LLM dependency. HTML/URL inputs are parsed via `cheerio` with tag-and-`nth-of-type` selectors (avoiding fragile Tailwind class selectors). JSX/TSX/CSS/Vue inputs are scanned with line-based rules. Produces an initial trust score from `10` to `100` using `max(10, 100 - critical * 14 - warning * 7)`.
2. **Policy Auditor (`src/lib/agents/auditor.ts`)** — Calls `gemini-3.5-flash-lite` through the `@google/genai` Interactions API (`thinking_level: "low"`, `timeout: 25_000`, `maxRetries: 0`, `store: false`). Strips `<script>`, `<style>`, and `<svg>` tags before sending up to 30,000 characters to refine each finding's `citation`, `message`, and `fixHint`, and optionally append up to 2 subtle dark-pattern candidates tagged `needs human review`. If the API key is absent or the call fails, it returns the original rule findings with `engine: "rules"`.
3. **Patch Agent (`src/lib/agents/patcher.ts`)** — Requests the full patched HTML document or component code with markdown fences stripped and checks the result via `getPatchRejectionReason`: interaction `status` must equal `"completed"`, HTML must not be truncated (`</body>`, `</html>`), interactive control count (`input,select,textarea,button,a`) must not shrink, and body text length must stay at least 60% of the original. A rejected HTML patch triggers one retry with the exact rejection reason; if still rejected or unavailable, `applyDeterministicFixes` (or `applyDeterministicCodeFixes`) runs instead.
4. **Verifier (`src/lib/agents/verifier.ts`)** — Re-runs the deterministic scanner against the patched output and emits each step live via callback so the route streams real per-step timings over NDJSON. LLM-only findings (`audit-extra-*`) remain open until their target element changes in the DOM. Issues tagged `needs developer fix` (such as hardcoded checkout totals) are left open rather than silently altering prices. If auto-fixable issues remain, one self-correction retry pass executes.

## What It Catches

| Standard / Category | Rule / Criterion | Detection Scope | Severity |
|---|---|---|---|
| CCPA 2023 | Basket Sneaking / Pre-selected Consent | Pre-checked `input[type="checkbox"][checked]` (HTML) and `defaultChecked` / `checked={true}` on marketing or add-on inputs (JSX/TSX/Vue) | Critical |
| CCPA 2023 | False Urgency | Scarcity/countdown strings matching `only <N> left`, `ends/expires in MM:SS`, or `hurry` (ignores opening hours like `Open 9:00 - 17:00`) | Warning |
| CCPA 2023 | Confirmshaming | Links/buttons matching `hate`, `no thanks, i prefer`, or `miss out` (ignores standalone `prefer`) | Critical |
| CCPA 2023 | Drip Pricing | Fee, surcharge, or handling text with inline `font-size <= 10px`, `opacity < 0.6`, or Tailwind `text-[8px..10px]` / `opacity-40` | Critical |
| CCPA 2023 | Subscription Trap | Same obscured styling rules when paired with `renewal`, `auto-renew`, `subscription`, or `recurring` | Critical |
| Dark Pattern (Logic) | Static Checkout Total | Static checkout button (`Pay ₹...` / `$...`) paired with a paid optional checkbox add-on and no JS recalculation (`needs developer fix`) | Warning |
| WCAG 2.1 AA | 1.1.1 Non-text Content | `<img>` elements missing an `alt` attribute | Warning |
| WCAG 2.1 AA | 1.3.1 Info and Relationships | Form controls (`input`, `select`, `textarea`) missing `label[for]`/`htmlFor`, wrapping `<label>`, `aria-label`, or `aria-labelledby` | Warning |
| WCAG 2.1 AA | 1.4.3 Contrast (Minimum) | Inline light-gray colors (`#aaa`, `#bbb`, `#ccc`, `#ddd`) on light backgrounds, and Tailwind `text-gray/slate/zinc-200..400` or `opacity-40` in light-bg JSX | Warning |
| WCAG 2.1 AA | 2.1.1 / 4.1.2 Keyboard & Name | Icon-only `<button>` elements without accessible names (HTML), and clickable `<div>`/`<span>` missing `role="button"` or `tabIndex` (JSX/TSX/Vue) | Warning |
| Best Practice | Heading Order | Skipped heading levels (for example `<h1>` directly to `<h4>`) | Warning |

## Input Modes & Key UI Features

- **Sample Demos:** Three built-in standalone HTML snapshots (`ecommerce`, `college`, `saas`) in `src/lib/samples.ts` for one-click runs.
- **Live URL:** Server-side `fetch()` of `http://` or `https://` pages with `<base href>` injection so relative assets load in the preview.
- **Paste HTML:** Direct audit of raw HTML markup (rejects non-HTML plain text with HTTP `400`).
- **Frontend Code (JSX/TSX/CSS):** Static audit and patch mode supporting `tsx`, `jsx`, `css`, and `vue`, with a one-click `Load Sample React Checkout.tsx` button and `.tsx`/`.jsx`/`.css`/`.vue` diff export.
- **Before / After Visual Preview (`PreviewCompare.tsx`):** Side-by-side, Before-only, and After-only sandboxed iframe views with red outlines on flagged nodes, toggleable floating pointer-arrow callout labels (grouping multi-issue selectors), and a brief diagonal wipe reveal when patched HTML arrives.
- **Issues Breakdown (`IssueCards.tsx`):** Filter pills (`All`, `Dark Patterns`, `Accessibility`, `Critical`), citation vs rule display, `Resolved` / `Still Open` status, review tags (`needs human review`, `needs developer fix`), and click-to-focus scrolling/flashing inside the Before iframe.
- **Unified Code Diff (`CodeDiffView.tsx`):** Line-level diff via `diffLines`, clipboard copy, and file download (`fixed.html` or `fixed.<ext>`).
- **Agent Execution Trace (`AgentTrace.tsx`):** Live streamed step cards showing real `durationMs` timings and honest `GEMINI` or `RULES` engine badges, plus any `Patch Retry` or `Verifier Self-Correction` steps.
- **Optional Session BYOK:** Collapsible `Engine: Gemini 3.5 Flash-Lite` pill accepting an optional Gemini API key stored only in `sessionStorage` and redacted from server error logs.

## Security & Guardrails

- **SSRF protection (`src/app/api/audit/route.ts`):** `safeFetch` follows up to 4 manual redirects and resolves DNS on every hop against a `BlockList` covering `0.0.0.0/8`, `10.0.0.0/8`, `100.64.0.0/10`, `127.0.0.0/8`, `169.254.0.0/16`, `172.16.0.0/12`, `192.168.0.0/16`, `::/127`, `fc00::/7`, `fe80::/10`, and IPv4-mapped IPv6 (`::ffff:*`).
- **Payload and timeout bounds:** 300 KB UTF-8 byte cap across URL, raw HTML, and code modes (HTTP `413`); 10s fetch timeout; `maxDuration = 300` on `/api/audit`; 25s LLM timeout with `maxRetries: 0`; API key input capped at 256 characters.
- **SPA-shell rejection:** Fetched pages with minimal visible text (`< 80` chars), no content elements (`input,button,a,img`), and `<script>` tags return HTTP `422` advising the user to paste rendered HTML.
- **Sandboxed preview iframes (`src/components/PreviewCompare.tsx`):** Both Before and After iframes use `sandbox="allow-same-origin"` without `allow-scripts`, blocking JavaScript execution inside audited markup while allowing parent CSS callout positioning.
- **Key hygiene:** `GEMINI_API_KEY` is never written to disk, echoed in responses, or printed in logs (`sanitizeError` redacts the key string from caught error messages). No `frequencyPenalty`, `presencePenalty`, `temperature`, `topP`, or `topK` parameters are sent to `gemini-3.5-flash-lite`.

## API Reference (`POST /api/audit`)

Request body examples:

```json
{ "mode": "sample", "sampleId": "ecommerce" }
```

```json
{ "mode": "url", "url": "https://example.com" }
```

```json
{ "mode": "html", "html": "<!DOCTYPE html><html><body><img src=\"a.png\"></body></html>" }
```

```json
{ "mode": "code", "language": "tsx", "code": "export function Card(){ return <img src=\"/a.png\" />; }" }
```

Optional field on any mode: `"geminiApiKey": "AIza..."` (falls back to `process.env.GEMINI_API_KEY` if omitted).

Success response (`200`, `Content-Type: application/x-ndjson; charset=utf-8`) streams one JSON object per line:

- `{ "type": "step", "step": AgentStep }` — emitted as each stage completes (`agent`, `status`: `"done" | "fixed" | "warn"`, `durationMs`, `summary`, `engine`: `"gemini" | "rules"`).
- `{ "type": "result", "data": AuditResponse }` — final object containing `sourceLabel`, optional `mode` (`"html" | "code"`) and `language`, `beforeHtml`, `afterHtml`, `beforeIssues`, `afterIssues`, `beforeScore`, `afterScore`, `steps`, and `selfCorrected`.
- `{ "type": "error", "error": string }` — emitted if an unhandled error occurs after streaming starts.

Validation and fetch errors return JSON `{ "error": string }` with HTTP `400` (invalid input, non-HTML text, blocked SSRF URL, upstream fetch error), `413` (`> 300 KB`), or `422` (client-rendered SPA shell).

## Local Setup

Prerequisites: **Node.js `>= 20.11.0`** (see `.nvmrc`) and a Google Gemini API key.

```bash
git clone https://github.com/immortalityonpeak0987-coder/fairux.git
cd fairux
```

Copy the environment template and set `GEMINI_API_KEY`:

```bash
# macOS / Linux
cp .env.example .env.local
```

```cmd
:: Windows (CMD / PowerShell)
copy .env.example .env.local
```

Install dependencies and start the development server:

```bash
# npm
npm install
npm run dev

# pnpm
pnpm install
pnpm dev
```

On Windows PowerShell, if script execution policies block `npm.ps1`, run `npm.cmd install` and `npm.cmd run dev` instead.

| Script | Command | Purpose |
|---|---|---|
| `dev` | `next dev` | Start local development server |
| `build` | `next build` | Build production bundle |
| `start` | `next start` | Serve production build |
| `typecheck` | `tsc --noEmit` | Run strict TypeScript type checking |

Next.js config (`next.config.ts`) enables `reactStrictMode: true`, disables `poweredByHeader`, and sets `images: { unoptimized: true }`. If `GEMINI_API_KEY` is omitted locally, FairUX still runs end-to-end using deterministic rules (`engine: "rules"`).

## Project Structure

```text
fairux/
├── public/
│   └── logo.png                    # Brand logo used in navbar and intro reveal
├── src/
│   ├── app/
│   │   ├── api/audit/route.ts      # POST /api/audit (NDJSON stream, SSRF & size guards)
│   │   ├── globals.css             # Tailwind v4 imports and keyframe styles
│   │   ├── icon.png                # App favicon served by Next.js
│   │   ├── layout.tsx              # Root dark-mode layout and metadata
│   │   └── page.tsx                # Studio UI, input modes, KPI strip, tabs
│   ├── components/
│   │   ├── AgentTrace.tsx          # Pipeline stepper with GEMINI / RULES badges
│   │   ├── CodeDiffView.tsx        # Unified line diff, copy, and file download
│   │   ├── Hero3D.tsx              # Interactive landing hero
│   │   ├── Intro3D.tsx             # 2.2s replayable Canvas 2D brush-paint boot reveal
│   │   ├── IssueCards.tsx          # Filterable violation cards with click-to-focus
│   │   ├── PreviewCompare.tsx      # Sandboxed Before/After iframes + callout arrows
│   │   └── TiltCard.tsx            # Pointer-tracked perspective card wrapper
│   └── lib/
│       ├── samples.ts              # 3 built-in HTML audit samples
│       ├── types.ts                # Issue, AgentStep, AuditResponse, CodeLanguage
│       └── agents/
│           ├── auditor.ts          # Gemini citation refinement and subtle-pattern pass
│           ├── codeInspector.ts    # Static JSX/TSX/CSS/Vue scanner and fallback fixer
│           ├── inspector.ts        # Deterministic Cheerio DOM scanner and scoring
│           ├── llm.ts              # @google/genai client locked to gemini-3.5-flash-lite
│           ├── patcher.ts          # HTML patcher, safety validation, deterministic fallback
│           └── verifier.ts         # Closed-loop orchestrator for HTML and code modes
├── .env.example
├── .gitattributes
├── .gitignore
├── .npmrc
├── .nvmrc
├── next.config.ts
├── package.json
└── tsconfig.json
```

## Known Limitations & Next Steps

- **Client-rendered SPAs:** Plain server `fetch()` cannot execute JavaScript, so React/Vite shells return HTTP `422`. Next step: attach an optional headless-browser worker (Playwright) to capture post-hydration DOM snapshots.
- **Application-logic totals:** Static HTML audits cannot safely rewrite server- or JS-computed checkout totals (for example, unchecking ₹199 insurance leaving `Pay ₹2,797 Now`). Those findings stay flagged `needs developer fix` instead of inflating the score.
- **CSS-only contrast coverage:** `inspector.ts` checks inline `style` colors and `codeInspector.ts` checks common Tailwind gray/slate/zinc classes; full computed-style contrast across external stylesheets requires a headless browser.
- **Planned additions:** A Chrome DevTools / browser extension entrypoint and CI check action that posts PR diffs for modified `.tsx`/`.html` files.
