'use client';

import { useMemo, useState } from 'react';
import type { CollocationItem, IdeaItem, Task2QuestionType } from '@/types/contracts';
import { TASK2_QUESTION_TYPE_LABELS } from '@/types/contracts';

export interface IdeaDeckProps {
  ideas: readonly IdeaItem[];
  collocationsById: ReadonlyMap<string, CollocationItem>;
  questionType: Task2QuestionType;
  selectedIdeaIds: readonly string[];
  onToggleIdea: (id: string) => void;
  onJumpToCollocation: (collocationId: string) => void;
  onGenerateMore: () => void;
  isGeneratingMore: boolean;
}

export function IdeaDeck({
  ideas,
  collocationsById,
  questionType,
  selectedIdeaIds,
  onToggleIdea,
  onJumpToCollocation,
  onGenerateMore,
  isGeneratingMore,
}: IdeaDeckProps) {
  const [showAll, setShowAll] = useState(false);

  const selectedSet = useMemo(() => new Set(selectedIdeaIds), [selectedIdeaIds]);

  const visibleIdeas = useMemo(() => {
    if (showAll) return ideas;
    const filtered = ideas.filter((idea) => idea.questionTypes.includes(questionType));
    return filtered.length > 0 ? filtered : ideas;
  }, [ideas, questionType, showAll]);

  const atLimit = selectedIdeaIds.length >= 4;

  return (
    <div data-testid="idea-deck" className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow-label">Step 02 · Argument Selection</p>
          <h3 className="mt-1 text-xl font-extrabold tracking-[-0.02em] text-[#0A0A0A]">
            Idea Cards ({visibleIdeas.length}) ·{' '}
            <span className="font-semibold text-[#6B6B6B]">
              {selectedIdeaIds.length}/4 selected
            </span>
          </h3>
          <p className="mt-0.5 text-xs text-[#6B6B6B]">
            Showing ideas tailored for{' '}
            <strong className="text-[#0A0A0A]">{TASK2_QUESTION_TYPE_LABELS[questionType]}</strong>.
            Select up to 4 defensible arguments.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            data-testid="lab-ideas-show-all"
            aria-pressed={showAll}
            onClick={() => setShowAll((s) => !s)}
            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              showAll
                ? 'bg-[#0A0A0A] text-white'
                : 'border border-[#EDEDED] bg-[#F6F6F6] text-[#0A0A0A] hover:border-[#0A0A0A]'
            }`}
          >
            {showAll ? 'Showing all sides' : 'Show all'}
          </button>

          <button
            type="button"
            data-testid="lab-more-ideas-btn"
            disabled={isGeneratingMore}
            onClick={onGenerateMore}
            className="rounded-full bg-[#0A0A0A] px-3.5 py-1.5 text-xs font-bold text-white hover:opacity-90 disabled:opacity-50"
          >
            {isGeneratingMore ? 'Generating...' : '+ More ideas'}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
        {visibleIdeas.map((idea) => {
          const isSelected = selectedSet.has(idea.id);
          const disableSelect = !isSelected && atLimit;

          return (
            <article
              key={idea.id}
              data-testid="idea-card"
              data-idea-id={idea.id}
              data-selected={isSelected ? 'true' : 'false'}
              className={`flex flex-col justify-between rounded-[24px] border p-5 transition-all ${
                isSelected
                  ? 'border-[#0A0A0A] bg-[#0A0A0A] text-white'
                  : 'border-[#EEEEEE] bg-white text-[#0A0A0A] hover:border-[#CCCCCC]'
              }`}
            >
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.1em] ${
                      isSelected ? 'bg-white text-[#0A0A0A]' : 'bg-[#F6F6F6] text-[#0A0A0A]'
                    }`}
                  >
                    {idea.side}
                  </span>

                  <div className="flex items-center gap-1.5">
                    {!idea.reviewed && (
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase ${
                          isSelected
                            ? 'border-white/30 text-white/80'
                            : 'border-[#0A0A0A]/25 bg-[#F6F6F6] text-[#0A0A0A]'
                        }`}
                      >
                        AI draft
                      </span>
                    )}
                    <button
                      type="button"
                      data-testid={`select-idea-${idea.id}`}
                      disabled={disableSelect}
                      onClick={() => onToggleIdea(idea.id)}
                      className={`rounded-full px-3 py-1 text-xs font-bold transition-opacity disabled:cursor-not-allowed disabled:opacity-40 ${
                        isSelected
                          ? 'bg-white text-[#0A0A0A]'
                          : 'bg-[#0A0A0A] text-white hover:opacity-90'
                      }`}
                    >
                      {isSelected ? 'Selected ✓' : 'Select idea'}
                    </button>
                  </div>
                </div>

                <h4 className="mt-3 text-sm font-extrabold leading-snug tracking-tight">
                  {idea.headline}
                </h4>

                <div
                  className={`mt-2.5 space-y-1.5 text-xs leading-relaxed ${
                    isSelected ? 'text-white/80' : 'text-[#0A0A0A]/75'
                  }`}
                >
                  <p>
                    <strong className={isSelected ? 'text-white' : 'text-[#0A0A0A]'}>
                      Develop:{' '}
                    </strong>
                    {idea.explanation}
                  </p>
                  <p>
                    <strong className={isSelected ? 'text-white' : 'text-[#0A0A0A]'}>
                      Example angle:{' '}
                    </strong>
                    {idea.exampleAngle}
                  </p>
                </div>
              </div>

              {/* Linked Collocation Chips */}
              {idea.linkedCollocationIds.length > 0 && (
                <div
                  className={`mt-3.5 border-t pt-3 ${
                    isSelected ? 'border-white/15' : 'border-[#F1F1F1]'
                  }`}
                >
                  <p
                    className={`text-[10px] font-semibold uppercase tracking-[0.1em] ${
                      isSelected ? 'text-white/60' : 'text-[#6B6B6B]'
                    }`}
                  >
                    Linked collocations (click to inspect)
                  </p>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {idea.linkedCollocationIds.map((colId) => {
                      const col = collocationsById.get(colId);
                      if (!col) return null;
                      return (
                        <button
                          key={colId}
                          type="button"
                          data-testid={`idea-linked-collocation-${colId}`}
                          onClick={() => onJumpToCollocation(colId)}
                          className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition-colors ${
                            isSelected
                              ? 'border-white/25 bg-white/10 text-white hover:bg-white/20'
                              : 'border-[#E6E6E6] bg-[#F6F6F6] text-[#0A0A0A] hover:border-[#0A0A0A]'
                          }`}
                        >
                          {col.phrase}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </article>
          );
        })}
      </div>
    </div>
  );
}
