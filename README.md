# FairUX — Autonomous Dark-Pattern & Accessibility Audit-and-Fix Agent

Live demo: https://fairux-pi.vercel.app

> **AI Agent Hackathon 2026 (Cosmicraft Labs)** · Open Innovation Track · Closed-Loop Autonomous Web Agent

## 1. What FairUX Is & Why It Exists
Small e-commerce stores, SaaS sites, and college portals routinely ship **deceptive UI dark patterns** (pre-checked add-ons, hidden handling fees, fake urgency timers, confirmshaming) and **WCAG 2.1 accessibility failures** (unreadable low-contrast text, missing `alt` attributes, unlabeled inputs). Manual UX/compliance audits cost ₹50,000+ and take days.

**FairUX** is not a chatbot. It is a **4-agent closed-loop autonomous system** that inspects a webpage's DOM, maps findings to Indian **CCPA Dark Pattern Guidelines** and **WCAG 2.1 AA** rules, generates a minimal HTML/CSS patch, and **deterministically re-verifies the patched DOM** (with automatic self-correction) to prove violations drop from `N -> 0`.

## 2. Autonomous 4-Agent Closed-Loop Architecture

```text
[Input: Live URL / Raw HTML / 3 Sample Snapshots]
                       |
                       v
+---------------------------------------------------------+
| 1. INSPECTOR AGENT (Deterministic Cheerio DOM Engine)   |
|    Scans DOM for dark patterns & WCAG bugs + selectors  |
+----------------------+----------------------------------+
                       v
+---------------------------------------------------------+
| 2. POLICY AUDITOR AGENT (`gemini-3.5-flash-lite` — JSON)|
|    Refines citations (CCPA / WCAG), flags subtle traps  |
|    Strips script/style/svg; up to 30,000 chars          |
+----------------------+----------------------------------+
                       v
+---------------------------------------------------------+
| 3. PATCH AGENT (`gemini-3.5-flash-lite` + Safety Guard) |
|    Validates HTML completeness & controls; retries once |
|    with rejection reason, then deterministic fallback   |
+----------------------+----------------------------------+
                       v
+---------------------------------------------------------+
| 4. VERIFIER AGENT (Closed-Loop Re-Inspection)           |
|    Re-runs Inspector on patched HTML (Before -> After)  |
|    LLM-only & dev-fix issues stay honestly open         |
+----------------------+----------------------------------+
                       v
[Output: Live NDJSON Trace + Visual Compare + Code Diff]
```

## 3. Tech Stack & Codebase Map
- **Framework:** Next.js App Router (TypeScript, Tailwind CSS) — single full-stack repo for 1-click Vercel deployment
- **Deterministic DOM Engine:** `cheerio`
- **LLM Reasoning & Patching:** `@google/genai` (`gemini-3.5-flash-lite`, `thinking_level: "low"`, Interactions API)
- **Diff Engine & Icons:** `diff`, `lucide-react`

### Project Structure
```text
src/
├── app/
│   ├── page.tsx                  # Main Studio Dashboard (Input bar, KPI cards, Tabs)
│   └── api/audit/route.ts        # POST /api/audit (sample / live URL / raw HTML)
├── components/
│   ├── AgentTrace.tsx            # 4-step live pipeline stepper with real ms latencies
│   ├── PreviewCompare.tsx        # Side-by-side Before (red-boxed) vs After iframes
│   ├── IssueCards.tsx            # Filterable CCPA & WCAG violation cards
│   └── CodeDiffView.tsx          # Line-by-line diff + Copy & Download fixed.html
└── lib/
    ├── types.ts                  # Shared TypeScript contracts (Issue, AgentStep, AuditResponse)
    ├── samples.ts                # 3 built-in demo HTML snapshots (E-Commerce, College, SaaS)
    └── agents/
        ├── inspector.ts          # Deterministic DOM/dark-pattern/WCAG scanner + Trust Score
        ├── auditor.ts            # Gemini policy mapper (CCPA + WCAG citations)
        ├── patcher.ts            # Gemini HTML/CSS patcher + deterministic fallback
        └── verifier.ts           # Closed-loop orchestrator + 1-pass self-correction
```

## 4. Core Data Contract (`AuditResponse`)
`POST /api/audit` accepts `{ mode: "sample" | "url" | "html", sampleId?, url?, html? }` and streams **NDJSON** (`application/x-ndjson`) events (`{ type: "step" }`, `{ type: "result" }`, `{ type: "error" }`). Final `AuditResponse`:
- `beforeHtml` / `afterHtml`: Original and verified patched HTML
- `beforeIssues` / `afterIssues`: Structured `Issue[]` with exact tag+nth CSS selectors, `citation`, optional `reviewTag` (`"needs human review"` | `"needs developer fix"`), category (`dark-pattern` | `accessibility`), rule, severity, and fix hints
- `beforeScore` / `afterScore`: Deterministic Trust Score (`10-100`)
- `steps`: Real streamed trace (`AgentStep[]`) with per-agent `durationMs` and `engine` (`"gemini" | "rules"`)
- `selfCorrected`: Boolean indicating whether a rejection retry or verifier self-correction ran

## 5. Local Setup & Running
Requires **Node.js `>=20.11.0`** (see `.nvmrc`). Works on Windows, macOS (Intel & Apple Silicon), and Linux with either `npm` or `pnpm`.

Copy the env template:
```bash
# macOS / Linux
cp .env.example .env.local
```
```cmd
:: Windows (CMD / PowerShell)
copy .env.example .env.local
```
Then set `GEMINI_API_KEY` inside `.env.local` (uses `gemini-3.5-flash-lite`).

Install & start the development server:
```bash
# npm
npm install && npm run dev

# pnpm
pnpm install && pnpm dev
```
Open `http://localhost:3000` and click any of the 3 sample demos (**Shady E-Commerce Checkout**, **Broken College Portal**, **SaaS Pricing Trap**), paste raw HTML, or enter an SSR URL.

## 6. Deployment & Engineering Notes (For Collaborators & AI Assistants)
- **Live URL Limits & SSRF Protection:** Plain server `fetch()` enforces a **300 KB** page size cap (`413`), **10s** timeout, `<base href>` injection, and blocks private/loopback/metadata IPs (`127.0.0.0/8`, `169.254.0.0/16`, RFC1918, IPv4-mapped IPv6, IPv6 loopback/link-local) across up to 4 redirect hops. Client-side SPAs returning an empty shell are rejected with HTTP `422` so users can paste rendered HTML directly.
- **Honest Fallback & Safety Guards:** Each step reports its true `engine` (`gemini` or `rules`). Non-HTML, truncated, or control-dropping LLM patches are rejected and retried once with the rejection reason before deterministic fallback. Prices/totals are never silently altered (hardcoded totals are flagged `"needs developer fix"`), and LLM-only findings are tagged `"needs human review"`.
- **Deploy Target:** Vercel (add `GEMINI_API_KEY` in Vercel Project Environment Variables). `maxDuration = 300` is set on `/api/audit`.
- **Hackathon Judging Targets:** Idea & Feasibility (40%), UI/UX Design (25% + Best UI/UX Award), Deployment (15%), 3-Min Demo Video (10%), Opening Quiz (10%).
- **Painter Inspiration Credit:** Multi-brush live canvas reveal inspired by [Ravi-paribrajak/Paint_Brush_Portfolio](https://github.com/Ravi-paribrajak/Paint_Brush_Portfolio) (MIT License).