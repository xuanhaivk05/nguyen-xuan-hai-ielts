import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildNeutralProcessAriaLabel } from '../src/features/task1/process/ProcessDiagram';
import {
  boxesOverlap,
  computeProcessLayout,
  countLabelWords,
  DESKTOP_MIN_SVG_WIDTH_PX,
  PROCESS_VIEWBOX_H,
  PROCESS_VIEWBOX_W,
  segmentIntersectsBox,
} from '../src/features/task1/process/processGeometry';
import {
  ProcessSpecSchema,
  Task1PromptItemSchema,
  type ProcessSpec,
  type Task1PromptItem,
} from '../src/types/contracts';

export interface ProcessDiagramIssue {
  specId: string;
  code:
    | 'SCHEMA_ERROR'
    | 'DUPLICATE_STAGE_ID'
    | 'DUPLICATE_GRID_CELL'
    | 'INVALID_CONNECTOR_ENDPOINT'
    | 'INVALID_CALLOUT_STAGE'
    | 'WORD_COUNT_EXCEEDED'
    | 'FONT_TOO_SMALL'
    | 'OUT_OF_VIEWBOX'
    | 'BOX_OVERLAP'
    | 'CONNECTOR_INTERSECTION'
    | 'ARIA_LEAK';
  message: string;
}

export interface SingleProcessVerificationResult {
  specId: string;
  valid: boolean;
  stageCount: number;
  connectorCount: number;
  calloutCount: number;
  minRenderedFontPxAt720: number;
  issues: ProcessDiagramIssue[];
}

export interface ProcessDatasetVerificationSummary {
  valid: boolean;
  totalTasks: number;
  manMadeCount: number;
  naturalCount: number;
  linearCount: number;
  cycleOrBranchedCount: number;
  unnumberedCount: number;
  numberedCount: number;
  withCalloutsCount: number;
  datasetIssues: string[];
  diagramResults: SingleProcessVerificationResult[];
}

