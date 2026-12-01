import { Type, type Schema } from '@google/genai';
import {
  CRITERION_KEYS,
  CRITERION_LABELS,
  ISSUE_CATEGORIES,
  countParagraphs,
  countWords,
  type GradeRequest,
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

export function buildExaminerSystemInstruction(req: GradeRequest): string {
  const taLabel = CRITERION_LABELS.TA[req.task];
  const minWords = minimumWordsForTask(req.task);
  const targetStr = req.targetBand.toFixed(1);

  const taskSpecificRules =
    req.task === 'task1'
      ? [
          '- TASK 1 VISUAL & DATA AUDIT: Cross-examine every number, unit, trend, stage, and spatial change in the essay against `visualData` and `hiddenExaminerNotes`.',
          '- Penalise factual inaccuracies, misread units/axes, invented external causes/opinions, or omitted key stages/features.',
          '- OVERVIEW GATEKEEPER: Band 6.0+ in Task Achievement requires a clear macro-level overview of main trends, stages, or before/after changes. If there is NO clear overview (or only mechanical data listing without comparisons), cap `TA` at Band 5.0 or lower.',
          '- Penalise mechanical sentence-by-sentence listing of figures when meaningful grouping and cross-feature comparisons are absent.',
        ].join('\n')
      : [
          '- TASK 2 ARGUMENT & QUESTION-TYPE AUDIT: Verify that the essay directly answers the exact question subtype (`opinion`, `discuss_both_views`, `advantages_disadvantages`, `problem_solution`, or `two_part_question`).',
          '- Require a clear, consistent position throughout (where applicable) and fully extended, logically supported main body arguments rather than generalised assertions or memorised templates.',
          '- Penalise tangential paragraphs, one-sided coverage when two views/parts are asked, or unclear conclusions.',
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
  }

  if (req.hiddenExaminerNotes && req.hiddenExaminerNotes.length > 0) {
    sections.push('', '=== EXAMINER VERIFICATION NOTES (KEY FEATURES EXPECTED) ===');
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
