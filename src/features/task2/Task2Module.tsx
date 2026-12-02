'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { PostGradingNextBar } from '@/components/writing-workspace/PostGradingNextBar';
import {
  TaskNavigator,
  type PracticeSetProgress,
} from '@/components/writing-workspace/TaskNavigator';
import { WritingWorkspace } from '@/components/writing-workspace/WritingWorkspace';
import { UI_COPY } from '@/lib/i18n/uiCopy';
import {
  TASK2_PROMPTS,
  getTask2PromptsByTopic,
  pickRandomTask2InTopic,
  pickSurpriseTask2Prompt,
  pickUnseenPrompt,
  readCompletedPromptIds,
  readRecentShownIds,
  recordRecentShownId,
  resolveTaskStatusMap,
  slugifyTopic,
} from '@/lib/prompts/catalog';
import { useStudioStore } from '@/store/studioStore';
import {
  SOURCE_NOTE_LITERAL,
  TASK2_QUESTION_TYPE_LABELS,
  TASK2_TOPICS,
  type PinnedLabBrief,
  type SavedAttempt,
  type Task2ModuleProps,
  type Task2PromptItem,
  type Task2Topic,
} from '@/types/contracts';

const TASK2_OFFICIAL_INSTRUCTION =
  'Give reasons for your answer and include any relevant examples from your own knowledge or experience.';

function PinnedLabBriefCard({ brief, onClear }: { brief: PinnedLabBrief; onClear?: () => void }) {
  return (
    <aside
      data-testid="pinned-lab-brief"
      className="space-y-3 rounded-[22px] border border-[#0A0A0A] bg-white p-5"
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#6B6B6B]">
            Pinned from Idea Lab · {brief.topic}
          </p>
          <h4 className="mt-0.5 text-sm font-bold tracking-tight text-[#0A0A0A]">
            Selected Arguments &amp; Collocations
          </h4>
        </div>
        {onClear && (
          <button
            type="button"
            onClick={onClear}
            className="rounded-full border border-[#EDEDED] px-2.5 py-0.5 text-[11px] font-semibold text-[#6B6B6B] hover:border-[#0A0A0A] hover:text-[#0A0A0A]"
          >
            Unpin
          </button>
        )}
      </div>

      {brief.ideas.length > 0 && (
        <ul className="space-y-2">
          {brief.ideas.map((idea) => (
            <li key={idea.id} className="rounded-xl bg-[#F6F6F6] p-3 text-xs">
              <div className="flex items-center gap-2">
                <span className="rounded-full bg-[#0A0A0A] px-2 py-0.5 text-[10px] font-bold uppercase text-white">
                  {idea.side}
                </span>
                <span className="font-bold text-[#0A0A0A]">{idea.headline}</span>
              </div>
              <p className="mt-1 leading-relaxed text-[#6B6B6B]">{idea.explanation}</p>
            </li>
          ))}
        </ul>
      )}

      {brief.collocations.length > 0 && (
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#6B6B6B]">
            Target Collocations to Weave In
          </p>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {brief.collocations.map((col) => (
              <span
                key={col.id}
                title={`${col.pattern} — ${col.meaningEn}`}
                className="rounded-full border border-[#EDEDED] bg-[#F6F6F6] px-2.5 py-1 text-[11px] font-semibold text-[#0A0A0A]"
              >
                {col.phrase}
              </span>
            ))}
          </div>
        </div>
      )}
    </aside>
  );
}

