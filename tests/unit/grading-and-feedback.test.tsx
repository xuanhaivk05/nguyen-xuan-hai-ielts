import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as GenAIModule from '@google/genai';
import {
  calculateOverallBand,
  type GradeRequest,
  type GradeResult,
  type SavedAttempt,
} from '@/types/contracts';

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

import { POST } from '@/app/api/grade/route';
import { FeedbackPanel } from '@/features/feedback/FeedbackPanel';
import { ProgressHistory } from '@/features/history/ProgressHistory';
import { postprocessGradeResult } from '@/lib/grading/postprocess';
import { resetRateLimiter } from '@/lib/grading/rate-limiter';
import {
  ATTEMPTS_UPDATED_EVENT,
  COMPLETED_PROMPTS_STORAGE_NAME,
  clearAttempts,
  deleteAttempt,
  getCompletedPromptIds,
  listAttempts,
  saveAttempt,
} from '@/lib/storage/attempts-store';

const SAMPLE_ESSAY = [
  'Public libraries have evolved considerably over the past two decades as digital archives have become ubiquitous.',
  '',
  'Overall, physical book borrowing declined steadily, whereas community study attendance rose markedly among university students.',
  '',
  'Nevertheless, municipal funding remains indispensable because libraries provide equitable study spaces that commercial platforms cannot replicate.',
].join('\n');

function createSampleGradeResult(overrides: Partial<GradeResult> = {}): GradeResult {
  return {
    overallBand: 6.5,
    criteria: [
      {
        key: 'TA',
        band: 6.5,
        strengths: ['Addresses all parts of the task with relevant points.'],
        weaknesses: ['Supporting evidence could be more specific in paragraph 3.'],
        toReachTarget: ['Extend arguments with concrete institutional examples for Band 7.5.'],
      },
      {
        key: 'CC',
        band: 6.5,
        strengths: ['Clear progression across three distinct paragraphs.'],
        weaknesses: ['Transition opening in paragraph 3 is slightly formulaic.'],
        toReachTarget: ['Use demonstrative referencing rather than single-word sentence adverbs.'],
      },
      {
        key: 'LR',
        band: 7.0,
        strengths: ['Natural collocations such as "equitable study spaces".'],
        weaknesses: ['Minor repetition of time expressions.'],
        toReachTarget: ['Sustain precise register across every body paragraph.'],
      },
      {
        key: 'GRA',
        band: 6.5,
        strengths: ['Good control of subordinate concessive clauses.'],
        weaknesses: ['Occasional punctuation tightness needed in longer clauses.'],
        toReachTarget: ['Increase density of error-free complex structures.'],
      },
    ],
    wordCount: 47,
    lengthNote:
      'Under minimum length (47/250 words). Official IELTS descriptors penalise Task Response for insufficient development.',
    issues: [
      {
        quote: 'physical book borrowing declined steadily',
        suggestion: 'borrowing of printed volumes contracted steadily',
        category: 'vocabulary',
        explanation: 'More precise academic noun phrasing strengthens Lexical Resource.',
      },
      {
        quote: 'THIS QUOTE DOES NOT EXIST ANYWHERE IN THE ESSAY',
        suggestion: 'Should be dropped cleanly',
        category: 'grammar',
        explanation: 'Hallucinated substrings must never break inline rendering.',
      },
    ],
    vocabularyUpgrades: [
      {
        original: 'important',
        alternatives: ['indispensable', 'consequential'],
        note: 'Use "indispensable" when something cannot be replaced without loss.',
      },
    ],
    paragraphFeedback: [
      {
        paragraph: 1,
        comment: 'Clear opening framing the shift toward digital archives.',
        rewrite:
          'Over the past twenty years, public libraries have undergone profound transformation alongside the rapid expansion of digital repositories.',
      },
    ],
    topPriorities: [
      'Expand essay beyond 250 words with fully developed supporting examples.',
      'Replace mechanical sentence-initial linkers with lexical cohesion.',
      'Check complex clause punctuation in the final two minutes.',
    ],
    bandUpSample:
      'While digital catalogues offer unmatched convenience for remote lookup, brick-and-mortar civic libraries remain irreplaceable anchors of equitable access and collaborative scholarship.',
    ...overrides,
  };
}

