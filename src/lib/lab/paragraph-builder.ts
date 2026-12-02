import { GoogleGenAI, Type, type GenerateContentConfig, type Schema } from '@google/genai';
import {
  LabParagraphResultSchema,
  OUTPUT_PARAGRAPH_ROLES,
  PARAGRAPH_PART_LABELS,
  TASK2_QUESTION_TYPE_LABELS,
  type LabGeneratedParagraph,
  type LabParagraphRequest,
  type LabParagraphResult,
  type LabStructurePart,
  type OutputParagraphRole,
  type ParagraphPartLabel,
} from '@/types/contracts';

type LabIdeaContext = NonNullable<LabParagraphRequest['selectedIdeas']>[number];
import {
  DEFAULT_GEMINI_MODEL,
  GEMINI_TIMEOUT_MS,
  GradeConfigError,
  GradeTimeoutError,
  GradeUpstreamError,
} from '@/lib/grading/gemini-grader';

const UNCONFIGURED_CREDENTIAL_MARKER = 'your_gemini_' + 'api_key_here';

export const COMMON_IELTS_COLLOCATIONS: readonly string[] = [
  'bridge the digital divide',
  'foster critical thinking',
  'curb carbon emissions',
  'mitigate environmental degradation',
  'alleviate traffic congestion',
  'impose stringent regulations',
  'erode social cohesion',
  'socioeconomic disparities',
  'equitable access',
  'preventative healthcare',
  'sedentary lifestyle',
  'work-life balance',
  'rehabilitate offenders',
  'deter criminal behaviour',
  'allocate public funding',
  'sustainable urban planning',
  'cultural heritage',
  'lifelong learning',
  'civic engagement',
  'long-term resilience',
  'regulatory oversight',
  'autonomous learning',
];

export const LAB_PARAGRAPH_RESPONSE_SCHEMA: Schema = {
  type: Type.OBJECT,
  description:
    'IELTS Task 2 reference paragraph(s) with exact structural part substrings and adaptation guidance.',
  required: ['paragraphs', 'collocationsUsed', 'whyThisWorks', 'makeItYourOwn'],
  propertyOrdering: ['paragraphs', 'collocationsUsed', 'whyThisWorks', 'makeItYourOwn'],
  properties: {
    paragraphs: {
      type: Type.ARRAY,
      minItems: '1',
      maxItems: '4',
      description: 'Generated paragraph(s) matching the requested role.',
      items: {
        type: Type.OBJECT,
        required: ['role', 'text', 'parts'],
        propertyOrdering: ['role', 'text', 'parts'],
        properties: {
          role: {
            type: Type.STRING,
            format: 'enum',
            enum: [...OUTPUT_PARAGRAPH_ROLES],
            description: 'Canonical paragraph role.',
          },
          text: {
            type: Type.STRING,
            description: 'Complete paragraph prose with no markdown or labels.',
          },
          parts: {
            type: Type.ARRAY,
            minItems: '1',
            description:
              'Sequential rhetorical parts whose quote fields are exact contiguous non-overlapping substrings of text in strict start-offset order.',
            items: {
              type: Type.OBJECT,
              required: ['label', 'quote'],
              propertyOrdering: ['label', 'quote'],
              properties: {
                label: {
                  type: Type.STRING,
                  format: 'enum',
                  enum: [...PARAGRAPH_PART_LABELS],
                  description: 'Rhetorical label for this span.',
                },
                quote: {
                  type: Type.STRING,
                  description:
                    'EXACT verbatim contiguous substring copied character-for-character from text, ordered sequentially from start to end.',
                },
              },
            },
          },
        },
      },
    },
    collocationsUsed: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: 'Collocation phrases naturally woven into the generated paragraph(s).',
    },
    whyThisWorks: {
      type: Type.ARRAY,
      minItems: '2',
      maxItems: '3',
      items: { type: Type.STRING },
      description: '2 to 3 concise examiner notes explaining why this paragraph earns targetBand.',
    },
    makeItYourOwn: {
      type: Type.ARRAY,
      minItems: '1',
      maxItems: '4',
      items: { type: Type.STRING },
      description: '1 to 4 actionable prompts guiding the learner to rewrite in their own voice.',
    },
  },
};

export type VerifiedPartMatch = {
  label: ParagraphPartLabel;
  quote: string;
  start: number;
  end: number;
};

