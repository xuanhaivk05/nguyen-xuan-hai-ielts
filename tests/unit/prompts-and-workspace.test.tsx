import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WritingWorkspace } from '@/components/writing-workspace/WritingWorkspace';
import { useStudioStore } from '@/store/studioStore';
import { Task1Module } from '@/features/task1/Task1Module';
import { BeforeAfterMapSvg } from '@/features/task1/visuals/BeforeAfterMapSvg';
import { ProcessDiagramSvg } from '@/features/task1/visuals/ProcessDiagramSvg';
import {
  clearPatternCache,
  createMonochromeFill,
  getBorderDash,
} from '@/features/task1/visuals/patterns';
import { Task2Module } from '@/features/task2/Task2Module';
import {
  COMPLETED_PROMPTS_STORAGE_KEY,
  DRAFT_STORAGE_PREFIX,
  getTask1PromptsByType,
  getTask2PromptsByTopic,
  pickSurpriseTask2Prompt,
  pickUnseenPrompt,
  slugifyTopic,
  TASK1_PROMPTS,
  TASK2_PROMPTS,
} from '@/lib/prompts/catalog';
import {
  SOURCE_NOTE_LITERAL,
  TASK1_TYPES,
  TASK2_QUESTION_TYPES,
  TASK2_TOPICS,
  type GradeResult,
  type SavedAttempt,
} from '@/types/contracts';
import {
  mergePromptsById,
  parseRfc4180Csv,
  parseTask1ImportContent,
  parseTask2ImportContent,
  runImportCli,
} from '../../scripts/import-prompts';

const MOCK_GRADE_RESULT: GradeResult = {
  overallBand: 7.5,
  criteria: [
    {
      key: 'TA',
      band: 7.5,
      strengths: ['Clear overview identifying major trends'],
      weaknesses: ['Minor omission in secondary comparison'],
      toReachTarget: ['Quantify the 2024 crossover more precisely'],
    },
    {
      key: 'CC',
      band: 7.5,
      strengths: ['Logical four-paragraph progression'],
      weaknesses: ['Slightly mechanical transition in paragraph 3'],
      toReachTarget: ['Use more varied referential cohesion'],
    },
    {
      key: 'LR',
      band: 7.5,
      strengths: ['Accurate academic collocations'],
      weaknesses: ['Repeated "rose steadily" twice'],
      toReachTarget: ['Substitute precise verbs such as "surged" or "climbed"'],
    },
    {
      key: 'GRA',
      band: 7.5,
      strengths: ['Error-free subordinate clauses'],
      weaknesses: ['Limited participial clause variety'],
      toReachTarget: ['Incorporate non-finite comparative structures'],
    },
  ],
  wordCount: 178,
  issues: [
    {
      quote: 'the figure was increase',
      suggestion: 'the figure increased',
      category: 'grammar',
      explanation: 'Avoid combining "was" with a bare infinitive verb.',
    },
  ],
  vocabularyUpgrades: [
    {
      original: 'went up fast',
      alternatives: ['surged markedly', 'escalated rapidly'],
      note: 'More formal academic register for Task 1 trend reporting.',
    },
  ],
  paragraphFeedback: [
    {
      paragraph: 1,
      comment: 'Concise paraphrase and clear macro-overview.',
    },
  ],
  topPriorities: [
    'Highlight the exact crossover point between battery banks and pumped hydro.',
    'Eliminate passive-voice formation slips.',
  ],
  bandUpSample:
    'Overall, utility-scale lithium-iron battery capacity expanded dramatically to overtake pumped hydro by 2024.',
};

