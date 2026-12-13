'use client';

import { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { useReducedMotionPreference } from '@/components/ui/useReducedMotionPreference';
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

const WORDS_PER_SPREAD = 8;
const WORDS_PER_LEAF = 4;

export interface CollocationDeckProps {
  subThemes: readonly string[];
  collocations: readonly CollocationItem[];
  pinnedIds: readonly string[];
  hiddenIds: readonly string[];
  highlightedCollocationId: string | null;
  activeSubTheme: string;
  onSubThemeChange: (subTheme: string) => void;
  onTogglePin: (id: string) => void;
  onReportUnnatural: (id: string) => void;
  onGenerateMore: (subTheme?: string) => void;
  isGeneratingMore: boolean;
}

export function CollocationDeck({
  subThemes,
  collocations,
  pinnedIds,
  hiddenIds,
  highlightedCollocationId,
  activeSubTheme,
  onSubThemeChange,
  onTogglePin,
  onReportUnnatural,
  onGenerateMore,
  isGeneratingMore,
}: CollocationDeckProps) {
  const uiLocale = useStudioStore((s) => s.uiLocale);
  const t = UI_COPY[uiLocale];
  const prefersReducedMotion = useReducedMotionPreference();

  const [selectedLevel, setSelectedLevel] = useState<CollocationLevel | 'all'>('all');
  const [selectedFunction, setSelectedFunction] = useState<CollocationFunction | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [showVietnamese, setShowVietnamese] = useState(false);
  const [flippedCardIds, setFlippedCardIds] = useState<Record<string, boolean>>({});
  const [pageIndex, setPageIndex] = useState(0);
  const [pageDirection, setPageDirection] = useState<1 | -1>(1);
  const [flashcardsOpen, setFlashcardsOpen] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    if (uiLocale === 'vi') {
      setShowVietnamese(true);
    }
  }, [uiLocale]);

  const pinnedSet = useMemo(() => new Set(pinnedIds), [pinnedIds]);
  const hiddenSet = useMemo(() => new Set(hiddenIds), [hiddenIds]);

  const visibleCollocations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return collocations.filter((item) => {
      if (hiddenSet.has(item.id)) return false;
      if (activeSubTheme !== 'all' && item.subTheme !== activeSubTheme) return false;
      if (selectedLevel !== 'all' && item.level !== selectedLevel) return false;
      if (selectedFunction !== 'all' && item.functionTag !== selectedFunction) return false;
      if (q) {
        const hay =
          `${item.phrase} ${item.meaningEn} ${item.meaningVi ?? ''} ${item.example}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [activeSubTheme, collocations, hiddenSet, searchQuery, selectedFunction, selectedLevel]);

  const totalPages = Math.max(1, Math.ceil(visibleCollocations.length / WORDS_PER_SPREAD));
  const safePageIndex = Math.min(pageIndex, totalPages - 1);

  // Reset to first page when filters or topic list change
  useEffect(() => {
    setPageIndex(0);
    setFlippedCardIds({});
  }, [activeSubTheme, selectedLevel, selectedFunction, searchQuery, collocations]);

  // Jump automatically to the page containing a highlighted collocation from IdeaDeck
  useEffect(() => {
    if (!highlightedCollocationId) return;
    const idx = visibleCollocations.findIndex((c) => c.id === highlightedCollocationId);
    if (idx !== -1) {
      const targetPage = Math.floor(idx / WORDS_PER_SPREAD);
      setPageDirection(targetPage >= safePageIndex ? 1 : -1);
      setPageIndex(targetPage);
    }
  }, [highlightedCollocationId, safePageIndex, visibleCollocations]);

  const currentSpreadItems = useMemo(() => {
    const start = safePageIndex * WORDS_PER_SPREAD;
    return visibleCollocations.slice(start, start + WORDS_PER_SPREAD);
  }, [safePageIndex, visibleCollocations]);

  const leftLeafItems = currentSpreadItems.slice(0, WORDS_PER_LEAF);
  const rightLeafItems = currentSpreadItems.slice(WORDS_PER_LEAF, WORDS_PER_SPREAD);

  const rangeStart = visibleCollocations.length === 0 ? 0 : safePageIndex * WORDS_PER_SPREAD + 1;
  const rangeEnd = Math.min(visibleCollocations.length, (safePageIndex + 1) * WORDS_PER_SPREAD);

  const goToPage = (nextPage: number) => {
    const clamped = Math.max(0, Math.min(totalPages - 1, nextPage));
    if (clamped === safePageIndex) return;
    setPageDirection(clamped > safePageIndex ? 1 : -1);
    setPageIndex(clamped);
    setFlippedCardIds({});
  };

  const handleToggleAllVietnamese = () => {
    setShowVietnamese((prev) => {
      const next = !prev;
      setFlippedCardIds({});
      return next;
    });
  };

  const handleToggleCardFlip = (id: string) => {
    setFlippedCardIds((prev) => ({
      ...prev,
      [id]: !(prev[id] ?? showVietnamese),
    }));
  };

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

  const renderFlashcard = (item: CollocationItem) => {
    const isPinned = pinnedSet.has(item.id);
    const isHighlighted = highlightedCollocationId === item.id;
    const isFlipped = flippedCardIds[item.id] ?? showVietnamese;

    return (
      <article
        key={item.id}
        id={`collocation-card-${item.id}`}
        data-testid="collocation-card"
        data-collocation-id={item.id}
        data-flipped={isFlipped ? 'true' : 'false'}
        onClick={() => handleToggleCardFlip(item.id)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            handleToggleCardFlip(item.id);
          }
        }}
        role="button"
        tabIndex={0}
        aria-pressed={isFlipped}
        className={`group flex min-h-[152px] cursor-pointer flex-col justify-between rounded-[20px] border p-4 text-left transition-all duration-200 ${
          isHighlighted
            ? 'border-[#0A0A0A] ring-2 ring-[#0A0A0A]'
            : isFlipped
              ? 'border-[#0A0A0A] bg-[#FAFAFA]'
              : 'border-[#E8E8E8] bg-white hover:border-[#0A0A0A]/50'
        }`}
      >
        {!isFlipped ? (
          /* FRONT FACE: English Collocation + Band + Pattern + English Meaning */
          <div>
            <div className="flex flex-wrap items-center justify-between gap-1.5 text-[11px]">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="rounded-full bg-[#0A0A0A] px-2.5 py-0.5 font-bold text-white">
                  {item.level}
                </span>
                <span className="rounded-full border border-[#EEEEEE] bg-[#F6F6F6] px-2 py-0.5 font-medium text-[#6B6B6B]">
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

            <h4 className="mt-2.5 text-[16px] font-extrabold tracking-tight text-[#0A0A0A]">
              {item.phrase}
            </h4>
            <p className="mt-1 text-xs leading-relaxed text-[#0A0A0A]/75">{item.meaningEn}</p>
          </div>
        ) : (
          /* BACK FACE: Vietnamese Gloss + Academic Example */
          <div>
            <div className="flex items-center justify-between gap-2 text-[11px]">
              <span className="font-extrabold tracking-tight text-[#0A0A0A]">{item.phrase}</span>
              <span className="shrink-0 rounded-full bg-[#0A0A0A] px-2 py-0.5 text-[10px] font-bold text-white">
                {item.level}
              </span>
            </div>

            {item.meaningVi && (
              <p
                data-testid="collocation-vi-gloss"
                className="mt-2 text-xs font-bold text-[#0A0A0A]"
              >
                VN: {item.meaningVi}
              </p>
            )}
            <p className="mt-1.5 rounded-xl border border-[#EAEAEA] bg-white p-2.5 text-xs leading-relaxed text-[#0A0A0A]/85">
              “{item.example}”
            </p>
          </div>
        )}

        <div
          className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#EFEFEF] pt-2.5"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              data-testid={`pin-collocation-${item.id}`}
              onClick={() => onTogglePin(item.id)}
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold transition-colors ${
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
              className="rounded-full border border-[#E6E6E6] bg-white px-2.5 py-0.5 text-[11px] font-medium text-[#6B6B6B] hover:text-[#0A0A0A]"
            >
              {copiedId === item.id ? t.lab.copied : t.lab.copy}
            </button>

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

          <span className="text-[10px] font-semibold text-[#6B6B6B] group-hover:text-[#0A0A0A]">
            {isFlipped
              ? uiLocale === 'vi'
                ? 'Lật mặt trước ↺'
                : 'Flip front ↺'
              : uiLocale === 'vi'
                ? 'Lật xem nghĩa Việt & ví dụ ↻'
                : 'Flip for VN & example ↻'}
          </span>
        </div>
      </article>
    );
  };

  return (
    <div data-testid="collocation-deck" className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow-label">Step 01 · Topic Lexicon Book</p>
          <h3 className="mt-1 text-xl font-extrabold tracking-[-0.02em] text-[#0A0A0A]">
            {t.lab.collocationDeckTitle} ({visibleCollocations.length})
          </h3>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            data-testid="lab-vi-toggle"
            aria-pressed={showVietnamese}
            onClick={handleToggleAllVietnamese}
            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              showVietnamese
                ? 'bg-[#0A0A0A] text-white'
                : 'border border-[#EDEDED] bg-[#F6F6F6] text-[#0A0A0A] hover:border-[#0A0A0A]'
            }`}
          >
            {showVietnamese
              ? uiLocale === 'vi'
                ? '↻ Đang hiện mặt nghĩa Việt'
                : '↻ Showing VN & examples'
              : t.lab.viGlossToggle}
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

      {/* Sub-theme Pill Strip + Compact Search / Level / Function Filters */}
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
            {t.lab.allSubThemes}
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
            placeholder={t.lab.searchPlaceholder}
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

      {/* Open-Book Flashcard Spread (8 words per spread: 4 Left Page + 4 Right Page) */}
      {visibleCollocations.length === 0 ? (
        <div className="rounded-[24px] border border-[#EEEEEE] bg-white p-8 text-center text-sm text-[#6B6B6B]">
          No collocations match the current filters. Reset filters or generate additional drafts.
        </div>
      ) : (
        <div
          data-testid="collocation-book-spread"
          className="overflow-hidden rounded-[28px] border border-[#E2E2E2] bg-white shadow-[0_14px_40px_rgba(10,10,10,0.06)]"
        >
          {/* Book Header Bar with Page Flip Controls */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EEEEEE] bg-[#FAFAFA] px-5 py-3.5">
            <div className="flex items-center gap-2.5 text-xs">
              <span
                data-testid="book-page-indicator"
                className="rounded-full bg-[#0A0A0A] px-3 py-1 font-bold tabular-nums text-white"
              >
                {uiLocale === 'vi'
                  ? `Trang ${safePageIndex + 1} / ${totalPages}`
                  : `Spread ${safePageIndex + 1} / ${totalPages}`}
              </span>
              <span className="font-medium tabular-nums text-[#6B6B6B]">
                {uiLocale === 'vi'
                  ? `Từ ${rangeStart}–${rangeEnd} / ${visibleCollocations.length} · Bấm từng thẻ để lật`
                  : `Words ${rangeStart}–${rangeEnd} of ${visibleCollocations.length} · Click any card to flip`}
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                data-testid="book-page-prev"
                disabled={safePageIndex === 0}
                onClick={() => goToPage(safePageIndex - 1)}
                className="rounded-full border border-[#E2E2E2] bg-white px-3.5 py-1.5 text-xs font-bold text-[#0A0A0A] transition-colors hover:border-[#0A0A0A] disabled:cursor-not-allowed disabled:opacity-35"
              >
                ← {uiLocale === 'vi' ? 'Trang trước' : 'Prev page'}
              </button>

              <div className="hidden items-center gap-1 sm:flex">
                {Array.from({ length: totalPages }, (_, idx) => (
                  <button
                    key={idx}
                    type="button"
                    aria-label={`Page ${idx + 1}`}
                    aria-current={idx === safePageIndex ? 'page' : undefined}
                    onClick={() => goToPage(idx)}
                    className={`h-7 min-w-7 rounded-full px-2 text-xs font-bold tabular-nums transition-colors ${
                      idx === safePageIndex
                        ? 'bg-[#0A0A0A] text-white'
                        : 'border border-transparent text-[#6B6B6B] hover:border-[#E2E2E2] hover:bg-white hover:text-[#0A0A0A]'
                    }`}
                  >
                    {idx + 1}
                  </button>
                ))}
              </div>

              <button
                type="button"
                data-testid="book-page-next"
                disabled={safePageIndex >= totalPages - 1}
                onClick={() => goToPage(safePageIndex + 1)}
                className="rounded-full border border-[#0A0A0A] bg-[#0A0A0A] px-3.5 py-1.5 text-xs font-bold text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-35"
              >
                {uiLocale === 'vi' ? 'Trang sau' : 'Next page'} →
              </button>
            </div>
          </div>

          {/* Two-Page Open Book Spread */}
          <motion.div
            key={`${safePageIndex}-${activeSubTheme}-${selectedLevel}-${selectedFunction}`}
            initial={prefersReducedMotion ? false : { opacity: 0, x: pageDirection * 18 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.22, ease: 'easeOut' }}
            className="relative grid grid-cols-1 divide-y divide-[#EEEEEE] lg:grid-cols-2 lg:divide-x lg:divide-y-0"
          >
            {/* Left Book Leaf (4 cards) */}
            <div className="relative bg-gradient-to-l from-[#FAFAFA]/70 via-white to-white p-4 sm:p-5">
              <div className="mb-3 flex items-center justify-between text-[10px] font-bold uppercase tracking-[0.14em] text-[#6B6B6B]">
                <span>
                  {uiLocale === 'vi'
                    ? `Trang trái · ${safePageIndex * 2 + 1}`
                    : `Left page · ${safePageIndex * 2 + 1}`}
                </span>
                <span>{leftLeafItems.length} cards</span>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {leftLeafItems.map((item) => renderFlashcard(item))}
              </div>
            </div>

            {/* Right Book Leaf (4 cards) */}
            <div className="relative bg-gradient-to-r from-[#FAFAFA]/70 via-white to-white p-4 sm:p-5">
              <div className="mb-3 flex items-center justify-between text-[10px] font-bold uppercase tracking-[0.14em] text-[#6B6B6B]">
                <span>
                  {uiLocale === 'vi'
                    ? `Trang phải · ${safePageIndex * 2 + 2}`
                    : `Right page · ${safePageIndex * 2 + 2}`}
                </span>
                <span>{rightLeafItems.length} cards</span>
              </div>
              {rightLeafItems.length > 0 ? (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {rightLeafItems.map((item) => renderFlashcard(item))}
                </div>
              ) : (
                <div className="flex min-h-[152px] items-center justify-center rounded-[20px] border border-dashed border-[#E5E5E5] bg-[#FAFAFA]/60 p-6 text-center text-xs text-[#6B6B6B]">
                  {uiLocale === 'vi'
                    ? 'Trang cuối của bộ từ vựng. Bấm "+ Thêm từ vựng" để sinh thêm bằng Gemini.'
                    : 'End of this deck. Click "+ More collocations" to generate more.'}
                </div>
              )}
            </div>
          </motion.div>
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