export type ParagraphPartsVerification =
  | {
      ok: true;
      matchedParts: VerifiedPartMatch[];
    }
  | {
      ok: false;
      failedQuote: string;
      reason: string;
    };

/**
 * Verifies that every `part.quote` exists as an exact contiguous substring of `text`
 * AND that matched start offsets appear in strictly increasing, non-overlapping order
 * (`pos_0 < pos_1 < ...` with `pos_i >= end_{i-1}`).
 */
export function verifyParagraphPartsInOrder(
  text: string,
  parts: LabStructurePart[],
): ParagraphPartsVerification {
  if (!parts || parts.length === 0) {
    return {
      ok: false,
      failedQuote: '',
      reason: 'Paragraph parts array must contain at least one structural part.',
    };
  }

  const matchedParts: VerifiedPartMatch[] = [];
  let searchCursor = 0;

  for (const part of parts) {
    const quote = part.quote;
    if (!quote || quote.trim().length === 0) {
      return {
        ok: false,
        failedQuote: quote ?? '',
        reason: `Part "${part.label}" has an empty quote.`,
      };
    }

    const anyIndex = text.indexOf(quote);
    if (anyIndex === -1) {
      return {
        ok: false,
        failedQuote: quote,
        reason: `Part "${part.label}" quote "${quote}" is not an exact contiguous substring of paragraph text.`,
      };
    }

    const orderedIndex = text.indexOf(quote, searchCursor);
    if (orderedIndex === -1) {
      return {
        ok: false,
        failedQuote: quote,
        reason: `Part "${part.label}" quote "${quote}" appears out of order or overlaps an earlier part (found at offset ${anyIndex}, expected at or after offset ${searchCursor}).`,
      };
    }

    const end = orderedIndex + quote.length;
    matchedParts.push({
      label: part.label,
      quote,
      start: orderedIndex,
      end,
    });
    searchCursor = end;
  }

  return {
    ok: true,
    matchedParts,
  };
}

function filterValidInOrderParts(text: string, parts: LabStructurePart[]): LabStructurePart[] {
  const valid: LabStructurePart[] = [];
  let cursor = 0;

  for (const part of parts) {
    if (!part.quote || part.quote.trim().length === 0) continue;
    const idx = text.indexOf(part.quote, cursor);
    if (idx !== -1) {
      valid.push({ label: part.label, quote: part.quote });
      cursor = idx + part.quote.length;
    }
  }

  return valid;
}

const IRREGULAR_TOKEN_PATTERNS: Record<string, string> = {
  take: '(?:tak(?:e|es|en|ing)|took)',
  make: '(?:mak(?:e|es|ing)|made)',
  give: '(?:giv(?:e|es|en|ing)|gave)',
  have: '(?:hav(?:e|ing)|has|had)',
  be: '(?:be|am|is|are|was|were|been|being)',
  do: '(?:do|does|did|done|doing)',
  go: '(?:go|goes|went|gone|going)',
  lead: '(?:lead|leads|led|leading)',
  drive: '(?:driv(?:e|es|en|ing)|drove)',
  rise: '(?:ris(?:e|es|en|ing)|rose)',
  grow: '(?:grow|grows|grew|grown|growing)',
  undergo: '(?:undergo|undergoes|underwent|undergone|undergoing)',
  overcome: '(?:overcom(?:e|es|ing)|overcame)',
  undertake: '(?:undertak(?:e|es|en|ing)|undertook)',
  uphold: '(?:uphold|upholds|upheld|upholding)',
  withstand: '(?:withstand|withstands|withstood|withstanding)',
  spend: '(?:spend|spends|spent|spending)',
  build: '(?:build|builds|built|building)',
  bring: '(?:bring|brings|brought|bringing)',
  pay: '(?:pay|pays|paid|paying)',
  hold: '(?:hold|holds|held|holding)',
  keep: '(?:keep|keeps|kept|keeping)',
  set: '(?:set|sets|setting)',
  put: '(?:put|puts|putting)',
  cut: '(?:cut|cuts|cutting)',
  run: '(?:run|runs|ran|running)',
  bear: '(?:bear|bears|bore|borne|bearing)',
  strike: '(?:strik(?:e|es|ing)|struck|stricken)',
  lay: '(?:lay|lays|laid|laying)',
};

