import { Type, type Schema } from '@google/genai';
import {
  CRITERION_KEYS,
  CRITERION_LABELS,
  ISSUE_CATEGORIES,
  countParagraphs,
  countWords,
  type GradeRequest,
  type MapFeature,
  type MapVisualData,
} from '@/types/contracts';
import { minimumWordsForTask } from './postprocess';

export const GRADE_RESPONSE_SCHEMA: Schema = {
  type: Type.OBJECT,
  description: 'Certified IELTS Writing Examiner structured band assessment and inline feedback.',
  required: [
    'overallBand',
    'criteria',
    'wordCount',
    'issues',
    'vocabularyUpgrades',
    'paragraphFeedback',
    'topPriorities',
    'bandUpSample',
  ],
  propertyOrdering: [
    'overallBand',
    'criteria',
    'wordCount',
    'lengthNote',
    'issues',
    'vocabularyUpgrades',
    'paragraphFeedback',
    'topPriorities',
    'bandUpSample',
  ],
  properties: {
    overallBand: {
      type: Type.NUMBER,
      minimum: 0,
      maximum: 9,
      description: 'Overall band score from 0.0 to 9.0 in 0.5 increments.',
    },
    criteria: {
      type: Type.ARRAY,
      minItems: '4',
      maxItems: '4',
      description: 'Exactly 4 criteria in order: TA, CC, LR, GRA.',
      items: {
        type: Type.OBJECT,
        required: ['key', 'band', 'strengths', 'weaknesses', 'toReachTarget'],
        properties: {
          key: {
            type: Type.STRING,
            format: 'enum',
            enum: [...CRITERION_KEYS],
            description: 'Criterion code: TA, CC, LR, or GRA.',
          },
          band: {
            type: Type.NUMBER,
            minimum: 0,
            maximum: 9,
            description: 'Criterion band score from 0.0 to 9.0 in exact 0.5 steps.',
          },
          strengths: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: 'Specific positive evidence observed in this essay.',
          },
          weaknesses: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: 'Specific limitations holding the band down.',
          },
          toReachTarget: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: 'Concrete steps required to reach the candidate targetBand.',
          },
        },
      },
    },
    wordCount: {
      type: Type.INTEGER,
      minimum: 0,
      description: 'Word count of the submitted essay.',
    },
    lengthNote: {
      type: Type.STRING,
      description:
        'Required when the essay is under minimum word count (<150 Task 1 / <250 Task 2), explaining the Task Achievement / Task Response penalty.',
    },
    issues: {
      type: Type.ARRAY,
      description:
        'Specific inline issues anchored to exact verbatim quotes copied character-for-character from the essay.',
      items: {
        type: Type.OBJECT,
        required: ['quote', 'suggestion', 'category', 'explanation'],
        properties: {
          quote: {
            type: Type.STRING,
            description:
              'EXACT verbatim substring copied character-for-character (including case and punctuation) from the candidate essay.',
          },
          suggestion: {
            type: Type.STRING,
            description: 'Corrected or upgraded replacement for the quoted span.',
          },
          category: {
            type: Type.STRING,
            format: 'enum',
            enum: [...ISSUE_CATEGORIES],
            description: 'Diagnostic category of the issue.',
          },
          explanation: {
            type: Type.STRING,
            description:
              'Brief examiner explanation of why this hurts the band and why the fix improves it.',
          },
        },
      },
    },
    vocabularyUpgrades: {
      type: Type.ARRAY,
      description:
        'Targeted lexical upgrades moving repetitive or basic phrasing toward targetBand.',
      items: {
        type: Type.OBJECT,
        required: ['original', 'alternatives', 'note'],
        properties: {
          original: {
            type: Type.STRING,
            description: 'Word or phrase used in the candidate essay.',
          },
          alternatives: {
            type: Type.ARRAY,
            minItems: '2',
            items: { type: Type.STRING },
            description: 'Natural, higher-band academic alternatives.',
          },
          note: {
            type: Type.STRING,
            description:
              'Collocation and register guidance so the candidate uses alternatives accurately.',
          },
        },
      },
    },
    paragraphFeedback: {
      type: Type.ARRAY,
      description: 'Paragraph-by-paragraph structural and rhetorical commentary.',
      items: {
        type: Type.OBJECT,
        required: ['paragraph', 'comment'],
        properties: {
          paragraph: {
            type: Type.INTEGER,
            minimum: 1,
            description: '1-based paragraph index matching the candidate essay.',
          },
          comment: {
            type: Type.STRING,
            description: 'Examiner assessment of this paragraph.',
          },
          rewrite: {
            type: Type.STRING,
            description:
              'Optional Band-up model rewrite of this paragraph or its weak core sentences.',
          },
        },
      },
    },
    topPriorities: {
      type: Type.ARRAY,
      minItems: '3',
      maxItems: '3',
      items: { type: Type.STRING },
      description: 'Exactly 3 highest-leverage priorities to reach targetBand.',
    },
    bandUpSample: {
      type: Type.STRING,
      description:
        'A model paragraph demonstrating how this specific prompt should be handled at targetBand.',
    },
  },
};

