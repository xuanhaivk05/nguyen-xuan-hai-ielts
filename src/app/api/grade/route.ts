import { NextResponse } from 'next/server';
import {
  calculateOverallBand,
  countWords,
  GradeRequestSchema,
  GradeResultSchema,
  type GradeResult,
} from '@/types/contracts';

export async function POST(request: Request) {
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }

  const parsed = GradeRequestSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Validation failed.', details: parsed.error.flatten() },
      { status: 400 },
    );
  }

  const { essay, task, targetBand } = parsed.data;
  const words = countWords(essay);
  const minWords = task === 'task1' ? 150 : 250;
  const firstSentence =
    essay
      .split(/[.!?]/)
      .map((s) => s.trim())
      .find((s) => s.length > 8) ?? essay.slice(0, Math.min(40, essay.length));

  const bands: [number, number, number, number] =
    words < minWords ? [5.5, 6.0, 6.0, 6.0] : [6.5, 7.0, 6.5, 6.5];

  const fixture: GradeResult = {
    overallBand: calculateOverallBand(bands),
    criteria: [
      {
        key: 'TA',
        band: bands[0],
        strengths: ['Addresses the core prompt topic directly.'],
        weaknesses: ['Key comparisons and supporting evidence need sharper precision.'],
        toReachTarget: [
          `Develop a clearer ${task === 'task1' ? 'macro-level overview paragraph' : 'thesis and fully extended body arguments'} for Band ${targetBand.toFixed(1)}.`,
        ],
      },
      {
        key: 'CC',
        band: bands[1],
        strengths: ['Logical progression across paragraphs.'],
        weaknesses: ['Some cohesive devices feel mechanical at sentence openings.'],
        toReachTarget: ['Use natural referencing (this trend, the former) rather than formulaic linkers.'],
      },
      {
        key: 'LR',
        band: bands[2],
        strengths: ['Adequate topic-specific vocabulary.'],
        weaknesses: ['Occasional repetition of common verbs and intensifiers.'],
        toReachTarget: ['Incorporate precise academic collocations with accurate register.'],
      },
      {
        key: 'GRA',
        band: bands[3],
        strengths: ['Mix of simple and complex clause structures.'],
        weaknesses: ['Minor article and preposition slips reduce error-free sentence ratio.'],
        toReachTarget: ['Increase variety of subordinate and participial clauses while keeping punctuation exact.'],
      },
    ],
    wordCount: words,
    ...(words < minWords
      ? {
          lengthNote: `Under minimum length (${words}/${minWords} words). Task ${task === 'task1' ? 'Achievement' : 'Response'} is penalised accordingly.`,
        }
      : {}),
    issues: firstSentence
      ? [
          {
            quote: firstSentence,
            suggestion: `${firstSentence} — refine with tighter academic phrasing`,
            category: 'vocabulary',
            explanation: 'Tighter lexical precision strengthens the opening impression for the examiner.',
          },
        ]
      : [],
    vocabularyUpgrades: [
      {
        original: 'important',
        alternatives: ['pivotal', 'consequential', 'indispensable'],
        note: 'Choose based on whether you mean central to a process (pivotal) or having major effects (consequential).',
      },
    ],
    paragraphFeedback: [
      {
        paragraph: 1,
        comment: 'Clear opening, though paraphrasing can rely less on direct word-for-word substitution.',
      },
    ],
    topPriorities: [
      `Meet and sustain Band ${targetBand.toFixed(1)} depth in every main paragraph.`,
      'Replace repetitive linking adverbs with cohesive pronoun and lexical referencing.',
      'Proofread articles, subject-verb agreement, and comma splices in final 2 minutes.',
    ],
    bandUpSample:
      'Overall, while conventional energy consumption declined steadily throughout the period, decentralised renewable generation expanded almost threefold, overtaking fossil-based supply in the final five-year interval.',
  };

  const validated = GradeResultSchema.parse(fixture);
  return NextResponse.json(validated, { status: 200 });
}
