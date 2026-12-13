import { NextResponse } from 'next/server';
import { checkRateLimit, extractClientKey } from '@/lib/grading/rate-limiter';
import {
  GeneratePromptRequestSchema,
  PromptConfigError,
  PromptUpstreamError,
  generateRandomPrompt,
} from '@/lib/prompts/gemini-prompt-generator';

export const runtime = 'nodejs';
export const maxDuration = 45;

export async function POST(request: Request) {
  const clientKey = `prompts:${extractClientKey(request)}`;
  const rateLimit = checkRateLimit(clientKey, { maxRequests: 20 });

  if (!rateLimit.allowed) {
    return NextResponse.json(
      { error: 'Rate limit exceeded. Please wait before generating another prompt.' },
      {
        status: 429,
        headers: { 'Retry-After': String(rateLimit.retryAfterSeconds) },
      },
    );
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }

  const parsed = GeneratePromptRequestSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid prompt generation request.', details: parsed.error.flatten() },
      { status: 400 },
    );
  }

  try {
    const result = await generateRandomPrompt(parsed.data);
    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    if (error instanceof PromptConfigError) {
      return NextResponse.json({ error: error.message }, { status: 503 });
    }
    if (error instanceof PromptUpstreamError) {
      return NextResponse.json({ error: error.message }, { status: 502 });
    }
    return NextResponse.json(
      { error: 'Unexpected error while generating prompt.' },
      { status: 502 },
    );
  }
}