export function verifySingleProcessSpec(
  spec: ProcessSpec,
  title?: string,
): SingleProcessVerificationResult {
  const issues: ProcessDiagramIssue[] = [];

  const parsed = ProcessSpecSchema.safeParse(spec);
  if (!parsed.success) {
    issues.push({
      specId: spec.id ?? 'unknown',
      code: 'SCHEMA_ERROR',
      message: parsed.error.message,
    });
    return {
      specId: spec.id ?? 'unknown',
      valid: false,
      stageCount: spec.stages?.length ?? 0,
      connectorCount: spec.connectors?.length ?? 0,
      calloutCount: spec.callouts?.length ?? 0,
      minRenderedFontPxAt720: 0,
      issues,
    };
  }

  const stageIds = new Set<string>();
  const gridCells = new Set<string>();

  for (const stage of spec.stages) {
    if (stageIds.has(stage.id)) {
      issues.push({
        specId: spec.id,
        code: 'DUPLICATE_STAGE_ID',
        message: `Duplicate stage id "${stage.id}".`,
      });
    }
    stageIds.add(stage.id);

    const cellKey = `${stage.col}:${stage.row}`;
    if (gridCells.has(cellKey)) {
      issues.push({
        specId: spec.id,
        code: 'DUPLICATE_GRID_CELL',
        message: `Multiple stages occupy grid cell (${stage.col}, ${stage.row}).`,
      });
    }
    gridCells.add(cellKey);

    const words = countLabelWords(stage.label);
    if (words < 1 || words > 5) {
      issues.push({
        specId: spec.id,
        code: 'WORD_COUNT_EXCEEDED',
        message: `Stage "${stage.id}" label "${stage.label}" has ${words} words (must be 1..5).`,
      });
    }
  }

  for (const [idx, conn] of spec.connectors.entries()) {
    if (!stageIds.has(conn.from) || !stageIds.has(conn.to) || conn.from === conn.to) {
      issues.push({
        specId: spec.id,
        code: 'INVALID_CONNECTOR_ENDPOINT',
        message: `Connector #${idx} has invalid endpoints "${conn.from}" -> "${conn.to}".`,
      });
    }
    if (conn.label !== undefined) {
      const words = countLabelWords(conn.label);
      if (words < 1 || words > 5) {
        issues.push({
          specId: spec.id,
          code: 'WORD_COUNT_EXCEEDED',
          message: `Connector #${idx} label "${conn.label}" has ${words} words (must be 1..5).`,
        });
      }
    }
  }

  for (const [idx, callout] of (spec.callouts ?? []).entries()) {
    if (!stageIds.has(callout.stageId)) {
      issues.push({
        specId: spec.id,
        code: 'INVALID_CALLOUT_STAGE',
        message: `Callout #${idx} references missing stageId "${callout.stageId}".`,
      });
    }
    const words = countLabelWords(callout.text);
    if (words < 1 || words > 5) {
      issues.push({
        specId: spec.id,
        code: 'WORD_COUNT_EXCEEDED',
        message: `Callout #${idx} text "${callout.text}" has ${words} words (must be 1..5).`,
      });
    }
  }

  // Verify neutral aria-label never leaks ordered stages
  const aria = buildNeutralProcessAriaLabel(title, spec.id).toLowerCase();
  const leakedStages = spec.stages.filter(
    (s) => s.label.length >= 6 && aria.includes(s.label.toLowerCase()),
  );
  if (leakedStages.length >= 2) {
    issues.push({
      specId: spec.id,
      code: 'ARIA_LEAK',
      message: `aria-label "${aria}" leaks stage labels.`,
    });
  }

  if (
    issues.some(
      (i) => i.code === 'INVALID_CONNECTOR_ENDPOINT' || i.code === 'INVALID_CALLOUT_STAGE',
    )
  ) {
    return {
      specId: spec.id,
      valid: false,
      stageCount: spec.stages.length,
      connectorCount: spec.connectors.length,
      calloutCount: spec.callouts?.length ?? 0,
      minRenderedFontPxAt720: 0,
      issues,
    };
  }

  const layout = computeProcessLayout(spec);
  const scaleAt720 = DESKTOP_MIN_SVG_WIDTH_PX / PROCESS_VIEWBOX_W; // 720 / 1200 = 0.6
  let minFontUnits = Number.POSITIVE_INFINITY;

  // Check viewBox bounds and minimum font size >= 12px at 720px CSS width
  for (const tb of layout.allTextBoxes) {
    const fSize = tb.fontSize ?? 0;
    if (fSize < minFontUnits) minFontUnits = fSize;
    const renderedPx = fSize * scaleAt720;
    if (renderedPx < 12 - 1e-6) {
      issues.push({
        specId: spec.id,
        code: 'FONT_TOO_SMALL',
        message: `Text box "${tb.id}" renders at ${renderedPx.toFixed(2)}px (< 12px) at ${DESKTOP_MIN_SVG_WIDTH_PX}px desktop width.`,
      });
    }
    if (tb.x1 < 0 || tb.y1 < 0 || tb.x2 > PROCESS_VIEWBOX_W || tb.y2 > PROCESS_VIEWBOX_H) {
      issues.push({
        specId: spec.id,
        code: 'OUT_OF_VIEWBOX',
        message: `Text box "${tb.id}" (${tb.x1},${tb.y1})-(${tb.x2},${tb.y2}) overflows 1200x800 viewBox.`,
      });
    }
  }

  // Check zero pairwise overlap among all text/label/callout boxes
  for (let i = 0; i < layout.allTextBoxes.length; i++) {
    for (let j = i + 1; j < layout.allTextBoxes.length; j++) {
      const boxA = layout.allTextBoxes[i]!;
      const boxB = layout.allTextBoxes[j]!;
      if (boxesOverlap(boxA, boxB, 1)) {
        issues.push({
          specId: spec.id,
          code: 'BOX_OVERLAP',
          message: `Overlapping text boxes "${boxA.id}" ("${boxA.text ?? ''}") and "${boxB.id}" ("${boxB.text ?? ''}").`,
        });
      }
    }
  }

  // Also check that no stage_label, callout, or connector_label overlaps any stage_icon
  const iconBoxes = layout.stages.map((s) => s.iconBox);
  const nonBadgeTextBoxes = layout.allTextBoxes.filter((b) => b.kind !== 'stage_step_badge');
  for (const tb of nonBadgeTextBoxes) {
    for (const iconBox of iconBoxes) {
      if (boxesOverlap(tb, iconBox, 1)) {
        issues.push({
          specId: spec.id,
          code: 'BOX_OVERLAP',
          message: `Label box "${tb.id}" ("${tb.text ?? ''}") overlaps stage icon "${iconBox.id}".`,
        });
      }
    }
  }

  // Check zero connector segments intersecting any unrelated label, callout, or stage icon
  for (const conn of layout.connectors) {
    for (const seg of conn.segments) {
      for (const tb of layout.allTextBoxes) {
        // A connector's own optional label pill sits on that connector by design
        if (tb.kind === 'connector_label' && tb.ownerId === conn.id) continue;
        // Step badge at corner of from/to stage is allowed only if segment doesn't cross it
        if (segmentIntersectsBox(seg, tb, 0.5)) {
          issues.push({
            specId: spec.id,
            code: 'CONNECTOR_INTERSECTION',
            message: `Connector "${conn.id}" (${conn.connector.from}->${conn.connector.to}) intersects text box "${tb.id}" ("${tb.text ?? ''}").`,
          });
        }
      }

      for (const iconBox of iconBoxes) {
        if (iconBox.ownerId === conn.connector.from || iconBox.ownerId === conn.connector.to) {
          // Ensure segment does not slice through the interior of its own endpoint icon
          if (segmentIntersectsBox(seg, iconBox, -3)) {
            issues.push({
              specId: spec.id,
              code: 'CONNECTOR_INTERSECTION',
              message: `Connector "${conn.id}" slices inside endpoint stage icon "${iconBox.id}".`,
            });
          }
        } else if (segmentIntersectsBox(seg, iconBox, 1)) {
          issues.push({
            specId: spec.id,
            code: 'CONNECTOR_INTERSECTION',
            message: `Connector "${conn.id}" (${conn.connector.from}->${conn.connector.to}) crosses unrelated stage icon "${iconBox.id}".`,
          });
        }
      }
    }
  }

  const minRenderedFontPxAt720 = Number.isFinite(minFontUnits)
    ? Math.round(minFontUnits * scaleAt720 * 100) / 100
    : 0;

  return {
    specId: spec.id,
    valid: issues.length === 0,
    stageCount: spec.stages.length,
    connectorCount: spec.connectors.length,
    calloutCount: spec.callouts?.length ?? 0,
    minRenderedFontPxAt720,
    issues,
  };
}