function createValidGradeRequest(overrides: Partial<GradeRequest> = {}): GradeRequest {
  return {
    task: 'task2',
    promptId: 't2-edu-01',
    subtype: 'opinion',
    prompt:
      'Some people believe public libraries are no longer necessary in the digital age. To what extent do you agree or disagree?',
    essay: SAMPLE_ESSAY,
    targetBand: 7.5,
    ...overrides,
  };
}

function makeJsonRequest(body: unknown, headers?: Record<string, string>): Request {
  return new Request('http://localhost:3000/api/grade', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      ...(headers ?? {}),
    },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
}

describe('IELTS Band Calculation & Post-Processing', () => {
  it('rounds .25 up to .5 and .75 up to the next whole band', () => {
    expect(calculateOverallBand([6.0, 6.0, 6.5, 6.5])).toBe(6.5); // mean 6.25 -> 6.5
    expect(calculateOverallBand([6.5, 6.5, 7.0, 7.0])).toBe(7.0); // mean 6.75 -> 7.0
    expect(calculateOverallBand([6.0, 6.0, 6.0, 6.5])).toBe(6.0); // mean 6.125 -> 6.0
  });

  it('enforces canonical criterion order, deterministic wordCount, under-length lengthNote, and exact quote filtering', () => {
    const raw = createSampleGradeResult({
      overallBand: 8.5, // intentionally inaccurate to verify recomputation
      wordCount: 999, // intentionally inaccurate to verify deterministic countWords
      lengthNote: undefined,
      criteria: [
        {
          key: 'GRA',
          band: 6.5,
          strengths: ['Complex clauses'],
          weaknesses: ['Punctuation'],
          toReachTarget: ['Tighten clauses'],
        },
        {
          key: 'LR',
          band: 7.0,
          strengths: ['Collocations'],
          weaknesses: ['Repetition'],
          toReachTarget: ['Vary nouns'],
        },
        {
          key: 'CC',
          band: 6.5,
          strengths: ['Paragraphing'],
          weaknesses: ['Linkers'],
          toReachTarget: ['Use referencing'],
        },
        {
          key: 'TA',
          band: 7.0,
          strengths: ['Direct response'],
          weaknesses: ['Length'],
          toReachTarget: ['Extend examples'],
        },
      ],
    });

    const processed = postprocessGradeResult(raw, {
      essay: SAMPLE_ESSAY,
      task: 'task2',
      targetBand: 7.5,
    });

    // Mean of [7.0, 6.5, 7.0, 6.5] = 6.75 -> rounds UP to 7.0
    expect(processed.overallBand).toBe(7.0);
    expect(processed.criteria.map((c) => c.key)).toEqual(['TA', 'CC', 'LR', 'GRA']);
    expect(processed.wordCount).toBe(47);
    expect(processed.lengthNote).toMatch(/47\/250 words/);
    expect(processed.issues).toHaveLength(1);
    expect(processed.issues[0]?.quote).toBe('physical book borrowing declined steadily');
  });
});

