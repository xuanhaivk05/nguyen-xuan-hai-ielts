'use client';

import { useMemo, useState } from 'react';
import { WritingWorkspace } from '@/components/writing-workspace/WritingWorkspace';
import {
  getTask1PromptsByType,
  readCompletedPromptIds,
  shuffleTask1Prompt,
} from '@/lib/prompts/catalog';
import {
  TASK1_OFFICIAL_INSTRUCTION,
  TASK1_TYPE_LABELS,
  TASK1_TYPES,
  type SavedAttempt,
  type Task1ModuleProps,
  type Task1Type,
} from '@/types/contracts';
import { Task1VisualRenderer } from './visuals/Task1VisualRenderer';

export function Task1Module({
  completedPromptIds = [],
  onAttemptCompleted,
  renderFeedback,
}: Task1ModuleProps) {
  const [selectedType, setSelectedType] = useState<Task1Type>('line_graph');
  const [selectedPromptId, setSelectedPromptId] = useState<string>(
    () => getTask1PromptsByType('line_graph')[0]!.id,
  );
  const [localCompletedIds, setLocalCompletedIds] = useState<string[]>(() =>
    readCompletedPromptIds(),
  );

  const promptsInType = useMemo(() => getTask1PromptsByType(selectedType), [selectedType]);

  const activePrompt = useMemo(
    () => promptsInType.find((p) => p.id === selectedPromptId) ?? promptsInType[0]!,
    [promptsInType, selectedPromptId],
  );

  const mergedCompletedSet = useMemo(() => {
    const stored = readCompletedPromptIds();
    return new Set<string>([...completedPromptIds, ...localCompletedIds, ...stored]);
  }, [completedPromptIds, localCompletedIds]);

  const handleSelectType = (type: Task1Type) => {
    setSelectedType(type);
    const first = getTask1PromptsByType(type)[0]!;
    setSelectedPromptId(first.id);
  };

  const handleShuffle = () => {
    const next = shuffleTask1Prompt(selectedType, Array.from(mergedCompletedSet), activePrompt.id);
    setSelectedPromptId(next.id);
  };

  const handleAttemptCompleted = (attempt: SavedAttempt) => {
    setLocalCompletedIds((prev) =>
      prev.includes(attempt.promptId) ? prev : [...prev, attempt.promptId],
    );
    onAttemptCompleted?.(attempt);
  };

  return (
    <section
      data-testid="task1-module"
      aria-label="Academic Writing Task 1 Practice"
      className="space-y-5"
    >
      {/* Module Header & 7 Type Filter Chips */}
      <div className="rounded-[24px] border border-[#EDEDED] bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#6B6B6B]">
              Module 01 · Academic Report
            </p>
            <h2 className="mt-1 text-xl font-bold tracking-tight text-[#0A0A0A]">Writing Task 1</h2>
          </div>

          <button
            type="button"
            data-testid="task1-shuffle"
            onClick={handleShuffle}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#0A0A0A] bg-white px-4 py-1.5 text-xs font-bold tracking-tight text-[#0A0A0A] transition-colors hover:bg-[#0A0A0A] hover:text-white"
          >
            <span aria-hidden="true">⇄</span>
            <span>Shuffle</span>
          </button>
        </div>

        {/* 7 Task 1 Type Filter Pills */}
        <div
          role="tablist"
          aria-label="Task 1 visual categories"
          className="mt-4 flex flex-wrap gap-2"
        >
          {TASK1_TYPES.map((type) => {
            const isSelected = type === selectedType;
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
                {TASK1_TYPE_LABELS[type]}
              </button>
            );
          })}
        </div>

        {/* Prompt Switcher within Active Type */}
        <div className="mt-3.5 flex flex-wrap items-center gap-2 border-t border-[#EDEDED] pt-3.5">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#6B6B6B]">
            Prompt:
          </span>
          {promptsInType.map((item, idx) => {
            const isCurrent = item.id === activePrompt.id;
            const isDone = mergedCompletedSet.has(item.id);
            return (
              <button
                key={item.id}
                type="button"
                data-testid={`task1-prompt-pill-${idx + 1}`}
                onClick={() => setSelectedPromptId(item.id)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                  isCurrent
                    ? 'border-[#0A0A0A] bg-[#0A0A0A] text-white'
                    : 'border-[#EDEDED] bg-[#F6F6F6] text-[#0A0A0A] hover:border-[#0A0A0A]'
                }`}
              >
                <span className="font-bold tabular-nums">0{idx + 1}</span>
                <span className="max-w-[200px] truncate">{item.title}</span>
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
        task="task1"
        promptId={activePrompt.id}
        subtype={activePrompt.type}
        topicOrTypeLabel={TASK1_TYPE_LABELS[activePrompt.type]}
        promptTitle={activePrompt.title}
        promptText={activePrompt.prompt}
        officialInstruction={TASK1_OFFICIAL_INSTRUCTION}
        sourceNote={activePrompt.sourceNote}
        minWords={150}
        defaultTimerMinutes={20}
        visualSlot={<Task1VisualRenderer visual={activePrompt.visual} />}
        visualData={activePrompt.visual}
        hiddenExaminerNotes={activePrompt.hiddenExaminerNotes}
        onAttemptCompleted={handleAttemptCompleted}
        renderFeedback={renderFeedback}
      />
    </section>
  );
}
