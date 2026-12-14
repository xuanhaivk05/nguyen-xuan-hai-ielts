'use client';

import { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  CRITERION_KEYS,
  CRITERION_LABELS,
  type ActiveModuleId,
  type CriterionKey,
  type FeedbackPanelProps,
  type GradeResult,
  type IssueCategory,
} from '@/types/contracts';
import { FreeFormFeedbackView } from './FreeFormFeedbackView';
import { RevisionStudio } from './RevisionStudio';

export type MatchedIssueSpan = {
  id: string;
  start: number;
  end: number;
  issue: GradeResult['issues'][number];
};

export type EssaySegment =
  | { kind: 'text'; text: string; key: string }
  | { kind: 'highlight'; text: string; key: string; match: MatchedIssueSpan };

type SemanticTone = {
  bg: string;
  text: string;
  border: string;
  ringStroke: string;
  activeRing: string;
};

const TONE_GREEN: SemanticTone = {
  bg: 'bg-[#EEF5F0]',
  text: 'text-[#23533A]',
  border: 'border-[#CEE3D5]',
  ringStroke: '#23533A',
  activeRing: 'ring-[#23533A]',
};

const TONE_AMBER: SemanticTone = {
  bg: 'bg-[#F9F3E6]',
  text: 'text-[#7A5213]',
  border: 'border-[#E9D7B3]',
  ringStroke: '#7A5213',
  activeRing: 'ring-[#7A5213]',
};

const TONE_RED: SemanticTone = {
  bg: 'bg-[#F9ECEC]',
  text: 'text-[#7D2727]',
  border: 'border-[#E8C5C5]',
  ringStroke: '#7D2727',
  activeRing: 'ring-[#7D2727]',
};

function getBandTone(band: number, targetBand: number): SemanticTone {
  if (band >= targetBand || band >= 7.0) return TONE_GREEN;
  if (band >= 5.5) return TONE_AMBER;
  return TONE_RED;
}

function getCategoryTone(category: IssueCategory): SemanticTone {
  switch (category) {
    case 'grammar':
    case 'spelling':
    case 'punctuation':
      return TONE_RED;
    case 'vocabulary':
    case 'cohesion':
      return TONE_AMBER;
    case 'task':
      return TONE_GREEN;
  }
}

const CATEGORY_LABELS: Record<IssueCategory, string> = {
  grammar: 'Grammar',
  vocabulary: 'Vocabulary',
  cohesion: 'Cohesion',
  task: 'Task',
  spelling: 'Spelling',
  punctuation: 'Punctuation',
};

/**
 * Matches each issue.quote as an exact substring of essay, drops any issue whose quote
 * is missing, and resolves overlapping intervals deterministically.
 */
export function buildAnnotatedEssay(
  essay: string,
  issues: GradeResult['issues'],
): { segments: EssaySegment[]; matches: MatchedIssueSpan[] } {
  if (!essay) {
    return { segments: [], matches: [] };
  }

  const nextSearchOffsetByQuote = new Map<string, number>();
  const rawCandidates: MatchedIssueSpan[] = [];

  issues.forEach((issue, idx) => {
    const quote = issue.quote;
    if (!quote || quote.length === 0) return;

    const searchFrom = nextSearchOffsetByQuote.get(quote) ?? 0;
    let foundAt = essay.indexOf(quote, searchFrom);
    if (foundAt === -1 && searchFrom > 0) {
      foundAt = essay.indexOf(quote, 0);
    }
    if (foundAt === -1) {
      return;
    }

    nextSearchOffsetByQuote.set(quote, foundAt + quote.length);
    rawCandidates.push({
      id: `issue-${idx}-${foundAt}`,
      start: foundAt,
      end: foundAt + quote.length,
      issue,
    });
  });

  rawCandidates.sort((a, b) => {
    if (a.start !== b.start) return a.start - b.start;
    return b.end - b.start - (a.end - a.start);
  });

  const accepted: MatchedIssueSpan[] = [];
  let cursor = 0;
  for (const candidate of rawCandidates) {
    if (candidate.start >= cursor) {
      accepted.push(candidate);
      cursor = candidate.end;
    }
  }

  const segments: EssaySegment[] = [];
  let pos = 0;

  for (const match of accepted) {
    if (match.start > pos) {
      segments.push({
        kind: 'text',
        text: essay.slice(pos, match.start),
        key: `txt-${pos}-${match.start}`,
      });
    }
    segments.push({
      kind: 'highlight',
      text: essay.slice(match.start, match.end),
      key: match.id,
      match,
    });
    pos = match.end;
  }

  if (pos < essay.length) {
    segments.push({
      kind: 'text',
      text: essay.slice(pos),
      key: `txt-${pos}-${essay.length}`,
    });
  }

  return { segments, matches: accepted };
}