const INVARIANT_STOPWORDS = new Set([
  'in',
  'on',
  'at',
  'to',
  'for',
  'of',
  'with',
  'by',
  'from',
  'into',
  'onto',
  'over',
  'under',
  'between',
  'among',
  'through',
  'across',
  'and',
  'or',
  'as',
]);

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function buildMorphologicalTokenPattern(rawToken: string): string {
  const token = rawToken.toLowerCase();

  if (token === 'a' || token === 'an' || token === 'the') {
    return '(?:a|an|the|this|that|these|those|their|its|our)';
  }

  if (token === 'toward' || token === 'towards') {
    return 'towards?';
  }

  if (
    token === 'behaviour' ||
    token === 'behavior' ||
    token === 'behaviours' ||
    token === 'behaviors'
  ) {
    return 'behavio(?:u)?rs?';
  }

  if (IRREGULAR_TOKEN_PATTERNS[token]) {
    return IRREGULAR_TOKEN_PATTERNS[token];
  }

  if (INVARIANT_STOPWORDS.has(token) || token.length <= 2) {
    return escapeRegExp(token);
  }

  // Normalize simple plural nouns/verbs back to base stem when appropriate
  let base = token;
  if (token.length > 4 && token.endsWith('ies')) {
    base = `${token.slice(0, -3)}y`;
  } else if (
    token.length > 3 &&
    token.endsWith('s') &&
    !token.endsWith('ss') &&
    !token.endsWith('us') &&
    !token.endsWith('is') &&
    !token.endsWith('ics')
  ) {
    base = token.slice(0, -1);
  }

  if (IRREGULAR_TOKEN_PATTERNS[base]) {
    return IRREGULAR_TOKEN_PATTERNS[base];
  }

  const variants = new Set<string>([escapeRegExp(token), escapeRegExp(base)]);

  if (base.length >= 4 && base.endsWith('e') && !base.endsWith('ee')) {
    const stem = escapeRegExp(base.slice(0, -1));
    variants.add(`${stem}(?:e|es|ed|ing)`);
  } else if (base.length >= 4 && /[^aeiou]y$/.test(base)) {
    const stem = escapeRegExp(base.slice(0, -1));
    variants.add(`${stem}(?:y|ys|ies|ied|ying)`);
  } else {
    const escapedBase = escapeRegExp(base);
    const lastChar = escapeRegExp(base[base.length - 1] ?? '');
    variants.add(`${escapedBase}(?:${lastChar}(?:ed|ing)|s|es|ed|ing)?`);
  }

  return `(?:${Array.from(variants).join('|')})`;
}

/**
 * Case-insensitive collocation matcher supporting English morphological inflections
 * (`-s`, `-es`, `-ed`, `-ing`, `-ies`/`-ied`, common irregular verbs, and flexible determiners).
 */
