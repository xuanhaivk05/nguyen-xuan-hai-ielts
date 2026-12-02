# Nguyen Xuan Hai IELTS

A personal, single-user IELTS Writing studio organised across three seamless stages — **Page 1: 3D Hero**, **Page 2: Idea Lab (`#lab`)**, and **Page 3: Pinned 3D Practice Book (`#task1`, `#task2`)** — with every essay and reference paragraph powered by Gemini.

## Setup in 5 Steps

1. **Install Node.js & `pnpm`** — Ensure Node.js 20+ and `pnpm` are installed (`npm install -g pnpm`).
2. **Install dependencies** — Run `pnpm install` in the project root.
3. **Configure Gemini API credentials** — Copy `.env.example` to `.env.local` and set your server-side `GEMINI_API_KEY` (and optional `GEMINI_MODEL`, defaulting to `gemini-2.5-pro`). Never prefix credentials with `NEXT_PUBLIC_`.
4. **Launch the studio** — Run `pnpm dev` and open [http://localhost:3000](http://localhost:3000).
5. **Run verification & E2E tests** — Run `pnpm test` (Vitest unit + schema + Process QA checks), `pnpm build` (production build), and `pnpm e2e` (Playwright end-to-end & `1440px`/`390px` Process SVG QA suite).

## Content & QA Scripts

- **Expand & audit the Idea Lab language bank (two-pass Gemini pipeline):**
  ```bash
  pnpm generate:lab
  ```
  Expands any topic in `src/data/lab/topics/*.json` to 30+ collocations and 12+ ideas (`reviewed: false`), then runs a second lexical-naturalness audit pass to remove unnatural items.
- **Verify all ProcessSpec SVG diagrams (geometry, word counts & `>=12px` legibility):**
  ```bash
  pnpm verify:process
  ```
- **Import custom IELTS prompts (JSON or RFC-4180 CSV):**
  ```bash
  pnpm import-prompts --task task2 --file ./my-prompts.json
  ```

## Architecture & Privacy

- **Single-user, local-first:** Drafts, saved collocations, selected ideas, and graded essay attempts stay locally in your browser (`IndexedDB` + `localStorage` fallback).
- **Server-only Gemini routes:** `/api/grade`, `/api/lab/paragraph`, and `/api/lab/more` invoke `@google/genai` strictly on the server with shared sliding-window rate limiting, 60-second timeouts, Zod validation, and exact substring quote verification.
- **Honest academic use:** Grading outputs are AI estimates rather than official IELTS scores, and Idea Lab reference paragraphs are strictly structural models to rewrite in your own words.
