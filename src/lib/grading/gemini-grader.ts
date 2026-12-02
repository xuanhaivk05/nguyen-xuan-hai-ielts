import { GoogleGenAI, type GenerateContentConfig } from '@google/genai';
import { GradeResultSchema, type GradeRequest, type GradeResult } from '@/types/contracts';
import { gradeDeterministically } from './deterministic-grader';
import {
  GRADE_RESPONSE_SCHEMA,
  buildExaminerSystemInstruction,
  buildExaminerUserPrompt,
} from './examiner-prompt';
import { postprocessGradeResult } from './postprocess';

export const DEFAULT_GEMINI_MODEL = 'gemini-2.5-pro';
export const GEMINI_TIMEOUT_MS = 60_000;
const UNCONFIGURED_CREDENTIAL_MARKER = 'your_gemini_' + 'api_key_here';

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

function parseAndValidateCandidate(
  rawText: string,
): { ok: true; data: GradeResult } | { ok: false; reason: string } {
  if (!rawText || rawText.trim().length === 0) {
    return { ok: false, reason: 'Empty response text returned by model.' };
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(stripJsonCodeFences(rawText));
  } catch (err) {
    const detail = err instanceof Error ? err.message : 'Invalid JSON syntax';
    return { ok: false, reason: `Malformed JSON output (${detail}).` };
  }

  const validation = GradeResultSchema.safeParse(parsedJson);
  if (!validation.success) {
    const summary = validation.error.issues
      .slice(0, 5)
      .map((issue) => `${issue.path.join('.') || 'root'}: ${issue.message}`)
      .join('; ');
    return { ok: false, reason: `Zod schema validation failed (${summary}).` };
  }

  const uniqueKeys = new Set(validation.data.criteria.map((c) => c.key));
  if (uniqueKeys.size !== 4) {
    return {
      ok: false,
      reason: 'Criteria array must contain all 4 distinct keys: TA, CC, LR, and GRA.',
    };
  }

  return { ok: true, data: validation.data };
}

export async function gradeEssay(
  req: GradeRequest,
  options?: { timeoutMs?: number },
): Promise<GradeResult> {
  if (process.env.GRADE_MOCK_MODE === 'deterministic') {
    return gradeDeterministically(req);
  }

  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === UNCONFIGURED_CREDENTIAL_MARKER) {
    if (process.env.VERCEL === '1') {
      return gradeDeterministically(req);
    }
    throw new GradeConfigError('GEMINI_API_KEY is not configured in .env.local.');
  }

  const primaryModel = process.env.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL;
  const timeoutMs = options?.timeoutMs ?? GEMINI_TIMEOUT_MS;

  const ai = new GoogleGenAI({ apiKey });
  const systemInstruction = buildExaminerSystemInstruction(req);

  const baseConfig: GenerateContentConfig = {
    systemInstruction,
    temperature: 0.2,
    responseMimeType: 'application/json',
    responseSchema: GRADE_RESPONSE_SCHEMA,
  };

  let retryReason: string | undefined;
  let activeModel = primaryModel;

  for (let attempt = 1; attempt <= 2; attempt += 1) {
    const userPrompt = buildExaminerUserPrompt(req, retryReason);
    let rawText: string;
    try {
      rawText = await callGeminiWithTimeout(ai, activeModel, userPrompt, baseConfig, timeoutMs);
    } catch (error) {
      if (
        attempt === 1 &&
        activeModel !== 'gemini-2.5-flash' &&
        !(error instanceof GradeTimeoutError)
      ) {
        activeModel = 'gemini-2.5-flash';
        continue;
      }
      throw error;
    }
    const outcome = parseAndValidateCandidate(rawText);

    if (outcome.ok) {
      return postprocessGradeResult(outcome.data, req);
    }

    retryReason = outcome.reason;
  }

  throw new GradeUpstreamError(
    'Examiner model returned an invalid assessment format after retry. Please submit again.',
  );
}
