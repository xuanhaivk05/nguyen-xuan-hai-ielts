'use client';

import { useMemo, useState } from 'react';
import { WritingWorkspace } from '@/components/writing-workspace/WritingWorkspace';
import {
  getTask2PromptsByTopic,
  pickRandomTask2InTopic,
  pickSurpriseTask2Prompt,
  readCompletedPromptIds,
  slugifyTopic,
} from '@/lib/prompts/catalog';
import {
  TASK2_QUESTION_TYPE_LABELS,
  TASK2_TOPICS,
  type SavedAttempt,
  type Task2ModuleProps,
  type Task2Topic,
} from '@/types/contracts';

const TASK2_OFFICIAL_INSTRUCTION =
  'Give reasons for your answer and include any relevant examples from your own knowledge or experience.';

export function Task2Module({
  completedPromptIds = [],
  onAttemptCompleted,
  renderFeedback,
}: Task2ModuleProps) {
  const [selectedTopic, setSelectedTopic] = useState<Task2Topic>(TASK2_TOPICS[0]);
  const [selectedPromptId, setSelectedPromptId] = useState<string>(
    () => getTask2PromptsByTopic(TASK2_TOPICS[0])[0]!.id,
  );
  const [localCompletedIds, setLocalCompletedIds] = useState<string[]>(() =>
    readCompletedPromptIds(),
  );

  const promptsInTopic = useMemo(() => getTask2PromptsByTopic(selectedTopic), [selectedTopic]);

  const activePrompt = useMemo(
    () => promptsInTopic.find((p) => p.id === selectedPromptId) ?? promptsInTopic[0]!,
    [promptsInTopic, selectedPromptId],
  );

  const mergedCompletedSet = useMemo(() => {
    const stored = readCompletedPromptIds();
    return new Set<string>([...completedPromptIds, ...localCompletedIds, ...stored]);
  }, [completedPromptIds, localCompletedIds]);

  const handleSelectTopic = (topic: Task2Topic) => {
    setSelectedTopic(topic);
    const first = getTask2PromptsByTopic(topic)[0]!;
    setSelectedPromptId(first.id);
  };

  const handleRandomInTopic = () => {
    const chosen = pickRandomTask2InTopic(
      selectedTopic,
      Array.from(mergedCompletedSet),
      activePrompt.id,
    );
    setSelectedPromptId(chosen.id);
  };

  const handleSurpriseMe = () => {
    const chosen = pickSurpriseTask2Prompt(Array.from(mergedCompletedSet), activePrompt.id);
    setSelectedTopic(chosen.topic);
    setSelectedPromptId(chosen.id);
  };

  const handleAttemptCompleted = (attempt: SavedAttempt) => {
    setLocalCompletedIds((prev) =>
      prev.includes(attempt.promptId) ? prev : [...prev, attempt.promptId],
    );
    onAttemptCompleted?.(attempt);
  };

  const questionTypeLabel = TASK2_QUESTION_TYPE_LABELS[activePrompt.questionType];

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
              <span>Random prompt in this topic</span>
            </button>

            <button
              type="button"
              data-testid="task2-surprise-me"
              onClick={handleSurpriseMe}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#0A0A0A] px-4 py-1.5 text-xs font-bold tracking-tight text-white transition-opacity hover:opacity-90"
            >
              <span aria-hidden="true">✦</span>
              <span>Surprise me</span>
            </button>
          </div>
        </div>

        {/* 10 Exact Topic Filter Pills */}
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

        {/* Prompt Switcher (1–3) with Question Type Badges */}
        <div className="mt-3.5 flex flex-wrap items-center gap-2 border-t border-[#EDEDED] pt-3.5">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#6B6B6B]">
            Essay Prompt:
          </span>
          {promptsInTopic.map((item, idx) => {
            const isCurrent = item.id === activePrompt.id;
            const isDone = mergedCompletedSet.has(item.id);
            return (
              <button
                key={item.id}
                type="button"
                data-testid={`task2-prompt-pill-${idx + 1}`}
                onClick={() => setSelectedPromptId(item.id)}
                className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1 text-xs font-medium transition-colors ${
                  isCurrent
                    ? 'border-[#0A0A0A] bg-[#0A0A0A] text-white'
                    : 'border-[#EDEDED] bg-[#F6F6F6] text-[#0A0A0A] hover:border-[#0A0A0A]'
                }`}
              >
                <span className="font-bold tabular-nums">0{idx + 1}</span>
                <span>{TASK2_QUESTION_TYPE_LABELS[item.questionType]}</span>
                {isDone && (
                  <span
                    aria-label="Completed"
                    className={`text-[10px] font-bold ${
                      isCurrent ? 'text-white/80' : 'text-[#6B6B6B]'
                    }`}
                  >
                    ✓
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Shared Split Writing Workspace */}
      <WritingWorkspace
        key={activePrompt.id}
        task="task2"
        promptId={activePrompt.id}
        subtype={activePrompt.questionType}
        topicOrTypeLabel={`${activePrompt.topic} · ${questionTypeLabel}`}
        promptText={activePrompt.prompt}
        officialInstruction={TASK2_OFFICIAL_INSTRUCTION}
        sourceNote={activePrompt.sourceNote}
        minWords={250}
        defaultTimerMinutes={40}
        onAttemptCompleted={handleAttemptCompleted}
        renderFeedback={renderFeedback}
      />
    </section>
  );
}
