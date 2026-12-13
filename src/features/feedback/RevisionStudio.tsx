'use client';

import { useEffect, useId, useMemo, useState } from 'react';
import {
  applyQuoteFix,
  countParagraphs,
  countWords,
  CRITERION_KEYS,
  CRITERION_LABELS,
  replaceParagraph,
  TARGET_BANDS,
  type ActiveModuleId,
  type GradeResult,
  type IssueCategory,
} from '@/types/contracts';

const CATEGORY_LABELS: Record<IssueCategory, string> = {
  grammar: 'Grammar',
  vocabulary: 'Vocabulary',
  cohesion: 'Cohesion',
  task: 'Task',
  spelling: 'Spelling',
  punctuation: 'Punctuation',
};

type FixState = 'pending' | 'applied' | 'missing';

export interface RevisionStudioProps {
  task: ActiveModuleId;
  essay: string;
  targetBand: number;
  result: GradeResult;
  onRegrade: (revisedEssay: string, targetBand: number) => void;
  isRegrading?: boolean;
  regradeError?: string | null;
}

function formatBand(n: number): string {
  return n.toFixed(1);
}

/**
 * Post-grading "Revise to raise your band" studio.
 * Lets the candidate apply examiner fixes and paragraph rewrites into an editable revision,
 * tick off the target-band checklist, then re-grade the revision (optionally at a higher target).
 */