function getOrderedCriteria(criteria: GradeResult['criteria']): GradeResult['criteria'] {
  const byKey = new Map<CriterionKey, GradeResult['criteria'][number]>();
  for (const c of criteria) {
    byKey.set(c.key, c);
  }
  const ordered = CRITERION_KEYS.map((key) => byKey.get(key)).filter(
    (item): item is GradeResult['criteria'][number] => Boolean(item),
  );
  return ordered.length > 0 ? ordered : criteria;
}

function OverallBandRing({ band, targetBand }: { band: number; targetBand: number }) {
  const [animatedRatio, setAnimatedRatio] = useState(0);
  const clampedRatio = Math.min(1, Math.max(0, band / 9));
  const tone = getBandTone(band, targetBand);

  useEffect(() => {
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReducedMotion) {
      setAnimatedRatio(clampedRatio);
      return;
    }

    const frame = window.requestAnimationFrame(() => {
      setAnimatedRatio(clampedRatio);
    });
    return () => window.cancelAnimationFrame(frame);
  }, [clampedRatio]);

  const size = 136;
  const strokeWidth = 9;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - animatedRatio);

  return (
    <div
      className="relative inline-flex items-center justify-center"
      style={{ width: size, height: size }}
    >
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="-rotate-90"
        aria-hidden="true"
      >
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="#EDEDED"
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={tone.ringStroke}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          className="transition-[stroke-dashoffset] duration-700 ease-out motion-reduce:transition-none"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#6B6B6B]">
          Overall
        </span>
        <span
          data-testid="overall-band-value"
          className="mt-0.5 text-3xl font-extrabold tracking-tight text-[#0A0A0A]"
        >
          {band.toFixed(1)}
        </span>
        <span className="text-[11px] font-medium text-[#6B6B6B]">/ 9.0</span>
      </div>
    </div>
  );
}

