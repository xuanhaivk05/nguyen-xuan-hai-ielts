'use client';

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import type { ActiveModuleId, SavedAttempt } from '@/types/contracts';
import { Task1Module } from '@/features/task1/Task1Module';
import { Task2Module } from '@/features/task2/Task2Module';
import { FeedbackPanel } from '@/features/feedback/FeedbackPanel';
import { getCompletedPromptIds, saveAttempt } from '@/lib/storage/attempts-store';
import { UI_COPY } from '@/lib/i18n/uiCopy';
import { useReducedMotionPreference } from '@/components/ui/useReducedMotionPreference';
import { parseModuleFromHash, syncUrlModuleHash, useStudioStore } from '@/store/studioStore';
import { BilingualTranslator } from './BilingualTranslator';
import { BOOK_BRIEFINGS } from './bookBriefingData';

const FLIP_EASE: [number, number, number, number] = [0.65, 0, 0.35, 1];
const FLIP_DURATION_SEC = 0.88;
const DRAG_COMMIT_PX = 36;

interface TurnAnimationState {
  key: number;
  from: ActiveModuleId;
  to: ActiveModuleId;
  direction: 'forward' | 'backward';
  initialRotateY: number;
}

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tagName = target.tagName;
  if (tagName === 'TEXTAREA' || tagName === 'INPUT' || tagName === 'SELECT') {
    return true;
  }
  return Boolean(target.isContentEditable);
}

export interface PracticeBookProps {
  onAttemptCompleted?: (attempt: SavedAttempt) => void;
}

