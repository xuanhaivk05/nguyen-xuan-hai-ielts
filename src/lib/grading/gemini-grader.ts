import { GoogleGenAI, type GenerateContentConfig } from '@google/genai';
import {
  DEFAULT_GEMINI_FLASH_MODEL,
  getGeminiFlashModelCandidates,
  resolveGeminiApiKey,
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

async function callGeminiWithTimeout(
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
      reject(new GradeTimeoutError());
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
      throw new GradeTimeoutError();
    }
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

  // Canonical first-line score header:
  // SCORES: TA=7.5 | CC=8.0 | LR=7.5 | GRA=7.5 (with optional | OVERALL=8.0)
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

  const ai = new GoogleGenAI({ apiKey });
  const systemInstruction = buildExaminerSystemInstruction(req);

  // Free-form Gemini Flash evaluation without forced JSON schema or artificial score caps.
  const baseConfig: GenerateContentConfig = {
    systemInstruction,
    temperature: 0.35,
  };

  let retryReason: string | undefined;
  let modelIdx = 0;

  for (let attempt = 1; attempt <= 2; attempt += 1) {
    const activeModel = modelCandidates[Math.min(modelIdx, modelCandidates.length - 1)]!;
    const userPrompt = buildExaminerUserPrompt(req, retryReason);
    let rawText: string;
    try {
      rawText = await callGeminiWithTimeout(ai, activeModel, userPrompt, baseConfig, timeoutMs);
    } catch (error) {
      if (
        attempt === 1 &&
        modelIdx + 1 < modelCandidates.length &&
        !(error instanceof GradeTimeoutError)
      ) {
        modelIdx += 1;
        continue;
      }
      throw error;
    }
    const outcome = parseFreeFormResponse(rawText, req);

    if (outcome.ok) {
      return postprocessGradeResult(outcome.data, req);
    }

    retryReason = outcome.reason;
  }

  throw new GradeUpstreamError(
    'Examiner model returned an invalid assessment format after retry. Please submit again.',
  );
}