export function matchesCollocationInText(fullText: string, rawPhrase: string): boolean {
  if (!fullText || !rawPhrase) return false;

  const cleaned = rawPhrase
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\b(?:sb\/sth|sth\/sb|sb|sth|someone|something)\b/gi, ' ')
    .trim();

  const tokens = cleaned.match(/[a-zA-Z0-9']+/g);
  if (!tokens || tokens.length === 0) return false;

  const parts: string[] = [];
  for (let i = 0; i < tokens.length; i += 1) {
    const tok = tokens[i]!;
    const lower = tok.toLowerCase();
    if ((lower === 'a' || lower === 'an' || lower === 'the') && i > 0 && i < tokens.length - 1) {
      parts.push(`(?:[\\s-]+${buildMorphologicalTokenPattern(lower)})?`);
    } else {
      const prefix = parts.length > 0 ? '[\\s-]+' : '';
      parts.push(`${prefix}${buildMorphologicalTokenPattern(lower)}`);
    }
  }

  const pattern = `\\b${parts.join('')}\\b`;
  const regex = new RegExp(pattern, 'i');
  return regex.test(fullText);
}

/**
 * Server-side `collocationsUsed` derivation:
 * Completely ignores whatever `collocationsUsed` array the model claims and scans
 * concatenated `paragraphs[].text` against `pinnedCollocationPhrases` + curated academic collocations.
 */
export function deriveCollocationsUsed(
  fullText: string,
  pinnedCollocationPhrases?: string[],
): string[] {
  const candidates: string[] = [];
  const seenLower = new Set<string>();

  for (const phrase of [...(pinnedCollocationPhrases ?? []), ...COMMON_IELTS_COLLOCATIONS]) {
    const trimmed = phrase.trim();
    if (trimmed.length < 3) continue;
    const key = trimmed.toLowerCase();
    if (seenLower.has(key)) continue;
    seenLower.add(key);
    candidates.push(trimmed);
  }

  return candidates.filter((phrase) => matchesCollocationInText(fullText, phrase));
}

function expectedRolesForRequest(role: LabParagraphRequest['role']): OutputParagraphRole[] {
  if (role === 'full_essay') {
    return ['introduction', 'body_1', 'body_2', 'conclusion'];
  }
  return [role];
}

function wordBudgetDescription(
  role: LabParagraphRequest['role'],
  length: LabParagraphRequest['length'],
): string {
  const isCompact = length === 'compact';
  switch (role) {
    case 'introduction':
      return isCompact
        ? '28–40 words (compact ~30% shorter than standard)'
        : '40–55 words (standard)';
    case 'body_1':
    case 'body_2':
      return isCompact
        ? '70–90 words (compact ~30% shorter than standard)'
        : '100–130 words (standard)';
    case 'conclusion':
      return isCompact
        ? '25–38 words (compact ~30% shorter than standard)'
        : '35–50 words (standard)';
    case 'full_essay':
      return isCompact
        ? '200–240 words total across 4 paragraphs (introduction 28–40w, body_1 70–90w, body_2 70–90w, conclusion 25–38w)'
        : '260–300 words total across 4 paragraphs (introduction 40–55w, body_1 100–130w, body_2 100–130w, conclusion 35–50w)';
  }
}

export function buildLabParagraphSystemInstruction(req: LabParagraphRequest): string {
  const qTypeLabel = TASK2_QUESTION_TYPE_LABELS[req.questionType];
  const targetStr = req.targetBand.toFixed(1);

  return [
    'You are a Senior IELTS Writing Task 2 Curriculum Author and Certified Examiner.',
    `Write high-craft reference prose calibrated accurately to Band ${targetStr} for the topic "${req.topic}" and question type "${qTypeLabel}" (${req.questionType}).`,
    '',
    'MANDATORY PEDAGOGICAL & RHETORICAL RULES:',
    `1. REQUESTED ROLE: "${req.role}" | WORD BUDGET: ${wordBudgetDescription(req.role, req.length)}.`,
    '2. EXACT PARAGRAPH STRUCTURE & PART LABELS (in strict start-to-end order):',
    '   - `introduction`: parts MUST appear in order `Paraphrase` -> `Thesis` -> `Outline`.',
    '   - `body_1` / `body_2`: parts MUST appear in order `Topic sentence` -> `Explanation` -> `Example` -> `Link`.',
    '   - `conclusion`: parts MUST appear in order `Restatement` -> `Summary`.',
    '   - `full_essay`: return all 4 paragraphs in exact order [`introduction`, `body_1`, `body_2`, `conclusion`], each segmented with its canonical ordered `parts`.',
    '3. IDEA FIDELITY: Build ONLY on the learner’s selected ideas provided in the prompt. You may add at most ONE brief cohesive linking detail; do NOT introduce unrelated arguments.',
    '4. ZERO FAKE EVIDENCE: NEVER invent statistics, percentages, survey numbers, fake academic studies, or named institutions/sources (e.g., never write "According to a Harvard study" or "73% of workers"). Use realistic, general, defensible mechanisms and everyday institutional or societal examples.',
    '5. NATURAL PARAPHRASE: Do NOT copy the essay prompt wording verbatim. Reformulate key concepts using natural academic syntax and accurate collocations.',
    '6. COLLOCATION WEAVING: Weave the learner’s pinned collocation phrases naturally where grammatically appropriate without forcing awkward density.',
    '7. FORBID MEMORISED CLICHÉS: Never use cliché templates such as "Nowadays, it is a controversial issue", "In this modern era", "Every coin has two sides", "With the rapid development of science and technology", or "In a nutshell".',
    '8. EXACT IN-ORDER SUBSTRING RULE FOR `parts[].quote`: Every `quote` inside `parts` MUST be copied CHARACTER-FOR-CHARACTER as an exact contiguous substring of that paragraph’s `text`, and `parts` MUST partition the paragraph sequentially from beginning to end (`pos_0 < pos_1 < ...`) without overlapping.',
    '9. Return strictly valid JSON matching the schema with no markdown code fences.',
  ].join('\n');
}

export function buildLabParagraphUserPrompt(
  req: LabParagraphRequest,
  retryReason?: string,
): string {
  const lines: string[] = [
    `TOPIC: ${req.topic}`,
    `QUESTION TYPE: ${req.questionType} (${TASK2_QUESTION_TYPE_LABELS[req.questionType]})`,
    `CANDIDATE POSITION: ${req.position ?? 'balanced / appropriate to question type'}`,
    `PARAGRAPH ROLE TO GENERATE: ${req.role}`,
    `LENGTH MODE: ${req.length} (${wordBudgetDescription(req.role, req.length)})`,
    `TARGET BAND: ${req.targetBand.toFixed(1)}`,
    '',
    '=== ESSAY QUESTION ===',
    req.questionText,
    '',
    '=== SELECTED LEARNER IDEAS (USE ONLY THESE ARGUMENTS) ===',
  ];

  if (req.selectedIdeas && req.selectedIdeas.length > 0) {
    req.selectedIdeas.forEach((idea, idx) => {
      lines.push(
        `[Idea ${idx + 1} | id=${idea.id} | side=${idea.side}]`,
        `  Headline: ${idea.headline}`,
        `  Explanation: ${idea.explanation}`,
        `  Example angle: ${idea.exampleAngle}`,
      );
    });
  } else {
    lines.push(`Selected Idea IDs: ${req.selectedIdeaIds.join(', ')}`);
  }

  if (req.pinnedCollocationPhrases && req.pinnedCollocationPhrases.length > 0) {
    lines.push(
      '',
      '=== PINNED COLLOCATION PHRASES (WEAVE NATURALLY WHERE APPROPRIATE) ===',
      ...req.pinnedCollocationPhrases.map((phrase) => `- ${phrase}`),
    );
  }

  if (retryReason) {
    lines.push(
      '',
      '=== URGENT VERIFICATION CORRECTION NOTICE (RETRY ATTEMPT) ===',
      `Your previous response failed strict verification: ${retryReason}`,
      'Ensure every `parts[].quote` is copied verbatim character-for-character from `paragraph.text` in strictly sequential non-overlapping order from the start of the paragraph to the end, and output valid JSON only.',
    );
  }

  return lines.join('\n');
}

function stripJsonCodeFences(rawText: string): string {
  const trimmed = rawText.trim();
  if (trimmed.startsWith('```')) {
    return trimmed
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/, '')
      .trim();
  }
  return trimmed;
}

