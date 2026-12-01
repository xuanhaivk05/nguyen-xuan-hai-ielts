# Contract Change Log (`docs/CONTRACT_CHANGES.md`)

## CR-001 (Manager — Three-Page Restructure, Idea Lab, Task 1 Variety & ProcessSpec)
- **Added `ProcessSpec` & 48 Monochrome Line-Art Icon Contracts (`src/types/contracts.ts`):**
  - `PROCESS_ICON_NAMES` (48 uniform-stroke icon identifiers), `ProcessSpecStageSchema`, `ProcessSpecConnectorSchema`, `ProcessSpecCalloutSchema`, `ProcessExaminerNotesSchema`, and `ProcessSpecSchema`.
  - Extended `ProcessVisualDataSchema` with optional `spec?: ProcessSpec` so existing tests compile seamlessly while `<ProcessDiagram />` renders exam-fidelity `1200×800` SVG specifications.
- **Added Idea Lab & Paragraph Builder Contracts (`src/types/contracts.ts`):**
  - `CollocationItemSchema` (`id`, `topic`, `subTheme`, `phrase`, `pattern`, `meaningEn`, `meaningVi?`, `example`, `level`, `functionTag?`, `reviewed`).
  - `IdeaItemSchema` (`id`, `topic`, `side`, `headline`, `explanation`, `exampleAngle`, `linkedCollocationIds` [3..5], `questionTypes`, `reviewed`).
  - `LabParagraphRequestSchema` & `LabParagraphResultSchema` (`paragraphs[].parts` with exact-quote `PARAGRAPH_PART_LABELS`, server-derived `collocationsUsed`, `whyThisWorks`, `makeItYourOwn`, and `LAB_REFERENCE_DISCLAIMER`).
  - `LabMoreRequestSchema` & `LabMoreResultSchema` for `POST /api/lab/more`.
  - `PinnedLabBrief` and extended `Task2ModuleProps` / `Task1ModuleProps` (`pinnedLabBrief`, `onClearPinnedLabBrief`, `onSwitchToOtherModule`) + `openTask2FromLab` in `src/store/studioStore.ts`.
- **Added Post-Grading Revision Studio Hooks (`FeedbackPanelProps`):**
  - Added `onRegrade`, `isRegrading`, `regradeError`, `previousBand`, `applyQuoteFix`, and `replaceParagraph` to power post-grading iterative band-raising revisions alongside task-switching controls.