export function Task2Module({
  completedPromptIds: propCompletedIds,
  pinnedLabBrief,
  onClearPinnedLabBrief,
  onAttemptCompleted,
  renderFeedback,
}: Task2ModuleProps) {
  const uiLocale = useStudioStore((s) => s.uiLocale);
  const bookCopy = UI_COPY[uiLocale].book;
  const defaultTopic: Task2Topic = TASK2_TOPICS[0];
  const initialTopicPrompts = getTask2PromptsByTopic(defaultTopic);

  const [selectedTopic, setSelectedTopic] = useState<Task2Topic>(defaultTopic);
  const [selectedPromptId, setSelectedPromptId] = useState<string>(
    initialTopicPrompts[0]?.id ?? '',
  );
  const [customLabPrompt, setCustomLabPrompt] = useState<Task2PromptItem | null>(null);
  const [localCompletedIds, setLocalCompletedIds] = useState<string[]>(() =>
    readCompletedPromptIds(),
  );
  const [recentIds, setRecentIds] = useState<string[]>(() => readRecentShownIds());
  const [statusTick, setStatusTick] = useState(0);
  const [practiceSet, setPracticeSet] = useState<PracticeSetProgress | null>(null);
  const lastAppliedBriefKeyRef = useRef<string | null>(null);

  useEffect(() => {
    setLocalCompletedIds(readCompletedPromptIds());
  }, []);

  // Sync topic & prompt when user clicks "Write my own version" from Idea Lab
  useEffect(() => {
    if (!pinnedLabBrief) return;
    const briefKey = `${pinnedLabBrief.topic}::${pinnedLabBrief.questionText}`;
    if (lastAppliedBriefKeyRef.current === briefKey) return;
    lastAppliedBriefKeyRef.current = briefKey;

    setSelectedTopic(pinnedLabBrief.topic);
    const topicPool = getTask2PromptsByTopic(pinnedLabBrief.topic);
    const matched =
      (pinnedLabBrief.matchedPromptId
        ? topicPool.find((p) => p.id === pinnedLabBrief.matchedPromptId)
        : undefined) ??
      topicPool.find((p) => p.prompt.trim() === pinnedLabBrief.questionText.trim());

    if (matched) {
      setCustomLabPrompt(null);
      setSelectedPromptId(matched.id);
    } else {
      const customId = `custom-lab-${slugifyTopic(pinnedLabBrief.topic)}`;
      setCustomLabPrompt({
        id: customId,
        topic: pinnedLabBrief.topic,
        questionType: pinnedLabBrief.questionType,
        prompt: pinnedLabBrief.questionText,
        sourceNote: SOURCE_NOTE_LITERAL,
      });
      setSelectedPromptId(customId);
    }
  }, [pinnedLabBrief]);

  const mergedCompletedIds = useMemo(() => {
    const combined = new Set<string>([...(propCompletedIds ?? []), ...localCompletedIds]);
    return Array.from(combined);
  }, [propCompletedIds, localCompletedIds]);

  const promptsInTopic = useMemo(() => {
    const base = getTask2PromptsByTopic(selectedTopic);
    if (customLabPrompt && customLabPrompt.topic === selectedTopic) {
      return [...base, customLabPrompt];
    }
    return base;
  }, [selectedTopic, customLabPrompt]);

  const activePrompt = useMemo(
    () => promptsInTopic.find((p) => p.id === selectedPromptId) ?? promptsInTopic[0]!,
    [promptsInTopic, selectedPromptId],
  );

  const allPromptIds = useMemo(
    () => [...TASK2_PROMPTS.map((p) => p.id), ...(customLabPrompt ? [customLabPrompt.id] : [])],
    [customLabPrompt],
  );

  const statusMap = useMemo(() => {
    void mergedCompletedIds;
    void statusTick;
    return resolveTaskStatusMap(allPromptIds);
  }, [allPromptIds, mergedCompletedIds, statusTick]);

  const activatePrompt = (item: Task2PromptItem) => {
    if (item.topic !== selectedTopic) {
      setSelectedTopic(item.topic);
    }
    setSelectedPromptId(item.id);
    setRecentIds(recordRecentShownId(item.id));
  };

  const handleSelectTopic = (topic: Task2Topic) => {
    setSelectedTopic(topic);
    const pool = getTask2PromptsByTopic(topic);
    const first = pool[0];
    if (first) {
      setSelectedPromptId(first.id);
      setRecentIds(recordRecentShownId(first.id));
    }
  };

  const handleRandomInTopic = () => {
    const chosen = pickRandomTask2InTopic(
      selectedTopic,
      mergedCompletedIds,
      activePrompt.id,
      Math.random,
      recentIds,
    );
    activatePrompt(chosen);
  };

  const handleSurpriseMe = () => {
    const chosen = pickSurpriseTask2Prompt(
      mergedCompletedIds,
      activePrompt.id,
      Math.random,
      recentIds,
    );
    activatePrompt(chosen);
  };

  const handlePrev = () => {
    const idx = promptsInTopic.findIndex((p) => p.id === activePrompt.id);
    const prev = promptsInTopic[(idx - 1 + promptsInTopic.length) % promptsInTopic.length];
    if (prev) activatePrompt(prev);
  };

  const handleNext = () => {
    if (practiceSet && practiceSet.currentIndex + 1 < practiceSet.queueIds.length) {
      const nextIndex = practiceSet.currentIndex + 1;
      const nextItem = TASK2_PROMPTS.find((p) => p.id === practiceSet.queueIds[nextIndex]);
      setPracticeSet({ ...practiceSet, currentIndex: nextIndex });
      if (nextItem) activatePrompt(nextItem);
      return;
    }
    const idx = promptsInTopic.findIndex((p) => p.id === activePrompt.id);
    const next = promptsInTopic[(idx + 1) % promptsInTopic.length];
    if (next) activatePrompt(next);
  };

  const handleDifferentTopic = () => {
    const otherPool = TASK2_PROMPTS.filter((p) => p.topic !== selectedTopic);
    const chosen = pickUnseenPrompt(
      otherPool,
      mergedCompletedIds,
      activePrompt.id,
      Math.random,
      recentIds,
    );
    activatePrompt(chosen);
  };

  const handleStartPracticeSet = (size: 3 | 5) => {
    const chosen: Task2PromptItem[] = [];
    for (let i = 0; i < size; i += 1) {
      const t = TASK2_TOPICS[i % TASK2_TOPICS.length]!;
      const pool = getTask2PromptsByTopic(t).filter((p) => !chosen.some((c) => c.id === p.id));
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

  const handleAttemptCompleted = (attempt: SavedAttempt) => {
    setLocalCompletedIds((prev) =>
      prev.includes(attempt.promptId) ? prev : [...prev, attempt.promptId],
    );
    setStatusTick((t) => t + 1);
    onAttemptCompleted?.(attempt);
  };

  const questionTypeLabel = TASK2_QUESTION_TYPE_LABELS[activePrompt.questionType];

  const navItems = useMemo(
    () =>
      promptsInTopic.map((p) => ({
        id: p.id,
        label: TASK2_QUESTION_TYPE_LABELS[p.questionType],
        sublabel: p.prompt.slice(0, 72) + (p.prompt.length > 72 ? '…' : ''),
      })),
    [promptsInTopic],
  );

  return (
    <section
      data-testid="task2-module"
      aria-label="Academic Writing Task 2 Practice"
      className="space-y-5"
    >
      {/* Module Header, Randomizers & 10 Topic Filter Chips */}
      <div className="rounded-[24px] border border-[#EDEDED] bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#6B6B6B]">
              Module 02 · Discursive Essay
            </p>
            <h2 className="mt-1 text-xl font-bold tracking-tight text-[#0A0A0A]">Writing Task 2</h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid="task2-random-topic"
              onClick={handleRandomInTopic}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#EDEDED] bg-[#F6F6F6] px-3.5 py-1.5 text-xs font-semibold tracking-tight text-[#0A0A0A] transition-colors hover:border-[#0A0A0A]"
            >
              <span aria-hidden="true">⇄</span>
              <span>{bookCopy.randomInTopic}</span>
            </button>

            <button
              type="button"
              data-testid="task2-surprise-me"
              onClick={handleSurpriseMe}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#0A0A0A] px-4 py-1.5 text-xs font-bold tracking-tight text-white transition-opacity hover:opacity-90"
            >
              <span aria-hidden="true">✦</span>
              <span>{bookCopy.surpriseMe}</span>
            </button>
          </div>
        </div>

        {/* 10 Topic Filter Chips */}
        <div role="tablist" aria-label="Task 2 essay topics" className="mt-4 flex flex-wrap gap-2">
          {TASK2_TOPICS.map((topic) => {
            const isSelected = topic === selectedTopic;
            const slug = slugifyTopic(topic);
            return (
              <button
                key={topic}
                type="button"
                role="tab"
                aria-selected={isSelected}
                data-testid={`task2-topic-${slug}`}
                onClick={() => handleSelectTopic(topic)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold tracking-tight transition-colors ${
                  isSelected
                    ? 'bg-[#0A0A0A] text-white'
                    : 'bg-[#F6F6F6] text-[#0A0A0A] hover:bg-[#EDEDED]'
                }`}
              >
                {topic}
              </button>
            );
          })}
        </div>
      </div>

      {/* Shared Split Writing Workspace */}
      <WritingWorkspace
        task="task2"
        promptId={activePrompt.id}
        subtype={activePrompt.questionType}
        topicOrTypeLabel={`${activePrompt.topic} · ${questionTypeLabel}`}
        promptTitle={questionTypeLabel}
        promptText={activePrompt.prompt}
        officialInstruction={TASK2_OFFICIAL_INSTRUCTION}
        sourceNote={activePrompt.sourceNote}
        minWords={250}
        defaultTimerMinutes={40}
        presetTargetBand={pinnedLabBrief?.targetBand}
        navigatorSlot={
          <TaskNavigator
            categoryLabel={selectedTopic}
            items={navItems}
            activeId={activePrompt.id}
            statusMap={statusMap}
            onSelect={(id) => {
              const found = promptsInTopic.find((p) => p.id === id);
              if (found) activatePrompt(found);
            }}
            onPrev={handlePrev}
            onNext={handleNext}
            onRandom={handleRandomInTopic}
            practiceSet={practiceSet}
            onStartPracticeSet={handleStartPracticeSet}
            onExitPracticeSet={() => setPracticeSet(null)}
            onAdvancePracticeSet={handleNext}
          />
        }
        pinnedContextSlot={
          pinnedLabBrief && pinnedLabBrief.topic === selectedTopic ? (
            <PinnedLabBriefCard brief={pinnedLabBrief} onClear={onClearPinnedLabBrief} />
          ) : undefined
        }
        postGradingSlot={
          <PostGradingNextBar
            sameCategoryLabel="Same topic"
            differentCategoryLabel="Different topic"
            onNextTask={handleNext}
            onSameType={handleRandomInTopic}
            onRandom={handleSurpriseMe}
            onDifferentType={handleDifferentTopic}
          />
        }
        onDraftChanged={() => setStatusTick((t) => t + 1)}
        onAttemptCompleted={handleAttemptCompleted}
        renderFeedback={renderFeedback}
      />
    </section>
  );
}
