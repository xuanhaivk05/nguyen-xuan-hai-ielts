import {
  calculateOverallBand,
  countWords,
  type GradeRequest,
  type GradeResult,
  type IssueCategory,
} from '@/types/contracts';
import { minimumWordsForTask, postprocessGradeResult, snapToHalfBand } from './postprocess';

function extractVerbatimSpans(essay: string): string[] {
  const spans: string[] = [];
  const seen = new Set<string>();

  const sentenceMatches = essay.match(/[^.!?\n]+[.!?]?/g) ?? [];
  for (const raw of sentenceMatches) {
    const trimmed = raw.trim();
    if (trimmed.length >= 10 && essay.includes(trimmed) && !seen.has(trimmed)) {
      seen.add(trimmed);
      spans.push(trimmed);
    }
    if (spans.length >= 4) break;
  }

  if (spans.length === 0) {
    const fallback = essay.trim();
    if (fallback.length > 0 && essay.includes(fallback)) {
      spans.push(fallback);
    }
  }

  return spans;
}

/**
 * Deterministic local rubric evaluator used ONLY when GRADE_MOCK_MODE === 'deterministic'
 * (server-side E2E / offline verification mode).
 * Inspects the real submitted essay: word count, under-length penalties, Task 1 overview
 * presence, paragraph structure, and verbatim quotes from the essay.
 */
