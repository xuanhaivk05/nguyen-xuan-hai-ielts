import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';
import {
  generateTask1Variation,
  isGeneratableTask1Type,
} from '@/features/task1/generator/chartGenerator';
import { TASK1_PROMPTS, TASK2_PROMPTS } from '@/lib/prompts/catalog';
import {
  LineDashStyleSchema,
  MapFillToneSchema,
  ProcessStageIconSchema,
  SOURCE_NOTE_LITERAL,
  SeriesPatternSchema,
  TASK1_TYPES,
  TASK1_TYPE_LABELS,
  TASK2_QUESTION_TYPES,
  TASK2_QUESTION_TYPE_LABELS,
  TASK2_TOPICS,
  Task1PromptItemSchema,
  Task2PromptItemSchema,
  type LineDashStyle,
  type MapFillTone,
  type ProcessStageIcon,
  type SeriesPattern,
  type Task1PromptItem,
  type Task1Type,
  type Task2PromptItem,
  type Task2QuestionType,
  type Task2Topic,
} from '@/types/contracts';

const UNCONFIGURED_CREDENTIAL_MARKER = 'your_gemini_' + 'api_key_here';
const PROMPT_GEN_TIMEOUT_MS = 35_000;

export const GeneratePromptRequestSchema = z.object({
  task: z.enum(['task1', 'task2']),
  task1Type: z.enum([...TASK1_TYPES, 'any']).optional(),
  task2Topic: z.enum([...TASK2_TOPICS, 'any']).optional(),
  task2QuestionType: z.enum([...TASK2_QUESTION_TYPES, 'any']).optional(),
  excludePrompts: z.array(z.string()).max(12).optional(),
});

export type GeneratePromptRequest = z.infer<typeof GeneratePromptRequestSchema>;

export type GeneratePromptResponse =
  | { task: 'task1'; prompt: Task1PromptItem; engine: 'gemini' | 'fallback' }
  | { task: 'task2'; prompt: Task2PromptItem; engine: 'gemini' | 'fallback' };

export class PromptConfigError extends Error {
  readonly statusCode = 503;
  constructor(message = 'GEMINI_API_KEY is not configured in .env.local.') {
    super(message);
    this.name = 'PromptConfigError';
  }
}

export class PromptUpstreamError extends Error {
  readonly statusCode = 502;
  constructor(message = 'Unable to generate a new IELTS prompt from Gemini right now.') {
    super(message);
    this.name = 'PromptUpstreamError';
  }
}

function pickRandom<T>(items: readonly T[]): T {
  return items[Math.floor(Math.random() * items.length)]!;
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

function makeUniqueId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now().toString(36)}-${rand}`;
}

async function callGeminiJson(
  apiKey: string,
  primaryModel: string,
  systemInstruction: string,
  userPrompt: string,
): Promise<unknown> {
  const ai = new GoogleGenAI({ apiKey });
  let activeModel = primaryModel;

  for (let attempt = 1; attempt <= 2; attempt += 1) {
    try {
      const response = await ai.models.generateContent({
        model: activeModel,
        contents: userPrompt,
        config: {
          systemInstruction,
          temperature: 0.9,
          responseMimeType: 'application/json',
          abortSignal: AbortSignal.timeout(PROMPT_GEN_TIMEOUT_MS),
        },
      });
      const raw = response?.text ?? '';
      return JSON.parse(stripJsonCodeFences(raw));
    } catch {
      if (attempt === 1 && activeModel !== 'gemini-2.5-flash') {
        activeModel = 'gemini-2.5-flash';
        continue;
      }
    }
  }

  throw new PromptUpstreamError();
}

function buildTask2SystemInstruction(): string {
  return [
    'You are an official IELTS Academic Writing exam writer.',
    'Generate ONE brand-new, authentic, realistic IELTS Writing Task 2 essay prompt.',
    'The prompt should feel like a real 2024–2026 British Council / IDP exam question: clear, debatable, globally relevant, concise (2–3 sentences), and ending with the exact official question instruction matching the requested questionType.',
    'Return ONLY valid JSON matching: { "topic": string, "questionType": string, "prompt": string }.',
  ].join('\n');
}

function buildTask2UserPrompt(
  topic: Task2Topic,
  questionType: Task2QuestionType,
  excludePrompts?: string[],
): string {
  const excludeBlock =
    excludePrompts && excludePrompts.length > 0
      ? `\nAvoid repeating or closely paraphrasing any of these recent prompts:\n${excludePrompts
          .slice(-8)
          .map((p) => `- ${p.slice(0, 140)}`)
          .join('\n')}`
      : '';

  return [
    `Generate a fresh IELTS Writing Task 2 prompt.`,
    `Topic: "${topic}"`,
    `Question type: "${questionType}" (${TASK2_QUESTION_TYPE_LABELS[questionType]})`,
    `Randomness seed: ${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    excludeBlock,
    '',
    'Return JSON: { "topic": "<exact topic>", "questionType": "<exact questionType>", "prompt": "<authentic 2-3 sentence IELTS prompt>" }',
  ].join('\n');
}