beforeEach(() => {
  window.localStorage.clear();
  clearPatternCache();
  useStudioStore.getState().setCurrentUser({
    username: 'testuser',
    displayName: 'Test User',
    avatarUrl: '/avatars/cat.svg',
    createdAt: '2026-12-14T00:00:00.000Z',
  });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('1. Prompt Datasets & Build-Time Catalog Validation', () => {
  it('validates >= 21 Task 1 prompts with >= 3 per type, original sourceNote, and both process variants', () => {
    expect(TASK1_PROMPTS.length).toBeGreaterThanOrEqual(21);

    const ids = new Set(TASK1_PROMPTS.map((p) => p.id));
    expect(ids.size).toBe(TASK1_PROMPTS.length);

    for (const type of TASK1_TYPES) {
      const items = getTask1PromptsByType(type);
      expect(items.length).toBeGreaterThanOrEqual(3);
      for (const item of items) {
        expect(item.sourceNote).toBe(SOURCE_NOTE_LITERAL);
        expect(item.hiddenExaminerNotes.length).toBeGreaterThanOrEqual(3);
      }
    }

    const processItems = getTask1PromptsByType('process');
    const variants = new Set(
      processItems.map((p) => (p.visual.kind === 'process' ? p.visual.variant : '')),
    );
    expect(variants.has('natural_cycle')).toBe(true);
    expect(variants.has('manufacturing')).toBe(true);
  });

  it('validates exact 30 Task 2 prompts across 10 topics with 3 distinct questionTypes per topic', () => {
    expect(TASK2_PROMPTS).toHaveLength(30);

    const ids = new Set(TASK2_PROMPTS.map((p) => p.id));
    expect(ids.size).toBe(30);

    for (const topic of TASK2_TOPICS) {
      const inTopic = getTask2PromptsByTopic(topic);
      expect(inTopic).toHaveLength(3);
      const qTypes = new Set(inTopic.map((p) => p.questionType));
      expect(qTypes.size).toBe(3);
      for (const item of inTopic) {
        expect(item.sourceNote).toBe(SOURCE_NOTE_LITERAL);
      }
    }

    for (const qType of TASK2_QUESTION_TYPES) {
      const count = TASK2_PROMPTS.filter((p) => p.questionType === qType).length;
      expect(count).toBe(6);
    }
  });

  it('prioritises unseen prompts and falls back cleanly when all prompts in pool are completed', () => {
    const pool = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];

    // Only 'c' is unseen
    const unseenPick = pickUnseenPrompt(pool, ['a', 'b'], 'a', () => 0);
    expect(unseenPick.id).toBe('c');

    // All completed -> falls back to full pool while still avoiding currentId 'a'
    const fallbackPick = pickUnseenPrompt(pool, ['a', 'b', 'c'], 'a', () => 0);
    expect(fallbackPick.id).toBe('b');

    // Surprise me with 29 of 30 completed picks the single remaining unseen prompt
    const completed29 = TASK2_PROMPTS.slice(0, 29).map((p) => p.id);
    const surprise = pickSurpriseTask2Prompt(completed29, TASK2_PROMPTS[0]!.id);
    expect(surprise.id).toBe(TASK2_PROMPTS[29]!.id);
  });
});

describe('2. Monochrome Patterns & Task 1 Visual Renderers', () => {
  it('generates CanvasPattern fills when Canvas 2D is available and distinct borderDash arrays', () => {
    expect(getBorderDash('solid')).toEqual([]);
    expect(getBorderDash('dashed')).toEqual([8, 4]);
    expect(getBorderDash('dotted')).toEqual([2, 4]);
    expect(getBorderDash('dash_dot')).toEqual([10, 4, 2, 4]);

    const fakePattern = { __kind: 'CanvasPattern' } as unknown as CanvasPattern;
    const createPatternSpy = vi.fn(() => fakePattern);
    const mockCtx = {
      fillStyle: '',
      strokeStyle: '',
      lineWidth: 1,
      fillRect: vi.fn(),
      beginPath: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      stroke: vi.fn(),
      arc: vi.fn(),
      fill: vi.fn(),
      createPattern: createPatternSpy,
    } as unknown as CanvasRenderingContext2D;

    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(((contextId: string) =>
      contextId === '2d' ? mockCtx : null) as typeof HTMLCanvasElement.prototype.getContext);

    const hatchFill = createMonochromeFill('diagonal_hatch', false);
    const dotsFill = createMonochromeFill('dots', false);
    expect(hatchFill).toBe(fakePattern);
    expect(dotsFill).toBe(fakePattern);
    expect(createPatternSpy).toHaveBeenCalledTimes(2);
  });

  it('renders cyclical and linear SVG process diagrams and Before/After SVG maps without leaking examiner notes', () => {
    const cyclicProcess = TASK1_PROMPTS.find(
      (p) => p.visual.kind === 'process' && p.visual.isCyclic,
    )!;
    const linearProcess = TASK1_PROMPTS.find(
      (p) => p.visual.kind === 'process' && !p.visual.isCyclic,
    )!;

    const { unmount } = render(
      <ProcessDiagramSvg
        visual={
          cyclicProcess.visual.kind === 'process'
            ? cyclicProcess.visual
            : (() => {
                throw new Error('Expected process visual');
              })()
        }
      />,
    );
    expect(screen.getByTestId('process-cycle-badge')).toHaveTextContent('Cyclical Natural Process');
    expect(screen.getByTestId('process-return-arc')).toBeInTheDocument();
    unmount();

    const { unmount: unmountLinear } = render(
      <ProcessDiagramSvg
        visual={
          linearProcess.visual.kind === 'process'
            ? linearProcess.visual
            : (() => {
                throw new Error('Expected process visual');
              })()
        }
      />,
    );
    expect(screen.getByTestId('process-cycle-badge')).toHaveTextContent(
      'Linear Manufacturing Sequence',
    );
    expect(screen.queryByTestId('process-return-arc')).not.toBeInTheDocument();
    unmountLinear();

    const mapPrompt = getTask1PromptsByType('map')[0]!;
    if (mapPrompt.visual.kind !== 'map') throw new Error('Expected map visual');
    render(<BeforeAfterMapSvg visual={mapPrompt.visual} />);
    expect(screen.getByText(mapPrompt.visual.beforeLabel)).toBeInTheDocument();
    expect(screen.getByText(mapPrompt.visual.afterLabel)).toBeInTheDocument();
    expect(screen.getByTestId('compass-map-pane-before')).toBeInTheDocument();
    expect(screen.getByTestId('compass-map-pane-after')).toBeInTheDocument();
    expect(screen.getByTestId('map-legend')).toBeInTheDocument();
  });

  it('switches across all 7 Task 1 types, shuffles unseen prompts, and hides examiner notes from DOM', () => {
    const linePrompts = getTask1PromptsByType('line_graph');
    const unseenTarget = linePrompts[linePrompts.length - 1]!;
    render(<Task1Module completedPromptIds={linePrompts.slice(0, -1).map((p) => p.id)} />);

    // Examiner notes must never be rendered in UI before grading
    for (const note of linePrompts[0]!.hiddenExaminerNotes) {
      expect(screen.queryByText(note)).not.toBeInTheDocument();
    }

    // Shuffle picks the only unseen line_graph prompt
    fireEvent.click(screen.getByTestId('task1-shuffle'));
    expect(screen.getByTestId('active-prompt-text')).toHaveTextContent(unseenTarget.prompt);

    // Switch through other Task 1 types and confirm each visual mounts cleanly
    fireEvent.click(screen.getByTestId('task1-type-table'));
    expect(screen.getByTestId('task1-visual-table')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('task1-type-process'));
    expect(screen.getByTestId('task1-visual-process')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('task1-type-map'));
    expect(screen.getByTestId('task1-visual-map')).toBeInTheDocument();
  });
});

describe('3. Task 2 Module Topic Filters & Unseen Randomizers', () => {
  it('filters by all 10 topics and avoids completed prompt IDs in Random Topic & Surprise Me', () => {
    const envPrompts = getTask2PromptsByTopic('Environment');
    // Mark first two Environment prompts as completed
    render(<Task2Module completedPromptIds={[envPrompts[0]!.id, envPrompts[1]!.id]} />);

    const envSlug = slugifyTopic('Environment');
    fireEvent.click(screen.getByTestId(`task2-topic-${envSlug}`));
    expect(screen.getByTestId('active-prompt-text')).toHaveTextContent(envPrompts[0]!.prompt);

    // Random prompt in this topic must pick envPrompts[2]
    fireEvent.click(screen.getByTestId('task2-random-topic'));
    expect(screen.getByTestId('active-prompt-text')).toHaveTextContent(envPrompts[2]!.prompt);
  });

  it('supports custom Task 1 image upload panel and custom Task 2 prompt input', () => {
    const { unmount } = render(<Task1Module />);
    fireEvent.click(screen.getByTestId('task1-custom-upload-toggle'));
    expect(screen.getByTestId('task1-upload-panel')).toBeInTheDocument();
    expect(screen.getByTestId('task1-dropzone')).toBeInTheDocument();
    fireEvent.change(screen.getByTestId('task1-custom-prompt-input'), {
      target: { value: 'The bar chart compares renewable energy production in 2020 and 2025.' },
    });
    expect(screen.getByTestId('active-prompt-text')).toHaveTextContent(
      'The bar chart compares renewable energy production in 2020 and 2025.',
    );
    unmount();

    render(<Task2Module />);
    fireEvent.click(screen.getByTestId('task2-custom-prompt-toggle'));
    expect(screen.getByTestId('task2-custom-prompt-panel')).toBeInTheDocument();
    fireEvent.change(screen.getByTestId('task2-custom-prompt-textarea'), {
      target: {
        value:
          'Some people believe that unpaid community service should be compulsory in high schools. To what extent do you agree or disagree?',
      },
    });
    expect(screen.getByTestId('active-prompt-text')).toHaveTextContent(
      'unpaid community service should be compulsory in high schools',
    );
  });
});

describe('4. Shared WritingWorkspace Metrics, Draft Autosave & Grading Flow', () => {
  it('counts words & paragraphs live, autosaves/clears drafts, and submits to POST /api/grade', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => MOCK_GRADE_RESULT,
    });
    vi.stubGlobal('fetch', fetchMock);

    const completedCallback = vi.fn<(attempt: SavedAttempt) => void>();
    const sampleTask1 = getTask1PromptsByType('line_graph')[0]!;

    const { unmount } = render(
      <WritingWorkspace
        task="task1"
        promptId={sampleTask1.id}
        subtype={sampleTask1.type}
        topicOrTypeLabel="Line graph"
        promptTitle={sampleTask1.title}
        promptText={sampleTask1.prompt}
        officialInstruction="Summarise the information by selecting and reporting the main features, and make comparisons where relevant."
        minWords={150}
        defaultTimerMinutes={20}
        visualData={sampleTask1.visual}
        hiddenExaminerNotes={sampleTask1.hiddenExaminerNotes}
        onAttemptCompleted={completedCallback}
        renderFeedback={({ result }) => (
          <div data-testid="rendered-feedback-card">Overall Band: {result.overallBand}</div>
        )}
      />,
    );

    const textarea = screen.getByTestId('essay-textarea');
    fireEvent.change(textarea, {
      target: {
        value:
          'The line graph illustrates energy storage trends across four technologies.\n\nOverall, battery storage surged dramatically while hydro grew slowly.',
      },
    });

    expect(screen.getByTestId('word-count')).toHaveTextContent('19 words');
    expect(screen.getByTestId('paragraph-count')).toHaveTextContent('2 paragraphs');
    expect(screen.getByTestId('draft-status')).toHaveTextContent('Draft saved');

    // Change Target Band to 8.0
    const bandSelect = screen.getByTestId('target-band-select');
    fireEvent.change(bandSelect, { target: { value: '8.0' } });
    expect((bandSelect as HTMLSelectElement).value).toBe('8.0');

    // Verify localStorage draft saved
    const savedRaw = window.localStorage.getItem(`${DRAFT_STORAGE_PREFIX}${sampleTask1.id}`);
    expect(savedRaw).toBeTruthy();
    expect(JSON.parse(savedRaw!).targetBand).toBe(8.0);

    // Timer starts at 00:00 in Practice mode and auto-starts on typing (no Start button needed)
    expect(screen.getByTestId('timer-readout')).toHaveTextContent('00:00');
    expect(screen.getByTestId('timer-autostart-hint')).toHaveTextContent(
      /Timer will start automatically when you begin writing/i,
    );

    // Remount to verify draft restoration, then submit to Gemini
    unmount();

    render(
      <WritingWorkspace
        task="task1"
        promptId={sampleTask1.id}
        subtype={sampleTask1.type}
        topicOrTypeLabel="Line graph"
        promptTitle={sampleTask1.title}
        promptText={sampleTask1.prompt}
        officialInstruction="Summarise the information by selecting and reporting the main features, and make comparisons where relevant."
        minWords={150}
        defaultTimerMinutes={20}
        visualData={sampleTask1.visual}
        hiddenExaminerNotes={sampleTask1.hiddenExaminerNotes}
        onAttemptCompleted={completedCallback}
        renderFeedback={({ result }) => (
          <div data-testid="rendered-feedback-card">Overall Band: {result.overallBand}</div>
        )}
      />,
    );

    expect((screen.getByTestId('target-band-select') as HTMLSelectElement).value).toBe('8.0');

    fireEvent.click(screen.getByTestId('grade-button'));

    await waitFor(() => {
      expect(screen.getByTestId('rendered-feedback-card')).toHaveTextContent('Overall Band: 7.5');
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, reqInit] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('/api/grade');
    const sentBody = JSON.parse(reqInit.body as string);
    expect(sentBody.task).toBe('task1');
    expect(sentBody.targetBand).toBe(8.0);
    expect(sentBody.hiddenExaminerNotes).toEqual(sampleTask1.hiddenExaminerNotes);

    expect(completedCallback).toHaveBeenCalledTimes(1);
    const completedIds = JSON.parse(
      window.localStorage.getItem(COMPLETED_PROMPTS_STORAGE_KEY) ?? '[]',
    );
    expect(completedIds).toContain(sampleTask1.id);

    // Clear draft clears textarea and localStorage entry
    fireEvent.click(screen.getByTestId('clear-draft-button'));
    expect((screen.getByTestId('essay-textarea') as HTMLTextAreaElement).value).toBe('');
    expect(window.localStorage.getItem(`${DRAFT_STORAGE_PREFIX}${sampleTask1.id}`)).toBeNull();
  });

  it('counts up in Practice mode with 20m milestone alert and counts down 25m/45m with auto-submit in Actual Test mode', async () => {
    vi.useFakeTimers();
    try {
      const fetchMock = vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => MOCK_GRADE_RESULT,
      });
      vi.stubGlobal('fetch', fetchMock);

      const sampleTask1 = getTask1PromptsByType('line_graph')[0]!;
      const { unmount } = render(
        <WritingWorkspace
          task="task1"
          promptId={sampleTask1.id}
          subtype={sampleTask1.type}
          topicOrTypeLabel="Line graph"
          promptTitle={sampleTask1.title}
          promptText={sampleTask1.prompt}
          officialInstruction="Summarise the information."
          minWords={150}
          defaultTimerMinutes={20}
        />,
      );

      // Practice mode starts at 00:00 and begins counting up when user types
      expect(screen.getByTestId('timer-readout')).toHaveTextContent('00:00');
      fireEvent.change(screen.getByTestId('essay-textarea'), {
        target: { value: 'The graph shows energy trends.' },
      });

      await act(async () => {
        vi.advanceTimersByTime(20 * 60 * 1000);
      });
      expect(screen.getByTestId('timer-readout')).toHaveTextContent('20:00');
      expect(screen.getByTestId('practice-time-milestone')).toBeInTheDocument();

      // Timer keeps counting up past 20:00
      await act(async () => {
        vi.advanceTimersByTime(5000);
      });
      expect(screen.getByTestId('timer-readout')).toHaveTextContent('20:05');
      expect(fetchMock).not.toHaveBeenCalled();

      unmount();

      // Switch to Actual Test mode on Task 1 (25:00 countdown + split layout + no translate button + auto-submit)
      useStudioStore.getState().setWritingMode('actual_test');
      render(
        <WritingWorkspace
          task="task1"
          promptId={sampleTask1.id}
          subtype={sampleTask1.type}
          topicOrTypeLabel="Line graph"
          promptTitle={sampleTask1.title}
          promptText={sampleTask1.prompt}
          officialInstruction="Summarise the information."
          minWords={150}
          defaultTimerMinutes={20}
        />,
      );

      expect(screen.getByTestId('actual-test-split-layout')).toBeInTheDocument();
      expect(screen.queryByTestId('workspace-translate-prompt-btn')).not.toBeInTheDocument();
      expect(screen.getByTestId('timer-readout')).toHaveTextContent('25:00');

      fireEvent.change(screen.getByTestId('essay-textarea'), {
        target: { value: 'Actual test Task 1 essay response.' },
      });

      await act(async () => {
        vi.advanceTimersByTime(25 * 60 * 1000);
      });

      expect(screen.getByTestId('timer-readout')).toHaveTextContent('00:00');
      expect(screen.getByTestId('actual-test-timeup-notice')).toBeInTheDocument();
      expect(fetchMock).toHaveBeenCalledTimes(1);
    } finally {
      useStudioStore.getState().setWritingMode('practice');
      vi.useRealTimers();
    }
  });

  it('displays an accessible error banner when POST /api/grade returns an error', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 503,
        json: async () => ({ error: 'GEMINI_API_KEY is not configured.' }),
      }),
    );

    render(
      <WritingWorkspace
        task="task2"
        promptId="t2-edu-01"
        subtype="opinion"
        topicOrTypeLabel="Education"
        promptText="Sample original Task 2 prompt wording for testing API error state."
        officialInstruction="Give reasons for your answer."
        minWords={250}
        defaultTimerMinutes={40}
      />,
    );

    fireEvent.change(screen.getByTestId('essay-textarea'), {
      target: { value: 'A concise draft paragraph to trigger API evaluation.' },
    });
    fireEvent.click(screen.getByTestId('grade-button'));

    await waitFor(() => {
      expect(screen.getByTestId('grade-error')).toHaveTextContent(
        'GEMINI_API_KEY is not configured.',
      );
    });
  });
});

