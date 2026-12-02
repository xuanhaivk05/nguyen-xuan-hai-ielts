'use client';

import { useEffect, useMemo, useState } from 'react';
import { UI_COPY } from '@/lib/i18n/uiCopy';
import { useStudioStore } from '@/store/studioStore';
import {
  COLLOCATION_FUNCTIONS,
  COLLOCATION_LEVELS,
  type CollocationFunction,
  type CollocationItem,
  type CollocationLevel,
} from '@/types/contracts';
import { FlashcardModal } from './FlashcardModal';

export interface CollocationDeckProps {
  subThemes: readonly string[];
  collocations: readonly CollocationItem[];
  savedIds: readonly string[];
  pinnedIds: readonly string[];
  hiddenIds: readonly string[];
  highlightedCollocationId: string | null;
  activeSubTheme: string;
  onSubThemeChange: (subTheme: string) => void;
  onToggleSave: (id: string) => void;
  onTogglePin: (id: string) => void;
  onReportUnnatural: (id: string) => void;
  onGenerateMore: (subTheme?: string) => void;
  isGeneratingMore: boolean;
}

export function CollocationDeck({
  subThemes,
  collocations,
  savedIds,
  pinnedIds,
  hiddenIds,
  highlightedCollocationId,
  activeSubTheme,
  onSubThemeChange,
  onToggleSave,
  onTogglePin,
  onReportUnnatural,
  onGenerateMore,
  isGeneratingMore,
}: CollocationDeckProps) {
  const uiLocale = useStudioStore((s) => s.uiLocale);
  const t = UI_COPY[uiLocale];

  const [selectedLevel, setSelectedLevel] = useState<CollocationLevel | 'all'>('all');
  const [selectedFunction, setSelectedFunction] = useState<CollocationFunction | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [savedOnly, setSavedOnly] = useState(false);
  const [showVietnamese, setShowVietnamese] = useState(false);
  const [flashcardsOpen, setFlashcardsOpen] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    if (uiLocale === 'vi') {
      setShowVietnamese(true);
    }
  }, [uiLocale]);

  const savedSet = useMemo(() => new Set(savedIds), [savedIds]);
  const pinnedSet = useMemo(() => new Set(pinnedIds), [pinnedIds]);
  const hiddenSet = useMemo(() => new Set(hiddenIds), [hiddenIds]);

  const visibleCollocations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return collocations.filter((item) => {
      if (hiddenSet.has(item.id)) return false;
      if (activeSubTheme !== 'all' && item.subTheme !== activeSubTheme) return false;
      if (selectedLevel !== 'all' && item.level !== selectedLevel) return false;
      if (selectedFunction !== 'all' && item.functionTag !== selectedFunction) return false;
      if (savedOnly && !savedSet.has(item.id)) return false;
      if (q) {
        const hay =
          `${item.phrase} ${item.meaningEn} ${item.meaningVi ?? ''} ${item.example}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    activeSubTheme,
    collocations,
    hiddenSet,
    savedOnly,
    savedSet,
    searchQuery,
    selectedFunction,
    selectedLevel,
  ]);

  const handleCopy = async (item: CollocationItem) => {
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(`${item.phrase} — ${item.example}`);
      }
      setCopiedId(item.id);
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === item.id ? null : prev));
      }, 1500);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  return (
    <div data-testid="collocation-deck" className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow-label">Step 01 · Topic Lexicon</p>
          <h3 className="mt-1 text-xl font-extrabold tracking-[-0.02em] text-[#0A0A0A]">
            {t.lab.collocationDeckTitle} ({visibleCollocations.length})
          </h3>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            data-testid="lab-vi-toggle"
            aria-pressed={showVietnamese}
            onClick={() => setShowVietnamese((v) => !v)}
            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              showVietnamese
                ? 'bg-[#0A0A0A] text-white'
                : 'border border-[#EDEDED] bg-[#F6F6F6] text-[#0A0A0A] hover:border-[#0A0A0A]'
            }`}
          >
            {t.lab.viGlossToggle}
          </button>

          <button
            type="button"
            data-testid="lab-saved-filter"
            aria-pressed={savedOnly}
            onClick={() => setSavedOnly((s) => !s)}
            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              savedOnly
                ? 'bg-[#0A0A0A] text-white'
                : 'border border-[#EDEDED] bg-[#F6F6F6] text-[#0A0A0A] hover:border-[#0A0A0A]'
            }`}
          >
            {t.lab.myList} ({savedIds.length})
          </button>

          <button
            type="button"
            data-testid="lab-flashcard-toggle"
            disabled={visibleCollocations.length === 0}
            onClick={() => setFlashcardsOpen(true)}
            className="rounded-full border border-[#0A0A0A] bg-white px-3.5 py-1.5 text-xs font-bold text-[#0A0A0A] transition-colors hover:bg-[#0A0A0A] hover:text-white disabled:opacity-40"
          >
            {t.lab.flashcardReview}
          </button>

          <button
            type="button"
            data-testid="lab-more-collocations-btn"
            disabled={isGeneratingMore}
            onClick={() => onGenerateMore(activeSubTheme === 'all' ? undefined : activeSubTheme)}
            className="rounded-full bg-[#0A0A0A] px-3.5 py-1.5 text-xs font-bold text-white hover:opacity-90 disabled:opacity-50"
          >
            {isGeneratingMore ? t.lab.generating : t.lab.moreCollocations}
          </button>
        </div>
      </div>

      {/* Sub-theme Pill Strip + Search / Level / Function Filters */}
      <div className="space-y-3 rounded-[24px] border border-[#EEEEEE] bg-[#FAFAFA] p-4">
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => onSubThemeChange('all')}
            className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
              activeSubTheme === 'all'
                ? 'bg-[#0A0A0A] text-white'
                : 'border border-[#E6E6E6] bg-white text-[#6B6B6B] hover:text-[#0A0A0A]'
            }`}
          >
            All sub-themes
          </button>
          {subThemes.map((st) => (
            <button
              key={st}
              type="button"
              data-testid={`subtheme-chip-${st}`}
              onClick={() => onSubThemeChange(st)}
              className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                activeSubTheme === st
                  ? 'bg-[#0A0A0A] text-white'
                  : 'border border-[#E6E6E6] bg-white text-[#6B6B6B] hover:text-[#0A0A0A]'
              }`}
            >
              {st}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          <input
            type="search"
            data-testid="lab-collocation-search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search phrase, meaning, or example..."
            aria-label="Search collocations"
            className="rounded-full border border-[#E6E6E6] bg-white px-4 py-1.5 text-xs text-[#0A0A0A] placeholder:text-[#6B6B6B] focus:border-[#0A0A0A] focus:outline-none"
          />

          <select
            aria-label="Filter by band level"
            data-testid="lab-level-filter"
            value={selectedLevel}
            onChange={(e) => setSelectedLevel(e.target.value as CollocationLevel | 'all')}
            className="rounded-full border border-[#E6E6E6] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#0A0A0A] focus:border-[#0A0A0A] focus:outline-none"
          >
            <option value="all">All band levels (6.0 – 8.0+)</option>
            {COLLOCATION_LEVELS.map((lvl) => (
              <option key={lvl} value={lvl}>
                Band {lvl}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by rhetorical function"
            data-testid="lab-function-filter"
            value={selectedFunction}
            onChange={(e) => setSelectedFunction(e.target.value as CollocationFunction | 'all')}
            className="rounded-full border border-[#E6E6E6] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#0A0A0A] focus:border-[#0A0A0A] focus:outline-none"
          >
            <option value="all">All functions</option>
            {COLLOCATION_FUNCTIONS.map((fn) => (
              <option key={fn} value={fn}>
                Function: {fn}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Collocation Cards Grid */}
      {visibleCollocations.length === 0 ? (
        <div className="rounded-[24px] border border-[#EEEEEE] bg-white p-8 text-center text-sm text-[#6B6B6B]">
          No collocations match the current filters. Reset filters or generate additional drafts.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
          {visibleCollocations.map((item) => {
            const isSaved = savedSet.has(item.id);
            const isPinned = pinnedSet.has(item.id);
            const isHighlighted = highlightedCollocationId === item.id;

            return (
              <article
                key={item.id}
                id={`collocation-card-${item.id}`}
                data-testid="collocation-card"
                data-collocation-id={item.id}
                className={`flex flex-col justify-between rounded-[24px] border bg-white p-5 transition-all duration-300 ${
                  isHighlighted
                    ? 'border-[#0A0A0A] ring-2 ring-[#0A0A0A]'
                    : 'border-[#EEEEEE] hover:border-[#CCCCCC]'
                }`}
              >
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-1.5 text-[11px]">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded-full bg-[#0A0A0A] px-2.5 py-0.5 font-bold text-white">
                        {item.level}
                      </span>
                      <span className="rounded-full border border-[#EEEEEE] bg-[#F6F6F6] px-2.5 py-0.5 font-medium text-[#6B6B6B]">
                        {item.pattern}
                      </span>
                      {item.functionTag && (
                        <span className="rounded-full border border-[#EEEEEE] px-2 py-0.5 font-medium text-[#6B6B6B]">
                          {item.functionTag}
                        </span>
                      )}
                    </div>

                    {!item.reviewed && (
                      <span
                        data-testid="ai-draft-badge"
                        className="rounded-full border border-[#0A0A0A]/30 bg-[#F6F6F6] px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.08em] text-[#0A0A0A]"
                      >
                        AI draft
                      </span>
                    )}
                  </div>

                  <h4 className="mt-2.5 text-base font-extrabold tracking-tight text-[#0A0A0A]">
                    {item.phrase}
                  </h4>
                  <p className="mt-1 text-xs font-medium text-[#0A0A0A]/80">{item.meaningEn}</p>
                  {showVietnamese && item.meaningVi && (
                    <p
                      data-testid="collocation-vi-gloss"
                      className="mt-1 text-xs font-semibold text-[#6B6B6B]"
                    >
                      VN: {item.meaningVi}
                    </p>
                  )}
                  <p className="mt-2.5 rounded-xl bg-[#FAFAFA] p-3 text-xs leading-relaxed text-[#0A0A0A]/80">
                    “{item.example}”
                  </p>
                </div>

                <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-[#F1F1F1] pt-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      data-testid={`save-collocation-${item.id}`}
                      onClick={() => onToggleSave(item.id)}
                      className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                        isSaved
                          ? 'bg-[#0A0A0A] text-white'
                          : 'border border-[#E6E6E6] bg-white text-[#0A0A0A] hover:border-[#0A0A0A]'
                      }`}
                    >
                      {isSaved ? t.lab.saved : t.lab.saveToList}
                    </button>

                    <button
                      type="button"
                      data-testid={`pin-collocation-${item.id}`}
                      onClick={() => onTogglePin(item.id)}
                      className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                        isPinned
                          ? 'bg-[#0A0A0A] text-white'
                          : 'border border-[#E6E6E6] bg-[#F6F6F6] text-[#0A0A0A] hover:border-[#0A0A0A]'
                      }`}
                    >
                      {isPinned ? t.lab.pinned : t.lab.pin}
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleCopy(item)}
                      className="rounded-full border border-[#E6E6E6] bg-white px-2.5 py-1 text-[11px] font-medium text-[#6B6B6B] hover:text-[#0A0A0A]"
                    >
                      {copiedId === item.id ? t.lab.copied : t.lab.copy}
                    </button>
                  </div>

                  {!item.reviewed && (
                    <button
                      type="button"
                      data-testid="report-unnatural-btn"
                      onClick={() => onReportUnnatural(item.id)}
                      className="text-[11px] font-medium text-[#6B6B6B] underline underline-offset-2 hover:text-[#0A0A0A]"
                    >
                      {t.lab.reportUnnatural}
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {flashcardsOpen && (
        <FlashcardModal
          items={visibleCollocations}
          showVietnamese={showVietnamese}
          onClose={() => setFlashcardsOpen(false)}
        />
      )}
    </div>
  );
}
