import { GoogleGenAI, type GenerateContentConfig } from '@google/genai';
import {
  DEFAULT_GEMINI_FLASH_MODEL,
  getGeminiFlashModelCandidates,
  resolveGeminiApiKey,
  sanitizeUpstreamErrorMessage,
} from '@/lib/gemini-env';
import {
  GradeResultSchema,
  calculateOverallBand,
  countWords,
  type CriterionKey,
  type GradeRequest,
  type GradeResult,
} from '@/types/contracts';
import { gradeDeterministically } from './deterministic-grader';
import { buildExaminerSystemInstruction, buildExaminerUserPrompt } from './examiner-prompt';
import { postprocessGradeResult, snapToHalfBand } from './postprocess';

export const DEFAULT_GEMINI_MODEL = DEFAULT_GEMINI_FLASH_MODEL;
export const GEMINI_TIMEOUT_MS = 60_000;

export class GradeConfigError extends Error {
  readonly statusCode = 503;
  constructor(message = 'GEMINI_API_KEY is not configured in .env.local.') {
    super(message);
    this.name = 'GradeConfigError';
  }
}

export class GradeTimeoutError extends Error {
  readonly statusCode = 504;
  constructor(message = 'Examiner grading request timed out after 60 seconds.') {
    super(message);
    this.name = 'GradeTimeoutError';
  }
}

export class GradeUpstreamError extends Error {
  readonly statusCode = 502;
  constructor(message = 'Unable to produce a valid IELTS assessment from the examiner service.') {
    super(message);
    this.name = 'GradeUpstreamError';
  }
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

type MaybeInteractionsClient = {
  interactions?: {
    create?: (
      params: {
        model: string;
        system_instruction?: string;
        input: string;
        store?: boolean;
        generation_config?: { thinking_level?: 'low' | 'medium' | 'high' };
      },
      options?: { signal?: AbortSignal },
    ) => Promise<{ output_text?: string | null }>;
  };
};

async function callGeminiModelOnce(
  apiKey: string,
  model: string,
  systemInstruction: string,
  contents: string,
  timeoutMs: number,
  promptImage?: GradeRequest['promptImage'],
): Promise<string> {
  const abortSignal = AbortSignal.timeout(timeoutMs);
  let timerId: ReturnType<typeof setTimeout> | undefined;

  const timeoutPromise = new Promise<never>((_, reject) => {
    timerId = setTimeout(() => {
      reject(new GradeTimeoutError());
    }, timeoutMs);
  });

  // In @google/genai >= 3.0.0, default apiVersion is 'v1' (for Interactions API),
  // whereas models.generateContent with systemInstruction or inlineData requires 'v1beta'.
  const v1Client = new GoogleGenAI({ apiKey });
  const v1BetaClient = new GoogleGenAI({ apiKey, apiVersion: 'v1beta' });
  const interactionsCreate = (v1Client as unknown as MaybeInteractionsClient).interactions?.create;

  const runCall = async (): Promise<string> => {
    if (!promptImage && typeof interactionsCreate === 'function') {
      try {
        const isModernThinkingModel = /^gemini-(4-|3\.5-)/i.test(model);
        const interaction = await interactionsCreate.call(
          (v1Client as unknown as MaybeInteractionsClient).interactions,
          {
            model,
            system_instruction: systemInstruction,
            input: contents,
            store: false,
            ...(isModernThinkingModel ? { generation_config: { thinking_level: 'low' } } : {}),
          },
          { signal: abortSignal },
        );
        const out = interaction?.output_text ?? '';
        if (out.trim().length > 0) {
          return out;
        }
      } catch (err) {
        if (isAbortOrTimeoutError(err)) throw err;
        // Fall through to v1beta generateContent below if Interactions API rejects this model
      }
    }

    const config: GenerateContentConfig = {
      systemInstruction,
      abortSignal,
    };

    const multimodalContents = promptImage
      ? [
          { text: contents },
          {
            inlineData: {
              mimeType: promptImage.mimeType,
              data: promptImage.base64,
            },
          },
        ]
      : contents;

    const response = await v1BetaClient.models.generateContent({
      model,
      contents: multimodalContents,
      config,
    });
    return response?.text ?? '';
  };

  try {
    return await Promise.race([runCall(), timeoutPromise]);
  } catch (error) {
    if (isAbortOrTimeoutError(error)) {
      throw new GradeTimeoutError();
    }
    const safeDetail = sanitizeUpstreamErrorMessage(error, apiKey);
    console.error(`[gradeEssay] model=${model} failed: ${safeDetail}`);
    throw new GradeUpstreamError('Upstream Gemini examiner call failed.');
  } finally {
    if (timerId !== undefined) {
      clearTimeout(timerId);
    }
  }
}

function extractBandFromText(text: string, patterns: RegExp[]): number | null {
  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (match?.[1]) {
      const value = Number(match[1]);
      if (Number.isFinite(value) && value >= 0 && value <= 9) {
        return snapToHalfBand(value);
      }
    }
  }
  return null;
}