const DEFAULT_PATTERNS: SeriesPattern[] = [
  'solid_black',
  'diagonal_hatch',
  'dots',
  'solid_mid_grey',
  'cross_hatch',
  'horizontal_stripe',
];
const DEFAULT_DASHES: LineDashStyle[] = ['solid', 'dashed', 'dotted', 'dash_dot'];

function buildTask1VisualInstruction(type: Task1Type): string {
  switch (type) {
    case 'line_graph':
    case 'bar_chart':
    case 'pie_chart':
    case 'mixed_charts': {
      const kindMap = {
        line_graph: 'line',
        bar_chart: 'bar',
        pie_chart: 'pie',
        mixed_charts: 'mixed',
      } as const;
      const kind = kindMap[type];
      return [
        `visual must be a JSON object with kind: "${kind}":`,
        `{`,
        `  "kind": "${kind}",`,
        `  "title": "Concise chart title",`,
        `  "subtitle": "Optional timeframe or scope",`,
        `  "unit": "${kind === 'pie' ? '%' : 'e.g. %, million tonnes, USD thousands'}",`,
        kind === 'mixed' ? `  "secondaryUnit": "secondary y-axis unit",` : '',
        `  "labels": [${kind === 'pie' ? '4 to 6 category names' : '5 to 6 years or categories'}],`,
        `  "series": [`,
        kind === 'pie'
          ? `    { "label": "Year or group", "data": [numbers summing to 100 matching labels.length] }`
          : kind === 'mixed'
            ? `    { "label": "Series A", "data": [numbers matching labels.length], "chartType": "bar", "yAxisID": "y" },\n    { "label": "Series B", "data": [numbers matching labels.length], "chartType": "line", "yAxisID": "y1" }`
            : `    { "label": "Series name", "data": [numbers matching labels.length] } // 2 to 4 series`,
        `  ]`,
        `}`,
      ]
        .filter(Boolean)
        .join('\n');
    }
    case 'table':
      return [
        'visual must be a JSON object with kind: "table":',
        '{',
        '  "kind": "table",',
        '  "title": "Concise table title",',
        '  "unit": "e.g. % or thousands",',
        '  "headers": ["Category", "Col 1", "Col 2", "Col 3", "Col 4"],',
        '  "rows": [ ["Row 1", 12.4, 15.8, 19.2, 24.5], ... ] // 4 to 6 rows, each row length MUST equal headers.length',
        '}',
      ].join('\n');
    case 'process':
      return [
        'visual must be a JSON object with kind: "process":',
        '{',
        '  "kind": "process",',
        '  "variant": "manufacturing" or "natural_cycle",',
        '  "title": "Concise process diagram title",',
        '  "isCyclic": true or false,',
        '  "stages": [',
        '    { "step": 1, "label": "Short stage title", "description": "1 concise factual phrase", "icon": one of ["sun","cloud","water","leaf","factory","filter","heat","gear","package","recycle"] }',
        '    // 5 to 7 ordered stages',
        '  ]',
        '}',
      ].join('\n');
    case 'map':
      return [
        'visual must be a JSON object with kind: "map":',
        '{',
        '  "kind": "map",',
        '  "title": "Concise map transformation title",',
        '  "beforeLabel": "e.g. 1995",',
        '  "afterLabel": "e.g. Present",',
        '  "legend": [ { "label": "Buildings", "fill": "dark_grey" }, { "label": "Green space", "fill": "dots" }, { "label": "New facilities", "fill": "black" } ],',
        '  "beforeFeatures": [ { "id": "b1", "label": "Old Factory", "shape": "rect", "x": 20, "y": 25, "width": 22, "height": 14, "fill": "dark_grey" }, ... ], // 5 to 7 features with x,y in 10..85, width in 10..30, height in 8..22',
        '  "afterFeatures": [ { "id": "a1", "label": "Shopping Centre", "shape": "rect", "x": 20, "y": 25, "width": 22, "height": 14, "fill": "black" }, ... ] // 5 to 7 features showing clear before/after changes',
        '}',
        'Allowed shapes: "rect", "circle", "road_h", "road_v", "river", "park", "bridge". Allowed fills: "black", "dark_grey", "light_grey", "hatch", "dots", "white".',
      ].join('\n');
  }
}

