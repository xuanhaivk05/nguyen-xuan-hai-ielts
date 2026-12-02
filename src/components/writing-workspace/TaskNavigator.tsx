'use client';

import { useState } from 'react';
import type { TaskStatusInfo } from '@/lib/prompts/catalog';

export interface NavigableTaskItem {
  id: string;
  label: string;
  sublabel?: string;
  isGenerated?: boolean;
}

export interface PracticeSetProgress {
  size: 3 | 5;
  queueIds: string[];
  currentIndex: number;
}

export interface TaskNavigatorProps {
  categoryLabel: string;
  items: readonly NavigableTaskItem[];
  activeId: string;
  statusMap: Record<string, TaskStatusInfo>;
  onSelect: (id: string) => void;
  onPrev: () => void;
  onNext: () => void;
  onRandom: () => void;
  practiceSet?: PracticeSetProgress | null;
  onStartPracticeSet?: (size: 3 | 5) => void;
  onExitPracticeSet?: () => void;
  onAdvancePracticeSet?: () => void;
}

function renderStatusBadge(info?: TaskStatusInfo) {
  const status = info?.status ?? 'new';
  if (status === 'graded') {
    return (
      <span className="rounded-full bg-[#0A0A0A] px-2 py-0.5 text-[10px] font-bold tabular-nums text-white">
        Graded{typeof info?.bestBand === 'number' ? ` · ${info.bestBand.toFixed(1)}` : ''}
      </span>
    );
  }
  if (status === 'draft') {
    return (
      <span className="rounded-full border border-[#0A0A0A] bg-white px-2 py-0.5 text-[10px] font-semibold text-[#0A0A0A]">
        Draft
      </span>
    );
  }
  return (
    <span className="rounded-full bg-[#EDEDED] px-2 py-0.5 text-[10px] font-medium text-[#6B6B6B]">
      New
    </span>
  );
}