export function RevisionStudio({
  task,
  essay,
  targetBand,
  result,
  onRegrade,
  isRegrading = false,
  regradeError,
}: RevisionStudioProps) {
  const textareaId = useId();
  const bandSelectId = useId();

  const [revision, setRevision] = useState(essay);
  const [appliedFixes, setAppliedFixes] = useState<Record<number, boolean>>({});
  const [appliedRewrites, setAppliedRewrites] = useState<Record<number, boolean>>({});
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const [nextTarget, setNextTarget] = useState<number>(() =>
    result.overallBand >= targetBand
      ? (TARGET_BANDS.find((b) => b > targetBand) ?? targetBand)
      : targetBand,
  );

  // Reset the studio whenever a fresh grading result arrives.
  useEffect(() => {
    setRevision(essay);
    setAppliedFixes({});
    setAppliedRewrites({});
    setChecked({});
    setNextTarget(
      result.overallBand >= targetBand
        ? (TARGET_BANDS.find((b) => b > targetBand) ?? targetBand)
        : targetBand,
    );
  }, [essay, result, targetBand]);

  // Only fixes whose quote exists in the original essay are actionable.
  const fixes = useMemo(
    () => result.issues.filter((issue) => issue.quote && essay.includes(issue.quote)),
    [essay, result.issues],
  );

  const rewrites = useMemo(
    () => result.paragraphFeedback.filter((pf) => pf.rewrite && pf.rewrite.trim().length > 0),
    [result.paragraphFeedback],
  );

  const checklist = useMemo(
    () =>
      CRITERION_KEYS.flatMap((key) => {
        const criterion = result.criteria.find((c) => c.key === key);
        if (!criterion) return [];
        return criterion.toReachTarget.map((step, idx) => ({
          id: `${key}-${idx}`,
          key,
          step,
        }));
      }),
    [result.criteria],
  );

  const fixState = (idx: number): FixState => {
    if (appliedFixes[idx]) return 'applied';
    const issue = fixes[idx];
    return revision.includes(issue.quote) ? 'pending' : 'missing';
  };

  const applyFix = (idx: number) => {
    const issue = fixes[idx];
    const next = applyQuoteFix(revision, issue.quote, issue.suggestion);
    if (next === null) return;
    setRevision(next);
    setAppliedFixes((prev) => ({ ...prev, [idx]: true }));
  };

  const applyAllFixes = () => {
    let next = revision;
    const applied: Record<number, boolean> = { ...appliedFixes };
    fixes.forEach((issue, idx) => {
      if (applied[idx]) return;
      const replaced = applyQuoteFix(next, issue.quote, issue.suggestion);
      if (replaced !== null) {
        next = replaced;
        applied[idx] = true;
      }
    });
    setRevision(next);
    setAppliedFixes(applied);
  };

  const applyRewrite = (paragraph: number, rewrite: string) => {
    setRevision((prev) => replaceParagraph(prev, paragraph, rewrite));
    setAppliedRewrites((prev) => ({ ...prev, [paragraph]: true }));
  };

  const resetRevision = () => {
    setRevision(essay);
    setAppliedFixes({});
    setAppliedRewrites({});
  };

  const pendingCount = fixes.filter((_, idx) => fixState(idx) === 'pending').length;
  const appliedCount = Object.values(appliedFixes).filter(Boolean).length;
  const rewriteCount = Object.values(appliedRewrites).filter(Boolean).length;
  const checkedCount = checklist.filter((item) => checked[item.id]).length;
  const wordCount = countWords(revision);
  const paragraphCount = countParagraphs(revision);
  const minWords = task === 'task1' ? 150 : 250;
  const hasChanges = revision.trim() !== essay.trim();
  const gap = Math.max(0, nextTarget - result.overallBand);
  const hasStructuredSidebar = fixes.length > 0 || rewrites.length > 0 || checklist.length > 0;

  return (
    <section
      id="revision-studio"
      data-testid="revision-studio"
      aria-labelledby={`${textareaId}-heading`}
      className="rounded-[28px] border border-[#0A0A0A] bg-white p-5 md:p-7"
    >
      {/* Header: band bridge + next target */}
      <div className="flex flex-col gap-5 border-b border-[#EDEDED] pb-6 md:flex-row md:items-end md:justify-between">
        <div className="space-y-2">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#6B6B6B]">
            Revision Studio · Sửa để nâng band
          </p>
          <h4
            id={`${textareaId}-heading`}
            className="text-2xl font-extrabold tracking-[-0.03em] text-[#0A0A0A]"
          >
            Revise to raise your band
          </h4>
          <p className="max-w-xl text-sm leading-relaxed text-[#0A0A0A]/70">
            {hasStructuredSidebar
              ? "Apply the examiner's fixes, swap in model paragraphs, tick off the checklist, then re-grade your revision to measure the gain."
              : 'Revise your essay based on Gemini’s feedback above, then re-grade to measure your band improvement.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div
            data-testid="band-bridge"
            className="inline-flex items-center gap-2 rounded-full bg-[#F6F6F6] px-4 py-2 text-sm font-bold tabular-nums text-[#0A0A0A]"
          >
            <span>Band {formatBand(result.overallBand)}</span>
            <span aria-hidden="true" className="text-[#6B6B6B]">
              →
            </span>
            <span>Band {formatBand(nextTarget)}</span>
            {gap > 0 && (
              <span className="rounded-full bg-[#0A0A0A] px-2 py-0.5 text-[11px] text-white">
                +{formatBand(gap)}
              </span>
            )}
          </div>
          <label htmlFor={bandSelectId} className="sr-only">
            Next target band
          </label>
          <select
            id={bandSelectId}
            data-testid="revision-target-select"
            value={formatBand(nextTarget)}
            onChange={(event) => setNextTarget(Number(event.target.value))}
            disabled={isRegrading}
            className="rounded-full border border-[#EDEDED] bg-white px-3 py-2 text-xs font-bold tabular-nums text-[#0A0A0A] hover:border-[#0A0A0A] focus:border-[#0A0A0A] focus:outline-none disabled:opacity-50"
          >
            {TARGET_BANDS.map((band) => (
              <option key={band} value={formatBand(band)}>
                Target {formatBand(band)}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div
        className={`mt-6 grid gap-6 ${
          hasStructuredSidebar ? 'lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]' : ''
        }`}
      >
        {/* LEFT: actionable fixes, rewrites, checklist (only shown in structured feedback mode) */}
        {hasStructuredSidebar && (
          <div className="space-y-6">
            {/* 1. Fix queue */}
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-bold tracking-tight text-[#0A0A0A]">
                  1 · Apply examiner fixes{' '}
                  <span className="font-medium text-[#6B6B6B]">
                    ({appliedCount}/{fixes.length})
                  </span>
                </p>
                {fixes.length > 0 && (
                  <button
                    type="button"
                    data-testid="apply-all-fixes"
                    onClick={applyAllFixes}
                    disabled={pendingCount === 0 || isRegrading}
                    className="rounded-full border border-[#0A0A0A] px-3 py-1 text-xs font-semibold text-[#0A0A0A] transition-colors hover:bg-[#0A0A0A] hover:text-white disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:text-[#0A0A0A]"
                  >
                    Apply all
                  </button>
                )}
              </div>

              {fixes.length === 0 ? (
                <p className="mt-2 text-xs text-[#6B6B6B]">
                  No inline fixes matched your text — use the checklist and rewrites below.
                </p>
              ) : (
                <ul className="mt-3 space-y-2.5">
                  {fixes.map((issue, idx) => {
                    const state = fixState(idx);
                    return (
                      <li
                        key={`${issue.quote}-${idx}`}
                        data-testid="revision-fix"
                        data-state={state}
                        className={`rounded-[20px] border p-4 transition-colors ${
                          state === 'applied'
                            ? 'border-[#CEE3D5] bg-[#EEF5F0]'
                            : 'border-[#EEEEEE] bg-[#F6F6F6]/60'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[#6B6B6B]">
                            {CATEGORY_LABELS[issue.category]}
                          </span>
                          {state === 'applied' ? (
                            <span className="text-xs font-semibold text-[#23533A]">Applied ✓</span>
                          ) : state === 'missing' ? (
                            <span className="text-xs font-medium text-[#6B6B6B]">
                              Edited manually
                            </span>
                          ) : (
                            <button
                              type="button"
                              data-testid="apply-fix"
                              onClick={() => applyFix(idx)}
                              disabled={isRegrading}
                              className="rounded-full bg-[#0A0A0A] px-3 py-1 text-[11px] font-semibold text-white hover:opacity-90 disabled:opacity-40"
                            >
                              Apply fix
                            </button>
                          )}
                        </div>
                        <p className="mt-2 text-sm text-[#7D2727] line-through decoration-[#7D2727]/50">
                          {issue.quote}
                        </p>
                        <p className="mt-1 text-sm font-semibold text-[#23533A]">
                          → {issue.suggestion}
                        </p>
                        <p className="mt-1.5 text-xs leading-relaxed text-[#6B6B6B]">
                          {issue.explanation}
                        </p>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            {/* 2. Paragraph rewrites */}
            {rewrites.length > 0 && (
              <div>
                <p className="text-sm font-bold tracking-tight text-[#0A0A0A]">
                  2 · Swap in Band {formatBand(targetBand)} paragraphs{' '}
                  <span className="font-medium text-[#6B6B6B]">({rewriteCount} used)</span>
                </p>
                <ul className="mt-3 space-y-2.5">
                  {rewrites.map((pf) => (
                    <li
                      key={pf.paragraph}
                      className="rounded-[20px] border border-[#EEEEEE] bg-white p-4"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex h-6 items-center rounded-full bg-[#0A0A0A] px-2 text-[11px] font-bold text-white">
                          ¶{pf.paragraph}
                        </span>
                        <button
                          type="button"
                          data-testid="apply-rewrite"
                          onClick={() => applyRewrite(pf.paragraph, pf.rewrite ?? '')}
                          disabled={isRegrading || paragraphCount < pf.paragraph}
                          className="rounded-full border border-[#EDEDED] bg-[#F6F6F6] px-3 py-1 text-[11px] font-semibold text-[#0A0A0A] hover:border-[#0A0A0A] disabled:opacity-40"
                        >
                          {appliedRewrites[pf.paragraph] ? 'Used ✓' : `Replace ¶${pf.paragraph}`}
                        </button>
                      </div>
                      <p className="mt-2 text-xs leading-relaxed text-[#0A0A0A]/80">{pf.rewrite}</p>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* 3. Target-band checklist */}
            {checklist.length > 0 && (
              <div>
                <p className="text-sm font-bold tracking-tight text-[#0A0A0A]">
                  {rewrites.length > 0 ? '3' : '2'} · Band {formatBand(nextTarget)} checklist{' '}
                  <span className="font-medium text-[#6B6B6B]">
                    ({checkedCount}/{checklist.length})
                  </span>
                </p>
                <ul className="mt-3 space-y-2">
                  {checklist.map((item) => (
                    <li key={item.id}>
                      <label className="flex cursor-pointer items-start gap-3 rounded-2xl px-2 py-1.5 hover:bg-[#F6F6F6]">
                        <input
                          type="checkbox"
                          checked={Boolean(checked[item.id])}
                          onChange={() =>
                            setChecked((prev) => ({ ...prev, [item.id]: !prev[item.id] }))
                          }
                          className="mt-0.5 h-4 w-4 shrink-0 accent-[#0A0A0A]"
                        />
                        <span className="text-xs leading-relaxed text-[#0A0A0A]">
                          <span className="font-semibold text-[#6B6B6B]">
                            {CRITERION_LABELS[item.key][task]}:{' '}
                          </span>
                          <span className={checked[item.id] ? 'text-[#6B6B6B] line-through' : ''}>
                            {item.step}
                          </span>
                        </span>
                      </label>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}

        {/* RIGHT: editable revision + re-grade */}
        <div className="flex flex-col rounded-[24px] border border-[#EEEEEE] bg-[#FAFAFA] p-4 md:p-5">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor={textareaId} className="text-sm font-bold tracking-tight text-[#0A0A0A]">
              Your revision
            </label>
            <button
              type="button"
              data-testid="reset-revision"
              onClick={resetRevision}
              disabled={!hasChanges || isRegrading}
              className="text-xs font-semibold text-[#0A0A0A] underline underline-offset-2 hover:opacity-75 disabled:no-underline disabled:opacity-40"
            >
              Reset to original
            </button>
          </div>

          <textarea
            id={textareaId}
            data-testid="revision-textarea"
            value={revision}
            onChange={(event) => setRevision(event.target.value)}
            disabled={isRegrading}
            rows={16}
            className="mt-3 w-full flex-1 resize-y rounded-xl border border-[#EDEDED] bg-white p-4 text-sm leading-relaxed text-[#0A0A0A] focus:border-[#0A0A0A] focus:outline-none disabled:opacity-60"
          />

          <div className="mt-3 flex flex-wrap items-center gap-3 text-xs tabular-nums">
            <span data-testid="revision-word-count" className="font-bold text-[#0A0A0A]">
              {wordCount} words
            </span>
            <span className="text-[#6B6B6B]">{paragraphCount} paragraphs</span>
            {wordCount < minWords && (
              <span className="rounded-full bg-[#F6F6F6] px-2.5 py-0.5 font-semibold text-[#6B6B6B]">
                {minWords - wordCount} more to {minWords} min
              </span>
            )}
            {hasChanges && (
              <span className="rounded-full bg-[#0A0A0A] px-2.5 py-0.5 font-semibold text-white">
                Revised
              </span>
            )}
          </div>

          {regradeError && (
            <div
              role="alert"
              className="mt-3 rounded-xl border border-[#0A0A0A] bg-white px-4 py-3 text-xs font-medium text-[#0A0A0A]"
            >
              <span className="font-bold">Re-grade unavailable: </span>
              {regradeError}
            </div>
          )}

          <button
            type="button"
            data-testid="regrade-button"
            onClick={() => onRegrade(revision.trim(), nextTarget)}
            disabled={isRegrading || !hasChanges || revision.trim().length === 0}
            className="mt-4 inline-flex items-center justify-center gap-2 rounded-full bg-[#0A0A0A] px-6 py-3 text-sm font-bold tracking-tight text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {isRegrading ? (
              <>
                <span
                  aria-hidden="true"
                  className="inline-block h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/35 border-t-white"
                />
                <span>Re-grading your revision...</span>
              </>
            ) : (
              <span>Re-grade revision for Band {formatBand(nextTarget)}</span>
            )}
          </button>
          {!hasChanges && (
            <p className="mt-2 text-center text-[11px] text-[#6B6B6B]">
              Make at least one change to unlock re-grading.
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