function normalizeGeneratedTask1(raw: unknown, type: Task1Type): Task1PromptItem {
  const obj = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const title =
    typeof obj.title === 'string' && obj.title.trim().length > 0
      ? obj.title.trim()
      : `IELTS ${TASK1_TYPE_LABELS[type]} Task`;
  const prompt =
    typeof obj.prompt === 'string' && obj.prompt.trim().length >= 20
      ? obj.prompt.trim()
      : `The ${TASK1_TYPE_LABELS[type].toLowerCase()} below illustrates key data trends across the surveyed categories.`;

  const rawNotes = Array.isArray(obj.hiddenExaminerNotes)
    ? obj.hiddenExaminerNotes
        .filter((n): n is string => typeof n === 'string' && n.trim().length >= 5)
        .map((n) => n.trim())
    : [];
  const hiddenExaminerNotes =
    rawNotes.length >= 2
      ? rawNotes.slice(0, 6)
      : [
          `Identify the overarching trend or primary structural shift in "${title}".`,
          'Group and compare the most significant categories or stages accurately without listing mechanically.',
        ];

  const v = (obj.visual && typeof obj.visual === 'object' ? obj.visual : {}) as Record<
    string,
    unknown
  >;

  let visual: Task1PromptItem['visual'];

  if (type === 'table') {
    const headers = Array.isArray(v.headers)
      ? v.headers.map((h) => String(h).trim()).filter(Boolean)
      : ['Category', '2000', '2010', '2020'];
    const safeHeaders = headers.length >= 2 ? headers : ['Category', '2000', '2010', '2020'];
    const rawRows = Array.isArray(v.rows) ? v.rows : [];
    const safeRows = rawRows
      .filter((r): r is unknown[] => Array.isArray(r) && r.length >= 2)
      .map((r) =>
        safeHeaders.map((_, idx) => {
          const cell = r[idx];
          if (typeof cell === 'number' && Number.isFinite(cell)) return cell;
          if (typeof cell === 'string' && cell.trim().length > 0) return cell.trim();
          return idx === 0 ? 'Item' : 0;
        }),
      );
    visual = {
      kind: 'table',
      title: typeof v.title === 'string' && v.title.trim() ? v.title.trim() : title,
      ...(typeof v.subtitle === 'string' && v.subtitle.trim()
        ? { subtitle: v.subtitle.trim() }
        : {}),
      ...(typeof v.unit === 'string' && v.unit.trim() ? { unit: v.unit.trim() } : {}),
      headers: safeHeaders,
      rows:
        safeRows.length >= 2
          ? safeRows
          : [
              ['Group A', 24, 31, 40].slice(0, safeHeaders.length),
              ['Group B', 48, 42, 35].slice(0, safeHeaders.length),
            ],
    };
  } else if (type === 'process') {
    const rawStages = Array.isArray(v.stages) ? v.stages : [];
    const safeStages = rawStages
      .filter((s): s is Record<string, unknown> => Boolean(s && typeof s === 'object'))
      .map((s, idx) => {
        const iconParsed = ProcessStageIconSchema.safeParse(s.icon);
        const icon: ProcessStageIcon = iconParsed.success ? iconParsed.data : 'gear';
        return {
          step: idx + 1,
          label:
            typeof s.label === 'string' && s.label.trim() ? s.label.trim() : `Stage ${idx + 1}`,
          description:
            typeof s.description === 'string' && s.description.trim()
              ? s.description.trim()
              : `Step ${idx + 1} of the process.`,
          icon,
        };
      });
    visual = {
      kind: 'process',
      variant: v.variant === 'natural_cycle' ? 'natural_cycle' : 'manufacturing',
      title: typeof v.title === 'string' && v.title.trim() ? v.title.trim() : title,
      ...(typeof v.subtitle === 'string' && v.subtitle.trim()
        ? { subtitle: v.subtitle.trim() }
        : {}),
      isCyclic: Boolean(v.isCyclic),
      stages: safeStages,
    };
  } else if (type === 'map') {
    const allowedShapes = new Set([
      'rect',
      'circle',
      'road_h',
      'road_v',
      'river',
      'park',
      'bridge',
    ]);
    const normalizeFeatures = (arr: unknown, prefix: string) =>
      (Array.isArray(arr) ? arr : [])
        .filter((f): f is Record<string, unknown> => Boolean(f && typeof f === 'object'))
        .map((f, idx) => {
          const fillParsed = MapFillToneSchema.safeParse(f.fill);
          const fill: MapFillTone = fillParsed.success ? fillParsed.data : 'light_grey';
          const shape =
            typeof f.shape === 'string' && allowedShapes.has(f.shape)
              ? (f.shape as 'rect' | 'circle' | 'road_h' | 'road_v' | 'river' | 'park' | 'bridge')
              : 'rect';
          const x =
            typeof f.x === 'number' && Number.isFinite(f.x)
              ? Math.min(92, Math.max(8, f.x))
              : 20 + (idx % 3) * 28;
          const y =
            typeof f.y === 'number' && Number.isFinite(f.y)
              ? Math.min(92, Math.max(8, f.y))
              : 25 + Math.floor(idx / 3) * 35;
          const width =
            typeof f.width === 'number' && Number.isFinite(f.width)
              ? Math.min(40, Math.max(8, f.width))
              : 18;
          const height =
            typeof f.height === 'number' && Number.isFinite(f.height)
              ? Math.min(30, Math.max(6, f.height))
              : 12;
          return {
            id: typeof f.id === 'string' && f.id.trim() ? f.id.trim() : `${prefix}-${idx + 1}`,
            label:
              typeof f.label === 'string' && f.label.trim() ? f.label.trim() : `Feature ${idx + 1}`,
            shape,
            x,
            y,
            width,
            height,
            fill,
          };
        });

    const rawLegend = Array.isArray(v.legend) ? v.legend : [];
    const safeLegend = rawLegend
      .filter((l): l is Record<string, unknown> => Boolean(l && typeof l === 'object'))
      .map((l) => {
        const fillParsed = MapFillToneSchema.safeParse(l.fill);
        return {
          label: typeof l.label === 'string' && l.label.trim() ? l.label.trim() : 'Area',
          fill: fillParsed.success ? fillParsed.data : ('dark_grey' as MapFillTone),
        };
      });

    visual = {
      kind: 'map',
      title: typeof v.title === 'string' && v.title.trim() ? v.title.trim() : title,
      beforeLabel:
        typeof v.beforeLabel === 'string' && v.beforeLabel.trim() ? v.beforeLabel.trim() : '1995',
      afterLabel:
        typeof v.afterLabel === 'string' && v.afterLabel.trim() ? v.afterLabel.trim() : 'Present',
      legend:
        safeLegend.length >= 2
          ? safeLegend
          : [
              { label: 'Existing structures', fill: 'dark_grey' },
              { label: 'New developments', fill: 'black' },
            ],
      beforeFeatures: normalizeFeatures(v.beforeFeatures, 'before'),
      afterFeatures: normalizeFeatures(v.afterFeatures, 'after'),
    };
  } else {
    const kind =
      type === 'line_graph'
        ? 'line'
        : type === 'bar_chart'
          ? 'bar'
          : type === 'pie_chart'
            ? 'pie'
            : 'mixed';
    const labels = Array.isArray(v.labels)
      ? v.labels.map((l) => String(l).trim()).filter(Boolean)
      : ['2005', '2010', '2015', '2020', '2025'];
    const safeLabels = labels.length >= 2 ? labels : ['2005', '2010', '2015', '2020', '2025'];
    const rawSeries = Array.isArray(v.series) ? v.series : [];
    const safeSeries = rawSeries
      .filter((s): s is Record<string, unknown> => Boolean(s && typeof s === 'object'))
      .map((s, idx) => {
        const rawData = Array.isArray(s.data) ? s.data : [];
        const alignedData = safeLabels.map((_, dIdx) => {
          const n = Number(rawData[dIdx]);
          return Number.isFinite(n) ? Math.round(n * 10) / 10 : 10 + dIdx * 5;
        });
        const patternParsed = SeriesPatternSchema.safeParse(s.pattern);
        const dashParsed = LineDashStyleSchema.safeParse(s.dashStyle);
        return {
          label:
            typeof s.label === 'string' && s.label.trim() ? s.label.trim() : `Series ${idx + 1}`,
          data: alignedData,
          pattern: patternParsed.success
            ? patternParsed.data
            : DEFAULT_PATTERNS[idx % DEFAULT_PATTERNS.length]!,
          dashStyle: dashParsed.success
            ? dashParsed.data
            : DEFAULT_DASHES[idx % DEFAULT_DASHES.length]!,
          ...(kind === 'mixed'
            ? {
                chartType:
                  s.chartType === 'line' || s.chartType === 'bar'
                    ? s.chartType
                    : idx === 0
                      ? ('bar' as const)
                      : ('line' as const),
                yAxisID:
                  s.yAxisID === 'y' || s.yAxisID === 'y1'
                    ? s.yAxisID
                    : idx === 0
                      ? ('y' as const)
                      : ('y1' as const),
              }
            : {}),
        };
      });

    visual = {
      kind,
      title: typeof v.title === 'string' && v.title.trim() ? v.title.trim() : title,
      ...(typeof v.subtitle === 'string' && v.subtitle.trim()
        ? { subtitle: v.subtitle.trim() }
        : {}),
      unit:
        typeof v.unit === 'string' && v.unit.trim()
          ? v.unit.trim()
          : kind === 'pie'
            ? '%'
            : 'units',
      ...(kind === 'mixed' && typeof v.secondaryUnit === 'string' && v.secondaryUnit.trim()
        ? { secondaryUnit: v.secondaryUnit.trim() }
        : {}),
      labels: safeLabels,
      series: safeSeries,
    };
  }

  return Task1PromptItemSchema.parse({
    id: makeUniqueId(`gemini-t1-${type}`),
    type,
    questionType: 'academic_report',
    title,
    prompt,
    visual,
    hiddenExaminerNotes,
    sourceNote: SOURCE_NOTE_LITERAL,
  });
}