export function TaskNavigator({
  categoryLabel,
  items,
  activeId,
  statusMap,
  onSelect,
  onPrev,
  onNext,
  onRandom,
  practiceSet,
  onStartPracticeSet,
  onExitPracticeSet,
  onAdvancePracticeSet,
}: TaskNavigatorProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);

  const activeIdx = Math.max(
    0,
    items.findIndex((item) => item.id === activeId),
  );

  return (
    <div data-testid="task-navigator" className="space-y-3">
      {/* Practice Set Banner (if active) */}
      {practiceSet && (
        <div
          data-testid="practice-set-banner"
          className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[#0A0A0A] px-4 py-2.5 text-xs text-white"
        >
          <div className="flex items-center gap-2.5">
            <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.12em]">
              Practice Set
            </span>
            <span className="font-semibold tabular-nums">
              Task {practiceSet.currentIndex + 1} of {practiceSet.queueIds.length}
            </span>
          </div>
          <div className="flex items-center gap-2">
            {onAdvancePracticeSet && practiceSet.currentIndex + 1 < practiceSet.queueIds.length && (
              <button
                type="button"
                data-testid="practice-set-next"
                onClick={onAdvancePracticeSet}
                className="rounded-full bg-white px-3 py-1 text-[11px] font-bold text-[#0A0A0A] hover:opacity-90"
              >
                Next in set →
              </button>
            )}
            {onExitPracticeSet && (
              <button
                type="button"
                onClick={onExitPracticeSet}
                className="rounded-full border border-white/25 px-2.5 py-1 text-[11px] font-medium text-white/80 hover:text-white"
              >
                End set
              </button>
            )}
          </div>
        </div>
      )}

      {/* Primary Navigation Strip: Pill Strip + Previous / Next / Random + Drawer Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-[#EEEEEE] bg-[#FAFAFA] px-3.5 py-2.5">
        {/* Numbered Pill Strip */}
        <div className="flex flex-wrap items-center gap-1.5">
          {items.map((item, idx) => {
            const isSelected = item.id === activeId;
            const info = statusMap[item.id];
            const dot = info?.status === 'graded' ? '●' : info?.status === 'draft' ? '◐' : '';
            return (
              <button
                key={item.id}
                type="button"
                data-testid={`task-pill-${idx + 1}`}
                onClick={() => onSelect(item.id)}
                title={`${item.label} (${info?.status ?? 'new'})`}
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold tabular-nums transition-colors ${
                  isSelected
                    ? 'bg-[#0A0A0A] text-white'
                    : 'border border-[#E6E6E6] bg-white text-[#0A0A0A] hover:border-[#0A0A0A]'
                }`}
              >
                <span>{item.isGenerated ? `V${idx + 1}` : `#${idx + 1}`}</span>
                {dot && (
                  <span
                    aria-hidden="true"
                    className={`text-[9px] ${isSelected ? 'text-white/80' : 'text-[#6B6B6B]'}`}
                  >
                    {dot}
                  </span>
                )}
              </button>
            );
          })}

          <button
            type="button"
            data-testid="task-navigator-drawer-toggle"
            aria-expanded={drawerOpen}
            onClick={() => setDrawerOpen((o) => !o)}
            className="ml-1 rounded-full border border-[#E6E6E6] bg-white px-3 py-1 text-[11px] font-semibold text-[#6B6B6B] transition-colors hover:border-[#0A0A0A] hover:text-[#0A0A0A]"
          >
            {drawerOpen ? 'Hide list' : `All (${items.length})`}
          </button>
        </div>

        {/* Always-Visible Previous / Next / Random + Optional Practice Set */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            data-testid="task-nav-prev"
            onClick={onPrev}
            disabled={items.length <= 1}
            className="rounded-full border border-[#E6E6E6] bg-white px-3 py-1 text-xs font-semibold text-[#0A0A0A] transition-colors hover:border-[#0A0A0A] disabled:opacity-40"
          >
            ← Previous
          </button>
          <span className="px-1 text-[11px] font-medium tabular-nums text-[#6B6B6B]">
            {activeIdx + 1}/{items.length}
          </span>
          <button
            type="button"
            data-testid="task-nav-next"
            onClick={onNext}
            disabled={items.length <= 1}
            className="rounded-full border border-[#E6E6E6] bg-white px-3 py-1 text-xs font-semibold text-[#0A0A0A] transition-colors hover:border-[#0A0A0A] disabled:opacity-40"
          >
            Next →
          </button>
          <button
            type="button"
            data-testid="task-nav-random"
            onClick={onRandom}
            className="rounded-full bg-[#0A0A0A] px-3 py-1 text-xs font-bold text-white transition-opacity hover:opacity-90"
          >
            Random
          </button>

          {onStartPracticeSet && !practiceSet && (
            <div className="hidden items-center gap-1 pl-1 sm:inline-flex">
              <button
                type="button"
                data-testid="start-practice-set-3"
                onClick={() => onStartPracticeSet(3)}
                className="rounded-full border border-[#E6E6E6] bg-white px-2.5 py-1 text-[11px] font-medium text-[#6B6B6B] hover:border-[#0A0A0A] hover:text-[#0A0A0A]"
              >
                3-task set
              </button>
              <button
                type="button"
                data-testid="start-practice-set-5"
                onClick={() => onStartPracticeSet(5)}
                className="rounded-full border border-[#E6E6E6] bg-white px-2.5 py-1 text-[11px] font-medium text-[#6B6B6B] hover:border-[#0A0A0A] hover:text-[#0A0A0A]"
              >
                5-task set
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Expandable Task Status Drawer */}
      {drawerOpen && (
        <div
          data-testid="task-navigator-drawer"
          className="rounded-[22px] border border-[#EEEEEE] bg-white p-4"
        >
          <div className="mb-2.5 flex items-center justify-between gap-2">
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#6B6B6B]">
              {categoryLabel} · Task Directory ({items.length})
            </p>
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              className="text-xs font-semibold text-[#6B6B6B] hover:text-[#0A0A0A]"
            >
              Close
            </button>
          </div>
          <ul className="max-h-64 divide-y divide-[#F1F1F1] overflow-y-auto">
            {items.map((item, idx) => {
              const isSelected = item.id === activeId;
              const info = statusMap[item.id];
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    data-testid={`drawer-task-${item.id}`}
                    onClick={() => {
                      onSelect(item.id);
                      setDrawerOpen(false);
                    }}
                    className={`flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left transition-colors ${
                      isSelected ? 'bg-[#F6F6F6]' : 'hover:bg-[#FAFAFA]'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold text-[#0A0A0A]">
                        {idx + 1}. {item.label}
                      </p>
                      {item.sublabel && (
                        <p className="mt-0.5 truncate text-[11px] text-[#6B6B6B]">
                          {item.sublabel}
                        </p>
                      )}
                    </div>
                    <div className="shrink-0">{renderStatusBadge(info)}</div>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
