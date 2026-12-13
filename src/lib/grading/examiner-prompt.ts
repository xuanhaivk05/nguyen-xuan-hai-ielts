import {
  CRITERION_LABELS,
  countWords,
  type GradeRequest,
  type MapFeature,
  type MapVisualData,
} from '@/types/contracts';

function describeCompassSector(feature: Pick<MapFeature, 'x' | 'y'>): string {
  const vertical = feature.y < 36 ? 'north' : feature.y > 64 ? 'south' : '';
  const horizontal = feature.x < 36 ? 'west' : feature.x > 64 ? 'east' : '';
  if (vertical && horizontal) return `${vertical}-${horizontal}`;
  if (vertical) return vertical;
  if (horizontal) return horizontal;
  return 'centre';
}

function buildMapContextLines(map: MapVisualData): string[] {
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
    `Removed / Replaced Features (${map.beforeLabel} only): ${demolishedOrReplaced.length > 0 ? demolishedOrReplaced.join('; ') : 'None'}`,
    `Newly Added Features (${map.afterLabel} only): ${newlyConstructed.length > 0 ? newlyConstructed.join('; ') : 'None'}`,
  ];
}

export function buildExaminerSystemInstruction(req: GradeRequest): string {
  const taLabel = CRITERION_LABELS.TA[req.task];
  const targetStr = req.targetBand.toFixed(1);

  const hasUploadedImage = req.task === 'task1' && Boolean(req.promptImage);
  const isCustomTask2 = req.task === 'task2' && req.subtype === 'custom';

  return [
    'You are an experienced, fair, and supportive IELTS Writing Examiner.',
    `Evaluate the user's ${req.task === 'task1' ? 'IELTS Academic Writing Task 1 report' : 'IELTS Writing Task 2 essay'} naturally and realistically using the official IELTS Writing Band Descriptors (TA/TR, CC, LR, GRA).`,
    ...(hasUploadedImage
      ? [
          '',
          'UPLOADED TASK 1 IMAGE AUDIT:',
          '- The candidate uploaded their own Task 1 prompt/chart/diagram image. Inspect the attached image carefully (title, axes, units, numbers, trends, stages, or map changes, plus any prompt text inside the image) and verify the accuracy of the essay against what is actually shown in the image.',
        ]
      : []),
    ...(isCustomTask2
      ? [
          '',
          'CUSTOM TASK 2 PROMPT ANALYSIS:',
          '- The candidate wrote/pasted their own custom Task 2 prompt. First briefly analyse the prompt requirements (question type, key parts to answer, and expected stance), then evaluate and correct the essay against those exact requirements.',
        ]
      : []),
    '',
    'SCORING PRINCIPLES (NATURAL & REALISTIC — DO NOT BE OVERLY HARSH):',
    '1. Use the FULL 0.0–9.0 IELTS scale in 0.5 increments. Do NOT artificially hold back Band 7.5, 8.0, 8.5, or 9.0 when an essay is genuinely well-written, clear, coherent, and natural.',
    '2. Judge holistically like a real IELTS examiner (and platforms like YouPass):',
    '   - Reward clarity, natural academic phrasing, logical flow, and relevant task coverage over forced C2 "big words".',
    '   - Minor occasional slips in articles, prepositions, punctuation, or word choice are completely normal at Band 7.0–7.5, and even Band 8.0 allows occasional minor inaccuracies.',
    '   - In Task 1, candidates are supposed to summarise and compare main features — never deduct marks for omitting minor figures. Check overview clarity, accurate data/stage/spatial comparisons (e.g. passive voice & ordered stages for manufacturing processes, compass directions like north-west/south-east for maps), and objective tone.',
    '   - In Task 2, reward a clear position, coherent reasoning, and sensible examples without demanding academic research citations.',
    '',
    'OUTPUT FORMAT:',
    `3. On the VERY FIRST LINE, output ONLY the 4 criterion band scores (${taLabel}, Coherence & Cohesion, Lexical Resource, Grammatical Range & Accuracy) in this exact format:`,
    '   SCORES: TA=<band> | CC=<band> | LR=<band> | GRA=<band>',
    '   Example: SCORES: TA=7.5 | CC=8.0 | LR=7.5 | GRA=7.5',
    `4. After the first line, write your complete essay feedback and correction FREELY in whatever natural format, structure, and depth is most helpful for the learner aiming for Band ${targetStr} (Vietnamese commentary with specific English quotes/rewrites is encouraged).`,
  ].join('\n');
}

export function buildExaminerUserPrompt(req: GradeRequest, retryReason?: string): string {
  const wordCount = countWords(req.essay);

  const sections: string[] = [
    `Task: ${req.task === 'task1' ? 'IELTS Academic Writing Task 1' : 'IELTS Writing Task 2'} (${req.subtype})`,
    `Target Band: ${req.targetBand.toFixed(1)} | Word Count: ${wordCount} words`,
    '',
    'Prompt:',
    req.prompt,
  ];

  if (req.task === 'task1' && req.visualData) {
    sections.push('', 'Visual Reference Data:');
    sections.push(JSON.stringify(req.visualData, null, 2));

    if (req.visualData.kind === 'process' && req.visualData.spec) {
      const spec = req.visualData.spec;
      sections.push(
        '',
        'Process Reference Notes:',
        `Kind: ${spec.kind} | Flow: ${spec.flow} | Stages (${spec.stages.length}):`,
        ...spec.hiddenExaminerNotes.orderedStages.map((stage, i) => `  ${i + 1}. ${stage}`),
        `Overview summary: ${spec.hiddenExaminerNotes.expectedOverview}`,
      );
    }

    if (req.visualData.kind === 'map') {
      sections.push('', 'Map Layout Summary:', ...buildMapContextLines(req.visualData));
    }
  } else if (req.hiddenExaminerNotes && req.hiddenExaminerNotes.length > 0) {
    sections.push('', 'Visual Reference Notes:');
    for (const note of req.hiddenExaminerNotes) {
      sections.push(`- ${note}`);
    }
  }

  sections.push('', 'Candidate Essay:', req.essay);

  if (retryReason) {
    sections.push(
      '',
      `Note: Your previous output could not be parsed (${retryReason}). Please ensure the very first line is: SCORES: TA=<band> | CC=<band> | LR=<band> | GRA=<band>, followed by your free-form feedback.`,
    );
  }

  return sections.join('\n');
}
