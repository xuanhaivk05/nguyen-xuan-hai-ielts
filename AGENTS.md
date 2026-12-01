# AGENTS.md — Nguyen Xuan Hai IELTS

## Mission
Build **Nguyen Xuan Hai IELTS**, a personal, single-user web app for practising IELTS Writing Task 1 and Task 2, with every essay graded by Gemini.

## Workflow & Ownership Rules
1. **Shared Files (Manager-Only after Phase 0):**
   - `package.json`, `pnpm-lock.yaml`, `tsconfig.json`, `next.config.ts`, `postcss.config.mjs`, `eslint.config.mjs`, `vitest.config.ts`, `playwright.config.ts`, `src/types/contracts.ts`, `docs/DECISIONS.md`.
   - Workers must request any contract changes by appending to `docs/CONTRACT_CHANGES.md`.
2. **Phase 1 Workstream Ownership:**
   - **Stream A (Claude — Shell, Hero & Book):** `src/app/layout.tsx`, `src/app/page.tsx`, `src/app/globals.css`, `src/components/ui/**`, `src/components/nav/**`, `src/features/hero/**`, `src/features/book/**`, `src/store/**`.
   - **Stream B (GPT — Content, Modules & Workspace):** `src/features/task1/**`, `src/features/task2/**`, `src/components/writing-workspace/**`, `src/data/**`, `src/lib/prompts/**`, `scripts/import-prompts.ts`.
   - **Stream C (Gemini — Grading, Feedback & History):** `src/app/api/grade/**`, `src/lib/grading/**`, `src/features/feedback/**`, `src/features/history/**`, `src/lib/storage/**`.
3. **Design Guardrails:**
   - Strictly monochrome (`#FFFFFF`, `#0A0A0A`, `#6B6B6B`, `#EDEDED`, `#F6F6F6`). Semantic muted green/amber/red are permitted **only** inside grading feedback highlights and score indicators.
   - Font: `Plus Jakarta Sans` via `next/font/google`; 3D Hero uses `public/fonts/PlusJakartaSans-Bold.typeface.json` with layered `<Text>` fallback.
   - Respect `prefers-reduced-motion: reduce` across 3D canvas and 3D book page flips.
4. **Security & Secrets:**
   - `GEMINI_API_KEY` and `GEMINI_MODEL` live exclusively in `.env.local` (server-side only, never `NEXT_PUBLIC_`).
