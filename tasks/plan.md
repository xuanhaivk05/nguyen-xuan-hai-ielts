# Implementation Plan & Task Breakdown: Nguyen Xuan Hai IELTS

Source spec: `AGENTS.md` & Artifact `implementation_plan.md`

## Phase 0: Foundation (Claude Role — Sequential)
- [x] Initialize git repo (`main`), `pnpm`, `AGENTS.md`, `docs/DECISIONS.md`, `docs/CONTRACT_CHANGES.md`, `.env.example`
- [x] Author `src/types/contracts.ts` with all Task 1, Task 2, Grading, and Component contracts
- [x] Author Tailwind v4 monochrome tokens (`src/app/globals.css`), stub modules, and mock `POST /api/grade`
- [ ] Generate `public/fonts/PlusJakartaSans-Bold.typeface.json`, verify `pnpm test` and `pnpm build`, and commit Phase 0

## Phase 1: Parallel Workstreams (3 Isolated Git Worktrees)
- [ ] **Stream A (`feat/shell-hero` — Claude):** Rounded shell, minimal nav, 3D Hero (`Text3D` + `<= 5` 3D monochrome accents + static `<h1>` + DPR cap 1.75 + off-screen pause + reduced motion), sticky 3D Practice Book with spine-hinged page flip (click, keyboard, corner drag, `#task1`/`#task2` hash sync, mobile single-leaf flip)
- [ ] **Stream B (`feat/content-practice` — GPT):** 21+ original Task 1 prompts (`src/data/task1.json`), monochrome Chart.js hatch/dash renderer, original SVG natural/manufacturing Process diagrams, original SVG Before/After Maps with compass & legend; 30 original Task 2 prompts (`src/data/task2.json`) across 10 topics with randomizers; shared `WritingWorkspace`; `scripts/import-prompts.ts`
- [ ] **Stream C (`feat/grading-storage` — Gemini):** Server-only `POST /api/grade` via `@google/genai` (`temperature: 0.2`, JSON schema, strict examiner prompt, Zod validation + 1 retry, rate limit, 60s timeout), `FeedbackPanel` (animated ring, 4 criteria cards, exact-quote inline highlights, vocab upgrades, paragraph feedback, top 3 priorities, band-up sample, AI disclaimer), IndexedDB/localStorage store & signature dark `ProgressHistory` panel

## Phase 2: Parallel Cross-Review
- [ ] **Review A (Gemini + Browser Agent):** Live browser walkthrough across Hero, Book flip, Task 1 all 7 types, Task 2 randomizers, Workspace & Grading
- [ ] **Review B (GPT Role):** Audit grading prompt, Zod schemas, IELTS band rounding, and 51+ dataset validity
- [ ] **Review C (Claude Role):** Audit performance, accessibility (`role=tablist`, keyboard, contrast, `prefers-reduced-motion`), and visual design fidelity to Section 3

## Phase 3: Manager Integration & Final QA
- [ ] Resolve all cross-review findings
- [ ] Pass `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`, `pnpm e2e`, and `gitleaks`
- [ ] Finalize 5-step `README.md`