function describeCompassSector(feature: Pick<MapFeature, 'x' | 'y'>): string {
  const vertical = feature.y < 36 ? 'north' : feature.y > 64 ? 'south' : '';
  const horizontal = feature.x < 36 ? 'west' : feature.x > 64 ? 'east' : '';
  if (vertical && horizontal) return `${vertical}-${horizontal}`;
  if (vertical) return vertical;
  if (horizontal) return horizontal;
  return 'centre';
}

function buildMapAuditSummaryLines(map: MapVisualData): string[] {
  const beforeByLabel = new Map<string, MapFeature>();
  const afterByLabel = new Map<string, MapFeature>();

  for (const f of map.beforeFeatures) {
    beforeByLabel.set(f.label.toLowerCase(), f);
  }
  for (const f of map.afterFeatures) {
    afterByLabel.set(f.label.toLowerCase(), f);
  }

  const retained: string[] = [];
  const demolishedOrReplaced: string[] = [];
  const newlyConstructed: string[] = [];

  for (const [key, bf] of beforeByLabel.entries()) {
    const af = afterByLabel.get(key);
    if (af) {
      const bSector = describeCompassSector(bf);
      const aSector = describeCompassSector(af);
      retained.push(
        bSector === aSector
          ? `${bf.label} (${bSector})`
          : `${bf.label} (shifted ${bSector} -> ${aSector})`,
      );
    } else {
      demolishedOrReplaced.push(`${bf.label} (${describeCompassSector(bf)})`);
    }
  }

  for (const [key, af] of afterByLabel.entries()) {
    if (!beforeByLabel.has(key)) {
      newlyConstructed.push(`${af.label} (${describeCompassSector(af)})`);
    }
  }

  return [
    `Comparison Timeframes: "${map.beforeLabel}" -> "${map.afterLabel}"`,
    `Retained / Modified Features: ${retained.length > 0 ? retained.join('; ') : 'None identical'}`,
    `Demolished / Cleared Features (${map.beforeLabel} only): ${demolishedOrReplaced.length > 0 ? demolishedOrReplaced.join('; ') : 'None'}`,
    `Newly Constructed Features (${map.afterLabel} only): ${newlyConstructed.length > 0 ? newlyConstructed.join('; ') : 'None'}`,
  ];
}

