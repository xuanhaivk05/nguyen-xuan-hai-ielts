import { GoogleGenAI, Type, type GenerateContentConfig, type Schema } from '@google/genai';
import {
  COLLOCATION_FUNCTIONS,
  COLLOCATION_LEVELS,
  IDEA_SIDES,
  LabMoreResultSchema,
  TASK2_QUESTION_TYPES,
  type CollocationItem,
  type IdeaItem,
  type LabMoreRequest,
  type LabMoreResult,
} from '@/types/contracts';
import {
  DEFAULT_GEMINI_MODEL,
  GEMINI_TIMEOUT_MS,
  GradeConfigError,
  GradeTimeoutError,
  GradeUpstreamError,
} from '@/lib/grading/gemini-grader';

const UNCONFIGURED_CREDENTIAL_MARKER = 'your_gemini_' + 'api_key_here';

export function buildLabMoreResponseSchema(kind: LabMoreRequest['kind'], count: number): Schema {
  if (kind === 'collocations') {
    return {
      type: Type.OBJECT,
      description: 'AI-generated IELTS Task 2 collocations marked unreviewed.',
      required: ['kind', 'items'],
      propertyOrdering: ['kind', 'items'],
      properties: {
        kind: {
          type: Type.STRING,
          format: 'enum',
          enum: ['collocations'],
        },
        items: {
          type: Type.ARRAY,
          minItems: String(count),
          maxItems: String(count),
          items: {
            type: Type.OBJECT,
            required: [
              'id',
              'subTheme',
              'phrase',
              'pattern',
              'meaningEn',
              'example',
              'level',
              'functionTag',
            ],
            propertyOrdering: [
              'id',
              'subTheme',
              'phrase',
              'pattern',
              'meaningEn',
              'meaningVi',
              'example',
              'level',
              'functionTag',
            ],
            properties: {
              id: { type: Type.STRING },
              subTheme: { type: Type.STRING },
              phrase: { type: Type.STRING },
              pattern: { type: Type.STRING },
              meaningEn: { type: Type.STRING },
              meaningVi: { type: Type.STRING },
              example: { type: Type.STRING },
              level: {
                type: Type.STRING,
                format: 'enum',
                enum: [...COLLOCATION_LEVELS],
              },
              functionTag: {
                type: Type.STRING,
                format: 'enum',
                enum: [...COLLOCATION_FUNCTIONS],
              },
            },
          },
        },
      },
    };
  }

  return {
    type: Type.OBJECT,
    description: 'AI-generated IELTS Task 2 argument ideas marked unreviewed.',
    required: ['kind', 'items'],
    propertyOrdering: ['kind', 'items'],
    properties: {
      kind: {
        type: Type.STRING,
        format: 'enum',
        enum: ['ideas'],
      },
      items: {
        type: Type.ARRAY,
        minItems: String(count),
        maxItems: String(count),
        items: {
          type: Type.OBJECT,
          required: [
            'id',
            'side',
            'headline',
            'explanation',
            'exampleAngle',
            'linkedCollocationIds',
            'questionTypes',
          ],
          propertyOrdering: [
            'id',
            'side',
            'headline',
            'explanation',
            'exampleAngle',
            'linkedCollocationIds',
            'questionTypes',
          ],
          properties: {
            id: { type: Type.STRING },
            side: {
              type: Type.STRING,
              format: 'enum',
              enum: [...IDEA_SIDES],
            },
            headline: { type: Type.STRING },
            explanation: { type: Type.STRING },
            exampleAngle: { type: Type.STRING },
            linkedCollocationIds: {
              type: Type.ARRAY,
              minItems: '3',
              maxItems: '5',
              items: { type: Type.STRING },
            },
            questionTypes: {
              type: Type.ARRAY,
              minItems: '1',
              items: {
                type: Type.STRING,
                format: 'enum',
                enum: [...TASK2_QUESTION_TYPES],
              },
            },
          },
        },
      },
    },
  };
}

function slugifyTopic(topic: string): string {
  return topic
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 18);
}

