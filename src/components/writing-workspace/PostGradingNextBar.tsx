'use client';

export interface PostGradingNextBarProps {
  sameCategoryLabel: string;
  differentCategoryLabel: string;
  onNextTask: () => void;
  onSameType: () => void;
  onRandom: () => void;
  onDifferentType: () => void;
}

export function PostGradingNextBar({
  sameCategoryLabel,
  differentCategoryLabel,
  onNextTask,
  onSameType,
  onRandom,
  onDifferentType,
}: PostGradingNextBarProps) {
  return (
    <div
      data-testid="post-grading-next-bar"
      className="flex flex-col gap-3 rounded-[24px] border border-[#0A0A0A] bg-[#0A0A0A] p-4 text-white sm:flex-row sm:items-center sm:justify-between sm:px-6"
    >
      <div>
        <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-white/65">
          Keep Practising · Draft &amp; Score Saved
        </p>
        <p className="mt-0.5 text-sm font-bold tracking-tight">
          Ready to move on to another prompt?
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          data-testid="post-grade-next"
          onClick={onNextTask}
          className="rounded-full bg-white px-4 py-2 text-xs font-bold text-[#0A0A0A] transition-opacity hover:opacity-90"
        >
          Next task →
        </button>
        <button
          type="button"
          data-testid="post-grade-same-type"
          onClick={onSameType}
          className="rounded-full border border-white/25 bg-white/10 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-white/20"
        >
          {sameCategoryLabel}
        </button>
        <button
          type="button"
          data-testid="post-grade-random"
          onClick={onRandom}
          className="rounded-full border border-white/25 bg-white/10 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-white/20"
        >
          Random
        </button>
        <button
          type="button"
          data-testid="post-grade-diff-type"
          onClick={onDifferentType}
          className="rounded-full border border-white/25 bg-white/10 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-white/20"
        >
          {differentCategoryLabel}
        </button>
      </div>
    </div>
  );
}