function fallbackGeneratePrompt(req: GeneratePromptRequest): GeneratePromptResponse {
  if (req.task === 'task1') {
    const type: Task1Type =
      req.task1Type && req.task1Type !== 'any' ? req.task1Type : pickRandom(TASK1_TYPES);
    if (isGeneratableTask1Type(type)) {
      const seed = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
      return { task: 'task1', prompt: generateTask1Variation(type, seed), engine: 'fallback' };
    }
    const pool = TASK1_PROMPTS.filter((p) => p.type === type);
    return {
      task: 'task1',
      prompt: pickRandom(pool.length > 0 ? pool : TASK1_PROMPTS),
      engine: 'fallback',
    };
  }

  const topicPool =
    req.task2Topic && req.task2Topic !== 'any'
      ? TASK2_PROMPTS.filter((p) => p.topic === req.task2Topic)
      : [...TASK2_PROMPTS];
  const qtPool =
    req.task2QuestionType && req.task2QuestionType !== 'any'
      ? topicPool.filter((p) => p.questionType === req.task2QuestionType)
      : topicPool;
  const chosen = pickRandom(
    qtPool.length > 0 ? qtPool : topicPool.length > 0 ? topicPool : TASK2_PROMPTS,
  );
  return { task: 'task2', prompt: chosen, engine: 'fallback' };
}

