'use client';

import { ProgressHistory } from '@/features/history/ProgressHistory';
import { FeedbackPanel } from '@/features/feedback/FeedbackPanel';
import { useStudioStore } from '@/store/studioStore';
import { PillButton } from './PillButton';

export function StudioHistorySection() {
  const refreshToken = useStudioStore((s) => s.refreshToken);
  const inspectedAttempt = useStudioStore((s) => s.inspectedAttempt);
  const setInspectedAttempt = useStudioStore((s) => s.setInspectedAttempt);

  return (
    <section
      id="history"
      aria-label="Writing Progress History"
      className="border-t border-[#EEEEEE] bg-[#FFFFFF] px-4 py-10 sm:px-7 md:px-12 md:py-16"
    >
      <div className="mx-auto max-w-[1440px] space-y-6">
        <ProgressHistory
          refreshToken={refreshToken}
          onSelectAttempt={(attempt) => setInspectedAttempt(attempt)}
        />

        {inspectedAttempt && (
          <div
            data-testid="inspected-attempt-drawer"
            className="rounded-[28px] border border-[#EEEEEE] bg-[#FAFAFA] p-5 sm:p-7 md:p-9"
          >
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-[#EEEEEE] pb-4">
              <div>
                <p className="eyebrow-label">
                  Archived Attempt · {inspectedAttempt.task === 'task1' ? 'Task 1' : 'Task 2'} ·{' '}
                  {inspectedAttempt.topicOrTypeLabel}
                </p>
                <p className="mt-1 line-clamp-2 max-w-3xl text-sm font-medium text-[#0A0A0A]">
                  {inspectedAttempt.prompt}
                </p>
              </div>
              <PillButton variant="secondary" size="sm" onClick={() => setInspectedAttempt(null)}>
                Close review
              </PillButton>
            </div>

            <FeedbackPanel
              task={inspectedAttempt.task}
              essay={inspectedAttempt.essay}
              targetBand={inspectedAttempt.targetBand}
              result={inspectedAttempt.result}
              onClose={() => setInspectedAttempt(null)}
            />
          </div>
        )}
      </div>
    </section>
  );
}