function buildTask1SpecificRules(req: GradeRequest): string {
  const baseLines: string[] = [
    '- TASK 1 VISUAL & DATA AUDIT: Cross-examine every number, unit, trend, stage, and spatial change in the essay against `visualData` and `hiddenExaminerNotes`.',
    '- OVERVIEW GATEKEEPER: Band 6.0+ in Task Achievement requires a clear macro-level overview of main trends, process structure, or before/after spatial transformation. If there is NO clear overview (or only mechanical listing), cap `TA` at Band 5.0 or lower.',
  ];

  const isProcess = req.visualData?.kind === 'process' || req.subtype === 'process';
  const isMap = req.visualData?.kind === 'map' || req.subtype === 'map';

  if (isProcess) {
    const spec = req.visualData?.kind === 'process' ? req.visualData.spec : undefined;
    const isManMade =
      req.visualData?.kind === 'process'
        ? spec
          ? spec.kind === 'man_made'
          : req.visualData.variant === 'manufacturing'
        : true;
    const flowTopology =
      req.visualData?.kind === 'process'
        ? (spec?.flow ?? (req.visualData.isCyclic ? 'cycle' : 'linear'))
        : 'linear';

    baseLines.push(
      '- PROCESS DIAGRAM EXAMINER RULES (SECTION 4.4.4):',
      '  1. ORDERED STAGE COVERAGE: Verify that ALL stages in `orderedStages` / `stages` are covered in the exact logical order shown in the diagram. Penalise omitted stages or scrambled sequence.',
      '  2. SEQUENCING LANGUAGE: Require accurate, varied sequencing devices (`Initially`, `Subsequently`, `Once ... has been ...`, `Prior to`, `In the final stage`) rather than mechanical "First, Second, Then, Then" chains.',
      isManMade
        ? '  3. PASSIVE VOICE FOR MAN-MADE / MANUFACTURING PROCESS: Because this is a `man_made` (`manufacturing`) process, verify appropriate passive voice (`is crushed`, `are transported`, `is heated in a kiln`) and penalise informal active constructions or personal pronouns (`we`, `you`, `people put`).'
        : '  3. NATURAL PROCESS VOICE: Because this is a `natural` process/cycle, expect predominantly accurate active process verbs (`evaporates`, `condenses`, `emerges`, `matures`) with passive voice used only where grammatically natural, and penalise informal personal pronouns.',
      '  4. PRESENT SIMPLE TENSE: Verify that the present simple tense is sustained consistently across the process description.',
      `  5. PROCESS OVERVIEW REQUIREMENT: Require an explicit overview stating the total number of stages, the start-to-end transformation (or cycle loop), and whether the process is linear, cyclical, or branched (this diagram is "${flowTopology}"). Cap \`TA\` at Band 5.0 if missing.`,
      '  6. NO OPINIONS OR INVENTED STAGES: Strictly penalise any personal opinions, evaluative judgements, external causal speculation, or invented stages not shown in the diagram.',
    );

    return baseLines.join('\n');
  }

  if (isMap) {
    baseLines.push(
      '- MAP TRANSFORMATION EXAMINER RULES:',
      '  1. COMPASS & SPATIAL PRECISION: Audit cardinal and intercardinal directions (`north`, `south`, `east`, `west`, `north-west`, `south-east`, `adjacent to`, `opposite`) against the map compass and feature positions.',
      '  2. BEFORE-VS-AFTER FEATURE AUDIT: Verify accurate contrasts between retained features, demolished/cleared structures, and newly constructed amenities across `beforeLabel` and `afterLabel`, using precise passive change verbs (`was demolished`, `has been replaced by`, `was converted into`).',
      '  3. MAP OVERVIEW REQUIREMENT: Require a clear overall transformation summary capturing the primary redevelopment shift between the two maps (cap `TA` at Band 5.0 if missing), and penalise any personal opinions or speculation.',
    );

    return baseLines.join('\n');
  }

  baseLines.push(
    '- CHART & TABLE GROUND-TRUTH FACT AUDIT:',
    '  1. Explicitly cross-check every numerical claim in the candidate essay against the computed ground-truth `hiddenExaminerNotes` and `visualData` (highest/lowest extrema, crossovers, category totals, units, and pie 100% proportions).',
    '  2. Penalise factual inaccuracies, misread axes/units, conflating percentages with absolute figures, invented external causes/opinions, or mechanical sentence-by-sentence listing without cross-feature comparisons.',
  );

  return baseLines.join('\n');
}

export function buildExaminerSystemInstruction(req: GradeRequest): string {
  const taLabel = CRITERION_LABELS.TA[req.task];
  const minWords = minimumWordsForTask(req.task);
  const targetStr = req.targetBand.toFixed(1);

  const taskSpecificRules =
    req.task === 'task1'
      ? buildTask1SpecificRules(req)
      : [
          '- TASK 2 ARGUMENT & QUESTION-TYPE AUDIT: Verify that the essay directly answers the exact question subtype (`opinion`, `discuss_both_views`, `advantages_disadvantages`, `problem_solution`, or `two_part_question`).',
          '- Require a clear, consistent position throughout (where applicable) and fully extended, logically supported main body arguments rather than generalised assertions or memorised templates.',
          '- Penalise tangential paragraphs, one-sided coverage when two views/parts are asked, invented fake statistics/studies, or unclear conclusions.',
        ].join('\n');

  return [
    'You are a strict, conservative, certified Senior IELTS Writing Examiner.',
    'Assess the submitted response solely against the official public IELTS Writing Band Descriptors.',
    '',
    'CORE SCORING CALIBRATION:',
    `1. Score all four criteria in exact canonical order [TA (${taLabel}), CC (Coherence & Cohesion), LR (Lexical Resource), GRA (Grammatical Range & Accuracy)] from 0.0 to 9.0 in exact 0.5 increments (e.g., 5.0, 5.5, 6.0, 6.5, 7.0).`,
    '2. NEVER inflate scores. Band 7.0+ requires genuine control, frequent error-free complex clauses, precise collocations without awkwardness, cohesive progression without mechanical linkers, and complete task fulfilment.',
    `3. WORD LENGTH RULE: Minimum length is ${minWords} words for ${req.task === 'task1' ? 'Task 1' : 'Task 2'}. If the essay has fewer than ${minWords} words, penalise TA (${taLabel}) strictly in proportion to the shortfall and explain the exact penalty in \`lengthNote\`.`,
    taskSpecificRules,
    '',
    'TARGET-BAND COACHING & EXACT SUBSTRING HIGHLIGHT RULES:',
    `4. Calibrate every item in \`criteria[].toReachTarget\`, \`topPriorities\` (provide EXACTLY 3 highest-leverage priorities), and \`bandUpSample\` specifically toward helping this candidate bridge from their current performance to Band ${targetStr}.`,
    '5. CRITICAL INLINE QUOTE RULE: Every `issues[].quote` MUST be copied CHARACTER-FOR-CHARACTER (exact case, exact spacing, exact punctuation) as a contiguous substring from the candidate essay. Never paraphrase, truncate with "...", or alter a single character inside `quote`. Select 3 to 8 high-value diagnostic spans across grammar, vocabulary, cohesion, task, spelling, or punctuation.',
    '6. Return strictly valid JSON conforming to the provided response schema with no markdown code fences or extra commentary.',
  ].join('\n');
}

