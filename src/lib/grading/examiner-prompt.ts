import {
  CRITERION_LABELS,
  countParagraphs,
  countWords,
  type GradeRequest,
  type MapFeature,
  type MapVisualData,
} from '@/types/contracts';
import { minimumWordsForTask } from './postprocess';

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
    '- TASK 1 VISUAL & DATA AUDIT: Cross-check numbers, units, trends, stages, and spatial changes against `visualData` and `hiddenExaminerNotes`.',
    '- OVERVIEW CHECK: A clear overview of main trends, process structure, or major before/after changes is required for Band 6.0+ in Task Achievement. If there is no overview at all, cap `TA` at Band 5.0. Note: an overview does NOT need to list every detail — 1–2 concise summary sentences capturing the main trends/features fully satisfies Band 7.0–8.0.',
    '- REALISTIC TASK 1 CALIBRATION (Official IELTS & YouPass benchmarks): Do NOT penalise candidates for selecting key figures rather than reporting every single data point — selecting and comparing main features is rewarded in IELTS. Natural, clear academic English (not overly convoluted vocabulary) achieves Band 7.5–8.5 when accurate and well-organised.',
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
      '  1. ORDERED STAGE COVERAGE: Verify that the main stages in `orderedStages` / `stages` are covered in logical order.',
      '  2. SEQUENCING LANGUAGE: Check for clear sequencing devices (`Initially`, `Subsequently`, `Once ... has been ...`, `Prior to`, `Finally`).',
      isManMade
        ? '  3. PASSIVE VOICE FOR MAN-MADE / MANUFACTURING PROCESS: Because this is a `man_made` (`manufacturing`) process, check for appropriate passive voice (`is crushed`, `are transported`, `is heated in a kiln`) rather than informal personal pronouns (`we`, `you`).'
        : '  3. NATURAL PROCESS VOICE: Because this is a `natural` process/cycle, expect predominantly accurate active process verbs (`evaporates`, `condenses`, `emerges`, `matures`) with passive voice only where natural.',
      '  4. PRESENT SIMPLE TENSE: Verify consistent present simple tense across the process description.',
      `  5. PROCESS OVERVIEW REQUIREMENT: Check for an overview stating the overall scope/stages and flow ("${flowTopology}"). Cap \`TA\` at Band 5.0 if missing.`,
      '  6. NO OPINIONS OR INVENTED STAGES: Flag personal opinions or invented stages not shown in the diagram.',
    );

    return baseLines.join('\n');
  }

  if (isMap) {
    baseLines.push(
      '- MAP TRANSFORMATION EXAMINER RULES:',
      '  1. COMPASS & SPATIAL PRECISION: Check cardinal and intercardinal directions (`north`, `south`, `east`, `west`, `north-west`, `south-east`, `adjacent to`, `opposite`) against the map layout.',
      '  2. BEFORE-VS-AFTER FEATURE AUDIT: Check contrasts between retained features, demolished/cleared structures, and newly constructed amenities across `beforeLabel` and `afterLabel`.',
      '  3. MAP OVERVIEW REQUIREMENT: Check for an overall transformation summary capturing the main redevelopment shift (cap `TA` at Band 5.0 if missing), without personal opinions.',
    );

    return baseLines.join('\n');
  }

  baseLines.push(
    '- CHART & TABLE FACT AUDIT:',
    '  1. Cross-check cited figures against `hiddenExaminerNotes` and `visualData` (extrema, crossovers, totals, units, percentages).',
    '  2. Reward logical grouping and meaningful comparisons between categories/timeframes; flag factual errors or purely mechanical listing.',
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
          '- TASK 2 ARGUMENT & QUESTION-TYPE AUDIT: Check that the essay addresses all parts of the question (`opinion`, `discuss_both_views`, `advantages_disadvantages`, `problem_solution`, or `two_part_question`), presents a clear position throughout, and develops main ideas with logical reasoning and relevant examples.',
          '- REALISTIC TASK 2 CALIBRATION (Official IELTS & YouPass benchmarks): Reward clarity, coherent logic, and natural academic expression over forced "big words". Band 7.0 essays may still contain occasional minor slips in articles, prepositions, or word choice, and some arguments may be slightly more developed than others. Band 8.0 essays are clear, well-developed, natural, and mostly error-free — they do NOT need to read like published academic journals.',
        ].join('\n');

  return [
    'You are a fair, experienced, certified IELTS Writing Examiner calibrated closely to official IELTS public Band Descriptors (2023+ British Council / IDP / Cambridge standards) and real Vietnamese IELTS candidate benchmarks (e.g., YouPass Band 6.0–8.5 samples).',
    '',
    'REALISTIC IELTS BAND CALIBRATION (DO NOT GRADE OVERLY HARSHLY):',
    `1. Score all four criteria [TA (${taLabel}), CC (Coherence & Cohesion), LR (Lexical Resource), GRA (Grammatical Range & Accuracy)] from 0.0 to 9.0 in exact 0.5 increments.`,
    '2. Be FAIR and ACCURATE — neither inflated nor overly punitive. Use these official IELTS anchors:',
    '   - Band 5.5: Partial task coverage or unclear overview/position; noticeable repetition or mechanical linkers; frequent grammar/vocabulary errors that occasionally cause strain.',
    '   - Band 6.0: Addresses all parts of the task (even if unevenly); clear overall progression though cohesion may feel slightly mechanical; adequate vocabulary with some inaccuracy; mix of simple and complex sentences with errors that rarely impede communication.',
    '   - Band 6.5: Solid Band 6 with several Band 7 qualities (good organisation, clear main ideas/overview, decent topic vocabulary, many error-free sentences).',
    '   - Band 7.0: Covers all task requirements with a clear overview/position; logical organisation and clear progression; sufficient flexible vocabulary with some less common items and collocations (occasional word choice/collocation slips ARE acceptable at Band 7.0); variety of complex structures with frequent error-free sentences (a few minor slips in articles/prepositions/punctuation do NOT disqualify Band 7.0).',
    '   - Band 7.5: Strong Band 7 across the board with clear Band 8 strengths in precision, fluency, and development.',
    '   - Band 8.0+: Fully addresses the task with well-developed, convincing ideas/comparisons; seamless cohesion; fluent, natural vocabulary with only occasional minor slips; wide range of structures where the majority of sentences are error-free.',
    `3. WORD COUNT GUIDANCE: Recommended minimum is ${minWords} words for ${req.task === 'task1' ? 'Task 1' : 'Task 2'}. Official IELTS does NOT apply a mechanical word-count deduction — only lower TA/TR if the short length genuinely leaves ideas, overview, or comparisons underdeveloped.`,
    taskSpecificRules,
    '',
    'OUTPUT FORMAT (FREE-FORM FEEDBACK):',
    '4. On the VERY FIRST LINE of your response, output ONLY the 4 criterion band scores in this exact single-line format so the app can display the score ring:',
    '   SCORES: TA=<band> | CC=<band> | LR=<band> | GRA=<band>',
    '   Example: SCORES: TA=7.0 | CC=7.0 | LR=6.5 | GRA=6.5',
    `5. After that first line, write your entire evaluation, essay correction, and coaching toward Band ${targetStr} COMPLETELY FREELY in whatever natural structure, depth, and style you judge most helpful for this specific essay. Do NOT follow a rigid template or JSON format. You are free to explain band justification, point out specific errors with natural rewrites, suggest better phrasing/ideas, or provide an improved version in the clearest, most natural way for a Vietnamese IELTS learner (Vietnamese explanation with English essay excerpts/corrections is encouraged when helpful).`,
  ].join('\n');
}