function isAbortOrTimeoutError(error: unknown): boolean {
  if (error instanceof GradeTimeoutError) return true;
  if (error && typeof error === 'object') {
    const name = 'name' in error && typeof error.name === 'string' ? error.name : '';
    const message = 'message' in error && typeof error.message === 'string' ? error.message : '';
    if (name === 'TimeoutError' || name === 'AbortError') return true;
    if (/timed?\s*out|aborted/i.test(message)) return true;
  }
  return false;
}

async function callGeminiLabWithTimeout(
  ai: GoogleGenAI,
  model: string,
  contents: string,
  config: GenerateContentConfig,
  timeoutMs: number,
): Promise<string> {
  const abortSignal = AbortSignal.timeout(timeoutMs);
  let timerId: ReturnType<typeof setTimeout> | undefined;

  const timeoutPromise = new Promise<never>((_, reject) => {
    timerId = setTimeout(() => {
      reject(new GradeTimeoutError('Idea Lab paragraph generation timed out after 60 seconds.'));
    }, timeoutMs);
  });

  try {
    const response = await Promise.race([
      ai.models.generateContent({
        model,
        contents,
        config: {
          ...config,
          abortSignal,
        },
      }),
      timeoutPromise,
    ]);
    return response?.text ?? '';
  } catch (error) {
    if (isAbortOrTimeoutError(error)) {
      throw new GradeTimeoutError('Idea Lab paragraph generation timed out after 60 seconds.');
    }
    throw new GradeUpstreamError('Upstream Gemini Idea Lab request failed.');
  } finally {
    if (timerId !== undefined) {
      clearTimeout(timerId);
    }
  }
}