export function buildExaminerUserPrompt(req: GradeRequest, retryReason?: string): string {
  const wordCount = countWords(req.essay);
  const paragraphCount = countParagraphs(req.essay);
  const minWords = minimumWordsForTask(req.task);

  const paragraphs = req.essay
    .trim()
    .split(/\n\s*\n+/)
    .map((p) => p.trim())
    .filter(Boolean);

  const indexedParagraphs = paragraphs.map((p, idx) => `[Paragraph ${idx + 1}] ${p}`).join('\n\n');

  const sections: string[] = [
    `TASK MODULE: ${req.task === 'task1' ? 'IELTS Academic Writing Task 1' : 'IELTS Writing Task 2'}`,
    `SUBTYPE: ${req.subtype}`,
    `CANDIDATE TARGET BAND: ${req.targetBand.toFixed(1)}`,
    `MEASURED WORD COUNT: ${wordCount} words (minimum required: ${minWords} words; ${wordCount < minWords ? 'UNDER-LENGTH — apply official TA penalty and populate lengthNote' : 'meets minimum length'})`,
    `MEASURED PARAGRAPH COUNT: ${paragraphCount}`,
    '',
    '=== OFFICIAL PROMPT ===',
    req.prompt,
  ];

  if (req.task === 'task1' && req.visualData) {
    sections.push('', '=== TASK 1 STRUCTURED VISUAL DATA (GROUND TRUTH) ===');
    sections.push(JSON.stringify(req.visualData, null, 2));

    if (req.visualData.kind === 'process' && req.visualData.spec) {
      const spec = req.visualData.spec;
      sections.push(
        '',
        '=== PROCESS SPECIFICATION & STAGE AUDIT CHECKLIST (SECTION 4.4.4) ===',
        `Process Kind: ${spec.kind} (${spec.kind === 'man_made' ? 'man-made manufacturing — require passive voice & present simple' : 'natural process — require active natural process verbs & present simple'})`,
        `Flow Topology: ${spec.flow} | Total Stages: ${spec.stages.length} | Numbered Diagram: ${spec.numbered ? 'yes' : 'no'}`,
        'Ordered Stages (verify complete in-order coverage):',
        ...spec.hiddenExaminerNotes.orderedStages.map((stage, i) => `  ${i + 1}. ${stage}`),
        `Expected Overview Benchmark: ${spec.hiddenExaminerNotes.expectedOverview}`,
        'Target Sequencing & Lexical Hints:',
        ...spec.hiddenExaminerNotes.languageHints.map((hint) => `  - ${hint}`),
        'Common Candidate Mistakes to Penalise:',
        ...spec.hiddenExaminerNotes.commonMistakes.map((mistake) => `  - ${mistake}`),
      );
    }

    if (req.visualData.kind === 'map') {
      sections.push(
        '',
        '=== MAP BEFORE/AFTER SPATIAL AUDIT SUMMARY ===',
        ...buildMapAuditSummaryLines(req.visualData),
      );
    }
  }

  if (req.hiddenExaminerNotes && req.hiddenExaminerNotes.length > 0) {
    sections.push('', '=== EXAMINER VERIFICATION NOTES (COMPUTED GROUND-TRUTH FACTS) ===');
    for (const note of req.hiddenExaminerNotes) {
      sections.push(`- ${note}`);
    }
  }

  sections.push(
    '',
    '=== CANDIDATE ESSAY (VERBATIM — COPY issues[].quote EXACTLY FROM THIS BLOCK) ===',
    req.essay,
    '',
    '=== PARAGRAPH INDEX REFERENCE (FOR paragraphFeedback) ===',
    indexedParagraphs || '[Paragraph 1] (empty)',
  );

  if (retryReason) {
    sections.push(
      '',
      '=== URGENT SCHEMA CORRECTION NOTICE (RETRY ATTEMPT) ===',
      `Your previous output failed strict validation: ${retryReason}`,
      'Fix all schema issues immediately: ensure all 4 criteria [TA, CC, LR, GRA] are present, every band score is a 0.5-step number between 0 and 9, topPriorities contains 3 non-empty strings, and output ONLY raw valid JSON.',
    );
  }

  return sections.join('\n');
}
