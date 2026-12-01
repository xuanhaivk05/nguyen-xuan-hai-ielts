import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as GenAIModule from '@google/genai';
import {
  LabMoreResultSchema,
  LabParagraphResultSchema,
  type GradeRequest,
  type LabParagraphRequest,
  type MapVisualData,
  type PinnedLabBrief,
  type ProcessSpec,
  type ProcessVisualData,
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

import { POST as gradePOST } from '@/app/api/grade/route';
import { POST as labMorePOST } from '@/app/api/lab/more/route';
import { POST as labParagraphPOST } from '@/app/api/lab/paragraph/route';
import { PracticeBook } from '@/features/book/PracticeBook';
import { HeroSection } from '@/features/hero/HeroSection';
import { gradeDeterministically } from '@/lib/grading/deterministic-grader';
import {
  buildExaminerSystemInstruction,
  buildExaminerUserPrompt,
} from '@/lib/grading/examiner-prompt';
import { resetRateLimiter } from '@/lib/grading/rate-limiter';
import {
  deriveCollocationsUsed,
  verifyAndNormalizeLabParagraphResult,
  verifyParagraphPartsInOrder,
} from '@/lib/lab/paragraph-builder';
import { useStudioStore } from '@/store/studioStore';

function makeJsonRequest(url: string, body: unknown, headers?: Record<string, string>): Request {
  return new Request(url, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      ...(headers ?? {}),
    },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
}

function createSampleLabParagraphRequest(
  overrides: Partial<LabParagraphRequest> = {},
): LabParagraphRequest {
  return {
    topic: 'Education',
    questionText:
      'Some people argue that universities should prioritise practical job skills over theoretical knowledge. To what extent do you agree or disagree?',
    questionType: 'opinion',
    position: 'partly',
    role: 'body_1',
    selectedIdeaIds: ['edu-idea-1', 'edu-idea-2'],
    selectedIdeas: [
      {
        id: 'edu-idea-1',
        side: 'agree',
        headline: 'Foundational theory equips graduates to adapt across changing industries',
        explanation:
          'Narrow technical tools become obsolete rapidly, whereas conceptual mastery enables independent problem-solving',
        exampleAngle:
          'Engineering and computing faculties emphasise mathematical foundations before applied internships',
      },
      {
        id: 'edu-idea-2',
        side: 'counter-argument',
        headline: 'Structured workplace placements smooth the transition into employment',
        explanation:
          'Collaborative project work exposes undergraduates to professional communication and real constraints',
        exampleAngle:
          'Sandwich degree programmes combine academic seminars with supervised industry terms',
      },
    ],
    pinnedCollocationPhrases: ['foster critical thinking', 'bridge the digital divide'],
    targetBand: 7.5,
    length: 'standard',
    ...overrides,
  };
}

describe('verifyParagraphPartsInOrder & Server-Derived collocationsUsed', () => {
  const sampleParagraph =
    'Conceptual mastery equips graduates to navigate rapid industry shifts. Because narrow software tools become outdated within years, universities that foster critical thinking prepare students for unfamiliar challenges. For example, computing faculties ground undergraduates in algorithmic principles while bridging the digital divide across regional campuses. Consequently, theoretical rigour remains indispensable to long-term employability.';

  it('accepts exact contiguous substrings in strictly increasing start-offset order', () => {
    const check = verifyParagraphPartsInOrder(sampleParagraph, [
      {
        label: 'Topic sentence',
        quote: 'Conceptual mastery equips graduates to navigate rapid industry shifts.',
      },
      {
        label: 'Explanation',
        quote:
          'Because narrow software tools become outdated within years, universities that foster critical thinking prepare students for unfamiliar challenges.',
      },
      {
        label: 'Example',
        quote:
          'For example, computing faculties ground undergraduates in algorithmic principles while bridging the digital divide across regional campuses.',
      },
      {
        label: 'Link',
        quote: 'Consequently, theoretical rigour remains indispensable to long-term employability.',
      },
    ]);

    expect(check.ok).toBe(true);
    if (check.ok) {
      expect(check.matchedParts).toHaveLength(4);
      expect(check.matchedParts[0]!.start).toBeLessThan(check.matchedParts[1]!.start);
      expect(check.matchedParts[1]!.start).toBeLessThan(check.matchedParts[2]!.start);
      expect(check.matchedParts[2]!.start).toBeLessThan(check.matchedParts[3]!.start);
    }
  });

  it('rejects fabricated quotes not present as exact substrings of paragraph text', () => {
    const check = verifyParagraphPartsInOrder(sampleParagraph, [
      {
        label: 'Topic sentence',
        quote: 'Conceptual mastery equips graduates to navigate rapid industry shifts.',
      },
      {
        label: 'Explanation',
        quote: 'This paraphrased explanation does not exist verbatim in the paragraph.',
      },
    ]);

    expect(check.ok).toBe(false);
    if (!check.ok) {
      expect(check.reason).toMatch(/not an exact contiguous substring/i);
    }
  });

  it('rejects out-of-order quotes even when every quote exists in the text', () => {
    const check = verifyParagraphPartsInOrder(sampleParagraph, [
      {
        label: 'Explanation',
        quote:
          'Because narrow software tools become outdated within years, universities that foster critical thinking prepare students for unfamiliar challenges.',
      },
      {
        label: 'Topic sentence',
        quote: 'Conceptual mastery equips graduates to navigate rapid industry shifts.',
      },
    ]);

    expect(check.ok).toBe(false);
    if (!check.ok) {
      expect(check.reason).toMatch(/out of order/i);
    }
  });

  it('ignores hallucinated model collocationsUsed and detects inflected verb/plural forms on the server', () => {
    const derived = deriveCollocationsUsed(
      'Municipal initiatives that fostering critical thinking while bridging the digital divide and imposing stringent regulations have curbed carbon emissions.',
      [
        'foster critical thinking',
        'bridge the digital divide',
        'impose stringent regulations',
        'curb carbon emissions',
        'completely unused pinned phrase',
      ],
    );

    expect(derived).toEqual([
      'foster critical thinking',
      'bridge the digital divide',
      'impose stringent regulations',
      'curb carbon emissions',
    ]);
    expect(derived).not.toContain('completely unused pinned phrase');

    const normalized = verifyAndNormalizeLabParagraphResult(
      {
        paragraphs: [
          {
            role: 'body_1',
            text: sampleParagraph,
            parts: [
              {
                label: 'Topic sentence',
                quote: 'Conceptual mastery equips graduates to navigate rapid industry shifts.',
              },
              {
                label: 'Link',
                quote:
                  'Consequently, theoretical rigour remains indispensable to long-term employability.',
              },
            ],
          },
        ],
        collocationsUsed: ['HALLUCINATED COLLOCATION NOT IN TEXT', 'ANOTHER FAKE PHRASE'],
        whyThisWorks: [
          'Clear topic sentence establishes the central analytical claim immediately.',
          'Causal explanation connects conceptual learning to career adaptability.',
        ],
        makeItYourOwn: ['Replace the computing example with a discipline you know well.'],
      },
      {
        role: 'body_1',
        pinnedCollocationPhrases: [
          'foster critical thinking',
          'bridge the digital divide',
          'erode social cohesion',
        ],
      },
    );

    expect(normalized.ok).toBe(true);
    if (normalized.ok) {
      expect(normalized.data.collocationsUsed).toEqual([
        'foster critical thinking',
        'bridge the digital divide',
      ]);
      expect(normalized.data.collocationsUsed).not.toContain(
        'HALLUCINATED COLLOCATION NOT IN TEXT',
      );
      expect(normalized.data.collocationsUsed).not.toContain('erode social cohesion');
    }
  });
});

describe('POST /api/lab/paragraph & POST /api/lab/more Route Handlers', () => {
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

  it('returns 400 on invalid payload and 503 when GEMINI_API_KEY is missing', async () => {
    const badRes = await labParagraphPOST(
      makeJsonRequest('http://localhost:3000/api/lab/paragraph', {
        topic: 'Education',
        questionText: 'Too short',
        questionType: 'opinion',
        role: 'body_1',
        selectedIdeaIds: [],
        targetBand: 7.3,
        length: 'standard',
      }),
    );
    expect(badRes.status).toBe(400);

    const missingKeyRes = await labParagraphPOST(
      makeJsonRequest('http://localhost:3000/api/lab/paragraph', createSampleLabParagraphRequest()),
    );
    expect(missingKeyRes.status).toBe(503);
    const errBody = (await missingKeyRes.json()) as { error: string };
    expect(errBody.error).toBe('GEMINI_API_KEY is not configured in .env.local.');
  });

  it('triggers 1 corrective retry when Gemini returns out-of-order parts on call 1 and valid parts on call 2', async () => {
    const secretKey = 'AIzaSy_LAB_SECRET_KEY_777';
    process.env.GEMINI_API_KEY = secretKey;

    const text =
      'Conceptual foundations prepare undergraduates for evolving careers. Because specific tools age quickly, courses that foster critical thinking build transferable judgement. For instance, engineering departments teach core mechanics before software workshops. Therefore, theoretical study remains vital.';

    const invalidAttempt1 = {
      paragraphs: [
        {
          role: 'body_1',
          text,
          parts: [
            // Out-of-order: Link placed before Topic sentence!
            { label: 'Link', quote: 'Therefore, theoretical study remains vital.' },
            {
              label: 'Topic sentence',
              quote: 'Conceptual foundations prepare undergraduates for evolving careers.',
            },
          ],
        },
      ],
      collocationsUsed: ['FAKE_HALLUCINATED_PHRASE'],
      whyThisWorks: [
        'Anchors the paragraph in a clear claim.',
        'Supports the claim with causal reasoning.',
      ],
      makeItYourOwn: ['Adapt the engineering faculty example to your own field.'],
    };

    const validAttempt2 = {
      ...invalidAttempt1,
      paragraphs: [
        {
          role: 'body_1',
          text,
          parts: [
            {
              label: 'Topic sentence',
              quote: 'Conceptual foundations prepare undergraduates for evolving careers.',
            },
            {
              label: 'Explanation',
              quote:
                'Because specific tools age quickly, courses that foster critical thinking build transferable judgement.',
            },
            {
              label: 'Example',
              quote:
                'For instance, engineering departments teach core mechanics before software workshops.',
            },
            { label: 'Link', quote: 'Therefore, theoretical study remains vital.' },
          ],
        },
      ],
    };

    generateContentMock
      .mockResolvedValueOnce({ text: JSON.stringify(invalidAttempt1) })
      .mockResolvedValueOnce({ text: JSON.stringify(validAttempt2) });

    const res = await labParagraphPOST(
      makeJsonRequest('http://localhost:3000/api/lab/paragraph', createSampleLabParagraphRequest()),
    );
    const rawBodyText = await res.text();

    expect(res.status).toBe(200);
    expect(generateContentMock).toHaveBeenCalledTimes(2);
    expect(rawBodyText).not.toContain(secretKey);

    // Verify temperature 0.6 and corrective retry prompt on 2nd call
    const firstCallArg = generateContentMock.mock.calls[0]?.[0] as {
      config?: { temperature?: number };
    };
    const secondCallArg = generateContentMock.mock.calls[1]?.[0] as {
      contents?: string;
    };
    expect(firstCallArg.config?.temperature).toBe(0.6);
    expect(secondCallArg.contents).toMatch(/URGENT VERIFICATION CORRECTION NOTICE/);

    const parsed = LabParagraphResultSchema.parse(JSON.parse(rawBodyText));
    expect(parsed.paragraphs[0]?.parts).toHaveLength(4);
    expect(parsed.collocationsUsed).toEqual(['foster critical thinking']);
  });

  it('synthesizes deterministic verified paragraphs across introduction, body_1, and full_essay', async () => {
    process.env.GRADE_MOCK_MODE = 'deterministic';

    for (const role of ['introduction', 'body_1', 'full_essay'] as const) {
      const res = await labParagraphPOST(
        makeJsonRequest(
          'http://localhost:3000/api/lab/paragraph',
          createSampleLabParagraphRequest({ role }),
          { 'x-forwarded-for': `198.51.100.${role.length}` },
        ),
      );
      expect(res.status).toBe(200);
      const data = LabParagraphResultSchema.parse(await res.json());

      expect(data.paragraphs).toHaveLength(role === 'full_essay' ? 4 : 1);
      for (const p of data.paragraphs) {
        const orderCheck = verifyParagraphPartsInOrder(p.text, p.parts);
        expect(orderCheck.ok).toBe(true);
      }
      expect(data.collocationsUsed.length).toBeGreaterThanOrEqual(1);
    }
  });

  it('POST /api/lab/more forces reviewed: false on collocations and ideas and shares rate limiter with /api/grade', async () => {
    process.env.GEMINI_API_KEY = 'AIzaSy_MORE_TEST_KEY';

    // Model mischievously tries to mark items reviewed: true; server must force reviewed: false
    generateContentMock.mockResolvedValueOnce({
      text: JSON.stringify({
        kind: 'collocations',
        items: [
          {
            id: 'c1',
            subTheme: 'Higher Education',
            phrase: 'cultivate intellectual curiosity',
            pattern: 'cultivate + adjective + noun',
            meaningEn: 'encourage deep, independent interest in learning',
            meaningVi: 'nuôi dưỡng sự tò mò trí tuệ',
            example:
              'Universities should cultivate intellectual curiosity alongside practical readiness.',
            level: '7.5',
            functionTag: 'opinion',
            reviewed: true,
          },
          {
            id: 'c2',
            subTheme: 'Higher Education',
            phrase: 'broaden academic horizons',
            pattern: 'broaden + adjective + plural noun',
            meaningEn: 'expand the scope of students’ disciplinary understanding',
            meaningVi: 'mở rộng chân trời học thuật',
            example:
              'Interdisciplinary seminars broaden academic horizons before students specialise.',
            level: '7.0',
            functionTag: 'effect',
            reviewed: true,
          },
        ],
      }),
    });

    const colRes = await labMorePOST(
      makeJsonRequest('http://localhost:3000/api/lab/more', {
        kind: 'collocations',
        topicId: 'Education',
        subTheme: 'Higher Education',
        count: 2,
      }),
    );
    expect(colRes.status).toBe(200);
    const colJson = LabMoreResultSchema.parse(await colRes.json());
    expect(colJson.kind).toBe('collocations');
    expect(colJson.items).toHaveLength(2);
    expect(colJson.items.every((item) => item.reviewed === false)).toBe(true);

    // Deterministic mode for ideas + shared rate limiter verification
    process.env.GRADE_MOCK_MODE = 'deterministic';
    resetRateLimiter();
    const sharedIpHeaders = { 'x-forwarded-for': '203.0.113.99' };

    const ideaRes = await labMorePOST(
      makeJsonRequest(
        'http://localhost:3000/api/lab/more',
        {
          kind: 'ideas',
          topicId: 'Environment',
          count: 3,
        },
        sharedIpHeaders,
      ),
    );
    expect(ideaRes.status).toBe(200);
    const ideaJson = LabMoreResultSchema.parse(await ideaRes.json());
    expect(ideaJson.kind).toBe('ideas');
    expect(ideaJson.items).toHaveLength(3);
    expect(ideaJson.items.every((item) => item.reviewed === false)).toBe(true);

    // 1 request already consumed on sharedIpHeaders; consume 9 more across /api/grade and /api/lab/paragraph
    for (let i = 0; i < 5; i += 1) {
      const gRes = await gradePOST(
        makeJsonRequest(
          'http://localhost:3000/api/grade',
          {
            task: 'task2',
            subtype: 'opinion',
            prompt:
              'Some people believe public libraries are no longer necessary in the digital age. To what extent do you agree or disagree?',
            essay:
              'Public libraries remain vital civic institutions that support equitable learning across communities.',
            targetBand: 7.0,
          },
          sharedIpHeaders,
        ),
      );
      expect(gRes.status).toBe(200);
    }

    for (let i = 0; i < 4; i += 1) {
      const pRes = await labParagraphPOST(
        makeJsonRequest(
          'http://localhost:3000/api/lab/paragraph',
          createSampleLabParagraphRequest({ role: 'introduction' }),
          sharedIpHeaders,
        ),
      );
      expect(pRes.status).toBe(200);
    }

    // 11th combined request on the same IP must be throttled with 429 + Retry-After
    const throttledMore = await labMorePOST(
      makeJsonRequest(
        'http://localhost:3000/api/lab/more',
        { kind: 'collocations', topicId: 'Technology', count: 2 },
        sharedIpHeaders,
      ),
    );
    expect(throttledMore.status).toBe(429);
    expect(Number(throttledMore.headers.get('Retry-After'))).toBeGreaterThan(0);
  });
});

describe('ProcessSpec, Map & Chart Examiner Prompt & Deterministic Grader Upgrades', () => {
  const sampleProcessSpec: ProcessSpec = {
    id: 'proc-cement',
    kind: 'man_made',
    flow: 'linear',
    numbered: true,
    prompt: 'The diagram below shows the stages and equipment used in the cement-making process.',
    stages: [
      { id: 's1', label: 'Limestone & clay crusher', icon: 'crusher', col: 1, row: 2 },
      { id: 's2', label: 'Powder mixer', icon: 'mixer', col: 3, row: 2 },
      { id: 's3', label: 'Rotating heater', icon: 'heater', col: 5, row: 2 },
      { id: 's4', label: 'Grinder with gypsum', icon: 'grinder', col: 7, row: 2 },
      { id: 's5', label: 'Cement bag packaging', icon: 'box', col: 9, row: 2 },
    ],
    connectors: [
      { from: 's1', to: 's2', route: 'straight' },
      { from: 's2', to: 's3', route: 'straight' },
      { from: 's3', to: 's4', route: 'straight' },
      { from: 's4', to: 's5', route: 'straight' },
    ],
    hiddenExaminerNotes: {
      orderedStages: [
        'Limestone and clay are crushed together into powder',
        'The powder is thoroughly mixed before heating',
        'The mixture passes through a rotating heater with external heat',
        'The heated material is ground together with gypsum',
        'Finished cement is packed into bags',
      ],
      expectedOverview:
        'A five-stage linear manufacturing process transforming raw limestone and clay into bagged cement via crushing, thermal treatment, and grinding.',
      languageHints: [
        'Use present-simple passive voice (are crushed, is mixed, is fed into)',
        'Use varied sequencing phrases (Initially, Subsequently, Once heated)',
      ],
      commonMistakes: [
        'Omitting gypsum addition prior to final grinding',
        'Writing personal opinions about industrial pollution',
      ],
    },
  };

  const processVisual: ProcessVisualData = {
    kind: 'process',
    variant: 'manufacturing',
    title: 'Cement Manufacturing Process',
    isCyclic: false,
    stages: [
      { step: 1, label: 'Crushing', description: 'Limestone and clay crushed' },
      { step: 2, label: 'Mixing', description: 'Powder mixed' },
      { step: 3, label: 'Heating', description: 'Heated in rotating kiln' },
      { step: 4, label: 'Grinding', description: 'Ground into cement' },
      { step: 5, label: 'Packing', description: 'Packed in bags' },
    ],
    spec: sampleProcessSpec,
  };

  it('embeds Section 4.4.4 ProcessSpec rules (ordered stages, passive voice, present simple, overview cap, no opinions) into examiner prompts', () => {
    const req: GradeRequest = {
      task: 'task1',
      subtype: 'process',
      prompt: sampleProcessSpec.prompt,
      visualData: processVisual,
      hiddenExaminerNotes: sampleProcessSpec.hiddenExaminerNotes.orderedStages,
      essay:
        'The diagram illustrates how cement is manufactured. Overall, the linear process consists of five stages, starting with raw limestone and ending with bagged cement.',
      targetBand: 7.5,
    };

    const sysInstruction = buildExaminerSystemInstruction(req);
    const userPrompt = buildExaminerUserPrompt(req);

    expect(sysInstruction).toMatch(/ORDERED STAGE COVERAGE/);
    expect(sysInstruction).toMatch(/PASSIVE VOICE FOR MAN-MADE \/ MANUFACTURING PROCESS/);
    expect(sysInstruction).toMatch(/is crushed/);
    expect(sysInstruction).toMatch(/PRESENT SIMPLE TENSE/);
    expect(sysInstruction).toMatch(/Cap `TA` at Band 5\.0 if missing/);
    expect(sysInstruction).toMatch(/NO OPINIONS OR INVENTED STAGES/);

    expect(userPrompt).toMatch(/PROCESS SPECIFICATION & STAGE AUDIT CHECKLIST/);
    expect(userPrompt).toMatch(/Limestone and clay are crushed together into powder/);
    expect(userPrompt).toMatch(/Expected Overview Benchmark/);
    expect(userPrompt).toMatch(/Omitting gypsum addition prior to final grinding/);

    // Deterministic grader checks missing overview cap & active-voice / opinion penalties
    const noOverviewRes = gradeDeterministically({
      ...req,
      essay:
        'Workers crush limestone and clay in a machine. I think cement factories are noisy. Workers mix powder and put it in bags.',
    });
    const taCriterion = noOverviewRes.criteria.find((c) => c.key === 'TA');
    expect(taCriterion?.band).toBeLessThanOrEqual(5.0);
    expect(taCriterion?.weaknesses.join(' ')).toMatch(/overview/i);
    expect(taCriterion?.weaknesses.join(' ')).toMatch(/personal opinion/i);
  });

  it('embeds Map compass & before/after feature transformation rules into examiner prompts', () => {
    const mapVisual: MapVisualData = {
      kind: 'map',
      title: 'Harbourside District Redevelopment',
      beforeLabel: '1995',
      afterLabel: 'Present',
      legend: [
        { label: 'Buildings', fill: 'dark_grey' },
        { label: 'Parkland', fill: 'dots' },
      ],
      beforeFeatures: [
        {
          id: 'f1',
          label: 'Fish Market',
          shape: 'rect',
          x: 20,
          y: 25,
          width: 20,
          height: 14,
          fill: 'dark_grey',
        },
        {
          id: 'f2',
          label: 'Central Library',
          shape: 'rect',
          x: 50,
          y: 50,
          width: 18,
          height: 14,
          fill: 'light_grey',
        },
        {
          id: 'f3',
          label: 'Old Pier',
          shape: 'bridge',
          x: 80,
          y: 75,
          width: 16,
          height: 10,
          fill: 'hatch',
        },
      ],
      afterFeatures: [
        {
          id: 'f1b',
          label: 'Waterfront Cafe',
          shape: 'rect',
          x: 20,
          y: 25,
          width: 20,
          height: 14,
          fill: 'black',
        },
        {
          id: 'f2',
          label: 'Central Library',
          shape: 'rect',
          x: 50,
          y: 50,
          width: 18,
          height: 14,
          fill: 'light_grey',
        },
        {
          id: 'f4',
          label: 'Public Marina',
          shape: 'park',
          x: 80,
          y: 75,
          width: 20,
          height: 15,
          fill: 'dots',
        },
      ],
    };

    const req: GradeRequest = {
      task: 'task1',
      subtype: 'map',
      prompt: 'The maps show changes to Harbourside District between 1995 and the present day.',
      visualData: mapVisual,
      essay:
        'Overall, Harbourside District shifted from industrial fishing facilities toward leisure amenities while retaining the Central Library.',
      targetBand: 7.5,
    };

    const sysInstruction = buildExaminerSystemInstruction(req);
    const userPrompt = buildExaminerUserPrompt(req);

    expect(sysInstruction).toMatch(/COMPASS & SPATIAL PRECISION/);
    expect(sysInstruction).toMatch(/north-west/);
    expect(userPrompt).toMatch(/MAP BEFORE\/AFTER SPATIAL AUDIT SUMMARY/);
    expect(userPrompt).toMatch(/Fish Market \(north-west\)/);
    expect(userPrompt).toMatch(/Waterfront Cafe \(north-west\)/);
    expect(userPrompt).toMatch(/Central Library \(centre\)/);
  });
});

describe('Hero Scroll Hand-off (#lab) & PracticeBook Page-3 Pinned Lab Brief', () => {
  beforeEach(() => {
    useStudioStore.getState().resetStudioStore();
    window.history.replaceState(null, '', '/');
  });

  it('retargets Hero "Scroll" cue and "Explore Idea Lab" to #lab and "Start writing" to #task2 on Page 3', () => {
    const labEl = document.createElement('section');
    labEl.id = 'lab';
    const labScrollSpy = vi.fn();
    labEl.scrollIntoView = labScrollSpy;
    document.body.appendChild(labEl);

    const bookEl = document.createElement('section');
    bookEl.id = 'practice-book';
    const bookScrollSpy = vi.fn();
    bookEl.scrollIntoView = bookScrollSpy;
    document.body.appendChild(bookEl);

    render(React.createElement(HeroSection));

    const scrollCue = screen.getByRole('link', { name: /scroll to idea lab/i });
    expect(scrollCue).toHaveAttribute('href', '#lab');

    fireEvent.click(scrollCue);
    expect(window.location.hash).toBe('#lab');
    expect(labScrollSpy).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: /explore idea lab/i }));
    expect(window.location.hash).toBe('#lab');
    expect(labScrollSpy).toHaveBeenCalledTimes(2);

    fireEvent.click(screen.getByRole('button', { name: /start writing/i }));
    expect(window.location.hash).toBe('#task2');
    expect(useStudioStore.getState().flipRequest?.target).toBe('task2');
    expect(bookScrollSpy).toHaveBeenCalledTimes(1);

    labEl.remove();
    bookEl.remove();
  });

  it('keeps PracticeBook stable when URL hash is #lab and switches cleanly when openTask2FromLab sets pinnedLabBrief', () => {
    render(React.createElement(PracticeBook));
    expect(screen.getByTestId('practice-book')).toHaveAttribute('data-active-module', 'task1');

    // Navigating to #lab on Page 2 must NOT corrupt PracticeBook's active module
    window.history.replaceState(null, '', '#lab');
    fireEvent(window, new HashChangeEvent('hashchange'));
    expect(screen.getByTestId('practice-book')).toHaveAttribute('data-active-module', 'task1');

    // Sending a brief from Idea Lab flips PracticeBook to Task 2 with pinnedLabBrief stored
    const brief: PinnedLabBrief = {
      topic: 'Education',
      questionText:
        'Some people argue that universities should prioritise practical job skills over theoretical knowledge. To what extent do you agree or disagree?',
      questionType: 'opinion',
      position: 'partly',
      targetBand: 7.5,
      ideas: [
        {
          id: 'edu-1',
          side: 'agree',
          headline: 'Conceptual foundations build long-term adaptability',
          explanation: 'Theory outlasts short-lived software tools',
          exampleAngle: 'Computer science fundamentals remain relevant across decades',
        },
      ],
      collocations: [
        {
          id: 'col-1',
          phrase: 'foster critical thinking',
          pattern: 'foster + adjective + noun',
          meaningEn: 'develop independent analytical judgement',
        },
      ],
    };

    React.act(() => {
      useStudioStore.getState().openTask2FromLab(brief, true);
    });

    expect(window.location.hash).toBe('#task2');
    expect(screen.getByTestId('practice-book')).toHaveAttribute('data-active-module', 'task2');
    expect(useStudioStore.getState().pinnedLabBrief?.topic).toBe('Education');
  });
});
