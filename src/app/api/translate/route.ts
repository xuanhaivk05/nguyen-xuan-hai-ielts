import { GoogleGenAI, Type, type Schema } from '@google/genai';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import {
  DEFAULT_GEMINI_FLASH_MODEL,
  getGeminiFlashModelCandidates,
  resolveGeminiApiKey,
} from '@/lib/gemini-env';
import { checkRateLimit, extractClientKey } from '@/lib/grading/rate-limiter';

const TranslateRequestSchema = z.object({
  text: z.string().trim().min(1).max(3000),
  from: z.enum(['vi', 'en']),
  to: z.enum(['vi', 'en']),
});

export type TranslateResponsePayload = {
  translatedText: string;
  alternatives?: string[];
  engine: 'gemini' | 'standard' | 'offline';
};

const GEMINI_TRANSLATE_SCHEMA: Schema = {
  type: Type.OBJECT,
  required: ['translatedText'],
  properties: {
    translatedText: {
      type: Type.STRING,
      description:
        'Accurate, natural translation. When target is English, use natural Band 7.5+ IELTS Academic register.',
    },
    alternatives: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description:
        'Up to 2 concise alternative academic phrasings or collocations when translating into English.',
    },
  },
};

function hasLiveGeminiKey(): { apiKey: string; model: string } | null {
  if (process.env.GRADE_MOCK_MODE === 'deterministic') return null;
  const apiKey = resolveGeminiApiKey();
  if (!apiKey) return null;
  return {
    apiKey,
    model: getGeminiFlashModelCandidates()[0] ?? DEFAULT_GEMINI_FLASH_MODEL,
  };
}

async function translateWithGemini(
  text: string,
  from: 'vi' | 'en',
  to: 'vi' | 'en',
  apiKey: string,
  model: string,
): Promise<TranslateResponsePayload> {
  const ai = new GoogleGenAI({ apiKey });
  const directionInstruction =
    from === 'vi' && to === 'en'
      ? 'Translate the Vietnamese input into natural, idiomatic Band 7.5–8.0 IELTS Academic English. Provide 1–2 concise academic alternative phrasings if helpful.'
      : 'Translate the English IELTS prompt or academic passage into clear, accurate, natural Vietnamese for an IELTS candidate.';

  const res = await ai.models.generateContent({
    model,
    contents: text,
    config: {
      temperature: 0.2,
      responseMimeType: 'application/json',
      responseSchema: GEMINI_TRANSLATE_SCHEMA,
      systemInstruction: directionInstruction,
      abortSignal: AbortSignal.timeout(25_000),
    },
  });

  const parsed = JSON.parse(res.text ?? '{}') as {
    translatedText?: string;
    alternatives?: string[];
  };

  if (!parsed.translatedText?.trim()) {
    throw new Error('Empty translation from Gemini.');
  }

  return {
    translatedText: parsed.translatedText.trim(),
    alternatives: Array.isArray(parsed.alternatives)
      ? parsed.alternatives.filter((s) => typeof s === 'string' && s.trim().length > 0).slice(0, 2)
      : undefined,
    engine: 'gemini',
  };
}

async function translateWithPublicEndpoint(
  text: string,
  from: 'vi' | 'en',
  to: 'vi' | 'en',
): Promise<TranslateResponsePayload> {
  const params = new URLSearchParams({
    client: 'gtx',
    sl: from,
    tl: to,
    dt: 't',
    q: text,
  });

  const res = await fetch(
    `https://translate.googleapis.com/translate_a/single?${params.toString()}`,
    {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(6_000),
    },
  );

  if (!res.ok) {
    throw new Error(`Translation upstream status ${res.status}`);
  }

  const data: unknown = await res.json();
  if (!Array.isArray(data) || !Array.isArray(data[0])) {
    throw new Error('Unexpected upstream translation format');
  }

  const joined = (data[0] as unknown[])
    .map((segment) => (Array.isArray(segment) && typeof segment[0] === 'string' ? segment[0] : ''))
    .join('')
    .trim();

  if (!joined) {
    throw new Error('Empty upstream translation');
  }

  return {
    translatedText: joined,
    engine: 'standard',
  };
}

function offlineFallbackTranslate(
  text: string,
  from: 'vi' | 'en',
  to: 'vi' | 'en',
): TranslateResponsePayload {
  if (from === to) {
    return { translatedText: text, engine: 'offline' };
  }

  if (from === 'en' && to === 'vi') {
    const cleaned = text
      .replace(
        /Summarise the information by selecting and reporting the main features, and make comparisons where relevant\./gi,
        'Hãy tóm tắt thông tin bằng cách chọn lọc và tường thuật các đặc điểm chính, đồng thời đưa ra các so sánh phù hợp.',
      )
      .replace(
        /To what extent do you agree or disagree\?/gi,
        'Bạn đồng ý hay không đồng ý ở mức độ nào?',
      )
      .replace(
        /Discuss both these views and give your own opinion\./gi,
        'Hãy thảo luận cả hai quan điểm trên và nêu ý kiến của riêng bạn.',
      )
      .replace(/The line graph below shows/gi, 'Biểu đồ đường dưới đây thể hiện')
      .replace(/The bar chart below compares/gi, 'Biểu đồ cột dưới đây so sánh')
      .replace(/The diagram below shows/gi, 'Sơ đồ dưới đây minh họa');
    return {
      translatedText: cleaned !== text ? cleaned : `[Bản dịch mẫu offline] ${text}`,
      engine: 'offline',
    };
  }

  return {
    translatedText: `[Academic English draft] ${text}`,
    engine: 'offline',
  };
}

export const runtime = 'nodejs';
export const maxDuration = 30;

export async function POST(request: Request) {
  const clientKey = `translate:${extractClientKey(request)}`;
  const limit = checkRateLimit(clientKey, { maxRequests: 30 });
  if (!limit.allowed) {
    return NextResponse.json(
      { error: 'Too many requests. Please wait a moment and try again.' },
      { status: 429, headers: { 'Retry-After': String(limit.retryAfterSeconds) } },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }

  const parsed = TranslateRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Please enter text (1–3000 characters) to translate.' },
      { status: 400 },
    );
  }

  const { text, from, to } = parsed.data;
  if (from === to) {
    return NextResponse.json({ translatedText: text, engine: 'offline' as const });
  }

  const geminiCreds = hasLiveGeminiKey();
  if (geminiCreds) {
    try {
      const out = await translateWithGemini(text, from, to, geminiCreds.apiKey, geminiCreds.model);
      return NextResponse.json(out);
    } catch {
      // Fall through to standard translation endpoint if Gemini fails
    }
  }

  if (process.env.GRADE_MOCK_MODE === 'deterministic' && process.env.VITEST) {
    return NextResponse.json(offlineFallbackTranslate(text, from, to));
  }

  try {
    const out = await translateWithPublicEndpoint(text, from, to);
    return NextResponse.json(out);
  } catch {
    return NextResponse.json(offlineFallbackTranslate(text, from, to));
  }
}