function CriterionCard({
  criterion,
  task,
  targetBand,
}: {
  criterion: GradeResult['criteria'][number];
  task: ActiveModuleId;
  targetBand: number;
}) {
  const label = CRITERION_LABELS[criterion.key][task];
  const tone = getBandTone(criterion.band, targetBand);

  return (
    <article
      data-testid={`criterion-card-${criterion.key}`}
      className="flex flex-col justify-between rounded-[24px] border border-[#EEEEEE] bg-white p-6"
    >
      <div>
        <div className="flex items-start justify-between gap-3">
          <div>
            <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#6B6B6B]">
              {criterion.key}
            </span>
            <h4 className="mt-0.5 text-base font-bold tracking-tight text-[#0A0A0A]">{label}</h4>
          </div>
          <span
            className={`inline-flex shrink-0 items-center rounded-full border px-3 py-1 text-xs font-bold ${tone.bg} ${tone.text} ${tone.border}`}
          >
            Band {criterion.band.toFixed(1)}
          </span>
        </div>

        {criterion.strengths.length > 0 && (
          <div className="mt-4">
            <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[#6B6B6B]">
              Strengths
            </p>
            <ul className="mt-1.5 space-y-1 text-sm leading-relaxed text-[#0A0A0A]">
              {criterion.strengths.map((item, idx) => (
                <li key={idx} className="flex gap-2">
                  <span
                    className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#23533A]"
                    aria-hidden="true"
                  />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {criterion.weaknesses.length > 0 && (
          <div className="mt-4">
            <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[#6B6B6B]">
              Weaknesses
            </p>
            <ul className="mt-1.5 space-y-1 text-sm leading-relaxed text-[#0A0A0A]">
              {criterion.weaknesses.map((item, idx) => (
                <li key={idx} className="flex gap-2">
                  <span
                    className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#7A5213]"
                    aria-hidden="true"
                  />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {criterion.toReachTarget.length > 0 && (
        <div className="mt-5 rounded-2xl bg-[#F6F6F6] p-4">
          <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[#0A0A0A]">
            To reach Band {targetBand.toFixed(1)}
          </p>
          <ul className="mt-1.5 space-y-1 text-xs leading-relaxed text-[#0A0A0A]">
            {criterion.toReachTarget.map((step, idx) => (
              <li key={idx} className="flex gap-2">
                <span className="font-bold text-[#6B6B6B]">→</span>
                <span>{step}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </article>
  );
}

function formatDurationLabel(totalSeconds: number): string {
  const safe = Math.max(0, Math.round(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function FeedbackPanel({
  task,
  essay,
  targetBand,
  durationSeconds,
  result,
  onClose,
  onRegrade,
  isRegrading,
  regradeError,
  previousBand,
}: FeedbackPanelProps) {
  const panelHeadingId = useId();
  const inspectorRef = useRef<HTMLDivElement | null>(null);
  const [selectedMatchId, setSelectedMatchId] = useState<string | null>(null);
  const [openRewrites, setOpenRewrites] = useState<Record<number, boolean>>({});
  const bandDelta =
    typeof previousBand === 'number'
      ? Math.round((result.overallBand - previousBand) * 2) / 2
      : null;

  const scrollToRevision = () => {
    const el = typeof document !== 'undefined' ? document.getElementById('revision-studio') : null;
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const { segments, matches } = useMemo(
    () => buildAnnotatedEssay(essay, result.issues),
    [essay, result.issues],
  );

  useEffect(() => {
    setSelectedMatchId(null);
    setOpenRewrites({});
  }, [essay, result]);

  const activeMatchIndex = useMemo(
    () => (selectedMatchId ? matches.findIndex((m) => m.id === selectedMatchId) : -1),
    [matches, selectedMatchId],
  );
  const activeMatch = activeMatchIndex >= 0 ? matches[activeMatchIndex] : null;

  const orderedCriteria = useMemo(() => getOrderedCriteria(result.criteria), [result.criteria]);
  const hasFreeFormFeedback = Boolean(
    result.geminiFeedback && result.geminiFeedback.trim().length > 0,
  );

  const priorities = result.topPriorities.slice(0, 3);
  const overallTone = getBandTone(result.overallBand, targetBand);

  const handleSelectHighlight = (id: string) => {
    setSelectedMatchId((prev) => (prev === id ? prev : id));
    if (inspectorRef.current && typeof inspectorRef.current.scrollIntoView === 'function') {
      inspectorRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  };

  const toggleParagraphRewrite = (paragraphNumber: number) => {
    setOpenRewrites((prev) => ({
      ...prev,
      [paragraphNumber]: !prev[paragraphNumber],
    }));
  };

  return (
    <section
      data-testid="feedback-panel"
      aria-labelledby={panelHeadingId}
      className="space-y-8 rounded-[28px] border border-[#EEEEEE] bg-white p-6 text-[#0A0A0A] md:p-8"
    >
      {/* 1. Overall Band Ring + Summary Strip + Honest Disclaimer */}
      <div className="flex flex-col gap-6 border-b border-[#EDEDED] pb-7 md:flex-row md:items-center md:justify-between">
        <div className="flex flex-col items-start gap-6 sm:flex-row sm:items-center">
          <OverallBandRing band={result.overallBand} targetBand={targetBand} />
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#6B6B6B]">
                Examiner Assessment
              </span>
              <span className="rounded-full border border-[#EDEDED] bg-[#F6F6F6] px-2.5 py-0.5 text-[11px] font-medium text-[#0A0A0A]">
                {task === 'task1' ? 'Writing Task 1' : 'Writing Task 2'}
              </span>
              <span className="rounded-full border border-[#EDEDED] bg-[#F6F6F6] px-2.5 py-0.5 text-[11px] font-medium text-[#0A0A0A]">
                {result.wordCount} words
              </span>
              {typeof durationSeconds === 'number' && (
                <span
                  data-testid="feedback-duration-badge"
                  className="rounded-full border border-[#EDEDED] bg-[#F6F6F6] px-2.5 py-0.5 text-[11px] font-semibold tabular-nums text-[#0A0A0A]"
                >
                  ⏱ {formatDurationLabel(durationSeconds)}
                </span>
              )}
              <span
                className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${overallTone.bg} ${overallTone.text} ${overallTone.border}`}
              >
                Target Band {targetBand.toFixed(1)}
              </span>
            </div>
            <h3
              id={panelHeadingId}
              className="text-2xl font-extrabold tracking-tight text-[#0A0A0A]"
            >
              Band {result.overallBand.toFixed(1)} Diagnostic Report
            </h3>
            <p className="text-xs font-medium text-[#6B6B6B]">
              AI estimate, not an official IELTS score.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start md:self-center">
          {onRegrade && (
            <button
              type="button"
              data-testid="jump-to-revision"
              onClick={scrollToRevision}
              className="rounded-full bg-[#0A0A0A] px-4 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-90"
            >
              Revise to raise band ↓
            </button>
          )}
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="rounded-full border border-[#EDEDED] bg-[#F6F6F6] px-4 py-2 text-xs font-semibold text-[#0A0A0A] transition-colors hover:bg-[#EDEDED]"
            >
              Close Review
            </button>
          )}
        </div>
      </div>

      {/* Band delta after re-grading a revision */}
      {bandDelta !== null && typeof previousBand === 'number' && (
        <div
          role="status"
          data-testid="band-delta"
          className={`rounded-2xl border px-5 py-3.5 text-sm leading-relaxed ${
            bandDelta > 0
              ? 'border-[#CEE3D5] bg-[#EEF5F0] text-[#23533A]'
              : bandDelta < 0
                ? 'border-[#E8C5C5] bg-[#F9ECEC] text-[#7D2727]'
                : 'border-[#EEEEEE] bg-[#F6F6F6] text-[#0A0A0A]'
          }`}
        >
          <span className="font-bold">
            Revision result: Band {previousBand.toFixed(1)} → {result.overallBand.toFixed(1)}
            {bandDelta > 0
              ? ` (+${bandDelta.toFixed(1)})`
              : bandDelta < 0
                ? ` (${bandDelta.toFixed(1)})`
                : ' (no change)'}
          </span>
          <span>
            {' '}
            {bandDelta > 0
              ? '— your revision moved the needle. Keep iterating below.'
              : '— review the new highlights and try another revision.'}
          </span>
        </div>
      )}

      {/* Under-length / Length Note Alert */}
      {result.lengthNote && (
        <div
          role="note"
          data-testid="length-note-alert"
          className="rounded-2xl border border-[#E9D7B3] bg-[#F9F3E6] px-5 py-3.5 text-sm leading-relaxed text-[#7A5213]"
        >
          <span className="font-bold">Length Note: </span>
          {result.lengthNote}
        </div>
      )}

      {/* FREE-FORM GEMINI FEEDBACK MODE: 4-Criterion Score Strip + Unconstrained Gemini Commentary */}
      {hasFreeFormFeedback && (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {orderedCriteria.map((criterion) => {
              const label = CRITERION_LABELS[criterion.key][task];
              const tone = getBandTone(criterion.band, targetBand);
              return (
                <div
                  key={criterion.key}
                  data-testid={`criterion-card-${criterion.key}`}
                  className="flex flex-col justify-between rounded-[20px] border border-[#EEEEEE] bg-white p-4"
                >
                  <div>
                    <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#6B6B6B]">
                      {criterion.key}
                    </span>
                    <p className="mt-0.5 text-xs font-bold leading-snug text-[#0A0A0A]">{label}</p>
                  </div>
                  <div className="mt-3">
                    <span
                      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-extrabold ${tone.bg} ${tone.text} ${tone.border}`}
                    >
                      Band {criterion.band.toFixed(1)}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          <FreeFormFeedbackView content={result.geminiFeedback!} />

          {essay.trim().length > 0 && (
            <details className="rounded-[20px] border border-[#EEEEEE] bg-[#FAFAFA] p-5">
              <summary className="cursor-pointer list-none text-xs font-bold uppercase tracking-[0.12em] text-[#0A0A0A]">
                ▾ Xem lại bài viết đã nộp ({result.wordCount} words)
              </summary>
              <div
                data-testid="submitted-essay-review"
                className="mt-3 whitespace-pre-wrap rounded-2xl border border-[#EDEDED] bg-white p-4 text-sm leading-7 text-[#0A0A0A]"
              >
                {essay}
              </div>
            </details>
          )}
        </>
      )}

      {/* LEGACY STRUCTURED MODE (backward compatibility for older saved attempts) */}
      {!hasFreeFormFeedback && (
        <>
          {/* 2. Top 3 Priorities to Reach Target Band */}
          {priorities.length > 0 && (
            <div className="rounded-[24px] border border-[#EEEEEE] bg-[#F6F6F6] p-6">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#6B6B6B]">
                High-Leverage Action Plan
              </p>
              <h4 className="mt-1 text-lg font-bold tracking-tight text-[#0A0A0A]">
                Top 3 priorities to reach band {targetBand.toFixed(1)}
              </h4>
              <ol className="mt-4 grid gap-3 md:grid-cols-3">
                {priorities.map((priority, index) => (
                  <li
                    key={index}
                    className="flex flex-col gap-2 rounded-2xl border border-[#EEEEEE] bg-white p-4"
                  >
                    <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#0A0A0A] text-[11px] font-bold text-white">
                      {index + 1}
                    </span>
                    <p className="text-sm leading-relaxed text-[#0A0A0A]">{priority}</p>
                  </li>
                ))}
              </ol>
            </div>
          )}

          {/* 3. Four Official Criteria Cards */}
          <div>
            <div className="mb-4">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#6B6B6B]">
                Rubric Breakdown
              </p>
              <h4 className="mt-1 text-lg font-bold tracking-tight text-[#0A0A0A]">
                Four Official IELTS Criteria
              </h4>
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              {orderedCriteria.map((criterion) => (
                <CriterionCard
                  key={criterion.key}
                  criterion={criterion}
                  task={task}
                  targetBand={targetBand}
                />
              ))}
            </div>
          </div>

          {/* 4. Annotated Essay with Exact-Quote Inline Highlights + Fix Inspector */}
          <div className="space-y-4">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#6B6B6B]">
                  Inline Line-by-Line Audit
                </p>
                <h4 className="mt-1 text-lg font-bold tracking-tight text-[#0A0A0A]">
                  Annotated Essay ({matches.length}{' '}
                  {matches.length === 1 ? 'inline highlight' : 'inline highlights'})
                </h4>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-[11px]">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E8C5C5] bg-[#F9ECEC] px-2.5 py-0.5 font-medium text-[#7D2727]">
                  Grammar / Mechanics
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E9D7B3] bg-[#F9F3E6] px-2.5 py-0.5 font-medium text-[#7A5213]">
                  Vocabulary / Cohesion
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#CEE3D5] bg-[#EEF5F0] px-2.5 py-0.5 font-medium text-[#23533A]">
                  Task Coverage
                </span>
              </div>
            </div>

            <div className="grid gap-5 lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]">
              {/* Essay body with clickable inline spans */}
              <div
                data-testid="annotated-essay"
                className="rounded-[24px] border border-[#EEEEEE] bg-[#F6F6F6]/60 p-6 text-[15px] leading-8 whitespace-pre-wrap text-[#0A0A0A]"
              >
                {segments.map((segment) => {
                  if (segment.kind === 'text') {
                    return <span key={segment.key}>{segment.text}</span>;
                  }
                  const tone = getCategoryTone(segment.match.issue.category);
                  const isSelected = selectedMatchId === segment.match.id;

                  return (
                    <span
                      key={segment.key}
                      role="button"
                      tabIndex={0}
                      data-testid="essay-highlight"
                      aria-pressed={isSelected}
                      onClick={() => handleSelectHighlight(segment.match.id)}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter' || event.key === ' ') {
                          event.preventDefault();
                          handleSelectHighlight(segment.match.id);
                        }
                      }}
                      className={`cursor-pointer rounded-md border px-1 py-0.5 font-medium transition-shadow focus:outline-none ${tone.bg} ${tone.text} ${tone.border} ${
                        isSelected
                          ? `ring-2 ${tone.activeRing} ring-offset-1`
                          : 'hover:brightness-95'
                      }`}
                    >
                      {segment.text}
                    </span>
                  );
                })}
              </div>

              {/* Click-to-reveal Suggestion & Rationale Inspector */}
              <div
                ref={inspectorRef}
                data-testid="highlight-inspector"
                className="flex flex-col justify-between rounded-[24px] border border-[#EEEEEE] bg-white p-6"
              >
                {activeMatch ? (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${getCategoryTone(activeMatch.issue.category).bg} ${getCategoryTone(activeMatch.issue.category).text} ${getCategoryTone(activeMatch.issue.category).border}`}
                      >
                        {CATEGORY_LABELS[activeMatch.issue.category]}
                      </span>
                      <span className="text-xs font-medium text-[#6B6B6B]">
                        Issue {activeMatchIndex + 1} of {matches.length}
                      </span>
                    </div>

                    <div className="space-y-2 rounded-2xl bg-[#F6F6F6] p-4">
                      <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[#6B6B6B]">
                        Original Quote
                      </p>
                      <p className="text-sm font-medium text-[#7D2727] line-through decoration-[#7D2727]/50">
                        {activeMatch.issue.quote}
                      </p>
                    </div>

                    <div className="space-y-2 rounded-2xl border border-[#CEE3D5] bg-[#EEF5F0] p-4">
                      <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[#23533A]">
                        Suggested Upgrade
                      </p>
                      <p
                        data-testid="active-issue-suggestion"
                        className="text-sm font-semibold text-[#23533A]"
                      >
                        {activeMatch.issue.suggestion}
                      </p>
                    </div>

                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[#6B6B6B]">
                        Examiner Explanation
                      </p>
                      <p className="mt-1 text-sm leading-relaxed text-[#0A0A0A]">
                        {activeMatch.issue.explanation}
                      </p>
                    </div>

                    {matches.length > 1 && (
                      <div className="flex items-center justify-between border-t border-[#EDEDED] pt-4">
                        <button
                          type="button"
                          onClick={() =>
                            handleSelectHighlight(
                              matches[(activeMatchIndex - 1 + matches.length) % matches.length].id,
                            )
                          }
                          className="rounded-full border border-[#EDEDED] px-3 py-1 text-xs font-semibold text-[#0A0A0A] hover:bg-[#F6F6F6]"
                        >
                          ← Previous
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            handleSelectHighlight(
                              matches[(activeMatchIndex + 1) % matches.length].id,
                            )
                          }
                          className="rounded-full border border-[#EDEDED] px-3 py-1 text-xs font-semibold text-[#0A0A0A] hover:bg-[#F6F6F6]"
                        >
                          Next →
                        </button>
                      </div>
                    )}
                  </div>
                ) : matches.length > 0 ? (
                  <div className="flex h-full flex-col justify-center space-y-3 py-6 text-center">
                    <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#6B6B6B]">
                      Annotation Inspector
                    </p>
                    <p className="text-sm leading-relaxed text-[#6B6B6B]">
                      Click any highlighted phrase in your essay to inspect the examiner&apos;s
                      suggested fix and explanation.
                    </p>
                  </div>
                ) : (
                  <div className="flex h-full flex-col justify-center space-y-2 py-6 text-center">
                    <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#6B6B6B]">
                      No Inline Quotes Matched
                    </p>
                    <p className="text-sm leading-relaxed text-[#6B6B6B]">
                      Review the criterion cards and paragraph commentary below for detailed
                      feedback.
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* 5. Vocabulary Upgrades */}
          {result.vocabularyUpgrades.length > 0 && (
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#6B6B6B]">
                Lexical Precision
              </p>
              <h4 className="mt-1 text-lg font-bold tracking-tight text-[#0A0A0A]">
                Vocabulary Upgrades
              </h4>
              <div className="mt-4 grid gap-4 md:grid-cols-2">
                {result.vocabularyUpgrades.map((upgrade, index) => (
                  <div
                    key={`${upgrade.original}-${index}`}
                    className="rounded-[22px] border border-[#EEEEEE] bg-[#F6F6F6]/70 p-5"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full border border-[#EDEDED] bg-white px-3 py-1 text-xs font-medium text-[#6B6B6B] line-through">
                        {upgrade.original}
                      </span>
                      <span className="text-xs font-bold text-[#6B6B6B]">→</span>
                      {upgrade.alternatives.map((alt, altIdx) => (
                        <span
                          key={`${alt}-${altIdx}`}
                          className="rounded-full border border-[#CEE3D5] bg-[#EEF5F0] px-3 py-1 text-xs font-semibold text-[#23533A]"
                        >
                          {alt}
                        </span>
                      ))}
                    </div>
                    <p className="mt-3 text-xs leading-relaxed text-[#6B6B6B]">{upgrade.note}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 6. Paragraph-by-Paragraph Comments */}
          {result.paragraphFeedback.length > 0 && (
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#6B6B6B]">
                Structural Progression
              </p>
              <h4 className="mt-1 text-lg font-bold tracking-tight text-[#0A0A0A]">
                Paragraph-by-Paragraph Examiner Notes
              </h4>
              <div className="mt-4 space-y-3">
                {result.paragraphFeedback.map((pf) => {
                  const isOpen = Boolean(openRewrites[pf.paragraph]);
                  return (
                    <div
                      key={pf.paragraph}
                      className="rounded-[22px] border border-[#EEEEEE] bg-white p-5"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="flex items-start gap-3">
                          <span className="inline-flex h-7 shrink-0 items-center justify-center rounded-full bg-[#0A0A0A] px-2.5 text-xs font-bold text-white">
                            ¶{pf.paragraph}
                          </span>
                          <p className="text-sm leading-relaxed text-[#0A0A0A]">{pf.comment}</p>
                        </div>
                        {pf.rewrite && (
                          <button
                            type="button"
                            onClick={() => toggleParagraphRewrite(pf.paragraph)}
                            aria-expanded={isOpen}
                            className="shrink-0 rounded-full border border-[#EDEDED] bg-[#F6F6F6] px-3 py-1 text-xs font-semibold text-[#0A0A0A] transition-colors hover:bg-[#EDEDED]"
                          >
                            {isOpen ? 'Hide Band-up rewrite' : 'View Band-up rewrite'}
                          </button>
                        )}
                      </div>
                      {pf.rewrite && isOpen && (
                        <div className="mt-4 rounded-2xl border border-[#EDEDED] bg-[#F6F6F6] p-4 text-sm leading-relaxed text-[#0A0A0A]">
                          <p className="mb-1 text-[11px] font-semibold uppercase tracking-[0.1em] text-[#6B6B6B]">
                            Band {targetBand.toFixed(1)} Paragraph Rewrite
                          </p>
                          <p>{pf.rewrite}</p>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* 7. Band-Up Sample Paragraph */}
          {result.bandUpSample && (
            <div className="rounded-[24px] border border-[#EEEEEE] bg-[#F6F6F6] p-6">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#6B6B6B]">
                Model Benchmark Specimen · Band {targetBand.toFixed(1)}
              </p>
              <h4 className="mt-1 text-lg font-bold tracking-tight text-[#0A0A0A]">
                Band-Up Sample Paragraph
              </h4>
              <blockquote className="mt-3 border-l-2 border-[#0A0A0A] pl-4 text-sm leading-relaxed text-[#0A0A0A]">
                {result.bandUpSample}
              </blockquote>
            </div>
          )}
        </>
      )}

      {/* 8. Revise-to-raise-band studio (only in the live workspace) */}
      {onRegrade && (
        <RevisionStudio
          task={task}
          essay={essay}
          targetBand={targetBand}
          result={result}
          onRegrade={onRegrade}
          isRegrading={isRegrading}
          regradeError={regradeError}
        />
      )}

      {/* Footer Rubric Note */}
      <div className="border-t border-[#EDEDED] pt-4 text-xs text-[#6B6B6B]">
        Evaluated against official IELTS Writing Band Descriptors (TA/TR, CC, LR, GRA).
      </div>
    </section>
  );
}