export function PracticeBook({ onAttemptCompleted }: PracticeBookProps) {
  const activeModule = useStudioStore((s) => s.activeModule);
  const writingMode = useStudioStore((s) => s.writingMode);
  const setWritingMode = useStudioStore((s) => s.setWritingMode);
  const uiLocale = useStudioStore((s) => s.uiLocale);
  const bookCopy = UI_COPY[uiLocale].book;
  const flipRequest = useStudioStore((s) => s.flipRequest);
  const completedPromptIds = useStudioStore((s) => s.completedPromptIds);
  const pinnedLabBrief = useStudioStore((s) => s.pinnedLabBrief);
  const setActiveModule = useStudioStore((s) => s.setActiveModule);
  const setCompletedPromptIds = useStudioStore((s) => s.setCompletedPromptIds);
  const recordCompletedAttempt = useStudioStore((s) => s.recordCompletedAttempt);
  const setPinnedLabBrief = useStudioStore((s) => s.setPinnedLabBrief);

  const prefersReducedMotion = useReducedMotionPreference();

  const [turnState, setTurnState] = useState<TurnAnimationState | null>(null);
  const [fadePulseKey, setFadePulseKey] = useState(0);
  const [dragPreviewDeg, setDragPreviewDeg] = useState<number | null>(null);

  const sectionRef = useRef<HTMLElement>(null);
  const tab1Ref = useRef<HTMLButtonElement>(null);
  const tab2Ref = useRef<HTMLButtonElement>(null);
  const turnKeyCounterRef = useRef(0);
  const turnCleanupTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastHandledNonceRef = useRef<number>(0);
  const bookInViewRef = useRef<boolean>(true);

  const dragSessionRef = useRef<{
    pointerId: number;
    startX: number;
    latestDx: number;
  } | null>(null);

  const clearTurnTimer = useCallback(() => {
    if (turnCleanupTimerRef.current) {
      clearTimeout(turnCleanupTimerRef.current);
      turnCleanupTimerRef.current = null;
    }
  }, []);

  const triggerModuleSwitch = useCallback(
    (
      nextModule: ActiveModuleId,
      options?: { updateHash?: boolean; startAngleDeg?: number; focusTab?: boolean },
    ) => {
      const { updateHash = true, startAngleDeg, focusTab = false } = options ?? {};

      const currentModule = useStudioStore.getState().activeModule;
      if (updateHash) {
        syncUrlModuleHash(nextModule);
      }

      if (focusTab) {
        const nextTab = nextModule === 'task1' ? tab1Ref.current : tab2Ref.current;
        nextTab?.focus();
      }

      if (currentModule === nextModule) {
        setDragPreviewDeg(null);
        return;
      }

      setActiveModule(nextModule);
      setDragPreviewDeg(null);

      if (prefersReducedMotion) {
        clearTurnTimer();
        setTurnState(null);
        setFadePulseKey((k) => k + 1);
        return;
      }

      const direction: 'forward' | 'backward' = nextModule === 'task2' ? 'forward' : 'backward';
      const defaultStart = direction === 'forward' ? 0 : -180;
      const initialRotateY = startAngleDeg ?? defaultStart;

      turnKeyCounterRef.current += 1;
      const key = turnKeyCounterRef.current;

      clearTurnTimer();
      setTurnState({
        key,
        from: currentModule,
        to: nextModule,
        direction,
        initialRotateY,
      });

      turnCleanupTimerRef.current = setTimeout(
        () => {
          setTurnState((prev) => (prev?.key === key ? null : prev));
        },
        Math.round(FLIP_DURATION_SEC * 1000) + 80,
      );
    },
    [clearTurnTimer, prefersReducedMotion, setActiveModule],
  );

  // Sync initial URL hash (#task1 / #task2) and subscribe to browser hashchange
  useEffect(() => {
    const initialFromHash = parseModuleFromHash(window.location.hash);
    if (initialFromHash && initialFromHash !== useStudioStore.getState().activeModule) {
      setActiveModule(initialFromHash);
    }

    const handleHashChange = () => {
      const parsed = parseModuleFromHash(window.location.hash);
      if (parsed && parsed !== useStudioStore.getState().activeModule) {
        triggerModuleSwitch(parsed, { updateHash: false });
      }
    };

    window.addEventListener('hashchange', handleHashChange);
    return () => {
      window.removeEventListener('hashchange', handleHashChange);
      clearTurnTimer();
    };
  }, [clearTurnTimer, setActiveModule, triggerModuleSwitch]);

  // Respond to external flip requests from TopNav or Hero buttons
  useEffect(() => {
    if (!flipRequest || flipRequest.nonce === lastHandledNonceRef.current) return;
    lastHandledNonceRef.current = flipRequest.nonce;
    triggerModuleSwitch(flipRequest.target, { updateHash: true });
  }, [flipRequest, triggerModuleSwitch]);

  // Clear 3D turn state immediately if user switches OS reduced-motion on mid-session
  useEffect(() => {
    if (prefersReducedMotion && turnState) {
      clearTurnTimer();
      setTurnState(null);
    }
  }, [clearTurnTimer, prefersReducedMotion, turnState]);

  // Track whether Practice Book is in view so global ArrowLeft / ArrowRight works seamlessly
  useEffect(() => {
    const el = sectionRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry) {
          bookInViewRef.current = entry.isIntersecting;
        }
      },
      { threshold: 0.15 },
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const handleWindowKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return;
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      if (isEditableElement(event.target)) return;

      const sectionEl = sectionRef.current;
      const focusInsideBook =
        sectionEl && document.activeElement ? sectionEl.contains(document.activeElement) : false;

      if (!focusInsideBook && !bookInViewRef.current) return;

      const focusIsTab =
        document.activeElement === tab1Ref.current || document.activeElement === tab2Ref.current;

      if (event.key === 'ArrowRight') {
        event.preventDefault();
        triggerModuleSwitch('task2', { updateHash: true, focusTab: focusIsTab });
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        triggerModuleSwitch('task1', { updateHash: true, focusTab: focusIsTab });
      }
    };

    window.addEventListener('keydown', handleWindowKeyDown);
    return () => window.removeEventListener('keydown', handleWindowKeyDown);
  }, [triggerModuleSwitch]);

  const handleTablistKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'ArrowRight') {
      event.preventDefault();
      event.stopPropagation();
      triggerModuleSwitch('task2', { updateHash: true, focusTab: true });
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      event.stopPropagation();
      triggerModuleSwitch('task1', { updateHash: true, focusTab: true });
    }
  };

  // Tactile Bottom-Right Page Corner Drag / Click Gesture
  const lastPointerFlipTimeRef = useRef<number>(0);

  const handleCornerPointerDown = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const startX = Number.isFinite(event.clientX) ? event.clientX : 0;
    const pointerId = event.pointerId ?? 0;
    dragSessionRef.current = {
      pointerId,
      startX,
      latestDx: 0,
    };
    if (typeof event.currentTarget.setPointerCapture === 'function' && event.pointerId != null) {
      try {
        event.currentTarget.setPointerCapture(event.pointerId);
      } catch {
        // Ignore pointer capture errors in synthetic test environments.
      }
    }
  };

  const handleCornerPointerMove = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const session = dragSessionRef.current;
    const pointerId = event.pointerId ?? 0;
    if (!session || session.pointerId !== pointerId) return;

    const currentX = Number.isFinite(event.clientX) ? event.clientX : session.startX;
    const dx = currentX - session.startX;
    session.latestDx = dx;

    if (prefersReducedMotion || Math.abs(dx) < 6) return;

    // Preview live spine curl angle while dragging
    if (activeModule === 'task1' && dx < 0) {
      const progress = Math.min(1, Math.abs(dx) / 260);
      setDragPreviewDeg(-progress * 150);
    } else if (activeModule === 'task2' && dx > 0) {
      const progress = Math.min(1, dx / 260);
      setDragPreviewDeg(-180 + progress * 150);
    }
  };

  const finishCornerGesture = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const session = dragSessionRef.current;
    const pointerId = event.pointerId ?? 0;
    if (!session || session.pointerId !== pointerId) return;

    const endX = Number.isFinite(event.clientX) ? event.clientX : session.startX + session.latestDx;
    const dx = endX - session.startX;
    dragSessionRef.current = null;

    const nextTarget: ActiveModuleId = activeModule === 'task1' ? 'task2' : 'task1';

    // Commit flip if dragged past threshold OR tapped cleanly (< 8px movement)
    if (Math.abs(dx) >= DRAG_COMMIT_PX || Math.abs(dx) < 8) {
      lastPointerFlipTimeRef.current = Date.now();
      triggerModuleSwitch(nextTarget, {
        updateHash: true,
        startAngleDeg: dragPreviewDeg ?? undefined,
      });
    } else {
      setDragPreviewDeg(null);
    }
  };

  const handleCornerClick = () => {
    // Keyboard Enter/Space or synthetic click fallback when no pointer sequence just fired
    if (Date.now() - lastPointerFlipTimeRef.current < 250) return;
    const nextTarget: ActiveModuleId = activeModule === 'task1' ? 'task2' : 'task1';
    triggerModuleSwitch(nextTarget, { updateHash: true });
  };

  // Hydrate previously completed prompt IDs from browser storage on mount
  useEffect(() => {
    let active = true;
    void getCompletedPromptIds().then((ids) => {
      if (active && ids.length > 0) {
        setCompletedPromptIds(ids);
      }
    });
    return () => {
      active = false;
    };
  }, [setCompletedPromptIds]);

  const handleAttemptSaved = useCallback(
    (attempt: SavedAttempt) => {
      void saveAttempt(attempt).finally(() => {
        recordCompletedAttempt(attempt);
      });
      onAttemptCompleted?.(attempt);
    },
    [onAttemptCompleted, recordCompletedAttempt],
  );

  const handleClearPinnedLabBrief = useCallback(() => {
    setPinnedLabBrief(null);
  }, [setPinnedLabBrief]);

  const handleSwitchToOtherModule = useCallback(() => {
    const current = useStudioStore.getState().activeModule;
    triggerModuleSwitch(current === 'task1' ? 'task2' : 'task1', { updateHash: true });
  }, [triggerModuleSwitch]);

  const briefing = BOOK_BRIEFINGS[activeModule];
  const turningBriefing = turnState ? BOOK_BRIEFINGS[turnState.from] : null;
  const nextModuleLabel = activeModule === 'task1' ? 'Task 2' : 'Task 1';
  const isActualTest = writingMode === 'actual_test';

  return (
    <section
      id="practice-book"
      ref={sectionRef}
      aria-label="IELTS Writing Practice Book"
      data-testid="practice-book"
      data-active-module={activeModule}
      data-writing-mode={writingMode}
      data-flip-mode={prefersReducedMotion ? 'fade' : '3d'}
      className="relative border-t border-[#EEEEEE] bg-[#FAFAFA] px-3 py-8 sm:px-6 md:px-10 md:py-14"
    >
      {/* Sticky Perspective Stage Wrapper */}
      <div className="sticky top-4 mx-auto max-w-[1440px]">
        {/* Book Top Header + Mode Switcher + Tactile Edge Bookmark Tabs */}
        <div className="mb-4 flex flex-wrap items-end justify-between gap-4 px-1 sm:px-2">
          <div>
            <p className="eyebrow-label">{bookCopy.eyebrow}</p>
            <p className="mt-1 text-xs text-[#6B6B6B]">
              {isActualTest ? (
                uiLocale === 'vi' ? (
                  'Chế độ thi thật: Đề bên trái · Viết bên phải · Task 1 (25p) / Task 2 (45p) tự động nộp khi hết giờ'
                ) : (
                  'Actual Test mode: Prompt on left · Editor on right · 25m Task 1 / 45m Task 2 auto-submit'
                )
              ) : (
                <>
                  {bookCopy.switchHintPrefix} <kbd className="font-semibold text-[#0A0A0A]">←</kbd>{' '}
                  / <kbd className="font-semibold text-[#0A0A0A]">→</kbd>{' '}
                  {bookCopy.switchHintSuffix}
                </>
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* Practice vs Actual Test Mode Switcher */}
            <div
              role="group"
              aria-label="Writing mode"
              data-testid="writing-mode-switcher"
              className="inline-flex items-center gap-1 rounded-full border border-[#E6E6E6] bg-white p-1"
            >
              <button
                type="button"
                data-testid="mode-btn-practice"
                aria-pressed={!isActualTest}
                onClick={() => setWritingMode('practice')}
                className={`cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-bold tracking-tight transition-colors ${
                  !isActualTest ? 'bg-[#0A0A0A] text-white' : 'text-[#6B6B6B] hover:text-[#0A0A0A]'
                }`}
              >
                {bookCopy.practiceMode}
              </button>
              <button
                type="button"
                data-testid="mode-btn-actual-test"
                aria-pressed={isActualTest}
                onClick={() => setWritingMode('actual_test')}
                className={`cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-bold tracking-tight transition-colors ${
                  isActualTest ? 'bg-[#0A0A0A] text-white' : 'text-[#6B6B6B] hover:text-[#0A0A0A]'
                }`}
              >
                {bookCopy.actualTestMode}
              </button>
            </div>

            {/* Accessible Bookmark Tabs */}
            <div
              role="tablist"
              data-tour="book-tabs"
              aria-label="Practice book modules"
              onKeyDown={handleTablistKeyDown}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#E6E6E6] bg-[#EDEDED] p-1"
            >
              {(['task1', 'task2'] as const).map((moduleId) => {
                const isSelected = activeModule === moduleId;
                const tabMeta = BOOK_BRIEFINGS[moduleId];
                return (
                  <button
                    key={moduleId}
                    ref={moduleId === 'task1' ? tab1Ref : tab2Ref}
                    type="button"
                    role="tab"
                    id={`book-tab-${moduleId}`}
                    data-testid={`book-tab-${moduleId}`}
                    aria-selected={isSelected}
                    aria-controls={`book-panel-${moduleId}`}
                    tabIndex={isSelected ? 0 : -1}
                    onClick={() => triggerModuleSwitch(moduleId, { updateHash: true })}
                    className={`cursor-pointer rounded-full px-4 py-2 text-xs font-semibold tracking-tight transition-all duration-500 ease-[cubic-bezier(0.65,0,0.35,1)] sm:px-5 sm:text-sm ${
                      isSelected
                        ? 'bg-[#0A0A0A] text-[#FFFFFF] shadow-[0_2px_8px_rgba(10,10,10,0.14)]'
                        : 'bg-transparent text-[#6B6B6B] hover:text-[#0A0A0A]'
                    }`}
                  >
                    <span>{tabMeta.shortTabLabel}</span>
                    <span
                      className={`ml-2 hidden text-[10px] tracking-[0.08em] uppercase sm:inline ${
                        isSelected ? 'text-[#FFFFFF]/70' : 'text-[#6B6B6B]/80'
                      }`}
                    >
                      {moduleId === 'task1' ? 'Report' : 'Essay'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* 3D Open Book Frame (perspective: 2200px) */}
        <div className="perspective-book relative">
          <div className="book-page-stack relative overflow-hidden rounded-[26px] border border-[#E5E5E5] bg-[#FFFFFF] md:rounded-[30px]">
            {/* Desktop Center Spine Crease & Hairline (>= 768px) — hidden in Actual Test mode */}
            {!isActualTest && (
              <>
                <div
                  aria-hidden="true"
                  className="book-spine-crease pointer-events-none absolute inset-y-0 left-[36%] z-20 hidden w-12 -translate-x-1/2 md:block"
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 left-[36%] z-20 hidden w-px bg-[#E8E8E8] md:block"
                />
              </>
            )}

            {/* Two-Leaf Open Spread in Practice mode / Full-Width Exam Split in Actual Test mode */}
            <div
              key={prefersReducedMotion ? `fade-${activeModule}-${fadePulseKey}` : 'spread'}
              className={`relative grid grid-cols-1 ${
                isActualTest ? 'md:grid-cols-1' : 'md:grid-cols-[36%_64%]'
              } ${
                prefersReducedMotion
                  ? 'animate-[fadeIn_200ms_ease-out] transition-opacity duration-200'
                  : ''
              }`}
            >
              {/* LEFT LEAF: Module Header + Symmetric Parallel Translator + Compact Rubric Reminders (Practice mode only) */}
              {!isActualTest && (
                <aside
                  aria-label={`${briefing.title} briefing and bilingual translator`}
                  className="hidden flex-col justify-between bg-[#FCFCFC] p-6 md:flex lg:p-8"
                >
                  <div className="md:sticky md:top-6 space-y-5">
                    {/* Compact Module Briefing Header */}
                    <div className="space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="eyebrow-label">{briefing.moduleCode}</span>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="rounded-full border border-[#EEEEEE] bg-[#FFFFFF] px-2.5 py-0.5 text-[11px] font-medium text-[#6B6B6B]">
                            {briefing.weightPill}
                          </span>
                          <span className="rounded-full border border-[#EEEEEE] bg-[#F6F6F6] px-2.5 py-0.5 text-[11px] font-semibold text-[#0A0A0A]">
                            {briefing.timingAndWordsPill}
                          </span>
                        </div>
                      </div>

                      <h2 className="text-2xl font-extrabold tracking-[-0.03em] text-[#0A0A0A] lg:text-[32px] lg:leading-[1.06]">
                        {briefing.title}
                      </h2>
                      <p className="text-[13.5px] leading-relaxed text-[#0A0A0A]/70">
                        {briefing.summary}
                      </p>
                    </div>

                    {/* Balanced 2-Box Top/Bottom Parallel Translator (VI <-> EN) */}
                    <div data-tour="bilingual-translator">
                      <BilingualTranslator />
                    </div>

                    {/* Collapsible Examiner Rubric Reminders so Left Leaf stays clean & balanced */}
                    <details className="group rounded-[20px] border border-[#EEEEEE] bg-[#FFFFFF] px-4 py-3">
                      <summary className="flex cursor-pointer list-none items-center justify-between gap-2 text-xs font-bold tracking-tight text-[#0A0A0A]">
                        <span>
                          {bookCopy.rubricReminders} ({briefing.guidanceCards.length})
                        </span>
                        <span
                          aria-hidden="true"
                          className="text-[11px] font-semibold text-[#6B6B6B] transition-transform duration-300 group-open:rotate-180"
                        >
                          ▾
                        </span>
                      </summary>
                      <div className="mt-3 space-y-2.5 border-t border-[#F1F1F1] pt-3">
                        {briefing.guidanceCards.map((card) => (
                          <div key={`${briefing.id}-${card.index}`} className="text-xs">
                            <div className="flex items-baseline justify-between gap-2">
                              <span className="font-bold text-[#0A0A0A]">{card.title}</span>
                              <span className="text-[10px] font-semibold tracking-[0.1em] text-[#6B6B6B]">
                                {card.index}
                              </span>
                            </div>
                            <p className="mt-0.5 leading-relaxed text-[#0A0A0A]/70">{card.body}</p>
                          </div>
                        ))}
                      </div>
                    </details>

                    {/* Quick-Switch Hint */}
                    <div className="flex items-center justify-between border-t border-[#EEEEEE] pt-3.5 text-xs text-[#6B6B6B]">
                      <span>{bookCopy.flipHint}</span>
                      <span className="font-semibold text-[#0A0A0A]">
                        {activeModule === 'task1' ? '01 / 02' : '02 / 02'}
                      </span>
                    </div>
                  </div>
                </aside>
              )}

              {/* MOBILE COMPACT BRIEFING + COLLAPSIBLE TRANSLATOR (< 768px) */}
              {!isActualTest && (
                <div className="space-y-3 border-b border-[#EEEEEE] bg-[#FCFCFC] p-5 md:hidden">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="eyebrow-label">{briefing.moduleCode}</span>
                    <span className="rounded-full border border-[#EEEEEE] bg-[#F6F6F6] px-2.5 py-0.5 text-[11px] font-semibold text-[#0A0A0A]">
                      {briefing.timingAndWordsPill}
                    </span>
                  </div>
                  <h2 className="text-2xl font-extrabold tracking-[-0.03em] text-[#0A0A0A]">
                    {briefing.title}
                  </h2>
                  <details className="rounded-2xl border border-[#E6E6E6] bg-white p-3">
                    <summary className="cursor-pointer list-none text-xs font-bold text-[#0A0A0A]">
                      {bookCopy.mobileTranslatorToggle}
                    </summary>
                    <div className="mt-3">
                      <BilingualTranslator />
                    </div>
                  </details>
                </div>
              )}

              {/* RIGHT LEAF (or Full Mobile Sheet): Active Practice Workspace */}
              <div
                role="tabpanel"
                id={`book-panel-${activeModule}`}
                aria-labelledby={`book-tab-${activeModule}`}
                className="relative min-w-0 bg-[#FFFFFF] p-4 pb-16 sm:p-6 sm:pb-16 md:p-7 md:pb-20 lg:p-10 lg:pb-20"
              >
                {activeModule === 'task1' ? (
                  <Task1Module
                    completedPromptIds={completedPromptIds}
                    onAttemptCompleted={handleAttemptSaved}
                    onSwitchToOtherModule={handleSwitchToOtherModule}
                    renderFeedback={(fbProps) => <FeedbackPanel {...fbProps} />}
                  />
                ) : (
                  <Task2Module
                    completedPromptIds={completedPromptIds}
                    onAttemptCompleted={handleAttemptSaved}
                    pinnedLabBrief={pinnedLabBrief}
                    onClearPinnedLabBrief={handleClearPinnedLabBrief}
                    onSwitchToOtherModule={handleSwitchToOtherModule}
                    renderFeedback={(fbProps) => <FeedbackPanel {...fbProps} />}
                  />
                )}
              </div>
            </div>

            {/* REALISTIC 3D SPINE-HINGED TURNING LEAF & CAST SHADOW (Standard Motion Only) */}
            <AnimatePresence>
              {!prefersReducedMotion && turnState && turningBriefing && (
                <div
                  key={`turn-overlay-${turnState.key}`}
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 z-30 overflow-hidden"
                >
                  {/* Moving Cast Shadow Across Underlying Spread */}
                  <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: [0, 0.16, 0] }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: FLIP_DURATION_SEC, ease: FLIP_EASE }}
                    className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(10,10,10,0.22)_0%,rgba(10,10,10,0)_72%)]"
                  />

                  {/* Spine-Hinged 3D Turning Page (Desktop hinges at 38% spine; Mobile hinges at left spine edge) */}
                  <motion.div
                    data-testid="book-turning-leaf"
                    initial={{ rotateY: turnState.initialRotateY }}
                    animate={{
                      rotateY: turnState.direction === 'forward' ? -180 : 0,
                    }}
                    transition={{ duration: FLIP_DURATION_SEC, ease: FLIP_EASE }}
                    onAnimationComplete={() => {
                      setTurnState((prev) => (prev?.key === turnState.key ? null : prev));
                    }}
                    style={{ transformOrigin: 'left center' }}
                    className="preserve-3d absolute inset-y-0 left-0 w-full md:left-[36%] md:w-[64%]"
                  >
                    {/* Front Face of Turning Sheet */}
                    <div className="backface-hidden absolute inset-0 flex flex-col justify-between border-l border-[#E5E5E5] bg-[#FFFFFF] p-8 shadow-[-18px_0_38px_rgba(10,10,10,0.08)]">
                      <div>
                        <span className="eyebrow-label">{turningBriefing.moduleCode}</span>
                        <p className="mt-2 text-2xl font-extrabold tracking-[-0.03em] text-[#0A0A0A]">
                          {turningBriefing.title}
                        </p>
                      </div>
                      {/* Dynamic Paper-Curl Specular Light Sweep */}
                      <motion.div
                        initial={{ x: '45%', opacity: 0.2 }}
                        animate={{ x: '-45%', opacity: [0.2, 0.85, 0.15] }}
                        transition={{ duration: FLIP_DURATION_SEC, ease: FLIP_EASE }}
                        className="pointer-events-none absolute inset-0 bg-[linear-gradient(105deg,rgba(10,10,10,0)_18%,rgba(10,10,10,0.06)_44%,rgba(255,255,255,0.9)_52%,rgba(10,10,10,0.09)_62%,rgba(10,10,10,0)_82%)]"
                      />
                      <div className="flex items-center justify-between border-t border-[#EEEEEE] pt-4 text-xs text-[#6B6B6B]">
                        <span>Turning leaf</span>
                        <span>{turningBriefing.timingAndWordsPill}</span>
                      </div>
                    </div>

                    {/* Back Face of Turning Sheet (Rotated 180deg) */}
                    <div
                      style={{ transform: 'rotateY(180deg)' }}
                      className="backface-hidden absolute inset-0 flex flex-col justify-between border-r border-[#E5E5E5] bg-[#FAFAFA] p-8 shadow-[18px_0_38px_rgba(10,10,10,0.08)]"
                    >
                      <div>
                        <span className="eyebrow-label">{briefing.moduleCode}</span>
                        <p className="mt-2 text-2xl font-extrabold tracking-[-0.03em] text-[#0A0A0A]">
                          {briefing.title}
                        </p>
                      </div>
                      <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(255deg,rgba(10,10,10,0.07)_0%,rgba(255,255,255,0.75)_45%,rgba(10,10,10,0.02)_100%)]" />
                      <div className="flex items-center justify-between border-t border-[#EEEEEE] pt-4 text-xs text-[#6B6B6B]">
                        <span> Nguyen Xuan Hai IELTS</span>
                        <span>{briefing.timingAndWordsPill}</span>
                      </div>
                    </div>
                  </motion.div>
                </div>
              )}
            </AnimatePresence>

            {/* Interactive Drag Preview Leaf While User Drags Corner */}
            {!prefersReducedMotion && dragPreviewDeg !== null && !turnState && (
              <div
                aria-hidden="true"
                style={{
                  transformOrigin: 'left center',
                  transform: `rotateY(${dragPreviewDeg}deg)`,
                }}
                className="preserve-3d pointer-events-none absolute inset-y-0 left-0 z-30 w-full border-l border-[#E0E0E0] bg-[linear-gradient(110deg,#FFFFFF_40%,#F3F3F3_78%,#E6E6E6_100%)] opacity-90 shadow-[-12px_0_28px_rgba(10,10,10,0.1)] md:left-[36%] md:w-[64%]"
              />
            )}

            {/* Tactile Draggable Page Corner Trigger */}
            <button
              type="button"
              data-testid="page-corner-drag"
              aria-label={`Flip page to ${nextModuleLabel}`}
              title={`Drag or click corner to flip to ${nextModuleLabel}`}
              onPointerDown={handleCornerPointerDown}
              onPointerMove={handleCornerPointerMove}
              onPointerUp={finishCornerGesture}
              onPointerCancel={finishCornerGesture}
              onClick={handleCornerClick}
              className="group absolute right-3 bottom-3 z-40 inline-flex cursor-grab items-center gap-2 rounded-full border border-[#E5E5E5] bg-[#F6F6F6]/95 px-3.5 py-2 text-[11px] font-semibold text-[#0A0A0A] touch-none select-none transition-all duration-300 ease-[cubic-bezier(0.65,0,0.35,1)] hover:border-[#0A0A0A] hover:bg-[#FFFFFF] active:cursor-grabbing sm:right-5 sm:bottom-4"
            >
              <span className="text-[#6B6B6B] transition-colors group-hover:text-[#0A0A0A]">
                {bookCopy.flipTo} {nextModuleLabel}
              </span>
              {/* Curled Paper Corner SVG Mark */}
              <span
                aria-hidden="true"
                className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#FFFFFF] border border-[#E5E5E5] transition-transform duration-300 group-hover:-translate-x-0.5"
              >
                <svg
                  width="12"
                  height="12"
                  viewBox="0 0 12 12"
                  fill="none"
                  xmlns="http://www.w3.org/2000/svg"
                >
                  <path
                    d="M3 9L9 3M9 3H4.5M9 3V7.5"
                    stroke="#0A0A0A"
                    strokeWidth="1.35"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </span>
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
