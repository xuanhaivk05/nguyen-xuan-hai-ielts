# Nguyen Xuan Hai IELTS

A personal, single-user IELTS Writing Task 1 & Task 2 practice studio featuring an extruded 3D Hero, an interactive 3D-perspective Practice Book with realistic page flips, 51+ original exam-style prompts, monochrome data visualisations, local browser persistence, and strict rubric-aligned Gemini grading.

## Setup in 5 Steps

1. **Install Node.js & `pnpm`** — Ensure Node.js 20+ and `pnpm` are installed (`npm install -g pnpm`).
2. **Install dependencies** — Run `pnpm install` in the project root.
3. **Configure Gemini API credentials** — Copy `.env.example` to `.env.local` and set your server-side `GEMINI_API_KEY` (and optional `GEMINI_MODEL`, defaulting to `gemini-2.5-pro`). Never prefix credentials with `NEXT_PUBLIC_`.
4. **Start the studio** — Run `pnpm dev` and open [http://localhost:3000](http://localhost:3000).
5. **Verify quality & tests** — Run `pnpm test` for unit & schema tests, `pnpm build` for the production build, and `pnpm e2e` for Playwright end-to-end checks.

## Optional: Importing Your Own Prompts

Add recent IELTS questions from a `.json` or `.csv` file (validated against the Zod schemas in `src/types/contracts.ts`):

```bash
pnpm import-prompts --task task2 --file ./my-prompts.json
```

## Architecture & Privacy

- **Single-user, local-first:** Essays, drafts, and graded attempts are stored locally in your browser (`IndexedDB` with `localStorage` fallback).
- **Server-only grading:** `POST /api/grade` invokes `@google/genai` strictly on the server with a 60-second timeout, sliding-window rate limiting, and Zod schema validation.
- **Disclaimer:** All scores and band-up suggestions are AI estimates for self-study, not official IELTS scores.
