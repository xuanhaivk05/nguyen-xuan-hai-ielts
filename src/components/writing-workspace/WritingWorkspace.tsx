'use client';

import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type ReactNode,
} from 'react';
import { DRAFT_STORAGE_PREFIX, markPromptCompleted } from '@/lib/prompts/catalog';
import { UI_COPY } from '@/lib/i18n/uiCopy';
import { useStudioStore } from '@/store/studioStore';
import {
  countParagraphs,
  countWords,
  GradeResultSchema,
  SOURCE_NOTE_LITERAL,
  TARGET_BANDS,
  type ActiveModuleId,
  type CustomPromptImage,
  type DraftRecord,
  type FeedbackPanelProps,
  type GradeRequest,
  type GradeResult,
  type SavedAttempt,
  type TargetBand,
  type Task1VisualData,
} from '@/types/contracts';

const DEFAULT_TARGET_BAND: TargetBand = 7.5;

export interface WritingWorkspaceProps {
  task: ActiveModuleId;
  promptId: string;
  subtype: string;
  topicOrTypeLabel: string;
  promptTitle?: string;
  promptText: string;
  officialInstruction: string;
  sourceNote?: typeof SOURCE_NOTE_LITERAL;
  minWords: 150 | 250;
  defaultTimerMinutes: 20 | 40;
  visualSlot?: ReactNode;
  visualData?: Task1VisualData;
  promptImage?: CustomPromptImage;
  hiddenExaminerNotes?: string[];
  presetTargetBand?: TargetBand;
  navigatorSlot?: ReactNode;
  pinnedContextSlot?: ReactNode;
  postGradingSlot?: ReactNode;
  onDraftChanged?: (promptId: string, hasDraft: boolean) => void;
  onAttemptCompleted?: (attempt: SavedAttempt) => void;
  renderFeedback?: (props: FeedbackPanelProps) => ReactNode;
}

function getDraftStorageKey(promptId: string): string {
  return `${DRAFT_STORAGE_PREFIX}${promptId}`;
}

function isTargetBand(val: unknown): val is TargetBand {
  return typeof val === 'number' && (TARGET_BANDS as readonly number[]).includes(val);
}

