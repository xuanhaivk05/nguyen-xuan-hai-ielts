'use client';

import { useEffect, useMemo, useState } from 'react';
import { PostGradingNextBar } from '@/components/writing-workspace/PostGradingNextBar';
import {
  TaskNavigator,
  type PracticeSetProgress,
} from '@/components/writing-workspace/TaskNavigator';
import { WritingWorkspace } from '@/components/writing-workspace/WritingWorkspace';
import { UI_COPY } from '@/lib/i18n/uiCopy';
import {
  GENERATED_TASK1_STORAGE_KEY,
  TASK1_PROMPTS,
  getTask1PromptsByType,
  pickUnseenPrompt,
  readCompletedPromptIds,
  readRecentShownIds,
  recordRecentShownId,
  resolveTaskStatusMap,
  shuffleTask1Prompt,
} from '@/lib/prompts/catalog';
import { useStudioStore } from '@/store/studioStore';
import {
  TASK1_OFFICIAL_INSTRUCTION,
  TASK1_TYPE_LABELS,
  TASK1_TYPES,
  Task1PromptItemSchema,
  type SavedAttempt,
  type Task1ModuleProps,
  type Task1PromptItem,
  type Task1Type,
} from '@/types/contracts';
import { generateTask1Variation, isGeneratableTask1Type } from './generator/chartGenerator';
import { Task1VisualRenderer } from './visuals/Task1VisualRenderer';

function readStoredGeneratedTask1(): Task1PromptItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(GENERATED_TASK1_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((item) => Task1PromptItemSchema.safeParse(item))
      .filter((r) => r.success)
      .map((r) => r.data);
  } catch {
    return [];
  }
}

function writeStoredGeneratedTask1(items: Task1PromptItem[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(GENERATED_TASK1_STORAGE_KEY, JSON.stringify(items.slice(-30)));
  } catch {
    // Ignore storage quota errors
  }
}

