import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { verifyProcessDataset } from '../../scripts/verify-process-diagrams';
import { LANGUAGE_BANK, LANGUAGE_BANK_LIST } from '@/data/lab';
import { FeedbackPanel } from '@/features/feedback/FeedbackPanel';
import { IdeaLabSection } from '@/features/lab/IdeaLabSection';
import { Task1Module } from '@/features/task1/Task1Module';
import {
  GENERATOR_SUBJECTS,
  computeVisualFacts,
  generateTask1Variation,
  type GeneratableTask1Type,
} from '@/features/task1/generator/chartGenerator';
import { ProcessDiagram } from '@/features/task1/process/ProcessDiagram';
import { PROCESS_ICON_NAMES, TASK2_TOPICS, type GradeResult } from '@/types/contracts';
import { TASK1_PROMPTS, getTask1PromptsByType } from '@/lib/prompts/catalog';
import { useStudioStore } from '@/store/studioStore';

describe('Change Request 001 — Idea Lab, Chart Generator, ProcessSpec QA & Revision Studio', () => {
  beforeEach(() => {
    window.localStorage.clear();
    useStudioStore.getState().resetStudioStore();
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

  it('validates 10 Idea Lab topics with >=30 collocations (>=4 sub-themes) and >=12 statistic-free ideas each', () => {
    expect(LANGUAGE_BANK_LIST).toHaveLength(10);
    for (const topic of TASK2_TOPICS) {
      const bank = LANGUAGE_BANK[topic];
      expect(bank.subThemes.length).toBeGreaterThanOrEqual(4);
      expect(bank.collocations.length).toBeGreaterThanOrEqual(30);
      expect(bank.ideas.length).toBeGreaterThanOrEqual(12);

      // Ensure both reviewed seed items and unreviewed AI draft items exist
      expect(bank.collocations.some((c) => c.reviewed)).toBe(true);
      expect(bank.collocations.some((c) => !c.reviewed)).toBe(true);

      // Ideas must be general & defensible without invented percentages
      for (const idea of bank.ideas) {
        expect(idea.headline).not.toMatch(/\b\d+(\.\d+)?%/);
        expect(idea.exampleAngle).not.toMatch(/\b\d+(\.\d+)?%/);
      }
    }
  });

  it('supports Idea Lab filters, Vietnamese gloss, Report unnatural, Paragraph Builder & "Write my own version" cross-link', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          paragraphs: [
            {
              role: 'body_1',
              text: 'Equitable funding enables rural schools to retain experienced teachers. Consequently, regional attainment gaps narrow steadily over time. For instance, municipally funded mentorship schemes help novices master classroom management. Ultimately, targeted public investment strengthens social mobility.',
              parts: [
                {
                  label: 'Topic sentence',
                  quote: 'Equitable funding enables rural schools to retain experienced teachers.',
                },
                {
                  label: 'Explanation',
                  quote: 'Consequently, regional attainment gaps narrow steadily over time.',
                },
                {
                  label: 'Example',
                  quote:
                    'For instance, municipally funded mentorship schemes help novices master classroom management.',
                },
                {
                  label: 'Link',
                  quote: 'Ultimately, targeted public investment strengthens social mobility.',
                },
              ],
            },
          ],
          collocationsUsed: ['social mobility'],
          whyThisWorks: [
            'Clear four-part body paragraph progression.',
            'Concrete mechanism without invented statistics.',
          ],
          makeItYourOwn: ['Rewrite the mentorship example using your local schooling context.'],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    render(<IdeaLabSection />);

    // Open-book spread shows at most 8 cards per spread and removes "My list"
    expect(screen.getByTestId('collocation-book-spread')).toBeInTheDocument();
    expect(screen.queryByTestId('lab-saved-filter')).not.toBeInTheDocument();
    expect(screen.getAllByTestId('collocation-card')).toHaveLength(8);
    expect(screen.getByTestId('book-page-indicator')).toHaveTextContent(/1 \//);

    // Flip to next book page and back
    fireEvent.click(screen.getByTestId('book-page-next'));
    expect(screen.getByTestId('book-page-indicator')).toHaveTextContent(/2 \//);
    fireEvent.click(screen.getByTestId('book-page-prev'));
    expect(screen.getByTestId('book-page-indicator')).toHaveTextContent(/1 \//);

    // Toggle Vietnamese gloss flips cards to show Vietnamese meaning + example
    expect(screen.queryAllByTestId('collocation-vi-gloss')).toHaveLength(0);
    fireEvent.click(screen.getByTestId('lab-vi-toggle'));
    expect(screen.getAllByTestId('collocation-vi-gloss').length).toBeGreaterThan(0);

    // Report unnatural hides an unreviewed AI draft card (navigate to last page where AI drafts live if needed)
    let reportBtns = screen.queryAllByTestId('report-unnatural-btn');
    while (
      reportBtns.length === 0 &&
      !screen.getByTestId('book-page-next').hasAttribute('disabled')
    ) {
      fireEvent.click(screen.getByTestId('book-page-next'));
      reportBtns = screen.queryAllByTestId('report-unnatural-btn');
    }
    expect(reportBtns.length).toBeGreaterThan(0);
    const totalBeforeText = screen.getByTestId('collocation-deck').textContent ?? '';
    const countBeforeMatch = totalBeforeText.match(/Collocation Deck \((\d+)\)/);
    const countBefore = Number(countBeforeMatch?.[1] ?? 0);
    fireEvent.click(reportBtns[0]!);
    expect(screen.getByTestId('collocation-deck')).toHaveTextContent(
      `Collocation Deck (${countBefore - 1})`,
    );

    // Open and close 3D Flashcard review modal
    fireEvent.click(screen.getByTestId('lab-flashcard-toggle'));
    expect(screen.getByTestId('lab-flashcard-modal')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('flashcard-flip-btn'));
    fireEvent.click(screen.getByTestId('close-flashcards-btn'));
    expect(screen.queryByTestId('lab-flashcard-modal')).not.toBeInTheDocument();

    // Paragraph Builder is rendered as a full-width section below Idea Cards
    expect(screen.getByTestId('paragraph-builder-section')).toBeInTheDocument();

    // Select an idea card & create a reference paragraph
    const firstIdea = LANGUAGE_BANK.Education.ideas[0]!;
    const showAllBtn = screen.getByTestId('lab-ideas-show-all');
    fireEvent.click(showAllBtn);
    fireEvent.click(screen.getByTestId(`select-idea-${firstIdea.id}`));

    const createBtns = screen.getAllByTestId('create-paragraph-btn');
    fireEvent.click(createBtns[0]!);

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(screen.getAllByTestId('paragraph-output-card').length).toBeGreaterThan(0);
    });

    expect(screen.getAllByTestId('labelled-structure-part').length).toBeGreaterThanOrEqual(4);
    expect(screen.getAllByTestId('lab-honest-disclaimer')[0]).toHaveTextContent(
      /Reference only\. Examiners penalise memorised answers/i,
    );

    // Cross-link "Write my own version" sets pinnedLabBrief and #task2
    const writeOwnBtns = screen.getAllByTestId('write-own-version-btn');
    fireEvent.click(writeOwnBtns[0]!);
    expect(useStudioStore.getState().activeModule).toBe('task2');
    expect(useStudioStore.getState().pinnedLabBrief?.topic).toBe('Education');
    expect(useStudioStore.getState().pinnedLabBrief?.ideas).toHaveLength(1);
    expect(window.location.hash).toBe('#task2');
  });

  it('meets expanded Task 1 bank targets (45 tasks) and passes Process QA gate across all 14 process diagrams', () => {
    expect(TASK1_PROMPTS.length).toBeGreaterThanOrEqual(45);
    expect(getTask1PromptsByType('line_graph').length).toBeGreaterThanOrEqual(6);
    expect(getTask1PromptsByType('bar_chart').length).toBeGreaterThanOrEqual(6);
    expect(getTask1PromptsByType('pie_chart').length).toBeGreaterThanOrEqual(4);
    expect(getTask1PromptsByType('table').length).toBeGreaterThanOrEqual(5);
    expect(getTask1PromptsByType('mixed_charts').length).toBeGreaterThanOrEqual(4);
    expect(getTask1PromptsByType('map').length).toBeGreaterThanOrEqual(6);
    expect(getTask1PromptsByType('process').length).toBeGreaterThanOrEqual(12);
    expect(PROCESS_ICON_NAMES.length).toBeGreaterThanOrEqual(40);

    const report = verifyProcessDataset(getTask1PromptsByType('process'));
    expect(report.totalTasks).toBeGreaterThanOrEqual(12);
    expect(report.valid).toBe(true);
    expect(report.datasetIssues).toHaveLength(0);

    // Render ProcessDiagram and test neutral aria-label + mobile lightbox
    const firstProcess = getTask1PromptsByType('process')[0]!;
    if (firstProcess.visual.kind === 'process' && firstProcess.visual.spec) {
      render(<ProcessDiagram spec={firstProcess.visual.spec} title={firstProcess.title} />);
      const img = screen.getByRole('img');
      const aria = img.getAttribute('aria-label') ?? '';
      expect(aria.length).toBeGreaterThan(5);
      // Neutral aria-label must NOT list stage labels
      expect(aria).not.toContain(firstProcess.visual.spec.stages[2]!.label);

      // Tap to open pan & zoom lightbox
      const zoomTrigger = screen.getByTestId('process-zoom-trigger');
      fireEvent.click(zoomTrigger);
      expect(screen.getByTestId('process-lightbox')).toBeInTheDocument();
    }
  });

  it('generates valid seeded variations across >=25 subjects with computed ground-truth facts', () => {
    expect(GENERATOR_SUBJECTS.length).toBeGreaterThanOrEqual(25);
    const types: GeneratableTask1Type[] = [
      'line_graph',
      'bar_chart',
      'pie_chart',
      'table',
      'mixed_charts',
    ];

    for (const type of types) {
      for (let seed = 1; seed <= 6; seed += 1) {
        const item = generateTask1Variation(type, `seed-${seed}`);
        expect(item.type).toBe(type);
        expect(item.hiddenExaminerNotes.length).toBeGreaterThanOrEqual(1);

        if (item.visual.kind === 'pie') {
          for (const s of item.visual.series) {
            const sum = s.data.reduce((a, b) => a + b, 0);
            expect(sum).toBe(100);
            expect(s.data.every((v) => v > 0)).toBe(true);
          }
        } else if (
          item.visual.kind === 'line' ||
          item.visual.kind === 'bar' ||
          item.visual.kind === 'mixed'
        ) {
          for (const s of item.visual.series) {
            expect(s.data.every((v) => v >= 0)).toBe(true);
          }
          const recomputed = computeVisualFacts(item.visual);
          expect(item.hiddenExaminerNotes).toEqual(recomputed);
        }
      }
    }
  });

  it('preserves drafts across TaskNavigator switches and supports "New variation" + RevisionStudio band-raising workflow', () => {
    render(<Task1Module />);

    const textarea = screen.getByTestId('essay-textarea') as HTMLTextAreaElement;
    fireEvent.change(textarea, { target: { value: 'My saved draft for task one.' } });
    expect(textarea.value).toBe('My saved draft for task one.');

    // Switch to Next task -> editor starts empty for task 2
    fireEvent.click(screen.getByTestId('task-nav-next'));
    expect((screen.getByTestId('essay-textarea') as HTMLTextAreaElement).value).toBe('');

    // Switch Previous -> original draft is intact!
    fireEvent.click(screen.getByTestId('task-nav-prev'));
    expect((screen.getByTestId('essay-textarea') as HTMLTextAreaElement).value).toBe(
      'My saved draft for task one.',
    );

    // Generate a new chart variation
    fireEvent.click(screen.getByTestId('task1-new-variation'));
    expect((screen.getByTestId('essay-textarea') as HTMLTextAreaElement).value).toBe('');

    // Open task directory drawer and verify Draft badge appears on first task
    fireEvent.click(screen.getByTestId('task-navigator-drawer-toggle'));
    expect(screen.getByTestId('task-navigator-drawer')).toHaveTextContent('Draft');
  });

  it('allows applying examiner fixes in RevisionStudio ("Sửa để nâng band") and re-grading', () => {
    const onRegrade = vi.fn();
    const essay = 'The chart show a very big increase in solar output.\n\nOverall, solar grew.';
    const sampleResult: GradeResult = {
      overallBand: 6.0,
      criteria: [
        {
          key: 'TA',
          band: 6.0,
          strengths: ['On topic'],
          weaknesses: ['Short'],
          toReachTarget: ['Expand comparisons'],
        },
        {
          key: 'CC',
          band: 6.0,
          strengths: ['Clear'],
          weaknesses: [],
          toReachTarget: ['Tighter linking'],
        },
        {
          key: 'LR',
          band: 6.0,
          strengths: ['Adequate'],
          weaknesses: ['Informal'],
          toReachTarget: ['Use academic collocations'],
        },
        {
          key: 'GRA',
          band: 6.0,
          strengths: ['Simple clauses'],
          weaknesses: ['Agreement'],
          toReachTarget: ['Fix subject-verb agreement'],
        },
      ],
      wordCount: 13,
      issues: [
        {
          quote: 'The chart show a very big increase',
          suggestion: 'The chart illustrates a pronounced expansion',
          category: 'grammar',
          explanation: 'Fixes singular verb agreement and upgrades informal intensifier.',
        },
      ],
      vocabularyUpgrades: [],
      paragraphFeedback: [
        {
          paragraph: 2,
          comment: 'Expand overview.',
          rewrite:
            'Overall, utility-scale solar generation experienced a substantial upward trajectory.',
        },
      ],
      topPriorities: ['Expand length', 'Check agreement', 'Upgrade lexis'],
      bandUpSample: 'Overall, solar generation rose markedly across the period.',
    };

    render(
      <FeedbackPanel
        task="task1"
        essay={essay}
        targetBand={7.5}
        result={sampleResult}
        onRegrade={onRegrade}
        previousBand={5.5}
      />,
    );

    expect(screen.getByTestId('band-delta')).toHaveTextContent('Band 5.5 → 6.0 (+0.5)');
    expect(screen.getByTestId('revision-studio')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('apply-fix'));
    const revBox = screen.getByTestId('revision-textarea') as HTMLTextAreaElement;
    expect(revBox.value).toContain('The chart illustrates a pronounced expansion');

    fireEvent.click(screen.getByTestId('regrade-button'));
    expect(onRegrade).toHaveBeenCalledWith(expect.stringContaining('pronounced expansion'), 7.5);
  });
});
