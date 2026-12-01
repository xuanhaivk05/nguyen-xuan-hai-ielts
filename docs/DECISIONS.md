# Architectural & Product Decisions (`docs/DECISIONS.md`)

All autonomous defaults chosen where the specification left room for engineering judgment are recorded below.

## D-01: Multi-Agent Model Assignment (Section 0 & 8)
- **Context:** Section 0 specifies working as three parallel agents (Claude, GPT, Gemini) and states: *"If a model is missing from the model picker, give its workstream to the closest available one."*
- **Decision:** Defined three role-specialized subagents (`claude-shell-hero`, `gpt-content-practice`, `gemini-grading-storage`) running on `inherit` inside isolated git worktrees, plus `browser` (`flash`) and Playwright for end-to-end verification.

## D-02: Reference Video Visual System Mapping (Section 3)
- **Decision:** Strictly monochrome (`#FFFFFF`, `#0A0A0A`, `#6B6B6B`, `#EDEDED`, `#F6F6F6`, `#EEEEEE`) inside a large rounded frame over `#EDEDED` canvas, with semantic muted green/amber/red restricted exclusively to grading feedback highlights and band deltas.

## D-03: Plus Jakarta Sans Bold 3D Facetype Generation (Section 4)
- **Decision:** Generated `public/fonts/PlusJakartaSans-Bold.typeface.json` via `opentype.js` (`scripts/build-facetype.mjs`) with an ErrorBoundary fallback to layered `drei <Text>` planes.

## D-04: Gemini Default Model, Shared Rate Limiter & Offline Test Determinism
- **Decision:** Server-only `GEMINI_API_KEY` and `GEMINI_MODEL` (default `'gemini-2.5-pro'`). `/api/grade`, `/api/lab/paragraph` (`temperature: 0.6`), and `/api/lab/more` share the sliding-window rate limiter (`src/lib/grading/rate-limiter.ts`). When `GRADE_MOCK_MODE=deterministic` is set in automated Vitest/Playwright runs, endpoints execute real deterministic evaluators with exact substring quote verification and string-searched `collocationsUsed`.

## D-05: Browser Storage Strategy
- **Decision:** `IndexedDB` (`nxh-ielts-db`) with transparent `localStorage` fallback for graded attempts, per-prompt essay drafts (`nxh-ielts-draft:<id>`), Idea Lab saved collocations, hidden unnatural items, per-topic selected ideas, and locally generated Idea Lab items.

## D-06: Change Request 001 — Three-Page Flow & Cross-Linking
- **Context:** CR-001 restructures the studio into 3 pages: Page 1 Hero (handing off on scroll to `#lab`), Page 2 Idea Lab (`#lab`), and Page 3 Practice Book (`#task1`, `#task2`).
- **Decision:**
  - TopNav shows Logo left, `"Idea Lab"` (`#lab`) and `"Practice"` (`#practice-book`) links, and black pill `"Start writing"` opening `#task2`.
  - Clicking `"Write my own version"` in Idea Lab invokes `openTask2FromLab(brief)` in `studioStore`, scrolling to Page 3, flipping the book to `#task2`, matching the selected Task 2 topic/prompt (or activating custom question mode if the user pasted a custom prompt), and pinning chosen ideas + collocations beside the editor.
  - Preserved `RevisionStudio` (*Sửa để nâng band*) inside `FeedbackPanel` alongside the new `PostGradingNextBar` (`Next task`, `Same type`, `Random`, `Different type`) so learners can either revise the same essay for a higher band or move seamlessly to a fresh prompt.

## D-07: Change Request 001 — Complete Pre-Built Language Bank + Two-Pass Generator Script
- **Context:** CR-001 Section 2.2/6 requires 10 topics with >=30 collocations (>=4 sub-themes) and >=12 ideas each, plus `scripts/generate-language-bank.ts` with a two-pass Gemini review workflow.
- **Decision:** Shipped all **300+ natural collocations and 120+ defensible ideas** directly in `src/data/lab/*.json` (10+ `reviewed: true` core seeds + 20+ `reviewed: false` curated expansion items per topic so `"AI draft"` badges and `"Report unnatural"` work immediately out-of-the-box without requiring a pre-run CLI step), alongside the full two-pass `scripts/generate-language-bank.ts` CLI tool.

## D-08: Change Request 001 — Real-Exam Process SVG Scale & Legibility (`>= 12px` at `1440px`)
- **Context:** Section 4.3 specifies `viewBox="0 0 1200 800"` and Section 4.4 requires rendered `<text>` of at least `12px` at `1440px` viewport width with zero label overlaps and zero connector-label crossings.
- **Decision:** Rendered Task 1 visuals in a full-width showcase frame above/across the workspace (`~760–820px` rendered width inside the Right Leaf at `1440px` desktop viewport) and sized SVG labels at `20–23` viewBox units (`~13.5–15.5px` rendered CSS px at `1440px`), verified automatically by `scripts/verify-process-diagrams.ts` and Playwright bounding-box checks at `1440px` and `390px`.
