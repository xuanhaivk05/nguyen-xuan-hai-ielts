'use client';

import type { FeedbackPanelProps } from '@/types/contracts';

export function FeedbackPanel({ result }: FeedbackPanelProps) {
  return (
    <div data-testid="feedback-panel" className="rounded-[26px] border border-[#EEEEEE] p-6">
      <p className="eyebrow-label">Examiner Assessment</p>
      <p className="mt-2 text-3xl font-extrabold">Band {result.overallBand.toFixed(1)}</p>
      <p className="mt-2 text-xs text-[#6B6B6B]">AI estimate, not an official IELTS score.</p>
    </div>
  );
}