export function gradeDeterministically(req: GradeRequest): GradeResult {
  const words = countWords(req.essay);
  const minWords = minimumWordsForTask(req.task);
  const isUnderLength = words < minWords;
  const isSeverelyShort = words < Math.floor(minWords * 0.5);

  const paragraphs = req.essay
    .trim()
    .split(/\n\s*\n+/)
    .map((p) => p.trim())
    .filter(Boolean);

  const hasOverviewSignal =
    req.task !== 'task1' ||
    /\b(overall|in general|broadly|main trend|generally speaking|at a glance)\b/i.test(req.essay);

  const hasComparisonSignal =
    /\b(whereas|while|compared|higher|lower|more|less|contrast|exceeded|outpaced|double|threefold)\b/i.test(
      req.essay,
    );

  let taBand = isSeverelyShort ? 4.0 : isUnderLength ? 5.0 : 6.5;
  if (req.task === 'task1' && !hasOverviewSignal) {
    taBand = Math.min(taBand, 5.0);
  } else if (!isUnderLength && hasComparisonSignal && paragraphs.length >= 3) {
    taBand = 6.5;
  }

  const ccBand = snapToHalfBand(paragraphs.length >= 3 ? (isUnderLength ? 5.5 : 6.5) : 5.0);
  const lrBand = snapToHalfBand(isSeverelyShort ? 5.0 : isUnderLength ? 5.5 : 6.5);
  const graBand = snapToHalfBand(isSeverelyShort ? 5.0 : isUnderLength ? 5.5 : 6.0);

  const bands: [number, number, number, number] = [taBand, ccBand, lrBand, graBand];
  const overallBand = calculateOverallBand(bands);
  const targetStr = req.targetBand.toFixed(1);

  const spans = extractVerbatimSpans(req.essay);
  const categories: IssueCategory[] = ['task', 'vocabulary', 'grammar', 'cohesion'];

  const issues: GradeResult['issues'] = spans.slice(0, 3).map((quote, index) => {
    const category = categories[index % categories.length];
    if (category === 'task') {
      return {
        quote,
        suggestion: `${quote.replace(/[.!?]+$/, '')}, supported by a sharper comparison of the primary features.`,
        category: 'task',
        explanation:
          req.task === 'task1'
            ? 'Anchor claims in grouped visual comparisons rather than isolated statements to lift Task Achievement.'
            : 'Extend the core claim with a concrete mechanism or example so the argument reaches full Band ' +
              targetStr +
              ' depth.',
      };
    }
    if (category === 'vocabulary') {
      return {
        quote,
        suggestion: `${quote.replace(/[.!?]+$/, '')} (refine high-frequency verbs with precise academic collocations).`,
        category: 'vocabulary',
        explanation:
          'Replacing general phrasing with precise topic-specific collocations strengthens Lexical Resource.',
      };
    }
    return {
      quote,
      suggestion: `${quote.replace(/[.!?]+$/, '')}; ensure subordinate clause punctuation and article control remain exact.`,
      category: 'grammar',
      explanation:
        'Sustaining error-free complex clauses is essential to move Grammatical Range & Accuracy toward Band ' +
        targetStr +
        '.',
    };
  });

  const taWeaknesses: string[] = [];
  if (isUnderLength) {
    taWeaknesses.push(
      `Response is under minimum length (${words}/${minWords} words), restricting development and penalising ${req.task === 'task1' ? 'Task Achievement' : 'Task Response'}.`,
    );
  }
  if (req.task === 'task1' && !hasOverviewSignal) {
    taWeaknesses.push(
      'Missing a clear macro-level overview paragraph; IELTS descriptors cap Task Achievement at Band 5.0 without a clear overview.',
    );
  }
  if (taWeaknesses.length === 0) {
    taWeaknesses.push(
      'Supporting comparisons and evidence selection need tighter synthesis to reach higher bands.',
    );
  }

  const paragraphFeedback: GradeResult['paragraphFeedback'] =
    paragraphs.length > 0
      ? paragraphs.map((p, idx) => ({
          paragraph: idx + 1,
          comment:
            idx === 0
              ? 'Opening addresses the prompt topic, though the paraphrase can be made more concise and idiomatic.'
              : idx === 1 && req.task === 'task1'
                ? hasOverviewSignal
                  ? 'Clear attempt at summarising broad patterns; sharpen contrasts between highest and lowest categories.'
                  : 'Use paragraph 2 as an explicit macro-overview without raw numbers before detailing specific figures.'
                : `Paragraph ${idx + 1} (${countWords(p)} words) advances the response; deepen analytical comparisons and check clause accuracy.`,
          rewrite:
            idx === 0
              ? req.task === 'task1'
                ? 'The visual illustrates key shifts across the surveyed categories over the stated timeframe, highlighting pronounced divergence between the leading and trailing segments.'
                : 'Contemporary debates increasingly centre on how societies should balance institutional intervention against individual responsibility, and compelling evidence suggests a calibrated combination of both is indispensable.'
              : undefined,
        }))
      : [
          {
            paragraph: 1,
            comment:
              'Structure your response into clear introduction, overview/body, and conclusion paragraphs.',
          },
        ];

  const draft: GradeResult = {
    overallBand,
    criteria: [
      {
        key: 'TA',
        band: taBand,
        strengths: ['Addresses the prompt topic directly without drifting off-subject.'],
        weaknesses: taWeaknesses,
        toReachTarget: [
          req.task === 'task1'
            ? `Include an unmistakable overview summarising 2–3 dominant trends/stages and verify every cited figure against the visual for Band ${targetStr}.`
            : `Present a nuanced position and fully extend each main body argument with specific causal explanation to reach Band ${targetStr}.`,
        ],
      },
      {
        key: 'CC',
        band: ccBand,
        strengths: [
          paragraphs.length >= 3
            ? 'Clear multi-paragraph division organises progression logically.'
            : 'Ideas follow an identifiable sequence.',
        ],
        weaknesses: [
          paragraphs.length < 3
            ? 'Inadequate paragraphing restricts logical staging across the response.'
            : 'Sentence-initial transitions occasionally feel mechanical rather than organic.',
        ],
        toReachTarget: [
          `Use cohesive referencing ("this shift", "the former category") and one clear central topic per paragraph for Band ${targetStr}.`,
        ],
      },
      {
        key: 'LR',
        band: lrBand,
        strengths: ['Maintains appropriate academic register relevant to the prompt theme.'],
        weaknesses: [
          'Relies on common verbs and modifiers where sharper collocations would add precision.',
        ],
        toReachTarget: [
          `Deploy accurate domain collocations and varied lexical forms without forced synonyms to secure Band ${targetStr}.`,
        ],
      },
      {
        key: 'GRA',
        band: graBand,
        strengths: ['Attempts a combination of simple and multi-clause sentences.'],
        weaknesses: [
          'Occasional slips in articles, prepositions, and clause punctuation lower the error-free ratio.',
        ],
        toReachTarget: [
          `Increase the proportion of error-free complex structures (participial, relative, and concessive clauses) for Band ${targetStr}.`,
        ],
      },
    ],
    wordCount: words,
    ...(isUnderLength
      ? {
          lengthNote: `Under minimum length (${words}/${minWords} words). Official IELTS descriptors penalise ${req.task === 'task1' ? 'Task Achievement' : 'Task Response'} because key aspects cannot be sufficiently developed.`,
        }
      : {}),
    issues,
    vocabularyUpgrades: [
      {
        original: 'increase / change',
        alternatives: ['upward trajectory', 'pronounced expansion', 'marked shift'],
        note: 'Pair noun phrases with precise prepositions ("a marked shift in...", "an upward trajectory across...") for natural academic tone.',
      },
      {
        original: 'important / big',
        alternatives: ['consequential', 'substantial', 'decisive'],
        note: 'Use "substantial" for measurable quantities and "consequential" for policy or societal outcomes.',
      },
    ],
    paragraphFeedback,
    topPriorities: [
      isUnderLength
        ? `Expand response beyond ${minWords} words with substantive comparisons and supporting detail to lift Task ${req.task === 'task1' ? 'Achievement' : 'Response'} toward Band ${targetStr}.`
        : req.task === 'task1'
          ? `Lead with a crisp macro-overview and group figures into analytical comparisons rather than listing numbers sequentially for Band ${targetStr}.`
          : `Develop every body paragraph with a clear topic claim, causal explanation, and concrete illustration aligned with Band ${targetStr}.`,
      'Replace formulaic sentence-opening linkers with cohesive demonstrative referencing and tighter topic transitions.',
      'Reserve 2 minutes to audit article usage, subject-verb agreement, and subordinate clause punctuation.',
    ],
    bandUpSample:
      req.task === 'task1'
        ? 'Overall, while conventional categories accounted for the majority share at the outset, emerging segments expanded markedly over the period, narrowing the gap and reshaping the overall distribution by the final year.'
        : 'Ultimately, sustainable progress depends less on choosing one extreme policy over another than on aligning targeted public investment with clear accountability, ensuring immediate pressures are resolved without undermining long-term resilience.',
  };

  return postprocessGradeResult(draft, req);
}