export async function generateRandomPrompt(
  req: GeneratePromptRequest,
): Promise<GeneratePromptResponse> {
  if (process.env.GRADE_MOCK_MODE === 'deterministic') {
    return fallbackGeneratePrompt(req);
  }

  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === UNCONFIGURED_CREDENTIAL_MARKER) {
    if (process.env.VERCEL === '1') {
      return fallbackGeneratePrompt(req);
    }
    throw new PromptConfigError();
  }

  // Prefer fast flash model for snappy prompt generation, or configured GEMINI_MODEL.
  const model = process.env.GEMINI_MODEL?.trim() || 'gemini-2.5-flash';

  if (req.task === 'task2') {
    const topic: Task2Topic =
      req.task2Topic && req.task2Topic !== 'any' ? req.task2Topic : pickRandom(TASK2_TOPICS);
    const questionType: Task2QuestionType =
      req.task2QuestionType && req.task2QuestionType !== 'any'
        ? req.task2QuestionType
        : pickRandom(TASK2_QUESTION_TYPES);

    const raw = await callGeminiJson(
      apiKey,
      model,
      buildTask2SystemInstruction(),
      buildTask2UserPrompt(topic, questionType, req.excludePrompts),
    );
    const obj = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;

    const promptItem = Task2PromptItemSchema.parse({
      id: makeUniqueId('gemini-t2'),
      topic,
      questionType,
      prompt: typeof obj.prompt === 'string' ? obj.prompt.trim() : '',
      sourceNote: SOURCE_NOTE_LITERAL,
    });

    return { task: 'task2', prompt: promptItem, engine: 'gemini' };
  }

  const type: Task1Type =
    req.task1Type && req.task1Type !== 'any' ? req.task1Type : pickRandom(TASK1_TYPES);

  const excludeBlock =
    req.excludePrompts && req.excludePrompts.length > 0
      ? `\nAvoid repeating these recent topics/titles:\n${req.excludePrompts
          .slice(-8)
          .map((t) => `- ${t.slice(0, 120)}`)
          .join('\n')}`
      : '';

  const systemInstruction = [
    'You are an official IELTS Academic Writing Task 1 exam author.',
    'Create ONE brand-new, realistic, coherent IELTS Academic Writing Task 1 prompt complete with realistic numerical/structural visual data and 3 concise ground-truth examiner notes.',
    'All figures must be plausible and internally consistent. Return ONLY valid JSON.',
  ].join('\n');

  const userPrompt = [
    `Generate a brand-new IELTS Academic Writing Task 1 prompt of type: "${type}" (${TASK1_TYPE_LABELS[type]}).`,
    `Randomness seed: ${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    excludeBlock,
    '',
    'Return JSON with exact keys:',
    '{',
    '  "title": "Short descriptive title",',
    '  "prompt": "Official 1–2 sentence IELTS Task 1 prompt describing what the visual shows",',
    '  "visual": { ... },',
    '  "hiddenExaminerNotes": ["key overview fact", "key comparison/extremum fact", "secondary notable detail"]',
    '}',
    '',
    buildTask1VisualInstruction(type),
  ].join('\n');

  const raw = await callGeminiJson(apiKey, model, systemInstruction, userPrompt);
  const promptItem = normalizeGeneratedTask1(raw, type);
  return { task: 'task1', prompt: promptItem, engine: 'gemini' };
}