/**
 * Validates raw model JSON against `LabParagraphResultSchema`, enforces exact in-order
 * `parts[].quote` substring verification, and re-derives `collocationsUsed` on the server.
 * When `allowFallbackFilter` is true (Attempt 2), stray non-matching parts are dropped
 * cleanly unless `parts` would become empty.
 */
export function verifyAndNormalizeLabParagraphResult(
  rawCandidate: unknown,
  req: Pick<LabParagraphRequest, 'role' | 'pinnedCollocationPhrases'>,
  options?: { allowFallbackFilter?: boolean },
): { ok: true; data: LabParagraphResult } | { ok: false; reason: string } {
  const parsed = LabParagraphResultSchema.safeParse(rawCandidate);
  if (!parsed.success) {
    const summary = parsed.error.issues
      .slice(0, 5)
      .map((issue) => `${issue.path.join('.') || 'root'}: ${issue.message}`)
      .join('; ');
    return { ok: false, reason: `Zod schema validation failed (${summary}).` };
  }

  const expectedRoles = expectedRolesForRequest(req.role);
  if (parsed.data.paragraphs.length !== expectedRoles.length) {
    return {
      ok: false,
      reason: `Expected ${expectedRoles.length} paragraph(s) for role "${req.role}", received ${parsed.data.paragraphs.length}.`,
    };
  }

  const verifiedParagraphs: LabGeneratedParagraph[] = [];

  for (let i = 0; i < parsed.data.paragraphs.length; i += 1) {
    const paragraph = parsed.data.paragraphs[i]!;
    const expectedRole = expectedRoles[i]!;

    if (paragraph.role !== expectedRole) {
      return {
        ok: false,
        reason: `Paragraph ${i + 1} has role "${paragraph.role}" instead of expected "${expectedRole}".`,
      };
    }

    const partCheck = verifyParagraphPartsInOrder(paragraph.text, paragraph.parts);
    if (partCheck.ok) {
      verifiedParagraphs.push({
        role: paragraph.role,
        text: paragraph.text,
        parts: partCheck.matchedParts.map((m) => ({ label: m.label, quote: m.quote })),
      });
      continue;
    }

    if (options?.allowFallbackFilter) {
      const salvaged = filterValidInOrderParts(paragraph.text, paragraph.parts);
      if (salvaged.length > 0) {
        verifiedParagraphs.push({
          role: paragraph.role,
          text: paragraph.text,
          parts: salvaged,
        });
        continue;
      }
    }

    return {
      ok: false,
      reason: `Paragraph "${paragraph.role}" failed quote verification: ${partCheck.reason}`,
    };
  }

  const combinedText = verifiedParagraphs.map((p) => p.text).join('\n\n');
  const collocationsUsed = deriveCollocationsUsed(combinedText, req.pinnedCollocationPhrases);

  const normalized: LabParagraphResult = {
    paragraphs: verifiedParagraphs,
    collocationsUsed,
    whyThisWorks: parsed.data.whyThisWorks
      .map((item) => item.trim())
      .filter(Boolean)
      .slice(0, 3),
    makeItYourOwn: parsed.data.makeItYourOwn
      .map((item) => item.trim())
      .filter(Boolean)
      .slice(0, 4),
  };

  const finalCheck = LabParagraphResultSchema.safeParse(normalized);
  if (!finalCheck.success) {
    return {
      ok: false,
      reason: 'Normalized paragraph output did not satisfy LabParagraphResultSchema.',
    };
  }

  return { ok: true, data: finalCheck.data };
}

function fallbackIdeaForIndex(req: LabParagraphRequest, index: number): LabIdeaContext {
  const provided = req.selectedIdeas?.[index] ?? req.selectedIdeas?.[0];
  if (provided) return provided;

  const topicLower = req.topic.toLowerCase();
  if (index === 0) {
    return {
      id: req.selectedIdeaIds[0] ?? 'idea-1',
      side: req.position === 'disagree' ? 'disagree' : 'agree',
      headline: `Targeted institutional reform strengthens long-term outcomes in ${topicLower}`,
      explanation: `Coordinated policy standards align everyday incentives with sustainable public benefit across ${topicLower}`,
      exampleAngle: `Municipalities and schools that pair clear standards with equitable access consistently narrow structural gaps`,
    };
  }

  return {
    id: req.selectedIdeaIds[1] ?? req.selectedIdeaIds[0] ?? 'idea-2',
    side: req.position === 'partly' ? 'counter-argument' : 'advantage',
    headline: `Individual accountability complements public investment in ${topicLower}`,
    explanation: `Regulations alone falter unless citizens and organisations adapt daily habits to support shared goals`,
    exampleAngle: `Community programmes work best when households actively participate alongside institutional support`,
  };
}