describe('5. Prompt Importer CLI (JSON & RFC-4180 CSV)', () => {
  it('parses RFC-4180 CSV rows with quoted commas/newlines, validates schemas, and merges by ID', () => {
    const csv = [
      'id,topic,questionType,prompt,sourceNote',
      '"t2-custom-01","Education","opinion","In many universities, ""hybrid"" lecture halls, digital seminars,\nand open textbooks are now standard. To what extent do you agree or disagree?",""',
    ].join('\r\n');

    const rawRows = parseRfc4180Csv(csv);
    expect(rawRows).toHaveLength(1);
    expect(rawRows[0]!.prompt).toContain('"hybrid"');

    const validated = parseTask2ImportContent(csv, 'csv');
    expect(validated).toHaveLength(1);
    expect(validated[0]!.sourceNote).toBe(SOURCE_NOTE_LITERAL);

    // Rejects non-original sourceNote
    expect(() =>
      parseTask2ImportContent(
        JSON.stringify([
          {
            id: 'bad-source',
            topic: 'Education',
            questionType: 'opinion',
            prompt: 'A sufficiently long academic prompt string that has an invalid source note.',
            sourceNote: 'Copied from textbook',
          },
        ]),
        'json',
      ),
    ).toThrow(/Invalid sourceNote/);

    // Task 1 JSON parsing + mergePromptsById + CLI dry-run in temp dir
    const sampleT1 = TASK1_PROMPTS[0]!;
    const parsedT1 = parseTask1ImportContent(JSON.stringify([sampleT1]), 'json');
    expect(parsedT1[0]!.id).toBe(sampleT1.id);

    const mergedResult = mergePromptsById(
      [
        { id: '1', v: 'old' },
        { id: '2', v: 'keep' },
      ],
      [
        { id: '1', v: 'updated' },
        { id: '3', v: 'added' },
      ],
    );
    expect(mergedResult.updated).toBe(1);
    expect(mergedResult.added).toBe(1);
    expect(mergedResult.merged).toEqual([
      { id: '1', v: 'updated' },
      { id: '2', v: 'keep' },
      { id: '3', v: 'added' },
    ]);

    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nxh-import-test-'));
    const inputPath = path.join(tmpDir, 'incoming.csv');
    const outPath = path.join(tmpDir, 'out-task2.json');
    fs.writeFileSync(inputPath, csv, 'utf8');
    fs.writeFileSync(outPath, '[]', 'utf8');

    const drySummary = runImportCli([
      '--task',
      'task2',
      '--file',
      inputPath,
      '--out',
      outPath,
      '--dry-run',
    ]);
    expect(drySummary.dryRun).toBe(true);
    expect(drySummary.added).toBe(1);
    expect(JSON.parse(fs.readFileSync(outPath, 'utf8'))).toEqual([]);

    const writeSummary = runImportCli(['--task', 'task2', '--file', inputPath, '--out', outPath]);
    expect(writeSummary.dryRun).toBe(false);
    expect(JSON.parse(fs.readFileSync(outPath, 'utf8'))).toHaveLength(1);

    fs.rmSync(tmpDir, { recursive: true, force: true });
  });
});