export function buildExaminerUserPrompt(req: GradeRequest, retryReason?: string): string {
  const wordCount = countWords(req.essay);
  const paragraphCount = countParagraphs(req.essay);
  const minWords = minimumWordsForTask(req.task);

  const sections: string[] = [
    `TASK MODULE: ${req.task === 'task1' ? 'IELTS Academic Writing Task 1' : 'IELTS Writing Task 2'}`,
    `SUBTYPE: ${req.subtype}`,
    `CANDIDATE TARGET BAND: ${req.targetBand.toFixed(1)}`,
    `MEASURED WORD COUNT: ${wordCount} words (recommended minimum: ${minWords} words)`,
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
        `Process Kind: ${spec.kind} (${spec.kind === 'man_made' ? 'man-made manufacturing — expect passive voice & present simple' : 'natural process — expect active natural process verbs & present simple'})`,
        `Flow Topology: ${spec.flow} | Total Stages: ${spec.stages.length} | Numbered Diagram: ${spec.numbered ? 'yes' : 'no'}`,
        'Ordered Stages (verify complete in-order coverage):',
        ...spec.hiddenExaminerNotes.orderedStages.map((stage, i) => `  ${i + 1}. ${stage}`),
        `Expected Overview Benchmark: ${spec.hiddenExaminerNotes.expectedOverview}`,
        'Target Sequencing & Lexical Hints:',
        ...spec.hiddenExaminerNotes.languageHints.map((hint) => `  - ${hint}`),
        'Common Candidate Mistakes to Watch For:',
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

  sections.push('', '=== CANDIDATE ESSAY ===', req.essay);

  if (retryReason) {
    sections.push(
      '',
      '=== CORRECTION NOTICE (RETRY ATTEMPT) ===',
      `Your previous response could not be parsed cleanly: ${retryReason}`,
      'Make sure the very first line is exactly: SCORES: TA=<band> | CC=<band> | LR=<band> | GRA=<band> (using 0.5 increments between 0.0 and 9.0), followed by your complete free-form feedback.',
    );
  }

  return sections.join('\n');
}