export function readDraftForPrompt(promptId: string): DraftRecord | null {
  if (typeof window === 'undefined' || !promptId) return null;
  try {
    const raw = window.localStorage.getItem(getDraftStorageKey(promptId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<DraftRecord>;
    if (typeof parsed.essay !== 'string') return null;
    return {
      promptId,
      task: parsed.task === 'task2' ? 'task2' : 'task1',
      essay: parsed.essay,
      targetBand: isTargetBand(parsed.targetBand) ? parsed.targetBand : DEFAULT_TARGET_BAND,
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

function writeDraftForPrompt(record: DraftRecord): boolean {
  if (typeof window === 'undefined') return false;
  try {
    if (!record.essay.trim()) {
      window.localStorage.removeItem(getDraftStorageKey(record.promptId));
      return false;
    }
    window.localStorage.setItem(getDraftStorageKey(record.promptId), JSON.stringify(record));
    return true;
  } catch {
    return false;
  }
}

function removeDraftForPrompt(promptId: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(getDraftStorageKey(promptId));
  } catch {
    // Ignore storage errors
  }
}

function formatSeconds(totalSeconds: number): string {
  const safe = Math.max(0, totalSeconds);
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function makeAttemptId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `attempt-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

interface GradedSnapshot {
  promptId: string;
  essay: string;
  targetBand: TargetBand;
  durationSeconds: number;
  result: GradeResult;
  previousBand: number | null;
}

export function WritingWorkspace({
  task,
  promptId,
  subtype,
  topicOrTypeLabel,
  promptTitle,
  promptText,
  officialInstruction,
  sourceNote = SOURCE_NOTE_LITERAL,
  minWords,
  defaultTimerMinutes,
  visualSlot,
  visualData,
  promptImage,
  hiddenExaminerNotes,
  presetTargetBand,
  navigatorSlot,
  pinnedContextSlot,
  postGradingSlot,
  onDraftChanged,
  onAttemptCompleted,
  renderFeedback,
}: WritingWorkspaceProps) {
  const selectId = useId();
  const textareaId = useId();
  const uiLocale = useStudioStore((s) => s.uiLocale);
  const writingMode = useStudioStore((s) => s.writingMode);
  const currentUser = useStudioStore((s) => s.currentUser);
  const openAuthModal = useStudioStore((s) => s.openAuthModal);
  const bookCopy = UI_COPY[uiLocale].book;
  const setActivePromptText = useStudioStore((s) => s.setActivePromptText);
  const requestPromptTranslation = useStudioStore((s) => s.requestPromptTranslation);

  const isActualTest = writingMode === 'actual_test';
  const actualTestSeconds = task === 'task1' ? 25 * 60 : 45 * 60;
  const practiceMilestoneSeconds = defaultTimerMinutes * 60;

  useEffect(() => {
    setActivePromptText(promptText);
  }, [promptText, setActivePromptText]);

  const [activePromptId, setActivePromptId] = useState<string>(promptId);
  const [essay, setEssay] = useState<string>(() => readDraftForPrompt(promptId)?.essay ?? '');
  const [targetBand, setTargetBand] = useState<TargetBand>(
    () => readDraftForPrompt(promptId)?.targetBand ?? presetTargetBand ?? DEFAULT_TARGET_BAND,
  );
  const [draftSavedAt, setDraftSavedAt] = useState<string | null>(
    () => readDraftForPrompt(promptId)?.updatedAt ?? null,
  );

  // Timer state: auto-starts when user starts typing; counts up in Practice, counts down in Actual Test
  const [timerRunning, setTimerRunning] = useState<boolean>(false);
  const [practiceElapsedSeconds, setPracticeElapsedSeconds] = useState<number>(0);
  const [actualSecondsLeft, setActualSecondsLeft] = useState<number>(actualTestSeconds);
  const [milestoneDismissed, setMilestoneDismissed] = useState<boolean>(false);
  const [autoSubmitNotice, setAutoSubmitNotice] = useState<string | null>(null);
  const autoSubmittedForPromptRef = useRef<boolean>(false);

  // Grading state
  const [isGrading, setIsGrading] = useState<boolean>(false);
  const [gradeError, setGradeError] = useState<string | null>(null);
  const [gradedSnapshot, setGradedSnapshot] = useState<GradedSnapshot | null>(null);

  // Sync cleanly if promptId changes on an existing mounted instance
  if (activePromptId !== promptId) {
    const saved = readDraftForPrompt(promptId);
    setActivePromptId(promptId);
    setEssay(saved?.essay ?? '');
    setTargetBand(saved?.targetBand ?? presetTargetBand ?? DEFAULT_TARGET_BAND);
    setDraftSavedAt(saved?.updatedAt ?? null);
    setTimerRunning(false);
    setPracticeElapsedSeconds(0);
    setActualSecondsLeft(actualTestSeconds);
    setMilestoneDismissed(false);
    setAutoSubmitNotice(null);
    autoSubmittedForPromptRef.current = false;
    setGradeError(null);
    setGradedSnapshot(null);
  }

  // Reset timers cleanly when switching between Practice and Actual Test modes
  useEffect(() => {
    setTimerRunning(false);
    setPracticeElapsedSeconds(0);
    setActualSecondsLeft(actualTestSeconds);
    setMilestoneDismissed(false);
    setAutoSubmitNotice(null);
    autoSubmittedForPromptRef.current = false;
  }, [writingMode, actualTestSeconds]);

  // Timer tick effect (counts UP in Practice, counts DOWN in Actual Test)
  useEffect(() => {
    if (!timerRunning) return;
    const id = window.setInterval(() => {
      if (isActualTest) {
        setActualSecondsLeft((prev) => {
          if (prev <= 1) {
            setTimerRunning(false);
            return 0;
          }
          return prev - 1;
        });
      } else {
        setPracticeElapsedSeconds((prev) => prev + 1);
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerRunning, isActualTest]);

  const persistDraft = useCallback(
    (nextEssay: string, nextBand: TargetBand) => {
      const updatedAt = new Date().toISOString();
      const saved = writeDraftForPrompt({
        promptId,
        task,
        essay: nextEssay,
        targetBand: nextBand,
        updatedAt,
      });
      setDraftSavedAt(saved ? updatedAt : null);
      onDraftChanged?.(promptId, saved);
    },
    [onDraftChanged, promptId, task],
  );

  const handleEssayChange = (event: ChangeEvent<HTMLTextAreaElement>) => {
    const nextEssay = event.target.value;
    setEssay(nextEssay);
    if (gradeError) setGradeError(null);
    // Auto-start timer on first typing without requiring a Start button
    if (
      !timerRunning &&
      nextEssay.trim().length > 0 &&
      !(isActualTest && actualSecondsLeft === 0)
    ) {
      setTimerRunning(true);
    }
    persistDraft(nextEssay, targetBand);
  };

  const handleTargetBandChange = (event: ChangeEvent<HTMLSelectElement>) => {
    const parsed = Number(event.target.value);
    if (isTargetBand(parsed)) {
      setTargetBand(parsed);
      if (essay.trim()) {
        persistDraft(essay, parsed);
      }
    }
  };

  const handleClearDraft = () => {
    removeDraftForPrompt(promptId);
    setEssay('');
    setDraftSavedAt(null);
    setGradeError(null);
    setTimerRunning(false);
    setPracticeElapsedSeconds(0);
    setActualSecondsLeft(actualTestSeconds);
    setMilestoneDismissed(false);
    setAutoSubmitNotice(null);
    autoSubmittedForPromptRef.current = false;
    onDraftChanged?.(promptId, false);
  };

  const handleResetTimer = () => {
    setTimerRunning(false);
    setPracticeElapsedSeconds(0);
    setActualSecondsLeft(actualTestSeconds);
    setMilestoneDismissed(false);
    setAutoSubmitNotice(null);
    autoSubmittedForPromptRef.current = false;
  };

  const wordCount = useMemo(() => countWords(essay), [essay]);
  const paragraphCount = useMemo(() => countParagraphs(essay), [essay]);
  const progressPct = Math.min(100, Math.round((wordCount / minWords) * 100));
  const meetsMinimum = wordCount >= minWords;

  const handleGradeSubmit = () => {
    if (!currentUser) {
      openAuthModal();
      return;
    }
    void runGrade(essay, targetBand, null);
  };

  const handleRegradeRevision = (revisedEssay: string, nextBand: number) => {
    const band = isTargetBand(nextBand) ? nextBand : targetBand;
    const previous = gradedSnapshot?.result.overallBand ?? null;
    setEssay(revisedEssay);
    setTargetBand(band);
    persistDraft(revisedEssay, band);
    void runGrade(revisedEssay, band, previous);
  };

  const runGrade = async (
    essayText: string,
    band: TargetBand,
    previousBand: number | null,
  ): Promise<void> => {
    const trimmedEssay = essayText.trim();
    if (!trimmedEssay || isGrading) {
      if (!trimmedEssay) {
        setGradeError('Please write your response before requesting an evaluation.');
      }
      return;
    }

    setIsGrading(true);
    setGradeError(null);

    const payload: GradeRequest = {
      task,
      promptId,
      subtype,
      prompt: promptText,
      ...(visualData ? { visualData } : {}),
      ...(promptImage ? { promptImage } : {}),
      ...(hiddenExaminerNotes && hiddenExaminerNotes.length > 0 ? { hiddenExaminerNotes } : {}),
      essay: trimmedEssay,
      targetBand: band,
    };

    try {
      const response = await fetch('/api/grade', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const body: unknown = await response.json().catch(() => null);

      if (!response.ok) {
        const message =
          body &&
          typeof body === 'object' &&
          'error' in body &&
          typeof (body as { error?: unknown }).error === 'string'
            ? (body as { error: string }).error
            : body &&
                typeof body === 'object' &&
                'message' in body &&
                typeof (body as { message?: unknown }).message === 'string'
              ? (body as { message: string }).message
              : `Grading failed with status ${response.status}. Please verify your Gemini API configuration.`;
        setGradeError(message);
        return;
      }

      const candidate =
        body &&
        typeof body === 'object' &&
        'result' in body &&
        (body as { result?: unknown }).result
          ? (body as { result: unknown }).result
          : body;

      const parsedResult = GradeResultSchema.safeParse(candidate);
      if (!parsedResult.success) {
        setGradeError(
          'Received an unexpected evaluation schema from the grading service. Please try again.',
        );
        return;
      }

      const validatedResult: GradeResult = parsedResult.data;
      const elapsedSeconds = isActualTest
        ? Math.max(0, actualTestSeconds - actualSecondsLeft)
        : practiceElapsedSeconds;
      const attempt: SavedAttempt = {
        id: makeAttemptId(),
        createdAt: new Date().toISOString(),
        task,
        promptId,
        subtype,
        topicOrTypeLabel,
        prompt: promptText,
        essay: trimmedEssay,
        targetBand: band,
        durationSeconds: elapsedSeconds,
        result: validatedResult,
      };

      markPromptCompleted(promptId);
      setTimerRunning(false);
      setGradedSnapshot({
        promptId,
        essay: trimmedEssay,
        targetBand: band,
        durationSeconds: elapsedSeconds,
        result: validatedResult,
        previousBand,
      });
      onAttemptCompleted?.(attempt);
    } catch (error) {
      setGradeError(
        error instanceof Error
          ? error.message
          : 'Network error while contacting the grading service.',
      );
    } finally {
      setIsGrading(false);
    }
  };

  const activeFeedback =
    gradedSnapshot && gradedSnapshot.promptId === promptId ? gradedSnapshot : null;

  // Auto-submit in Actual Test mode when countdown reaches 00:00
  useEffect(() => {
    if (!isActualTest || actualSecondsLeft !== 0 || autoSubmittedForPromptRef.current) return;
    autoSubmittedForPromptRef.current = true;
    setAutoSubmitNotice(bookCopy.actualTestTimeUpNotice);
    if (essay.trim().length > 0 && !isGrading) {
      void runGrade(essay, targetBand, null);
    }
  }, [isActualTest, actualSecondsLeft]);

  const practiceMilestoneReached =
    !isActualTest && practiceElapsedSeconds >= practiceMilestoneSeconds;
  const displayedSeconds = isActualTest ? actualSecondsLeft : practiceElapsedSeconds;

  const promptAndVisualBlock = (
    <div className="space-y-4">
      <div className="rounded-[24px] border border-[#EDEDED] bg-[#F6F6F6]/75 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center rounded-full bg-[#0A0A0A] px-3 py-1 text-[11px] font-semibold tracking-tight text-white">
            {topicOrTypeLabel}
          </span>
          <div className="flex flex-wrap items-center gap-2">
            {!isActualTest && (
              <button
                type="button"
                data-testid="workspace-translate-prompt-btn"
                onClick={() => requestPromptTranslation(promptText)}
                className="inline-flex items-center gap-1 rounded-full border border-[#E2E2E2] bg-white px-3 py-1 text-[11px] font-semibold text-[#0A0A0A] transition-colors hover:border-[#0A0A0A]"
              >
                <span aria-hidden="true">⇅</span>
                <span>{bookCopy.translatePromptBtn}</span>
              </button>
            )}
            <span
              data-testid="prompt-source-note"
              className="inline-flex items-center rounded-full border border-[#EDEDED] bg-white px-3 py-1 text-[11px] font-medium text-[#6B6B6B]"
            >
              {sourceNote}
            </span>
          </div>
        </div>

        {promptTitle && (
          <h3 className="mt-3 text-lg font-bold tracking-tight text-[#0A0A0A]">{promptTitle}</h3>
        )}

        <p
          data-testid="active-prompt-text"
          className="mt-2.5 text-[15px] leading-relaxed text-[#0A0A0A]"
        >
          {promptText}
        </p>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#E6E6E6] pt-3 text-xs leading-relaxed text-[#6B6B6B]">
          <p className="font-semibold text-[#0A0A0A]">{officialInstruction}</p>
          <p className="font-medium text-[#6B6B6B]">
            {bookCopy.minimumWords} {minWords} {bookCopy.wordsUnit}
          </p>
        </div>
      </div>

      {visualSlot && <div className="w-full">{visualSlot}</div>}
      {pinnedContextSlot && <div className="w-full">{pinnedContextSlot}</div>}
    </div>
  );

  const editorBlock = (
    <div
      data-tour="workspace-editor"
      className="flex flex-col rounded-[24px] border border-[#EDEDED] bg-white p-5 sm:p-6"
    >
      {/* Top Utility Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EDEDED] pb-3.5">
        {/* Target Band Selector */}
        <div className="flex items-center gap-2.5">
          <span className="text-xs font-extrabold tracking-tight text-[#0A0A0A]">
            {bookCopy.yourResponse}
          </span>
          <span className="text-[#E0E0E0]">|</span>
          <label htmlFor={selectId} className="text-xs font-semibold tracking-tight text-[#6B6B6B]">
            {bookCopy.targetBand}
          </label>
          <select
            id={selectId}
            data-testid="target-band-select"
            value={targetBand.toFixed(1)}
            onChange={handleTargetBandChange}
            disabled={isGrading}
            className="rounded-full border border-[#EDEDED] bg-[#F6F6F6] px-3 py-1.5 text-xs font-bold tabular-nums text-[#0A0A0A] transition-colors hover:border-[#0A0A0A] focus:border-[#0A0A0A] focus:outline-none disabled:opacity-50"
          >
            {TARGET_BANDS.map((band) => (
              <option key={band} value={band.toFixed(1)}>
                Band {band.toFixed(1)}
              </option>
            ))}
          </select>
        </div>

        {/* Auto-Start Timer Display (Count-Up in Practice / Countdown in Actual Test) */}
        <div className="flex flex-wrap items-center gap-1.5">
          <div
            data-testid="timer-active-bar"
            className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs tabular-nums ${
              isActualTest
                ? actualSecondsLeft <= 120
                  ? 'border-[#7D2727] bg-[#F9ECEC] text-[#7D2727]'
                  : 'border-[#0A0A0A] bg-[#0A0A0A] text-white'
                : practiceMilestoneReached
                  ? 'border-[#E9D7B3] bg-[#F9F3E6] text-[#7A5213]'
                  : 'border-[#E2E2E2] bg-[#F6F6F6] text-[#0A0A0A]'
            }`}
          >
            <span aria-hidden="true">⏱</span>
            <span data-testid="timer-readout" className="font-bold">
              {formatSeconds(displayedSeconds)}
            </span>
            <span className="text-[10px] font-semibold opacity-75">
              {isActualTest
                ? `/ ${task === 'task1' ? '25:00' : '45:00'}`
                : `/ ${defaultTimerMinutes}:00`}
            </span>
            {!isActualTest && (
              <button
                type="button"
                onClick={handleResetTimer}
                className="rounded-full border border-current/20 px-2 py-0.5 text-[10px] font-semibold hover:opacity-80"
              >
                Reset
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Practice 20m/40m Milestone Notification (non-blocking — user can keep writing) */}
      {practiceMilestoneReached && !milestoneDismissed && (
        <div
          role="status"
          data-testid="practice-time-milestone"
          className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-[#E9D7B3] bg-[#F9F3E6] px-4 py-2.5 text-xs font-medium text-[#7A5213]"
        >
          <span>{bookCopy.practiceMilestoneNotice(defaultTimerMinutes)}</span>
          <button
            type="button"
            onClick={() => setMilestoneDismissed(true)}
            className="shrink-0 font-bold underline"
          >
            OK
          </button>
        </div>
      )}

      {/* Actual Test Time-Up Auto-Submit Notice */}
      {autoSubmitNotice && (
        <div
          role="status"
          data-testid="actual-test-timeup-notice"
          className="mt-3 rounded-xl border border-[#0A0A0A] bg-[#F6F6F6] px-4 py-2.5 text-xs font-semibold text-[#0A0A0A]"
        >
          {autoSubmitNotice}
        </div>
      )}

      {/* Full-Width Large Essay Textarea with Muted Auto-Start Timer Hint */}
      <div className="mt-4 flex-1">
        <label htmlFor={textareaId} className="sr-only">
          {task === 'task1' ? 'IELTS Writing Task 1 response' : 'IELTS Writing Task 2 essay'}
        </label>
        <div className="rounded-2xl border border-[#EDEDED] bg-[#FAFAFA] focus-within:border-[#0A0A0A] focus-within:bg-white">
          <div
            data-testid="timer-autostart-hint"
            className="flex items-center justify-between gap-2 border-b border-[#EDEDED]/80 px-4 py-2 text-[11px] font-medium text-[#6B6B6B]/85"
          >
            <span>
              ⏱ {isActualTest ? bookCopy.actualTestAutoSubmitHint : bookCopy.timerAutoStartHint}
            </span>
            {timerRunning && (
              <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-[#0A0A0A]/65">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#0A0A0A]" />
                {uiLocale === 'vi' ? 'Đang đếm' : 'Running'}
              </span>
            )}
          </div>
          <textarea
            id={textareaId}
            data-testid="essay-textarea"
            value={essay}
            onChange={handleEssayChange}
            disabled={isGrading || (isActualTest && actualSecondsLeft === 0)}
            rows={task === 'task1' ? 16 : 18}
            placeholder={
              task === 'task1'
                ? 'Begin with a concise paraphrase of the prompt and a clear overview of the main trends or stages, followed by well-grouped detail paragraphs with accurate comparisons...'
                : 'Introduce the topic and state a clear position, develop coherent body paragraphs with well-supported reasoning and relevant examples, and conclude decisively...'
            }
            className="min-h-[340px] w-full resize-y rounded-b-2xl bg-transparent p-5 text-[15px] leading-7 text-[#0A0A0A] placeholder:text-[#6B6B6B]/70 focus:outline-none disabled:opacity-60 sm:min-h-[400px]"
          />
        </div>
      </div>

      {/* Word & Paragraph Metrics + Progress Bar */}
      <div className="mt-4 space-y-2.5 border-t border-[#EDEDED] pt-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-3 tabular-nums">
            <span data-testid="word-count" className="font-bold text-[#0A0A0A]">
              {wordCount} {wordCount === 1 ? 'word' : 'words'}
            </span>
            <span className="text-[#EDEDED]">|</span>
            <span data-testid="paragraph-count" className="font-medium text-[#6B6B6B]">
              {paragraphCount} {paragraphCount === 1 ? 'paragraph' : 'paragraphs'}
            </span>
            <span
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                meetsMinimum ? 'bg-[#0A0A0A] text-white' : 'bg-[#F6F6F6] text-[#6B6B6B]'
              }`}
            >
              {meetsMinimum
                ? `Meets ${minWords}-word minimum`
                : `${minWords - wordCount} more to ${minWords} min`}
            </span>
          </div>

          <div className="flex items-center gap-2.5 text-[11px] text-[#6B6B6B]">
            {draftSavedAt && essay.trim().length > 0 && (
              <>
                <span data-testid="draft-status" className="font-medium">
                  {bookCopy.draftSaved}
                </span>
                <button
                  type="button"
                  data-testid="clear-draft-button"
                  onClick={handleClearDraft}
                  disabled={isGrading}
                  className="font-semibold text-[#0A0A0A] underline underline-offset-2 hover:opacity-75 disabled:opacity-40"
                >
                  {bookCopy.clearDraft}
                </button>
              </>
            )}
          </div>
        </div>

        {/* Monochrome Word Minimum Progress Bar */}
        <div aria-hidden="true" className="h-1.5 w-full overflow-hidden rounded-full bg-[#F6F6F6]">
          <div
            style={{ width: `${progressPct}%` }}
            className="h-full rounded-full bg-[#0A0A0A] transition-all duration-200"
          />
        </div>
      </div>

      {/* Inline Error Alert */}
      {gradeError && (
        <div
          role="alert"
          data-testid="grade-error"
          className="mt-4 rounded-xl border border-[#0A0A0A] bg-[#F6F6F6] px-4 py-3 text-xs font-medium text-[#0A0A0A]"
        >
          <span className="font-bold">Evaluation unavailable: </span>
          <span>{gradeError}</span>
        </div>
      )}

      {/* Primary Black Pill Submit CTA */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-[11px] text-[#6B6B6B]">{bookCopy.scoredNote}</p>
        <button
          type="button"
          data-testid="grade-button"
          onClick={handleGradeSubmit}
          disabled={isGrading || essay.trim().length === 0}
          className="inline-flex items-center justify-center gap-2 rounded-full bg-[#0A0A0A] px-6 py-2.5 text-xs font-bold tracking-tight text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
        >
          {isGrading ? (
            <>
              <span
                aria-hidden="true"
                className="inline-block h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/35 border-t-white"
              />
              <span>{bookCopy.evaluating}</span>
            </>
          ) : (
            <span>{bookCopy.gradeWithGemini}</span>
          )}
        </button>
      </div>
    </div>
  );

  return (
    <div data-testid={`writing-workspace-${task}`} className="space-y-5">
      {navigatorSlot && <div>{navigatorSlot}</div>}

      {isActualTest ? (
        /* ACTUAL TEST SPLIT VIEW: Prompt & Visual on Left | Editor & Auto-Timer on Right */
        <div
          data-testid="actual-test-split-layout"
          className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,0.92fr)_minmax(0,1.08fr)] lg:items-start"
        >
          <div className="lg:sticky lg:top-6">{promptAndVisualBlock}</div>
          <div>{editorBlock}</div>
        </div>
      ) : (
        /* PRACTICE STACKED VIEW: Prompt & Visual above Full-Width Editor */
        <>
          {promptAndVisualBlock}
          {editorBlock}
        </>
      )}

      {/* Examiner Feedback Panel Slot + Post-Grading Task Switcher */}
      {activeFeedback && (
        <div data-testid="workspace-feedback-slot" className="space-y-5 pt-2">
          {postGradingSlot}
          {renderFeedback?.({
            task,
            essay: activeFeedback.essay,
            targetBand: activeFeedback.targetBand,
            durationSeconds: activeFeedback.durationSeconds,
            result: activeFeedback.result,
            onClose: () => setGradedSnapshot(null),
            onRegrade: handleRegradeRevision,
            isRegrading: isGrading,
            regradeError: gradeError,
            previousBand: activeFeedback.previousBand,
          })}
        </div>
      )}
    </div>
  );
}