function parseFreeFormResponse(
  rawText: string,
  req: GradeRequest,
): { ok: true; data: GradeResult } | { ok: false; reason: string } {
  const trimmed = rawText.trim();
  if (!trimmed) {
    return { ok: false, reason: 'Empty response text returned by model.' };
  }

  // Backward compatibility: if a mock in tests returned structured JSON, accept it.
  const maybeJson = stripJsonCodeFences(trimmed);
  if (maybeJson.startsWith('{') && maybeJson.endsWith('}')) {
    try {
      const parsedJson: unknown = JSON.parse(maybeJson);
      const validation = GradeResultSchema.safeParse(parsedJson);
      if (validation.success) {
        const uniqueKeys = new Set(validation.data.criteria.map((c) => c.key));
        if (uniqueKeys.size === 4) {
          return { ok: true, data: validation.data };
        }
      }
    } catch {
      // Proceed to free-form score parsing below.
    }
  }

  const headerLineRegex =
    /^\s*(?:\*{0,2})SCORES?\s*:(?:\*{0,2})\s*(?:TA|TR)\s*[:=]\s*([0-9](?:\.[0-9]+)?)\s*[|,;/]\s*CC\s*[:=]\s*([0-9](?:\.[0-9]+)?)\s*[|,;/]\s*LR\s*[:=]\s*([0-9](?:\.[0-9]+)?)\s*[|,;/]\s*GRA\s*[:=]\s*([0-9](?:\.[0-9]+)?)(?:\s*[|,;/]\s*OVERALL\s*[:=]\s*([0-9](?:\.[0-9]+)?))?\s*$/im;

  let ta: number | null = null;
  let cc: number | null = null;
  let lr: number | null = null;
  let gra: number | null = null;
  let feedbackBody = trimmed;

  const headerMatch = trimmed.match(headerLineRegex);
  if (headerMatch) {
    ta = snapToHalfBand(Number(headerMatch[1]));
    cc = snapToHalfBand(Number(headerMatch[2]));
    lr = snapToHalfBand(Number(headerMatch[3]));
    gra = snapToHalfBand(Number(headerMatch[4]));
    feedbackBody = trimmed.replace(headerLineRegex, '').trim();
  } else {
    ta = extractBandFromText(trimmed, [
      /\b(?:TA|TR|Task\s+(?:Achievement|Response))\b[^\n0-9]{0,30}([0-9](?:\.[05])?)/i,
    ]);
    cc = extractBandFromText(trimmed, [
      /\b(?:CC|Coherence\s*(?:&|and)\s*Cohesion)\b[^\n0-9]{0,30}([0-9](?:\.[05])?)/i,
    ]);
    lr = extractBandFromText(trimmed, [
      /\b(?:LR|Lexical\s+Resource)\b[^\n0-9]{0,30}([0-9](?:\.[05])?)/i,
    ]);
    gra = extractBandFromText(trimmed, [
      /\b(?:GRA|Grammatical\s+Range\s*(?:&|and)\s*Accuracy)\b[^\n0-9]{0,30}([0-9](?:\.[05])?)/i,
    ]);
  }

  if (ta === null || cc === null || lr === null || gra === null) {
    return {
      ok: false,
      reason: 'Could not find all 4 criterion band scores (TA, CC, LR, GRA) in Gemini output.',
    };
  }

  if (!feedbackBody || feedbackBody.length < 20) {
    return {
      ok: false,
      reason: 'Gemini returned scores without examiner feedback text.',
    };
  }

  const scores: Record<CriterionKey, number> = { TA: ta, CC: cc, LR: lr, GRA: gra };
  const overallBand = calculateOverallBand([ta, cc, lr, gra]);

  const data: GradeResult = {
    overallBand,
    criteria: (['TA', 'CC', 'LR', 'GRA'] as const).map((key) => ({
      key,
      band: scores[key],
      strengths: [],
      weaknesses: [],
      toReachTarget: [],
    })),
    wordCount: countWords(req.essay),
    geminiFeedback: feedbackBody,
    issues: [],
    vocabularyUpgrades: [],
    paragraphFeedback: [],
    topPriorities: [],
    bandUpSample: '',
  };

  return { ok: true, data };
}

export async function gradeEssay(
  req: GradeRequest,
  options?: { timeoutMs?: number },
): Promise<GradeResult> {
  if (process.env.GRADE_MOCK_MODE === 'deterministic') {
    return gradeDeterministically(req);
  }

  const apiKey = resolveGeminiApiKey();
  if (!apiKey) {
    throw new GradeConfigError('GEMINI_API_KEY is not configured in .env.local.');
  }

  const modelCandidates = getGeminiFlashModelCandidates();
  const timeoutMs = options?.timeoutMs ?? GEMINI_TIMEOUT_MS;
  const systemInstruction = buildExaminerSystemInstruction(req);

  let retryReason: string | undefined;
  let parseAttempts = 0;

  for (let i = 0; i < modelCandidates.length; i += 1) {
    const activeModel = modelCandidates[i]!;
    const userPrompt = buildExaminerUserPrompt(req, retryReason);

    let rawText: string;
    try {
      rawText = await callGeminiModelOnce(
        apiKey,
        activeModel,
        systemInstruction,
        userPrompt,
        timeoutMs,
        req.promptImage,
      );
    } catch (error) {
      if (error instanceof GradeTimeoutError) {
        throw error;
      }
      // Try next candidate model in the fallback list
      if (i + 1 < modelCandidates.length) {
        continue;
      }
      throw error;
    }

    const outcome = parseFreeFormResponse(rawText, req);
    if (outcome.ok) {
      return postprocessGradeResult(outcome.data, req);
    }

    retryReason = outcome.reason;
    parseAttempts += 1;
    if (parseAttempts >= 2) {
      break;
    }
    // Retry once on the SAME working model with the corrective notice
    i -= 1;
  }

  throw new GradeUpstreamError(
    'Examiner model returned an invalid assessment format after retry. Please submit again.',
  );
}
