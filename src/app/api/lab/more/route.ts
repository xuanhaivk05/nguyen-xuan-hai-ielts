import { NextResponse } from 'next/server';
import { LabMoreRequestSchema } from '@/types/contracts';
import {
  GradeConfigError,
  GradeTimeoutError,
  GradeUpstreamError,
} from '@/lib/grading/gemini-grader';
import { checkRateLimit, extractClientKey } from '@/lib/grading/rate-limiter';
import { generateLabMore } from '@/lib/lab/more-generator';

export const runtime = 'nodejs';
export const maxDuration = 60;

export async function POST(request: Request) {
  const clientKey = extractClientKey(request);
  const rateLimit = checkRateLimit(clientKey);

  if (!rateLimit.allowed) {
    return NextResponse.json(
      {
        error: 'Rate limit exceeded. Please wait before requesting additional Idea Lab items.',
      },
      {
        status: 429,
        headers: {
          'Retry-After': String(rateLimit.retryAfterSeconds),
        },
      },
    );
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }

  const parsed = LabMoreRequestSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: 'Validation failed.',
        details: parsed.error.flatten(),
      },
      { status: 400 },
    );
  }

  try {
    const result = await generateLabMore(parsed.data);
    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    if (error instanceof GradeConfigError) {
      return NextResponse.json({ error: error.message }, { status: 503 });
    }
    if (error instanceof GradeTimeoutError) {
      return NextResponse.json({ error: error.message }, { status: 504 });
    }
    if (error instanceof GradeUpstreamError) {
      return NextResponse.json({ error: error.message }, { status: 502 });
    }
    return NextResponse.json(
      { error: 'Unexpected error while generating Idea Lab items.' },
      { status: 502 },
    );
  }
}