describe('POST /api/grade Route Handler', () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    resetRateLimiter();
    generateContentMock.mockReset();
    delete process.env.GRADE_MOCK_MODE;
    delete process.env.GEMINI_API_KEY;
    delete process.env.Gemini_API_Key;
    delete process.env.GEMINI_MODEL;
    delete process.env.VERCEL;
  });

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  it('returns 400 on invalid JSON or invalid schema payload', async () => {
    const badJsonRes = await POST(makeJsonRequest('{not-valid-json'));
    expect(badJsonRes.status).toBe(400);

    const invalidPayloadRes = await POST(
      makeJsonRequest({
        task: 'task2',
        subtype: 'opinion',
        prompt: 'Short',
        essay: '',
        targetBand: 7.2, // not a 0.5 step
      }),
    );
    expect(invalidPayloadRes.status).toBe(400);
  });

  it('returns 503 when GEMINI_API_KEY is missing and GRADE_MOCK_MODE is unset', async () => {
    const response = await POST(makeJsonRequest(createValidGradeRequest()));
    expect(response.status).toBe(503);
    const body = (await response.json()) as { error: string };
    expect(body.error).toBe('GEMINI_API_KEY is not configured in .env.local.');
  });

  it('retries once when @google/genai returns malformed JSON on call 1 and valid JSON on call 2', async () => {
    const secretKey = 'AIzaSy_SUPER_SECRET_TEST_KEY_999';
    process.env.GEMINI_API_KEY = secretKey;

    const validCandidate = createSampleGradeResult();
    generateContentMock
      .mockResolvedValueOnce({ text: '{"overallBand": 6.5, broken_json' })
      .mockResolvedValueOnce({ text: JSON.stringify(validCandidate) });

    const response = await POST(makeJsonRequest(createValidGradeRequest()));
    const rawResponseText = await response.text();

    expect(response.status).toBe(200);
    expect(generateContentMock).toHaveBeenCalledTimes(2);
    expect(rawResponseText).not.toContain(secretKey);

    const parsed = JSON.parse(rawResponseText) as GradeResult;
    expect(parsed.overallBand).toBe(6.5);
    expect(parsed.issues).toHaveLength(1);
    expect(parsed.issues[0]?.quote).toBe('physical book borrowing declined steadily');
  });

  it('never leaks GEMINI_API_KEY even when both retry attempts fail upstream', async () => {
    const secretKey = 'AIzaSy_DO_NOT_LEAK_ME_8888';
    process.env.GEMINI_API_KEY = secretKey;

    generateContentMock
      .mockRejectedValueOnce(new Error(`Upstream error with key ${secretKey}`))
      .mockResolvedValue({ text: 'still not json' });

    const res1 = await POST(makeJsonRequest(createValidGradeRequest()));
    const text1 = await res1.text();
    expect(res1.status).toBe(502);
    expect(text1).not.toContain(secretKey);

    generateContentMock.mockReset();
    generateContentMock.mockResolvedValue({ text: 'invalid json on both attempts' });

    const res2 = await POST(makeJsonRequest(createValidGradeRequest()));
    const text2 = await res2.text();
    expect(res2.status).toBe(502);
    expect(text2).not.toContain(secretKey);
  });

  it('enforces sliding-window rate limiting and returns 429 with Retry-After header', async () => {
    process.env.GRADE_MOCK_MODE = 'deterministic';
    const clientHeaders = { 'x-forwarded-for': '203.0.113.42' };

    for (let i = 0; i < 10; i += 1) {
      const okRes = await POST(makeJsonRequest(createValidGradeRequest(), clientHeaders));
      expect(okRes.status).toBe(200);
    }

    const throttled = await POST(makeJsonRequest(createValidGradeRequest(), clientHeaders));
    expect(throttled.status).toBe(429);
    expect(Number(throttled.headers.get('Retry-After'))).toBeGreaterThan(0);
  });

  it('parses free-form Gemini examiner feedback with SCORES header and computes overall band', async () => {
    process.env.GEMINI_API_KEY = 'AIzaSy_FREEFORM_TEST_KEY';

    generateContentMock.mockResolvedValueOnce({
      text: [
        'SCORES: TA=7.0 | CC=7.5 | LR=7.0 | GRA=6.5',
        '',
        '## Đánh giá tổng quan',
        'Bài viết trả lời **đúng trọng tâm** câu hỏi và có bố cục rõ ràng.',
        '',
        '- Điểm mạnh: Lập luận mạch lạc, ví dụ tự nhiên.',
        '- Cần cải thiện: Kiểm tra lại mạo từ ở đoạn 2.',
      ].join('\n'),
    });

    const response = await POST(makeJsonRequest(createValidGradeRequest()));
    expect(response.status).toBe(200);

    const parsed = (await response.json()) as GradeResult;
    // Mean of [7.0, 7.5, 7.0, 6.5] = 7.0
    expect(parsed.overallBand).toBe(7.0);
    expect(parsed.criteria.map((c) => c.band)).toEqual([7.0, 7.5, 7.0, 6.5]);
    expect(parsed.geminiFeedback).toContain('Đánh giá tổng quan');
    expect(parsed.geminiFeedback).not.toContain('SCORES:');
    expect(parsed.topPriorities).toEqual([]);
  });

  it('resolves mixed-case Gemini_API_Key on Vercel and grades with gemini-2.5-flash reaching Band 8.0+ without deterministic cap', async () => {
    process.env.VERCEL = '1';
    process.env.Gemini_API_Key = 'AIzaSy_MIXED_CASE_VERCEL_KEY';

    generateContentMock.mockResolvedValueOnce({
      text: [
        'SCORES: TA=8.0 | CC=8.5 | LR=8.0 | GRA=8.0',
        '',
        'Bài viết đạt **Band 8.0** rất thuyết phục với lập luận sâu sắc và từ vựng tự nhiên.',
      ].join('\n'),
    });

    const response = await POST(makeJsonRequest(createValidGradeRequest()));
    expect(response.status).toBe(200);

    const callArg = generateContentMock.mock.calls[0]?.[0] as { model?: string };
    expect(callArg.model).toBe('gemini-4-hydrogen');

    const parsed = (await response.json()) as GradeResult;
    expect(parsed.overallBand).toBe(8.0);
    expect(parsed.criteria.map((c) => c.band)).toEqual([8.0, 8.5, 8.0, 8.0]);
    expect(parsed.lengthNote).toBeUndefined();
    expect(parsed.geminiFeedback).toContain('Band 8.0');
  });

  it('sends uploaded Task 1 promptImage as multimodal inlineData to Gemini for grading', async () => {
    process.env.GEMINI_API_KEY = 'AIzaSy_IMAGE_TEST_KEY';

    generateContentMock.mockResolvedValueOnce({
      text: [
        'SCORES: TA=7.5 | CC=7.5 | LR=7.0 | GRA=7.5',
        '',
        'Đã xem biểu đồ từ ảnh tải lên. Bài viết mô tả chính xác các mốc số liệu chính.',
      ].join('\n'),
    });

    const response = await POST(
      makeJsonRequest({
        task: 'task1',
        subtype: 'custom_image',
        prompt: 'Custom Task 1 image prompt uploaded by candidate.',
        promptImage: {
          base64:
            'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
          mimeType: 'image/png',
        },
        essay: SAMPLE_ESSAY,
        targetBand: 7.5,
      }),
    );
    expect(response.status).toBe(200);

    const callArg = generateContentMock.mock.calls[0]?.[0] as {
      contents?: unknown[];
      config?: { systemInstruction?: string };
    };
    expect(Array.isArray(callArg.contents)).toBe(true);
    expect(callArg.contents?.[1]).toEqual({
      inlineData: {
        mimeType: 'image/png',
        data: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
      },
    });
    expect(callArg.config?.systemInstruction).toMatch(/UPLOADED TASK 1 IMAGE AUDIT/);
  });

  it('returns 504 when Gemini request times out via AbortSignal', async () => {
    process.env.GEMINI_API_KEY = 'AIzaSy_TIMEOUT_TEST_KEY';
    const timeoutErr = new Error('The operation was aborted due to timeout');
    timeoutErr.name = 'TimeoutError';
    generateContentMock.mockRejectedValueOnce(timeoutErr);

    const response = await POST(makeJsonRequest(createValidGradeRequest()));
    expect(response.status).toBe(504);
  });
});