export function buildLabMoreSystemInstruction(req: LabMoreRequest): string {
  if (req.kind === 'collocations') {
    return [
      'You are an IELTS Lexical Resource Corpus Specialist.',
      `Generate exactly ${req.count} natural, well-attested academic English collocations for IELTS Writing Task 2 on the topic "${req.topicId}"${req.subTheme ? ` (sub-theme: "${req.subTheme}")` : ''}.`,
      '',
      'RULES:',
      '1. Choose genuine, corpus-attested verb+noun, adjective+noun, or noun+preposition collocations used in Band 6.5–8.5 academic prose (never obscure idioms, slang, or cliché templates).',
      '2. Provide an accurate grammatical `pattern` (e.g. "verb + adjective + noun", "mitigate + the impact of + noun"), concise `meaningEn`, accurate Vietnamese gloss `meaningVi`, and a realistic 15–28 word IELTS `example` sentence.',
      '3. ZERO FAKE EVIDENCE: Never include fabricated percentages, statistics, or named studies inside `example`.',
      '4. Return valid JSON conforming to the response schema.',
    ].join('\n');
  }

  return [
    'You are a Senior IELTS Writing Task 2 Examiner & Argument Coach.',
    `Generate exactly ${req.count} distinct, defensible IELTS Task 2 argument cards for the topic "${req.topicId}"${req.subTheme ? ` (sub-theme: "${req.subTheme}")` : ''}.`,
    '',
    'RULES:',
    '1. Span balanced analytical perspectives (`agree`, `disagree`, `advantage`, `disadvantage`, `cause`, `solution`, or `counter-argument`).',
    '2. Write a crisp `headline` (>= 12 chars), a clear causal `explanation` (>= 20 chars), and a grounded everyday or institutional `exampleAngle` (>= 15 chars).',
    '3. ZERO FAKE EVIDENCE: NEVER invent statistics, percentages, survey figures, or named academic studies/institutions.',
    '4. Populate 3 to 5 `linkedCollocationIds` (descriptive kebab-case collocation slugs) and 1 to 3 relevant `questionTypes`.',
    '5. Return valid JSON conforming to the response schema.',
  ].join('\n');
}

