import {
  CRITERION_KEYS,
  GradeResultSchema,
  calculateOverallBand,
  countWords,
  type CriterionKey,
  type GradeRequest,
  type GradeResult,
} from '@/types/contracts';

export function snapToHalfBand(value: number): number {
  if (!Number.isFinite(value)) return 0;
  const clamped = Math.min(9, Math.max(0, value));
  return Math.round(clamped * 2 + Number.EPSILON) / 2;
}

export function minimumWordsForTask(task: GradeRequest['task']): number {
  return task === 'task1' ? 150 : 250;
}

function defaultLengthPenaltyNote(
  task: GradeRequest['task'],
  wordCount: number,
  minWords: number,
): string {
  const criterionName = task === 'task1' ? 'Task Achievement' : 'Task Response';
  return `Under recommended minimum length (${wordCount}/${minWords} words). Official IELTS descriptors do not apply a mechanical word-count deduction, but shorter responses risk under-developing ideas and lowering ${criterionName}.`;
}

/**
 * Normalises raw candidate criteria into canonical ['TA', 'CC', 'LR', 'GRA'] order
 * with valid 0.5-step band scores before or after schema validation.
 */
export function normalizeCriteriaOrder(criteria: GradeResult['criteria']): GradeResult['criteria'] {
  const byKey = new Map<CriterionKey, GradeResult['criteria'][number]>();
  for (const item of criteria) {
    if (CRITERION_KEYS.includes(item.key) && !byKey.has(item.key)) {
      byKey.set(item.key, {
        key: item.key,
        band: snapToHalfBand(item.band),
        strengths: item.strengths.map((s) => s.trim()).filter(Boolean),
        weaknesses: item.weaknesses.map((s) => s.trim()).filter(Boolean),
        toReachTarget: item.toReachTarget.map((s) => s.trim()).filter(Boolean),
      });
    }
  }

  return CRITERION_KEYS.map((key) => {
    const found = byKey.get(key);
    if (found) return found;
    return {
      key,
      band: 5.5,
      strengths: [],
      weaknesses: [],
      toReachTarget: [],
    };
  });
}

/**
 * Deterministic server-side post-processing:
 * 1. Recomputes wordCount from the exact submitted essay.
 * 2. Enforces canonical criterion order ['TA', 'CC', 'LR', 'GRA'] with valid 0.5-step bands.
 * 3. Recomputes overallBand via calculateOverallBand (.25 -> .5, .75 -> next whole band).
 * 4. Enforces lengthNote when under minimum word count (<150 Task 1 / <250 Task 2).
 * 5. Preserves free-form `geminiFeedback` verbatim when present, or filters exact quotes for legacy structured results.
 */
export function postprocessGradeResult(
  raw: GradeResult,
  request: Pick<GradeRequest, 'essay' | 'task' | 'targetBand'>,
): GradeResult {
  const wordCount = countWords(request.essay);
  const minWords = minimumWordsForTask(request.task);

  const criteria = normalizeCriteriaOrder(raw.criteria);
  const bands: [number, number, number, number] = [
    criteria[0].band,
    criteria[1].band,
    criteria[2].band,
    criteria[3].band,
  ];
  const overallBand = calculateOverallBand(bands);

  const trimmedGeminiFeedback = raw.geminiFeedback?.trim();
  const isFreeForm = Boolean(trimmedGeminiFeedback && trimmedGeminiFeedback.length > 0);

  const trimmedLengthNote = raw.lengthNote?.trim();
  // In free-form Gemini Flash grading mode, do NOT inject code-generated length penalty banners.
  const lengthNote = isFreeForm
    ? trimmedLengthNote && trimmedLengthNote.length > 0
      ? trimmedLengthNote
      : undefined
    : wordCount < minWords
      ? trimmedLengthNote && trimmedLengthNote.length > 0
        ? trimmedLengthNote
        : defaultLengthPenaltyNote(request.task, wordCount, minWords)
      : trimmedLengthNote && trimmedLengthNote.length > 0
        ? trimmedLengthNote
        : undefined;

  const validIssues = (raw.issues ?? []).filter(
    (issue) => issue.quote.length > 0 && request.essay.includes(issue.quote),
  );

  const cleanedPriorities = (raw.topPriorities ?? [])
    .map((item) => item.trim())
    .filter(Boolean)
    .slice(0, 3);

  const topPriorities = isFreeForm
    ? cleanedPriorities
    : cleanedPriorities.length > 0
      ? cleanedPriorities
      : [
          `Build fuller paragraph development aligned with Band ${request.targetBand.toFixed(1)}.`,
          'Use natural lexical and pronominal cohesion instead of mechanical linkers.',
          'Audit clause boundaries, articles, and verb agreement in a final proofread.',
        ];

  const normalized: GradeResult = {
    overallBand,
    criteria,
    wordCount,
    ...(lengthNote ? { lengthNote } : {}),
    ...(trimmedGeminiFeedback ? { geminiFeedback: trimmedGeminiFeedback } : {}),
    issues: validIssues,
    vocabularyUpgrades: (raw.vocabularyUpgrades ?? []).filter(
      (upgrade) =>
        upgrade.original.trim().length > 0 &&
        upgrade.alternatives.some((alt) => alt.trim().length > 0) &&
        upgrade.note.trim().length > 0,
    ),
    paragraphFeedback: [...(raw.paragraphFeedback ?? [])]
      .sort((a, b) => a.paragraph - b.paragraph)
      .map((pf) => ({
        paragraph: pf.paragraph,
        comment: pf.comment.trim(),
        ...(pf.rewrite && pf.rewrite.trim().length > 0 ? { rewrite: pf.rewrite.trim() } : {}),
      })),
    topPriorities,
    bandUpSample: (raw.bandUpSample ?? '').trim(),
  };

  return GradeResultSchema.parse(normalized);
}