export function verifyProcessDataset(
  items: readonly Task1PromptItem[],
): ProcessDatasetVerificationSummary {
  const datasetIssues: string[] = [];
  const processItems = items.filter((item) => item.type === 'process');

  if (processItems.length < 12) {
    datasetIssues.push(`Expected at least 12 process tasks, found ${processItems.length}.`);
  }

  const specs: { spec: ProcessSpec; title: string }[] = [];

  for (const item of processItems) {
    const parsedItem = Task1PromptItemSchema.safeParse(item);
    if (!parsedItem.success) {
      datasetIssues.push(
        `Task "${item.id}" failed Task1PromptItemSchema: ${parsedItem.error.message}`,
      );
      continue;
    }
    if (item.visual.kind !== 'process' || !item.visual.spec) {
      datasetIssues.push(`Process task "${item.id}" is missing visual.spec.`);
      continue;
    }
    specs.push({ spec: item.visual.spec, title: item.visual.title });
  }

  const total = specs.length;
  const manMadeCount = specs.filter((s) => s.spec.kind === 'man_made').length;
  const naturalCount = specs.filter((s) => s.spec.kind === 'natural').length;
  const linearCount = specs.filter((s) => s.spec.flow === 'linear').length;
  const cycleOrBranchedCount = specs.filter(
    (s) => s.spec.flow === 'cycle' || s.spec.flow === 'branched',
  ).length;
  const unnumberedCount = specs.filter((s) => !s.spec.numbered).length;
  const numberedCount = specs.filter((s) => s.spec.numbered).length;
  const withCalloutsCount = specs.filter((s) => (s.spec.callouts?.length ?? 0) > 0).length;

  if (total > 0) {
    const manMadeRatio = manMadeCount / total;
    if (manMadeRatio < 0.6 || manMadeRatio > 0.8) {
      datasetIssues.push(
        `Man-made ratio ${(manMadeRatio * 100).toFixed(1)}% outside ~70%/30% target band [60%, 80%].`,
      );
    }

    const linearRatio = linearCount / total;
    if (linearRatio < 0.55 || linearRatio > 0.8) {
      datasetIssues.push(
        `Linear flow ratio ${(linearRatio * 100).toFixed(1)}% outside ~70%/30% target band [55%, 80%].`,
      );
    }

    const unnumberedRatio = unnumberedCount / total;
    if (unnumberedRatio < 0.5 || unnumberedRatio > 0.72) {
      datasetIssues.push(
        `Unnumbered ratio ${(unnumberedRatio * 100).toFixed(1)}% outside ~60%/40% target band [50%, 72%].`,
      );
    }

    const calloutRatio = withCalloutsCount / total;
    if (calloutRatio < 0.2 || calloutRatio > 0.5) {
      datasetIssues.push(
        `Callout task ratio ${(calloutRatio * 100).toFixed(1)}% outside ~1/3 target band [20%, 50%].`,
      );
    }
  }

  const diagramResults = specs.map(({ spec, title }) => verifySingleProcessSpec(spec, title));
  const allDiagramsValid = diagramResults.every((r) => r.valid);

  return {
    valid: datasetIssues.length === 0 && allDiagramsValid,
    totalTasks: total,
    manMadeCount,
    naturalCount,
    linearCount,
    cycleOrBranchedCount,
    unnumberedCount,
    numberedCount,
    withCalloutsCount,
    datasetIssues,
    diagramResults,
  };
}

