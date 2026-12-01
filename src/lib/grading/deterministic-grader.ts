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
 * presence, process passive/sequencing/opinion rules, map compass/change verbs, and verbatim quotes.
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

  const isProcess =
    req.task === 'task1' && (req.visualData?.kind === 'process' || req.subtype === 'process');
  const isManMadeProcess =
    req.visualData?.kind === 'process'
      ? req.visualData.spec
        ? req.visualData.spec.kind === 'man_made'
        : req.visualData.variant === 'manufacturing'
      : false;
  const isMap = req.task === 'task1' && (req.visualData?.kind === 'map' || req.subtype === 'map');

  const hasOverviewSignal =
    req.task !== 'task1' ||
    /\b(overall|in general|broadly|main trend|generally speaking|at a glance|consists of|comprises|undergone?\s+significant|transformed)\b/i.test(
      req.essay,
    );

  const hasComparisonSignal =
    /\b(whereas|while|compared|higher|lower|more|less|contrast|exceeded|outpaced|double|threefold)\b/i.test(
      req.essay,
    );

  const hasSequencingSignal =
    /\b(initially|firstly|first|subsequently|next|following|once|prior to|afterwards|finally|stage|step)\b/i.test(
      req.essay,
    );

  const hasPassiveSignal =
    /\b(is|are|be|being|been|was|were)\s+[a-z]+(?:ed|en|wn|lt|nt|pt)\b/i.test(req.essay);

  const hasPersonalOpinionInTask1 =
    req.task === 'task1' &&
    /\b(i think|i believe|in my opinion|personally|we should|governments should)\b/i.test(
      req.essay,
    );

  const hasCompassSignal =
    /\b(north|south|east|west|north-west|north-east|south-west|south-east|northern|southern|eastern|western|central|adjacent|opposite)\b/i.test(
      req.essay,
    );

  const hasMapChangeVerbs =
    /\b(demolished|replaced|constructed|converted|expanded|relocated|remained|built|cleared|redeveloped|added|removed)\b/i.test(
      req.essay,
    );

  let taBand = isSeverelyShort ? 4.0 : isUnderLength ? 5.0 : 6.5;
  if (req.task === 'task1' && !hasOverviewSignal) {
    taBand = Math.min(taBand, 5.0);
  } else if (hasPersonalOpinionInTask1) {
    taBand = Math.min(taBand, 5.5);
  } else if (isProcess && !hasSequencingSignal) {
    taBand = Math.min(taBand, 5.5);
  } else if (isMap && (!hasCompassSignal || !hasMapChangeVerbs)) {
    taBand = Math.min(taBand, 6.0);
  } else if (
    !isUnderLength &&
    (hasComparisonSignal || isProcess || isMap) &&
    paragraphs.length >= 3
  ) {
    taBand = 6.5;
  }

  let ccBand = snapToHalfBand(paragraphs.length >= 3 ? (isUnderLength ? 5.5 : 6.5) : 5.0);
  if (isProcess && !hasSequencingSignal) {
    ccBand = snapToHalfBand(Math.min(ccBand, 5.5));
  }

  const lrBand = snapToHalfBand(isSeverelyShort ? 5.0 : isUnderLength ? 5.5 : 6.5);

  let graBand = snapToHalfBand(isSeverelyShort ? 5.0 : isUnderLength ? 5.5 : 6.0);
  if (isProcess && isManMadeProcess && !hasPassiveSignal) {
    graBand = snapToHalfBand(Math.max(5.0, graBand - 0.5));
  }

  const bands: [number, number, number, number] = [taBand, ccBand, lrBand, graBand];
  const overallBand = calculateOverallBand(bands);
  const targetStr = req.targetBand.toFixed(1);

  const spans = extractVerbatimSpans(req.essay);
  const categories: IssueCategory[] = ['task', 'vocabulary', 'grammar', 'cohesion'];

  const issues: GradeResult['issues'] = spans.slice(0, 3).map((quote, index) => {
    const category = categories[index % categories.length]!;
    if (category === 'task') {
      return {
        quote,
        suggestion: isProcess
          ? `${quote.replace(/[.!?]+$/, '')}, linking each stage explicitly to the next step in the sequence.`
          : isMap
            ? `${quote.replace(/[.!?]+$/, '')}, anchored to precise cardinal compass directions.`
            : `${quote.replace(/[.!?]+$/, '')}, supported by a sharper comparison of the primary features.`,
        category: 'task',
        explanation:
          req.task === 'task1'
            ? isProcess
              ? 'Cover every diagram stage in strict logical order without external speculation to lift Task Achievement.'
              : isMap
                ? 'Pair before-and-after feature changes with exact compass locations to strengthen Task Achievement.'
                : 'Anchor claims in grouped visual comparisons rather than isolated statements to lift Task Achievement.'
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
      suggestion:
        isProcess && isManMadeProcess
          ? `${quote.replace(/[.!?]+$/, '')} (convert informal active clauses to present-simple passive voice where materials are processed).`
          : `${quote.replace(/[.!?]+$/, '')}; ensure subordinate clause punctuation and article control remain exact.`,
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
  if (hasPersonalOpinionInTask1) {
    taWeaknesses.push(
      'Contains personal opinion or external speculation; Task 1 requires strictly objective reporting of only what is shown in the visual.',
    );
  }
  if (isProcess && !hasSequencingSignal) {
    taWeaknesses.push(
      'Stage progression needs clearer sequential signposting across all ordered steps of the process diagram.',
    );
  }
  if (isMap && !hasCompassSignal) {
    taWeaknesses.push(
      'Spatial descriptions omit cardinal compass directions (north, south, east, west, north-west) needed to locate map changes accurately.',
    );
  }
  if (taWeaknesses.length === 0) {
    taWeaknesses.push(
      'Supporting comparisons and evidence selection need tighter synthesis to reach higher bands.',
    );
  }

  const graWeaknesses: string[] = [];
  if (isProcess && isManMadeProcess && !hasPassiveSignal) {
    graWeaknesses.push(
      'Man-made manufacturing stages rely on active voice instead of appropriate present-simple passive constructions (e.g., "is crushed", "are transported").',
    );
  } else {
    graWeaknesses.push(
      'Occasional slips in articles, prepositions, and clause punctuation lower the error-free ratio.',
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
                  ? 'Clear attempt at summarising broad patterns; sharpen key structural contrasts.'
                  : 'Use paragraph 2 as an explicit macro-overview without raw details before reporting body stages or figures.'
                : `Paragraph ${idx + 1} (${countWords(p)} words) advances the response; deepen analytical precision and check clause accuracy.`,
          rewrite:
            idx === 0
              ? req.task === 'task1'
                ? isProcess
                  ? 'The diagram illustrates the sequential stages involved in the process, beginning with initial raw inputs and culminating in the finished output.'
                  : isMap
                    ? 'The two maps illustrate the layout transformation of the surveyed area over the stated period, highlighting expanded public amenities and reorganised transport links.'
                    : 'The visual illustrates key shifts across the surveyed categories over the stated timeframe, highlighting pronounced divergence between the leading and trailing segments.'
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
            ? isProcess
              ? `Include a crisp overview stating total stage count, start-to-end transformation, and flow type, then report every ordered stage objectively for Band ${targetStr}.`
              : isMap
                ? `Summarise the overarching before-and-after redevelopment in an overview and anchor retained, demolished, and new features to compass directions for Band ${targetStr}.`
                : `Include an unmistakable overview summarising 2–3 dominant trends and verify every cited figure against ground-truth notes for Band ${targetStr}.`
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
          isProcess
            ? `Vary sequencing cohesion ("Initially", "Subsequently", "Once ... has been ...") to connect stages smoothly for Band ${targetStr}.`
            : `Use cohesive referencing ("this shift", "the former category") and one clear central topic per paragraph for Band ${targetStr}.`,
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
        weaknesses: graWeaknesses,
        toReachTarget: [
          isProcess && isManMadeProcess
            ? `Sustain present-simple passive voice ("is filtered", "are conveyed") combined with participial/temporal clauses for Band ${targetStr}.`
            : `Increase the proportion of error-free complex structures (participial, relative, and concessive clauses) for Band ${targetStr}.`,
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
          ? isProcess
            ? `State total stages and linear/cyclical/branched structure in your overview, then cover every stage in exact order using present-simple ${isManMadeProcess ? 'passive ' : ''}clauses for Band ${targetStr}.`
            : isMap
              ? `Lead with an overarching redevelopment overview and contrast retained, demolished, and newly built features using accurate compass directions for Band ${targetStr}.`
              : `Lead with a crisp macro-overview and group figures into analytical comparisons rather than listing numbers sequentially for Band ${targetStr}.`
          : `Develop every body paragraph with a clear topic claim, causal explanation, and concrete illustration aligned with Band ${targetStr}.`,
      'Replace formulaic sentence-opening linkers with cohesive demonstrative referencing and tighter topic transitions.',
      'Reserve 2 minutes to audit article usage, subject-verb agreement, and subordinate clause punctuation.',
    ],
    bandUpSample:
      req.task === 'task1'
        ? isProcess
          ? 'Overall, the linear manufacturing process comprises seven distinct stages, beginning with the extraction and crushing of raw materials and culminating in packaged goods ready for distribution.'
          : isMap
            ? 'Overall, the district underwent extensive modernisation over the period, as industrial warehouses in the north-east were cleared to make way for pedestrianised civic amenities and expanded green space.'
            : 'Overall, while conventional categories accounted for the majority share at the outset, emerging segments expanded markedly over the period, narrowing the gap and reshaping the overall distribution by the final year.'
        : 'Ultimately, sustainable progress depends less on choosing one extreme policy over another than on aligning targeted public investment with clear accountability, ensuring immediate pressures are resolved without undermining long-term resilience.',
  };

  return postprocessGradeResult(draft, req);
}