function cleanTrailingPeriod(text: string): string {
  return text.trim().replace(/[.!?]+$/, '');
}

function buildDeterministicParagraphForRole(
  role: OutputParagraphRole,
  req: LabParagraphRequest,
): LabGeneratedParagraph {
  const isCompact = req.length === 'compact';
  const topicLower = req.topic.toLowerCase();
  const pinned1 = req.pinnedCollocationPhrases?.[0]?.trim();
  const pinned2 = req.pinnedCollocationPhrases?.[1]?.trim();

  if (role === 'introduction') {
    const paraphrase = isCompact
      ? `Public debate increasingly centres on how societies should manage key priorities within ${topicLower}.`
      : `Public debate increasingly centres on how governments and citizens should balance competing priorities within ${topicLower} as social demands evolve.`;

    const thesis =
      req.position === 'disagree'
        ? `While short-term interventions attract attention, I firmly disagree that narrow measures alone can resolve structural pressures${pinned1 ? ` or ${pinned1.toLowerCase()}` : ''}.`
        : req.position === 'partly'
          ? `Although both perspectives carry merit, a calibrated combination of institutional reform and personal responsibility is far more effective${pinned1 ? ` to ${pinned1.toLowerCase()}` : ''}.`
          : `I strongly maintain that sustained, well-targeted policy action paired with civic participation offers the most credible path forward${pinned1 ? ` to ${pinned1.toLowerCase()}` : ''}.`;

    const outline = isCompact
      ? `This essay examines the primary mechanisms behind this stance.`
      : `This essay examines the core arguments selected below and explains why balanced implementation yields durable benefits.`;

    const parts: LabStructurePart[] = [
      { label: 'Paraphrase', quote: paraphrase },
      { label: 'Thesis', quote: thesis },
      { label: 'Outline', quote: outline },
    ];

    return {
      role: 'introduction',
      text: `${paraphrase} ${thesis} ${outline}`,
      parts,
    };
  }

  if (role === 'body_1' || role === 'body_2') {
    const idea = fallbackIdeaForIndex(req, role === 'body_1' ? 0 : 1);
    const chosenCollocation = role === 'body_1' ? pinned1 : (pinned2 ?? pinned1);

    const topicSentence = isCompact
      ? `${cleanTrailingPeriod(idea.headline)} represents a decisive factor in shaping ${topicLower}.`
      : `${cleanTrailingPeriod(idea.headline)} stands out as a decisive mechanism when evaluating long-term policy choices in ${topicLower}.`;

    const explanation = isCompact
      ? `${cleanTrailingPeriod(idea.explanation)}${chosenCollocation ? `, helping communities ${chosenCollocation.toLowerCase()}` : ', reinforcing equitable access across society'}.`
      : `${cleanTrailingPeriod(idea.explanation)}${chosenCollocation ? `, which enables institutions to ${chosenCollocation.toLowerCase()} without placing disproportionate burdens on vulnerable households` : ', which allows institutions to allocate public funding efficiently while safeguarding equitable access'}.`;

    const example = isCompact
      ? `For instance, ${cleanTrailingPeriod(idea.exampleAngle).replace(/^[A-Z]/, (c) => c.toLowerCase())}.`
      : `In practical terms, ${cleanTrailingPeriod(idea.exampleAngle).replace(/^[A-Z]/, (c) => c.toLowerCase())}, demonstrating how consistent standards translate principles into measurable everyday improvements.`;

    const link = isCompact
      ? `Consequently, this approach strengthens long-term resilience across ${topicLower}.`
      : `Consequently, anchoring reform in this mechanism ensures that progress within ${topicLower} remains both practical and socially sustainable.`;

    const parts: LabStructurePart[] = [
      { label: 'Topic sentence', quote: topicSentence },
      { label: 'Explanation', quote: explanation },
      { label: 'Example', quote: example },
      { label: 'Link', quote: link },
    ];

    return {
      role,
      text: `${topicSentence} ${explanation} ${example} ${link}`,
      parts,
    };
  }

  const restatement = isCompact
    ? `In conclusion, addressing complex challenges in ${topicLower} requires coordinated, evidence-informed commitment rather than isolated fixes.`
    : `In conclusion, addressing complex challenges across ${topicLower} demands coordinated commitment from both public institutions and individual citizens rather than one-sided measures.`;

  const summary = isCompact
    ? `Aligning clear standards with practical accountability secures lasting societal benefit.`
    : `By pairing clear structural priorities with everyday accountability${pinned2 ? ` and working to ${pinned2.toLowerCase()}` : ''}, societies can achieve durable, equitable progress.`;

  const parts: LabStructurePart[] = [
    { label: 'Restatement', quote: restatement },
    { label: 'Summary', quote: summary },
  ];

  return {
    role: 'conclusion',
    text: `${restatement} ${summary}`,
    parts,
  };
}