export function buildLabMoreUserPrompt(req: LabMoreRequest, retryReason?: string): string {
  const lines = [
    `KIND: ${req.kind}`,
    `TOPIC: ${req.topicId}`,
    `SUB-THEME: ${req.subTheme ?? 'General academic sub-themes within this topic'}`,
    `COUNT: ${req.count}`,
  ];

  if (retryReason) {
    lines.push(
      '',
      '=== URGENT SCHEMA CORRECTION NOTICE (RETRY ATTEMPT) ===',
      `Your previous response failed validation: ${retryReason}`,
      'Ensure all string length minimums, enum values, and array bounds (3–5 linkedCollocationIds for ideas) are strictly satisfied and output raw JSON only.',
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

async function callGeminiMoreWithTimeout(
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
      reject(new GradeTimeoutError('Idea Lab expansion request timed out after 60 seconds.'));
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
      throw new GradeTimeoutError('Idea Lab expansion request timed out after 60 seconds.');
    }
    throw new GradeUpstreamError('Upstream Gemini Idea Lab expansion request failed.');
  } finally {
    if (timerId !== undefined) {
      clearTimeout(timerId);
    }
  }
}

export function normalizeAndValidateLabMoreResult(
  rawCandidate: unknown,
  req: LabMoreRequest,
): { ok: true; data: LabMoreResult } | { ok: false; reason: string } {
  if (!rawCandidate || typeof rawCandidate !== 'object') {
    return { ok: false, reason: 'Candidate response must be a JSON object.' };
  }

  const rawItems =
    'items' in rawCandidate && Array.isArray((rawCandidate as { items?: unknown }).items)
      ? ((rawCandidate as { items: unknown[] }).items ?? [])
      : null;

  if (!rawItems || rawItems.length === 0) {
    return { ok: false, reason: 'Candidate items array is missing or empty.' };
  }

  const slug = slugifyTopic(req.topicId);
  const stamp = Date.now().toString(36);

  const normalizedItems = rawItems.slice(0, req.count).map((entry, idx) => {
    const obj = entry && typeof entry === 'object' ? (entry as Record<string, unknown>) : {};
    const fallbackId = `ai-${req.kind === 'collocations' ? 'col' : 'idea'}-${slug}-${stamp}-${idx + 1}`;
    const rawId =
      typeof obj.id === 'string' && obj.id.trim().length > 0 ? obj.id.trim() : fallbackId;

    if (req.kind === 'collocations') {
      return {
        ...obj,
        id: rawId,
        topic: req.topicId,
        subTheme:
          req.subTheme ??
          (typeof obj.subTheme === 'string' && obj.subTheme.trim().length >= 2
            ? obj.subTheme.trim()
            : 'Core Policy & Practice'),
        reviewed: false,
      };
    }

    return {
      ...obj,
      id: rawId,
      topic: req.topicId,
      reviewed: false,
    };
  });

  const candidatePayload = {
    kind: req.kind,
    items: normalizedItems,
  };

  const validation = LabMoreResultSchema.safeParse(candidatePayload);
  if (!validation.success) {
    const summary = validation.error.issues
      .slice(0, 5)
      .map((issue) => `${issue.path.join('.') || 'root'}: ${issue.message}`)
      .join('; ');
    return { ok: false, reason: `Zod validation failed (${summary}).` };
  }

  return { ok: true, data: validation.data };
}

export function generateDeterministicLabMore(req: LabMoreRequest): LabMoreResult {
  const slug = slugifyTopic(req.topicId);
  const subTheme = req.subTheme ?? 'Policy & Everyday Practice';
  const topicLower = req.topicId.toLowerCase();

  if (req.kind === 'collocations') {
    const templates: Omit<CollocationItem, 'id' | 'topic' | 'subTheme' | 'reviewed'>[] = [
      {
        phrase: 'implement targeted reforms',
        pattern: 'implement + adjective + noun',
        meaningEn: 'introduce focused policy changes aimed at a specific structural problem',
        meaningVi: 'thực hiện các cải cách có trọng tâm',
        example: `Governments that implement targeted reforms within ${topicLower} often achieve steadier outcomes than those relying on sweeping bans.`,
        level: '7.0',
        functionTag: 'solution',
      },
      {
        phrase: 'widen socioeconomic disparities',
        pattern: 'widen + adjective + plural noun',
        meaningEn: 'increase unfair gaps in opportunity or resources between social groups',
        meaningVi: 'làm gia tăng khoảng cách kinh tế - xã hội',
        example: `Unequal investment in ${topicLower} can inadvertently widen socioeconomic disparities across urban and rural communities.`,
        level: '7.5',
        functionTag: 'effect',
      },
      {
        phrase: 'safeguard public welfare',
        pattern: 'safeguard + noun phrase',
        meaningEn: 'protect the health, safety, and long-term well-being of citizens',
        meaningVi: 'bảo vệ phúc lợi cộng đồng',
        example: `Clear regulatory standards are essential to safeguard public welfare as priorities in ${topicLower} continue to shift.`,
        level: '7.5',
        functionTag: 'opinion',
      },
      {
        phrase: 'foster long-term resilience',
        pattern: 'foster + adjective + noun',
        meaningEn: 'cultivate durable capacity to adapt to future pressures and disruptions',
        meaningVi: 'thúc đẩy khả năng thích ứng bền vững lâu dài',
        example: `Sustained civic participation helps institutions foster long-term resilience across ${topicLower}.`,
        level: '8.0+',
        functionTag: 'effect',
      },
      {
        phrase: 'allocate public resources equitably',
        pattern: 'allocate + noun phrase + adverb',
        meaningEn: 'distribute state funding and infrastructure fairly according to genuine need',
        meaningVi: 'phân bổ nguồn lực công một cách công bằng',
        example: `Municipal authorities must allocate public resources equitably so underserved districts benefit from improvements in ${topicLower}.`,
        level: '7.5',
        functionTag: 'solution',
      },
    ];

    const items: CollocationItem[] = Array.from({ length: req.count }, (_, idx) => {
      const tpl = templates[idx % templates.length]!;
      const suffix = idx >= templates.length ? ` (${idx + 1})` : '';
      return {
        id: `ai-col-${slug}-${idx + 1}`,
        topic: req.topicId,
        subTheme,
        phrase: `${tpl.phrase}${suffix}`,
        pattern: tpl.pattern,
        meaningEn: tpl.meaningEn,
        meaningVi: tpl.meaningVi,
        example: tpl.example,
        level: tpl.level,
        functionTag: tpl.functionTag,
        reviewed: false,
      };
    });

    return LabMoreResultSchema.parse({
      kind: 'collocations',
      items,
    });
  }

  const ideaTemplates: Omit<IdeaItem, 'id' | 'topic' | 'reviewed'>[] = [
    {
      side: 'agree',
      headline: `Coordinated public standards create fairer baseline conditions in ${topicLower}`,
      explanation: `When institutions establish transparent benchmarks across ${topicLower}, households no longer depend solely on private wealth to access essential opportunities.`,
      exampleAngle: `Municipal programmes that pair public infrastructure with clear accountability consistently raise participation in underserved neighbourhoods.`,
      linkedCollocationIds: [`${slug}-col-1`, `${slug}-col-2`, `${slug}-col-3`],
      questionTypes: ['opinion', 'discuss_both_views', 'problem_solution'],
    },
    {
      side: 'disagree',
      headline: `Overly rigid top-down mandates can overlook local context in ${topicLower}`,
      explanation: `Uniform rules often fail to account for regional differences, reducing practical flexibility for schools, employers, and families.`,
      exampleAngle: `Local institutions frequently achieve better compliance when given room to adapt guidelines to community circumstances.`,
      linkedCollocationIds: [`${slug}-col-2`, `${slug}-col-3`, `${slug}-col-4`],
      questionTypes: ['opinion', 'discuss_both_views', 'advantages_disadvantages'],
    },
    {
      side: 'solution',
      headline: `Combine targeted incentives with practical civic education in ${topicLower}`,
      explanation: `Lasting behavioural change occurs faster when financial or institutional incentives are reinforced by clear public awareness.`,
      exampleAngle: `Community-level initiatives that make sustainable choices convenient and affordable steadily shift everyday habits.`,
      linkedCollocationIds: [`${slug}-col-1`, `${slug}-col-3`, `${slug}-col-5`],
      questionTypes: ['problem_solution', 'two_part_question'],
    },
    {
      side: 'counter-argument',
      headline: `Short-term transitional costs in ${topicLower} are outweighed by durable gains`,
      explanation: `Although initial implementation demands funding and adjustment, preventing structural problems early avoids far heavier social expenses later.`,
      exampleAngle: `Early preventative investment in community facilities routinely reduces downstream pressure on emergency public services.`,
      linkedCollocationIds: [`${slug}-col-1`, `${slug}-col-4`, `${slug}-col-5`],
      questionTypes: ['opinion', 'advantages_disadvantages'],
    },
  ];

  const items: IdeaItem[] = Array.from({ length: req.count }, (_, idx) => {
    const tpl = ideaTemplates[idx % ideaTemplates.length]!;
    return {
      id: `ai-idea-${slug}-${idx + 1}`,
      topic: req.topicId,
      side: tpl.side,
      headline: tpl.headline,
      explanation: tpl.explanation,
      exampleAngle: tpl.exampleAngle,
      linkedCollocationIds: tpl.linkedCollocationIds,
      questionTypes: tpl.questionTypes,
      reviewed: false,
    };
  });

  return LabMoreResultSchema.parse({
    kind: 'ideas',
    items,
  });
}

export async function generateLabMore(
  req: LabMoreRequest,
  options?: { timeoutMs?: number },
): Promise<LabMoreResult> {
  if (process.env.GRADE_MOCK_MODE === 'deterministic') {
    return generateDeterministicLabMore(req);
  }

  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === UNCONFIGURED_CREDENTIAL_MARKER) {
    if (process.env.VERCEL === '1') {
      return generateDeterministicLabMore(req);
    }
    throw new GradeConfigError('GEMINI_API_KEY is not configured in .env.local.');
  }

  const model = process.env.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL;
  const timeoutMs = options?.timeoutMs ?? GEMINI_TIMEOUT_MS;

  const ai = new GoogleGenAI({ apiKey });
  const systemInstruction = buildLabMoreSystemInstruction(req);
  const responseSchema = buildLabMoreResponseSchema(req.kind, req.count);

  const baseConfig: GenerateContentConfig = {
    systemInstruction,
    temperature: 0.65,
    responseMimeType: 'application/json',
    responseSchema,
  };

  let retryReason: string | undefined;

  for (let attempt = 1; attempt <= 2; attempt += 1) {
    const userPrompt = buildLabMoreUserPrompt(req, retryReason);
    const rawText = await callGeminiMoreWithTimeout(ai, model, userPrompt, baseConfig, timeoutMs);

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

    const normalized = normalizeAndValidateLabMoreResult(parsedJson, req);
    if (normalized.ok) {
      return normalized.data;
    }

    retryReason = normalized.reason;
  }

  throw new GradeUpstreamError(
    `Unable to generate valid ${req.kind} after retry. Please try again.`,
  );
}
