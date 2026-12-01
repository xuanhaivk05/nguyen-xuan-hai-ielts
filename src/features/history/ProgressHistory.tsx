'use client';

import type { ProgressHistoryProps } from '@/types/contracts';

export function ProgressHistory(_props: ProgressHistoryProps) {
  return (
    <div
      data-testid="progress-history"
      className="rounded-[28px] bg-[#0A0A0A] p-8 text-white md:p-12"
    >
      <p className="eyebrow-label !text-white/60">Progress History</p>
      <h2 className="mt-2 text-2xl font-bold tracking-tight">Recent Writing Attempts</h2>
    </div>
  );
}
