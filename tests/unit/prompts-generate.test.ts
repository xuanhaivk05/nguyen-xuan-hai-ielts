import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as GenAIModule from '@google/genai';
import { Task1PromptItemSchema, Task2PromptItemSchema } from '@/types/contracts';

const { generateContentMock } = vi.hoisted(() => ({
  generateContentMock: vi.fn(),
}));

vi.mock('@google/genai', async (importOriginal) => {
  const actual = await importOriginal<typeof GenAIModule>();

  class MockGoogleGenAI {
    models = {
      generateContent: generateContentMock,
    };
    constructor(_options?: { apiKey?: string }) {}
  }

  return {
    ...actual,
    GoogleGenAI: MockGoogleGenAI,
  };
});

import { POST } from '@/app/api/prompts/generate/route';
import { resetRateLimiter } from '@/lib/grading/rate-limiter';

function makeRequest(body: unknown): Request {
  return new Request('http://localhost:3000/api/prompts/generate', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

describe('POST /api/prompts/generate', () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    resetRateLimiter();
    generateContentMock.mockReset();
    delete process.env.GRADE_MOCK_MODE;
    delete process.env.GEMINI_API_KEY;
    delete process.env.GEMINI_MODEL;
  });

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  it('returns 400 on invalid request payload', async () => {
    const res = await POST(makeRequest({ task: 'task3' }));
    expect(res.status).toBe(400);
  });

  it('generates a validated Task 2 prompt using Gemini', async () => {
    process.env.GEMINI_API_KEY = 'AIzaSy_PROMPT_TEST_KEY';

    generateContentMock.mockResolvedValueOnce({
      text: JSON.stringify({
        topic: 'Technology',
        questionType: 'opinion',
        prompt:
          'Artificial intelligence tools are increasingly replacing entry-level white-collar jobs. To what extent do you agree or disagree that governments should restrict automation in the workplace?',
      }),
    });

    const res = await POST(
      makeRequest({
        task: 'task2',
        task2Topic: 'Technology',
        task2QuestionType: 'opinion',
      }),
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as { task: string; prompt: unknown; engine: string };
    expect(body.task).toBe('task2');
    expect(body.engine).toBe('gemini');
    const parsed = Task2PromptItemSchema.parse(body.prompt);
    expect(parsed.id).toMatch(/^gemini-t2-/);
    expect(parsed.topic).toBe('Technology');
  });

  it('generates and normalizes a validated Task 1 line_graph prompt using Gemini', async () => {
    process.env.GEMINI_API_KEY = 'AIzaSy_PROMPT_TEST_KEY';

    generateContentMock.mockResolvedValueOnce({
      text: JSON.stringify({
        title: 'Urban Cycling Commute Share (2010–2025)',
        prompt:
          'The line graph below shows the percentage of daily commuters travelling by bicycle in three European cities between 2010 and 2025.',
        visual: {
          kind: 'line',
          title: 'Daily Bicycle Commute Share',
          unit: '%',
          labels: ['2010', '2015', '2020', '2025'],
          series: [
            { label: 'Amsterdam', data: [34, 37, 41, 44] },
            { label: 'Berlin', data: [13, 16, 21, 26] },
            { label: 'Paris', data: [5, 8, 15, 22] },
          ],
        },
        hiddenExaminerNotes: [
          'Amsterdam maintained the highest cycling share throughout, rising from 34% to 44%.',
          'Paris recorded the steepest relative growth, more than quadrupling from 5% to 22%.',
        ],
      }),
    });

    const res = await POST(
      makeRequest({
        task: 'task1',
        task1Type: 'line_graph',
      }),
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as { task: string; prompt: unknown; engine: string };
    expect(body.task).toBe('task1');
    expect(body.engine).toBe('gemini');
    const parsed = Task1PromptItemSchema.parse(body.prompt);
    expect(parsed.id).toMatch(/^gemini-t1-line_graph-/);
    expect(parsed.visual.kind).toBe('line');
  });

  it('falls back cleanly in deterministic mock mode for both task1 and task2', async () => {
    process.env.GRADE_MOCK_MODE = 'deterministic';

    const t1Res = await POST(makeRequest({ task: 'task1', task1Type: 'bar_chart' }));
    expect(t1Res.status).toBe(200);
    const t1Body = (await t1Res.json()) as { prompt: unknown; engine: string };
    expect(t1Body.engine).toBe('fallback');
    expect(Task1PromptItemSchema.safeParse(t1Body.prompt).success).toBe(true);

    const t2Res = await POST(makeRequest({ task: 'task2', task2Topic: 'Education' }));
    expect(t2Res.status).toBe(200);
    const t2Body = (await t2Res.json()) as { prompt: unknown; engine: string };
    expect(t2Body.engine).toBe('fallback');
    expect(Task2PromptItemSchema.safeParse(t2Body.prompt).success).toBe(true);
  });
});
