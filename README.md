# FairUX — Autonomous Dark-Pattern & Accessibility Audit-and-Fix Agent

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
| 2. POLICY AUDITOR AGENT (Gemini 2.5 Flash — JSON)       |
|    Maps findings to CCPA Dark Pattern & WCAG 2.1 rules  |
+----------------------+----------------------------------+
                       v
+---------------------------------------------------------+
| 3. PATCH AGENT (Gemini 2.5 Flash + Deterministic Guard) |
|    Generates clean patched HTML/CSS fixing all issues   |
+----------------------+----------------------------------+
                       v
+---------------------------------------------------------+
| 4. VERIFIER AGENT (Closed-Loop Re-Inspection)           |
|    Re-runs Inspector on patched HTML (Before -> After)  |
|    If violations > 0 -> Triggers 1 Self-Correction Pass |
+----------------------+----------------------------------+
                       v
[Output: Live Agent Trace + Visual Before/After + Code Diff]
```

## 3. Tech Stack & Codebase Map
- **Framework:** Next.js App Router (TypeScript, Tailwind CSS) — single full-stack repo for 1-click Vercel deployment
- **Deterministic DOM Engine:** `cheerio`
- **LLM Reasoning & Patching:** `@google/genai` (`gemini-2.5-flash`)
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
`POST /api/audit` accepts `{ mode: "sample" | "url" | "html", sampleId?, url?, html? }` and returns:
- `beforeHtml` / `afterHtml`: Original and verified patched HTML
- `beforeIssues` / `afterIssues`: Structured `Issue[]` with exact CSS selectors, category (`dark-pattern` | `accessibility`), CCPA/WCAG rule, severity, and fix hints
- `beforeScore` / `afterScore`: Deterministic Trust Score (`10-100`)
- `steps`: Real execution trace (`AgentStep[]`) with per-agent `durationMs`
- `selfCorrected`: Boolean indicating whether the Verifier triggered a retry pass

## 5. Local Setup & Running
```bash
npm install
```
Create `.env.local` in the project root:
```env
GEMINI_API_KEY=your_gemini_api_key_here
```
Run the development server:
```bash
npm run dev
```
Open `http://localhost:3000` and click any of the 3 sample demos (**Shady E-Commerce Checkout**, **Broken College Portal**, **SaaS Pricing Trap**), paste raw HTML, or enter an SSR URL.

## 6. Deployment & Engineering Notes (For Collaborators & AI Assistants)
- **Live URL SPA Limitation:** Client-side SPAs (React/Vite) return an empty `#root` shell on plain server `fetch()`. FairUX detects SPA shells and guides users to use **Paste HTML** (`Inspect -> Copy outerHTML`) or SSR URLs.
- **Zero-Failure Demo Guarantee:** `patcher.ts` pairs Gemini semantic patching with a deterministic Cheerio fallback so live judging demos always demonstrate `Before -> After` remediation cleanly.
- **Deploy Target:** Vercel (add `GEMINI_API_KEY` in Vercel Project Environment Variables).
- **Hackathon Judging Targets:** Idea & Feasibility (40%), UI/UX Design (25% + Best UI/UX Award), Deployment (15%), 3-Min Demo Video (10%), Opening Quiz (10%).