const isDirectExecution =
  typeof process !== 'undefined' &&
  Array.isArray(process.argv) &&
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isDirectExecution) {
  const scriptDir = path.dirname(fileURLToPath(import.meta.url));
  const processJsonPath = path.resolve(scriptDir, '..', 'src', 'data', 'task1', 'process.json');
  const fallbackJsonPath = path.resolve(scriptDir, '..', 'src', 'data', 'task1.json');

  const targetPath = fs.existsSync(processJsonPath) ? processJsonPath : fallbackJsonPath;
  const rawItems = JSON.parse(fs.readFileSync(targetPath, 'utf8')) as Task1PromptItem[];
  const summary = verifyProcessDataset(rawItems);

  console.log(
    `[Process QA] Checked ${summary.totalTasks} process diagrams from ${path.relative(process.cwd(), targetPath)}`,
  );
  console.log(
    `  Distribution: ${summary.manMadeCount} man-made / ${summary.naturalCount} natural | ${summary.linearCount} linear / ${summary.cycleOrBranchedCount} cycle+branched | ${summary.unnumberedCount} unnumbered / ${summary.numberedCount} numbered | ${summary.withCalloutsCount} with callouts`,
  );

  for (const res of summary.diagramResults) {
    const status = res.valid ? 'PASS' : 'FAIL';
    console.log(
      `  [${status}] ${res.specId}: ${res.stageCount} stages, ${res.connectorCount} connectors, ${res.calloutCount} callouts, min font @720px = ${res.minRenderedFontPxAt720}px`,
    );
    for (const issue of res.issues) {
      console.error(`    - [${issue.code}] ${issue.message}`);
    }
  }

  for (const dsIssue of summary.datasetIssues) {
    console.error(`  [DATASET FAIL] ${dsIssue}`);
  }

  if (!summary.valid) {
    process.exit(1);
  }
  console.log(
    '[Process QA] All process diagram geometry, legibility, and distribution gates PASSED.',
  );
}