export function Task1Module({
  completedPromptIds: propCompletedIds,
  onAttemptCompleted,
  renderFeedback,
}: Task1ModuleProps) {
  const uiLocale = useStudioStore((s) => s.uiLocale);
  const bookCopy = UI_COPY[uiLocale].book;
  const defaultType: Task1Type = 'line_graph';
  const [generatedPrompts, setGeneratedPrompts] = useState<Task1PromptItem[]>(() =>
    readStoredGeneratedTask1(),
  );
  const initialPrompts = getTask1PromptsByType(defaultType, generatedPrompts);

  const [selectedType, setSelectedType] = useState<Task1Type>(defaultType);
  const [selectedPromptId, setSelectedPromptId] = useState<string>(initialPrompts[0]?.id ?? '');
  const [localCompletedIds, setLocalCompletedIds] = useState<string[]>(() =>
    readCompletedPromptIds(),
  );
  const [recentIds, setRecentIds] = useState<string[]>(() => readRecentShownIds());
  const [statusTick, setStatusTick] = useState(0);
  const [variationCounter, setVariationCounter] = useState(1);
  const [practiceSet, setPracticeSet] = useState<PracticeSetProgress | null>(null);
  const [isGeneratingGemini, setIsGeneratingGemini] = useState(false);
  const [geminiError, setGeminiError] = useState<string | null>(null);

  useEffect(() => {
    setLocalCompletedIds(readCompletedPromptIds());
    setGeneratedPrompts(readStoredGeneratedTask1());
  }, []);

  const mergedCompletedIds = useMemo(() => {
    const combined = new Set<string>([...(propCompletedIds ?? []), ...localCompletedIds]);
    return Array.from(combined);
  }, [propCompletedIds, localCompletedIds]);

  const allPrompts = useMemo(
    () => [
      ...TASK1_PROMPTS,
      ...generatedPrompts.filter((g) => !TASK1_PROMPTS.some((b) => b.id === g.id)),
    ],
    [generatedPrompts],
  );

  const promptsInType = useMemo(
    () => getTask1PromptsByType(selectedType, generatedPrompts),
    [selectedType, generatedPrompts],
  );

  const activePrompt = useMemo(
    () => promptsInType.find((p) => p.id === selectedPromptId) ?? promptsInType[0]!,
    [promptsInType, selectedPromptId],
  );

  const statusMap = useMemo(() => {
    void mergedCompletedIds;
    void statusTick;
    return resolveTaskStatusMap(allPrompts.map((p) => p.id));
  }, [allPrompts, mergedCompletedIds, statusTick]);

  const activatePrompt = (item: Task1PromptItem) => {
    if (item.type !== selectedType) {
      setSelectedType(item.type);
    }
    setSelectedPromptId(item.id);
    setRecentIds(recordRecentShownId(item.id));
  };

  const handleSelectType = (type: Task1Type) => {
    setSelectedType(type);
    const pool = getTask1PromptsByType(type, generatedPrompts);
    const first = pool[0];
    if (first) {
      setSelectedPromptId(first.id);
      setRecentIds(recordRecentShownId(first.id));
    }
  };

  const handleShuffle = () => {
    const chosen = shuffleTask1Prompt(
      selectedType,
      mergedCompletedIds,
      activePrompt.id,
      Math.random,
      recentIds,
      generatedPrompts,
    );
    activatePrompt(chosen);
  };

  const handlePrev = () => {
    const idx = promptsInType.findIndex((p) => p.id === activePrompt.id);
    const prevIdx = (idx - 1 + promptsInType.length) % promptsInType.length;
    const prev = promptsInType[prevIdx];
    if (prev) activatePrompt(prev);
  };

  const handleNext = () => {
    if (practiceSet && practiceSet.currentIndex + 1 < practiceSet.queueIds.length) {
      handleAdvancePracticeSet();
      return;
    }
    const idx = promptsInType.findIndex((p) => p.id === activePrompt.id);
    const nextIdx = (idx + 1) % promptsInType.length;
    const next = promptsInType[nextIdx];
    if (next) activatePrompt(next);
  };

  const handleDifferentType = () => {
    const otherTypes = TASK1_TYPES.filter((t) => t !== selectedType);
    const otherPool = allPrompts.filter((p) => otherTypes.includes(p.type));
    const chosen = pickUnseenPrompt(
      otherPool,
      mergedCompletedIds,
      activePrompt.id,
      Math.random,
      recentIds,
    );
    activatePrompt(chosen);
  };

  const handleNewVariation = () => {
    if (!isGeneratableTask1Type(selectedType)) return;
    const seed = `${Date.now().toString(36)}-${variationCounter}`;
    setVariationCounter((c) => c + 1);
    const generated = generateTask1Variation(selectedType, seed);
    const nextGenerated = [...generatedPrompts, generated];
    setGeneratedPrompts(nextGenerated);
    writeStoredGeneratedTask1(nextGenerated);
    activatePrompt(generated);
  };

  const handleGenerateGeminiPrompt = async (mode: 'current_type' | 'any' = 'current_type') => {
    if (isGeneratingGemini) return;
    setIsGeneratingGemini(true);
    setGeminiError(null);
    try {
      const response = await fetch('/api/prompts/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          task: 'task1',
          task1Type: mode === 'any' ? 'any' : selectedType,
          excludePrompts: allPrompts.slice(-8).map((p) => p.title),
        }),
      });
      const body: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        const msg =
          body &&
          typeof body === 'object' &&
          'error' in body &&
          typeof (body as { error?: unknown }).error === 'string'
            ? (body as { error: string }).error
            : 'Không thể tạo đề mới từ Gemini. Vui lòng thử lại.';
        setGeminiError(msg);
        return;
      }

      const rawPrompt =
        body && typeof body === 'object' && 'prompt' in body
          ? (body as { prompt: unknown }).prompt
          : null;
      const parsed = Task1PromptItemSchema.safeParse(rawPrompt);
      if (!parsed.success) {
        setGeminiError('Dữ liệu đề từ Gemini chưa hợp lệ. Vui lòng bấm thử lại.');
        return;
      }

      const created = parsed.data;
      const nextGenerated = [...generatedPrompts.filter((g) => g.id !== created.id), created];
      setGeneratedPrompts(nextGenerated);
      writeStoredGeneratedTask1(nextGenerated);
      activatePrompt(created);
    } catch {
      setGeminiError('Lỗi kết nối khi gọi Gemini tạo đề mới.');
    } finally {
      setIsGeneratingGemini(false);
    }
  };

  const handleStartPracticeSet = (size: 3 | 5) => {
    const chosen: Task1PromptItem[] = [];
    const rotatedTypes = [...TASK1_TYPES];
    for (let i = 0; i < size; i += 1) {
      const t = rotatedTypes[i % rotatedTypes.length]!;
      const pool = getTask1PromptsByType(t, generatedPrompts).filter(
        (p) => !chosen.some((c) => c.id === p.id),
      );
      if (pool.length > 0) {
        chosen.push(
          pickUnseenPrompt(pool, mergedCompletedIds, activePrompt.id, Math.random, recentIds),
        );
      }
    }
    if (chosen.length === 0) return;
    setPracticeSet({
      size,
      queueIds: chosen.map((c) => c.id),
      currentIndex: 0,
    });
    activatePrompt(chosen[0]!);
  };

  const handleAdvancePracticeSet = () => {
    if (!practiceSet) return;
    const nextIndex = practiceSet.currentIndex + 1;
    if (nextIndex >= practiceSet.queueIds.length) {
      setPracticeSet(null);
      return;
    }
    const targetId = practiceSet.queueIds[nextIndex];
    const target = allPrompts.find((p) => p.id === targetId);
    setPracticeSet({ ...practiceSet, currentIndex: nextIndex });
    if (target) activatePrompt(target);
  };

  const handleAttemptCompleted = (attempt: SavedAttempt) => {
    setLocalCompletedIds((prev) =>
      prev.includes(attempt.promptId) ? prev : [...prev, attempt.promptId],
    );
    setStatusTick((t) => t + 1);
    onAttemptCompleted?.(attempt);
  };

  const navItems = useMemo(
    () =>
      promptsInType.map((p) => ({
        id: p.id,
        label: p.title,
        sublabel: p.id.startsWith('gemini-')
          ? 'Gemini generated'
          : p.id.startsWith('gen-')
            ? 'Generated variation'
            : TASK1_TYPE_LABELS[p.type],
        isGenerated: p.id.startsWith('gen-') || p.id.startsWith('gemini-'),
      })),
    [promptsInType],
  );

  return (
    <section
      data-testid="task1-module"
      aria-label="Academic Writing Task 1 Practice"
      className="space-y-5"
    >
      {/* Module Header, Shuffle, New Variation & 7 Type Filter Chips */}
      <div className="rounded-[24px] border border-[#EDEDED] bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#6B6B6B]">
              Module 01 · Academic Report
            </p>
            <h2 className="mt-1 text-xl font-bold tracking-tight text-[#0A0A0A]">Writing Task 1</h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid="task1-gemini-random"
              onClick={() => void handleGenerateGeminiPrompt('current_type')}
              disabled={isGeneratingGemini}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#0A0A0A] px-4 py-1.5 text-xs font-bold tracking-tight text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isGeneratingGemini ? (
                <>
                  <span
                    aria-hidden="true"
                    className="inline-block h-3 w-3 animate-spin rounded-full border-2 border-white/35 border-t-white"
                  />
                  <span>{bookCopy.generatingPrompt}</span>
                </>
              ) : (
                <>
                  <span aria-hidden="true">✦</span>
                  <span>{bookCopy.geminiRandomPrompt}</span>
                </>
              )}
            </button>
            {isGeneratableTask1Type(selectedType) && (
              <button
                type="button"
                data-testid="task1-new-variation"
                onClick={handleNewVariation}
                disabled={isGeneratingGemini}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#EDEDED] bg-[#F6F6F6] px-3.5 py-1.5 text-xs font-semibold tracking-tight text-[#0A0A0A] transition-colors hover:border-[#0A0A0A] disabled:opacity-50"
              >
                <span aria-hidden="true">◈</span>
                <span>{bookCopy.newVariation}</span>
              </button>
            )}
            <button
              type="button"
              data-testid="task1-shuffle"
              onClick={handleShuffle}
              disabled={isGeneratingGemini}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#0A0A0A] bg-white px-4 py-1.5 text-xs font-bold tracking-tight text-[#0A0A0A] transition-colors hover:bg-[#0A0A0A] hover:text-white disabled:opacity-50"
            >
              <span aria-hidden="true">⇄</span>
              <span>{bookCopy.shuffle}</span>
            </button>
          </div>
        </div>

        {geminiError && (
          <div
            role="alert"
            className="mt-3 rounded-xl border border-[#0A0A0A] bg-[#F6F6F6] px-3.5 py-2 text-xs font-medium text-[#0A0A0A]"
          >
            {geminiError}
          </div>
        )}

        {/* 7 Task 1 Type Filter Pills */}
        <div
          role="tablist"
          aria-label="Task 1 visual categories"
          className="mt-4 flex flex-wrap gap-2"
        >
          {TASK1_TYPES.map((type) => {
            const isSelected = type === selectedType;
            const countInType = getTask1PromptsByType(type, generatedPrompts).length;
            return (
              <button
                key={type}
                type="button"
                role="tab"
                aria-selected={isSelected}
                data-testid={`task1-type-${type}`}
                onClick={() => handleSelectType(type)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold tracking-tight transition-colors ${
                  isSelected
                    ? 'bg-[#0A0A0A] text-white'
                    : 'bg-[#F6F6F6] text-[#0A0A0A] hover:bg-[#EDEDED]'
                }`}
              >
                <span>{TASK1_TYPE_LABELS[type]}</span>
                <span
                  className={`ml-1.5 text-[10px] tabular-nums ${
                    isSelected ? 'text-white/70' : 'text-[#6B6B6B]'
                  }`}
                >
                  {countInType}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Shared Split Writing Workspace */}
      <WritingWorkspace
        task="task1"
        promptId={activePrompt.id}
        subtype={activePrompt.type}
        topicOrTypeLabel={`Task 1 · ${TASK1_TYPE_LABELS[activePrompt.type]}`}
        promptTitle={activePrompt.title}
        promptText={activePrompt.prompt}
        officialInstruction={TASK1_OFFICIAL_INSTRUCTION}
        sourceNote={activePrompt.sourceNote}
        minWords={150}
        defaultTimerMinutes={20}
        visualData={activePrompt.visual}
        hiddenExaminerNotes={activePrompt.hiddenExaminerNotes}
        visualSlot={<Task1VisualRenderer visual={activePrompt.visual} />}
        navigatorSlot={
          <TaskNavigator
            categoryLabel={TASK1_TYPE_LABELS[selectedType]}
            items={navItems}
            activeId={activePrompt.id}
            statusMap={statusMap}
            onSelect={(id) => {
              const found = promptsInType.find((p) => p.id === id);
              if (found) activatePrompt(found);
            }}
            onPrev={handlePrev}
            onNext={handleNext}
            onRandom={handleShuffle}
            practiceSet={practiceSet}
            onStartPracticeSet={handleStartPracticeSet}
            onExitPracticeSet={() => setPracticeSet(null)}
            onAdvancePracticeSet={handleAdvancePracticeSet}
          />
        }
        postGradingSlot={
          <PostGradingNextBar
            sameCategoryLabel={`Same type (${TASK1_TYPE_LABELS[selectedType]})`}
            differentCategoryLabel="Different type"
            onNextTask={handleNext}
            onSameType={handleShuffle}
            onRandom={() => {
              const chosen = pickUnseenPrompt(
                allPrompts,
                mergedCompletedIds,
                activePrompt.id,
                Math.random,
                recentIds,
              );
              activatePrompt(chosen);
            }}
            onDifferentType={handleDifferentType}
          />
        }
        onDraftChanged={() => setStatusTick((t) => t + 1)}
        onAttemptCompleted={handleAttemptCompleted}
        renderFeedback={renderFeedback}
      />
    </section>
  );
}
