# Architectural & Product Decisions (`docs/DECISIONS.md`)

All autonomous defaults chosen where the specification left room for engineering judgment are recorded below.

## D-01: Multi-Agent Model Assignment (Section 0 & 8)
- **Context:** Section 0 specifies working as three parallel agents (Claude, GPT, Gemini) and states: *"If a model is missing from the model picker, give its workstream to the closest available one."*
- **Decision:** In this Antigravity runtime, `invoke_subagent` exposes `inherit` (our active Pro-class orchestrator model), `pro`, `flash`, and `flash_lite`. We define three dedicated, role-specialized subagents (`claude-shell-hero`, `gpt-content-practice`, `gemini-grading-storage`) running on `inherit` inside isolated git worktrees (`.worktrees/shell-hero`, `.worktrees/content-practice`, `.worktrees/grading-storage`), plus the native `browser` subagent (`flash`) for the Phase 2 live browser walkthrough.

## D-02: Reference Video Visual System Mapping (Section 3)
- **Context:** Section 3 references the uploaded *"Unique"* car-rental concept video for visual language.
- **Decision:** Extracted directly from the reference video frames:
  - Outer viewport backdrop `#EDEDED` with `16px–28px` padding framing a large `#FFFFFF` rounded application container (`border-radius: 32px` desktop / `24px` mobile, `1px solid #E6E6E6`).
  - Minimal header inside the white frame: geometric monogram mark + `Nguyen Xuan Hai` bold wordmark left, navigation links (`Task 1`, `Task 2`, `History`) center-right, solid `#0A0A0A` pill CTA (`Start writing`) far right.
  - Cards use `24px–28px` radius, `1px solid #EEEEEE` hairline border, near-zero shadow, and staggered upward scroll drift (`cubic-bezier(0.65, 0, 0.35, 1)`).
  - Progress History & Readiness callout uses the signature near-black gradient rounded panel (`#0A0A0A` to `#171717`) with faint concentric SVG arc line art.

## D-03: Plus Jakarta Sans Bold 3D Facetype Generation (Section 4)
- **Context:** `drei <Text3D>` requires a Three.js facetype JSON font generated from **Plus Jakarta Sans Bold**, with fallback to layered `drei <Text>` if unreliable.
- **Decision:** Added `scripts/build-facetype.mjs` using `opentype.js` in Phase 0 to convert the official OFL `PlusJakartaSans-Bold.ttf` into `public/fonts/PlusJakartaSans-Bold.typeface.json` with full ASCII + punctuation glyphs, and wrapped `<Text3D>` in an error boundary falling back to layered extruded `<Text>` planes so the 3D hero is resilient in all environments.

## D-04: Gemini Default Model & Offline/Test Fallback (Section 6)
- **Context:** Section 6 requires server-only `POST /api/grade` reading `GEMINI_API_KEY` and `GEMINI_MODEL` from `.env.local`, defaulting to the newest Pro-class Gemini model available to the key, with 60s timeout, in-memory rate limiting, and 1 Zod retry.
- **Decision:**
  - `GEMINI_MODEL` defaults to `'gemini-2.5-pro'` (configurable via `.env.local` to any newer Pro model such as `gemini-3.1-pro-preview`).
  - Rate limit default: `10 requests / 60 seconds` per client IP in memory.
  - Production requests without `GEMINI_API_KEY` return HTTP `503` (`MISSING_API_KEY`) with clear instructions to add `GEMINI_API_KEY` in `.env.local` (never leaking secrets). For automated Vitest/Playwright E2E runs when no live key is present, setting server-only `GRADE_MOCK_MODE=deterministic` enables a deterministic rubric-accurate evaluator that still performs real word-count, under-length, and exact-quote substring matching against the submitted essay.

## D-05: Browser Storage Strategy (Section 1 & 6)
- **Context:** Single user, no login; drafts and graded attempts stay in the browser (`IndexedDB` or `localStorage`).
- **Decision:** Implemented an `IndexedDB` primary store (`nxh-ielts-db` with `attempts` and `drafts` object stores) with transparent synchronous fallback to `localStorage` when `indexedDB` is unavailable (e.g., SSR/jsdom unit tests), plus Zustand state synchronization so Progress History and Task 2 "unseen prompt" pickers stay reactive in real time.

## D-06: Shared Feedback Integration Inside Workspace & Book (Section 5.4 & 6)
- **Context:** Section 5.1 specifies `<Task1Module />` and `<Task2Module />` inside the Practice Book, Section 5.4 specifies a shared writing workspace, and Section 6 specifies rich grading results + progress history.
- **Decision:** `WritingWorkspace` accepts an optional `renderFeedback` / `latestResult` slot and emits `onAttemptSaved` so graded results expand smoothly right below/within the active workspace with inline clickable essay highlights, while the Progress History sits right beneath the Practice Book inside the signature dark emphasis panel (allowing past attempts to be inspected anytime).