export function generateDeterministicLabParagraph(req: LabParagraphRequest): LabParagraphResult {
  const roles = expectedRolesForRequest(req.role);
  const paragraphs = roles.map((r) => buildDeterministicParagraphForRole(r, req));
  const fullText = paragraphs.map((p) => p.text).join('\n\n');
  const collocationsUsed = deriveCollocationsUsed(fullText, req.pinnedCollocationPhrases);
  const targetStr = req.targetBand.toFixed(1);

  const raw: LabParagraphResult = {
    paragraphs,
    collocationsUsed,
    whyThisWorks: [
      `Follows a transparent Band ${targetStr} rhetorical progression where each sentence fulfils a distinct examiner-recognised function without memorised clichés.`,
      'Develops only your selected argument angles using causal explanation and realistic institutional context rather than fabricated statistics.',
      'Sustains natural lexical cohesion and complex subordinate clauses calibrated to your chosen length and stance.',
    ],
    makeItYourOwn: [
      'Rewrite the opening clause using your own noun-phrase paraphrase of the prompt before looking back at the model.',
      'Swap the general illustration for a concrete local context from your country or academic field while keeping the causal link.',
    ],
  };

  const verified = verifyAndNormalizeLabParagraphResult(raw, req);
  if (!verified.ok) {
    throw new GradeUpstreamError(verified.reason);
  }
  return verified.data;
}

export async function generateLabParagraph(
  req: LabParagraphRequest,
  options?: { timeoutMs?: number },
): Promise<LabParagraphResult> {
  if (process.env.GRADE_MOCK_MODE === 'deterministic') {
    return generateDeterministicLabParagraph(req);
  }

  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === UNCONFIGURED_CREDENTIAL_MARKER) {
    if (process.env.VERCEL === '1') {
      return generateDeterministicLabParagraph(req);
    }
    throw new GradeConfigError('GEMINI_API_KEY is not configured in .env.local.');
  }

  const model = process.env.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL;
  const timeoutMs = options?.timeoutMs ?? GEMINI_TIMEOUT_MS;

  const ai = new GoogleGenAI({ apiKey });
  const systemInstruction = buildLabParagraphSystemInstruction(req);

  const baseConfig: GenerateContentConfig = {
    systemInstruction,
    temperature: 0.6,
    responseMimeType: 'application/json',
    responseSchema: LAB_PARAGRAPH_RESPONSE_SCHEMA,
  };

  let retryReason: string | undefined;

  for (let attempt = 1; attempt <= 2; attempt += 1) {
    const userPrompt = buildLabParagraphUserPrompt(req, retryReason);
    const rawText = await callGeminiLabWithTimeout(ai, model, userPrompt, baseConfig, timeoutMs);

    if (!rawText || rawText.trim().length === 0) {
      retryReason = 'Empty response text returned by model.';
      continue;
    }

    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(stripJsonCodeFences(rawText));
    } catch (err) {
      const detail = err instanceof Error ? err.message : 'Invalid JSON syntax';
      retryReason = `Malformed JSON output (${detail}).`;
      continue;
    }

    const verification = verifyAndNormalizeLabParagraphResult(parsedJson, req, {
      allowFallbackFilter: attempt === 2,
    });

    if (verification.ok) {
      return verification.data;
    }

    retryReason = verification.reason;
  }

  throw new GradeUpstreamError(
    'Unable to generate a verified structured reference paragraph after retry. Please try again.',
  );
}
