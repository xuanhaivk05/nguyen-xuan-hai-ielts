'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { FeedbackPanel } from '@/features/feedback/FeedbackPanel';
import { ATTEMPTS_UPDATED_EVENT, deleteAttempt, listAttempts } from '@/lib/storage/attempts-store';
import type { ProgressHistoryProps, SavedAttempt } from '@/types/contracts';

type FilterMode = 'all' | 'task1' | 'task2';

function formatAttemptDuration(seconds: number): string {
  const safe = Math.max(0, Math.round(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function formatAttemptDate(iso: string): string {
  const parsed = Date.parse(iso);
  if (Number.isNaN(parsed)) return iso;
  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(new Date(parsed));
}

function getBandBadgeClasses(band: number, targetBand: number): string {
  if (band >= targetBand || band >= 7.0) {
    return 'border-[#CEE3D5]/30 bg-[#EEF5F0] text-[#23533A]';
  }
  if (band >= 5.5) {
    return 'border-[#E9D7B3]/30 bg-[#F9F3E6] text-[#7A5213]';
  }
  return 'border-[#E8C5C5]/30 bg-[#F9ECEC] text-[#7D2727]';
}

function BandTrajectoryBars({ attempts }: { attempts: SavedAttempt[] }) {
  // Display chronological progression (oldest -> newest) for up to 12 most recent attempts
  const chronological = useMemo(() => [...attempts].slice(0, 12).reverse(), [attempts]);

  if (chronological.length === 0) {
    return (
      <div className="flex h-12 items-end gap-1.5 opacity-35" aria-hidden="true">
        {[28, 40, 34, 52, 46, 62].map((heightPct, idx) => (
          <span
            key={idx}
            className="w-2.5 rounded-t-sm bg-white/25"
            style={{ height: `${heightPct}%` }}
          />
        ))}
      </div>
    );
  }

  return (
    <div
      data-testid="band-trajectory-chart"
      className="flex h-12 items-end gap-1.5"
      aria-label={`Band progression across ${chronological.length} recent attempts`}
    >
      {chronological.map((item, idx) => {
        const heightPct = Math.max(16, Math.round((item.result.overallBand / 9) * 100));
        const isLatest = idx === chronological.length - 1;
        return (
          <div
            key={item.id}
            title={`${formatAttemptDate(item.createdAt)}: Band ${item.result.overallBand.toFixed(1)}`}
            className={`w-3 rounded-t-sm transition-opacity ${
              isLatest ? 'bg-white' : 'bg-white/40 hover:bg-white/70'
            }`}
            style={{ height: `${heightPct}%` }}
          />
        );
      })}
    </div>
  );
}

export function ProgressHistory({
  attempts: externalAttempts,
  refreshToken,
  onSelectAttempt,
}: ProgressHistoryProps) {
  const [storedAttempts, setStoredAttempts] = useState<SavedAttempt[]>([]);
  const [filter, setFilter] = useState<FilterMode>('all');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const reloadStoredAttempts = useCallback(async () => {
    const loaded = await listAttempts();
    setStoredAttempts(loaded);
  }, []);

  useEffect(() => {
    if (externalAttempts !== undefined) return;
    void reloadStoredAttempts();
  }, [externalAttempts, refreshToken, reloadStoredAttempts]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleUpdated = () => {
      if (externalAttempts === undefined) {
        void reloadStoredAttempts();
      }
    };
    window.addEventListener(ATTEMPTS_UPDATED_EVENT, handleUpdated);
    return () => {
      window.removeEventListener(ATTEMPTS_UPDATED_EVENT, handleUpdated);
    };
  }, [externalAttempts, reloadStoredAttempts]);

  const allAttempts = useMemo(() => {
    const source = externalAttempts ?? storedAttempts;
    return [...source].sort((a, b) => {
      const timeA = Date.parse(a.createdAt);
      const timeB = Date.parse(b.createdAt);
      if (!Number.isNaN(timeA) && !Number.isNaN(timeB) && timeB !== timeA) {
        return timeB - timeA;
      }
      return b.createdAt.localeCompare(a.createdAt);
    });
  }, [externalAttempts, storedAttempts]);

  const filteredAttempts = useMemo(() => {
    if (filter === 'all') return allAttempts;
    return allAttempts.filter((attempt) => attempt.task === filter);
  }, [allAttempts, filter]);

  const stats = useMemo(() => {
    const total = allAttempts.length;
    if (total === 0) {
      return {
        total: 0,
        average: null as number | null,
        highest: null as number | null,
      };
    }
    const sum = allAttempts.reduce((acc, item) => acc + item.result.overallBand, 0);
    const highest = allAttempts.reduce((max, item) => Math.max(max, item.result.overallBand), 0);
    return {
      total,
      average: sum / total,
      highest,
    };
  }, [allAttempts]);

  const handleToggleAttempt = (attempt: SavedAttempt) => {
    setExpandedId((prev) => {
      const next = prev === attempt.id ? null : attempt.id;
      if (next !== null) {
        onSelectAttempt?.(attempt);
      }
      return next;
    });
  };

  const handleDelete = async (id: string) => {
    if (expandedId === id) {
      setExpandedId(null);
    }
    await deleteAttempt(id);
    if (externalAttempts === undefined) {
      await reloadStoredAttempts();
    }
  };

  return (
    <section
      data-testid="progress-history"
      className="relative overflow-hidden rounded-[28px] border border-white/10 bg-gradient-to-br from-[#0A0A0A] via-[#111111] to-[#1A1A1A] p-7 text-white md:p-11"
    >
      {/* Faint concentric architectural SVG arc hairlines (0.07 opacity) */}
      <svg
        aria-hidden="true"
        viewBox="0 0 900 500"
        fill="none"
        className="pointer-events-none absolute -top-20 -right-24 h-[520px] w-[820px] select-none"
      >
        <circle cx="760" cy="80" r="140" stroke="white" strokeOpacity="0.07" strokeWidth="1" />
        <circle cx="760" cy="80" r="240" stroke="white" strokeOpacity="0.07" strokeWidth="1" />
        <circle cx="760" cy="80" r="350" stroke="white" strokeOpacity="0.07" strokeWidth="1" />
        <circle cx="760" cy="80" r="470" stroke="white" strokeOpacity="0.07" strokeWidth="1" />
        <circle cx="760" cy="80" r="600" stroke="white" strokeOpacity="0.07" strokeWidth="1" />
      </svg>

      <div className="relative z-10 space-y-8">
        {/* Header + Filter Pills */}
        <div className="flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-white/60">
              Progress History
            </p>
            <h2 className="mt-2 text-2xl font-extrabold tracking-tight text-white md:text-3xl">
              Writing Band Trajectory
            </h2>
          </div>

          <div
            role="tablist"
            aria-label="Filter attempts by task"
            className="inline-flex self-start rounded-full border border-white/10 bg-white/5 p-1"
          >
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'task1', label: 'Task 1' },
                { id: 'task2', label: 'Task 2' },
              ] as const
            ).map((tab) => {
              const isSelected = filter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => setFilter(tab.id)}
                  className={`rounded-full px-4 py-1.5 text-xs font-semibold transition-colors ${
                    isSelected
                      ? 'bg-white text-[#0A0A0A]'
                      : 'bg-white/10 text-white/80 hover:bg-white/15 hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* KPI Strip + Monochrome Band Trajectory Sparkline */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-white/55">
              Total Attempts
            </p>
            <p
              data-testid="kpi-total-attempts"
              className="mt-2 text-3xl font-extrabold tracking-tight text-white"
            >
              {stats.total}
            </p>
          </div>

          <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-white/55">
              Average Band
            </p>
            <p
              data-testid="kpi-average-band"
              className="mt-2 text-3xl font-extrabold tracking-tight text-white"
            >
              {stats.average !== null ? stats.average.toFixed(1) : '—'}
            </p>
          </div>

          <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-white/55">
              Highest Band
            </p>
            <p
              data-testid="kpi-highest-band"
              className="mt-2 text-3xl font-extrabold tracking-tight text-white"
            >
              {stats.highest !== null ? stats.highest.toFixed(1) : '—'}
            </p>
          </div>

          <div className="flex flex-col justify-between rounded-2xl border border-white/10 bg-white/[0.04] p-5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-white/55">
              Recent Progression
            </p>
            <div className="mt-2">
              <BandTrajectoryBars attempts={allAttempts} />
            </div>
          </div>
        </div>

        {/* Attempt List or Empty State */}
        {allAttempts.length === 0 ? (
          <div
            data-testid="history-empty-state"
            className="rounded-[24px] border border-dashed border-white/15 bg-white/[0.03] px-6 py-12 text-center"
          >
            <p className="mx-auto max-w-xl text-sm leading-relaxed text-white/75">
              No graded essays yet — complete a Task 1 or Task 2 response above to track your band
              trajectory.
            </p>
          </div>
        ) : filteredAttempts.length === 0 ? (
          <div className="rounded-[24px] border border-dashed border-white/15 bg-white/[0.03] px-6 py-10 text-center">
            <p className="text-sm text-white/70">
              No saved {filter === 'task1' ? 'Task 1' : 'Task 2'} essays yet. Switch filter to
              &ldquo;All&rdquo; to inspect other attempts.
            </p>
          </div>
        ) : (
          <ul className="space-y-4">
            {filteredAttempts.map((attempt) => {
              const isExpanded = expandedId === attempt.id;
              return (
                <li
                  key={attempt.id}
                  data-testid="history-attempt-item"
                  className="rounded-[24px] border border-white/12 bg-white/[0.04] transition-colors hover:border-white/25"
                >
                  <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
                    <button
                      type="button"
                      onClick={() => handleToggleAttempt(attempt)}
                      aria-expanded={isExpanded}
                      className="flex-1 text-left focus:outline-none"
                    >
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="rounded-full bg-white px-2.5 py-0.5 font-bold text-[#0A0A0A]">
                          {attempt.task === 'task1' ? 'Task 1' : 'Task 2'}
                        </span>
                        <span className="rounded-full border border-white/15 bg-white/10 px-2.5 py-0.5 font-medium text-white/85">
                          {attempt.topicOrTypeLabel || attempt.subtype}
                        </span>
                        <span className="text-white/55">
                          {formatAttemptDate(attempt.createdAt)}
                        </span>
                        <span className="text-white/45">·</span>
                        <span className="text-white/65">{attempt.result.wordCount} words</span>
                        {typeof attempt.durationSeconds === 'number' && (
                          <>
                            <span className="text-white/45">·</span>
                            <span
                              data-testid="history-attempt-duration"
                              className="tabular-nums text-white/75"
                            >
                              ⏱ {formatAttemptDuration(attempt.durationSeconds)}
                            </span>
                          </>
                        )}
                      </div>
                      <p className="mt-2.5 line-clamp-2 text-sm leading-relaxed text-white/90">
                        {attempt.prompt}
                      </p>
                    </button>

                    <div className="flex shrink-0 items-center gap-3 self-end sm:self-center">
                      <button
                        type="button"
                        onClick={() => handleToggleAttempt(attempt)}
                        className={`rounded-full border px-3.5 py-1.5 text-xs font-extrabold ${getBandBadgeClasses(
                          attempt.result.overallBand,
                          attempt.targetBand,
                        )}`}
                      >
                        Band {attempt.result.overallBand.toFixed(1)}
                      </button>

                      <button
                        type="button"
                        onClick={() => void handleDelete(attempt.id)}
                        aria-label={`Delete attempt from ${formatAttemptDate(attempt.createdAt)}`}
                        className="rounded-full border border-white/15 bg-transparent px-3 py-1.5 text-xs font-medium text-white/60 transition-colors hover:border-white/35 hover:text-white"
                      >
                        Delete
                      </button>
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="border-t border-white/10 p-4 md:p-6">
                      <FeedbackPanel
                        task={attempt.task}
                        essay={attempt.essay}
                        targetBand={attempt.targetBand}
                        durationSeconds={attempt.durationSeconds}
                        result={attempt.result}
                        onClose={() => setExpandedId(null)}
                      />
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}