describe('FeedbackPanel UI & Inline Highlights', () => {
  it('renders honest disclaimer, drops unmatched quotes, and reveals suggestion on highlight click', () => {
    const result = createSampleGradeResult();

    render(<FeedbackPanel task="task2" essay={SAMPLE_ESSAY} targetBand={7.5} result={result} />);

    expect(screen.getByText('AI estimate, not an official IELTS score.')).toBeInTheDocument();
    expect(screen.getByText('Task Response')).toBeInTheDocument();
    expect(screen.getByText(/Top 3 priorities to reach band 7\.5/i)).toBeInTheDocument();

    // Only the 1 verbatim matching quote should render as an inline highlight; the unmatched quote is dropped
    const highlights = screen.getAllByTestId('essay-highlight');
    expect(highlights).toHaveLength(1);
    expect(highlights[0]).toHaveTextContent('physical book borrowing declined steadily');
    expect(
      screen.queryByText('THIS QUOTE DOES NOT EXIST ANYWHERE IN THE ESSAY'),
    ).not.toBeInTheDocument();

    // Suggestion is revealed when clicking the inline highlight
    expect(
      screen.queryByText('borrowing of printed volumes contracted steadily'),
    ).not.toBeInTheDocument();

    fireEvent.click(highlights[0]!);

    expect(
      screen.getByText('borrowing of printed volumes contracted steadily'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('More precise academic noun phrasing strengthens Lexical Resource.'),
    ).toBeInTheDocument();
  });

  it('renders free-form Gemini commentary cleanly without legacy rigid cards', () => {
    const freeFormResult = createSampleGradeResult({
      overallBand: 7.0,
      geminiFeedback:
        '## Nhận xét tổng quan\n\nBài viết đạt **Band 7.0** tự nhiên.\n\n- Mở bài paraphrase tốt.\n- Thân bài cần thêm ví dụ cụ thể.',
      issues: [],
      vocabularyUpgrades: [],
      paragraphFeedback: [],
      topPriorities: [],
      bandUpSample: '',
    });

    render(
      <FeedbackPanel task="task2" essay={SAMPLE_ESSAY} targetBand={7.5} result={freeFormResult} />,
    );

    const freeFormEl = screen.getByTestId('gemini-freeform-feedback');
    expect(freeFormEl).toBeInTheDocument();
    expect(screen.getByText('Nhận xét tổng quan')).toBeInTheDocument();
    expect(freeFormEl).toHaveTextContent('Band 7.0');
    expect(screen.queryByTestId('annotated-essay')).not.toBeInTheDocument();
  });
});

describe('Attempts Persistence Store & ProgressHistory Panel', () => {
  beforeEach(async () => {
    window.localStorage.clear();
    await clearAttempts();
  });

  function makeSavedAttempt(
    id: string,
    createdAt: string,
    task: 'task1' | 'task2',
    band: number,
  ): SavedAttempt {
    return {
      id,
      createdAt,
      task,
      promptId: `${task}-prompt-${id}`,
      subtype: task === 'task1' ? 'line_graph' : 'opinion',
      topicOrTypeLabel: task === 'task1' ? 'Line graph' : 'Education',
      prompt: `Sample ${task} prompt for attempt ${id} examining long-term trends.`,
      essay: SAMPLE_ESSAY,
      targetBand: 7.5,
      result: createSampleGradeResult({ overallBand: band }),
    };
  }

  it('saves, lists newest-first, syncs completed prompt IDs, and deletes attempts', async () => {
    const events: Event[] = [];
    const listener = (e: Event) => events.push(e);
    window.addEventListener(ATTEMPTS_UPDATED_EVENT, listener);

    const older = makeSavedAttempt('a1', '2026-03-01T10:00:00.000Z', 'task1', 6.0);
    const newer = makeSavedAttempt('a2', '2026-03-05T15:30:00.000Z', 'task2', 7.0);

    await saveAttempt(older);
    await saveAttempt(newer);

    const listed = await listAttempts();
    expect(listed.map((a) => a.id)).toEqual(['a2', 'a1']);

    const completedIds = await getCompletedPromptIds();
    expect(completedIds).toEqual(['task2-prompt-a2', 'task1-prompt-a1']);
    expect(JSON.parse(window.localStorage.getItem(COMPLETED_PROMPTS_STORAGE_NAME) ?? '[]')).toEqual(
      ['task2-prompt-a2', 'task1-prompt-a1'],
    );
    expect(events.length).toBeGreaterThanOrEqual(2);

    await deleteAttempt('a2');
    const remaining = await listAttempts();
    expect(remaining.map((a) => a.id)).toEqual(['a1']);

    window.removeEventListener(ATTEMPTS_UPDATED_EVENT, listener);
  });

  it('renders empty state and updates dark ProgressHistory panel with saved attempts and filters', async () => {
    const { unmount } = render(<ProgressHistory />);
    expect(
      await screen.findByText(
        'No graded essays yet — complete a Task 1 or Task 2 response above to track your band trajectory.',
      ),
    ).toBeInTheDocument();
    unmount();

    await saveAttempt(makeSavedAttempt('h1', '2026-04-01T09:00:00.000Z', 'task1', 6.0));
    await saveAttempt(makeSavedAttempt('h2', '2026-04-02T09:00:00.000Z', 'task2', 7.0));

    render(<ProgressHistory />);

    await waitFor(() => {
      expect(screen.getAllByTestId('history-attempt-item')).toHaveLength(2);
    });
    expect(screen.getByTestId('kpi-total-attempts')).toHaveTextContent('2');
    expect(screen.getByTestId('kpi-average-band')).toHaveTextContent('6.5');
    expect(screen.getByTestId('kpi-highest-band')).toHaveTextContent('7.0');

    fireEvent.click(screen.getByRole('tab', { name: 'Task 1' }));
    expect(screen.getAllByTestId('history-attempt-item')).toHaveLength(1);
  });
});
