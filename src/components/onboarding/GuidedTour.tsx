'use client';

import { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useReducedMotionPreference } from '@/components/ui/useReducedMotionPreference';
import { TOUR_COMPLETED_STORAGE_KEY, UI_COPY, type UiLocale } from '@/lib/i18n/uiCopy';
import { useStudioStore } from '@/store/studioStore';

interface TourStepTargetConfig {
  selectors: readonly string[];
}

const TOUR_STEP_TARGETS: readonly TourStepTargetConfig[] = [
  { selectors: ['[data-tour="nav-locale"]'] },
  { selectors: ['[data-tour="lab-choose-topic"]'] },
  { selectors: ['[data-tour="lab-ideas"]'] },
  { selectors: ['[data-tour="book-tabs"]'] },
  { selectors: ['[data-tour="bilingual-translator"]', '[data-testid="practice-book"]'] },
  { selectors: ['[data-tour="workspace-editor"]'] },
];

interface TargetBox {
  top: number;
  left: number;
  width: number;
  height: number;
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function findStepElement(stepIdx: number): HTMLElement | null {
  if (typeof document === 'undefined') return null;
  const config = TOUR_STEP_TARGETS[stepIdx];
  if (!config) return null;

  let firstMatch: HTMLElement | null = null;
  for (const selector of config.selectors) {
    const el = document.querySelector<HTMLElement>(selector);
    if (!el) continue;
    if (!firstMatch) firstMatch = el;
    const rect = el.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      return el;
    }
  }
  return firstMatch;
}

export function GuidedTour() {
  const tourOpen = useStudioStore((s) => s.tourOpen);
  const setTourOpen = useStudioStore((s) => s.setTourOpen);
  const setTourCompleted = useStudioStore((s) => s.setTourCompleted);
  const uiLocale = useStudioStore((s) => s.uiLocale);
  const setUiLocale = useStudioStore((s) => s.setUiLocale);
  const prefersReducedMotion = useReducedMotionPreference();

  const [stepIndex, setStepIndex] = useState(0);
  const [direction, setDirection] = useState<1 | -1>(1);
  const [targetBox, setTargetBox] = useState<TargetBox | null>(null);
  const [viewport, setViewport] = useState<{ w: number; h: number }>({ w: 1280, h: 800 });

  const tourCopy = UI_COPY[uiLocale].tour;
  const totalSteps = tourCopy.steps.length;
  const currentStep = tourCopy.steps[stepIndex] ?? tourCopy.steps[0];

  const completeAndCloseTour = useCallback(() => {
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(TOUR_COMPLETED_STORAGE_KEY, '1');
      } catch {
        // Ignore storage quota errors
      }
    }
    setTourCompleted(true);
    setTourOpen(false);
  }, [setTourCompleted, setTourOpen]);

  // Auto-open on first visit for real human browsers (skip automated webdriver runs unless opened explicitly)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (window.navigator.webdriver) return;
    try {
      const seen = window.localStorage.getItem(TOUR_COMPLETED_STORAGE_KEY);
      if (seen) {
        setTourCompleted(true);
      } else {
        setTourCompleted(false);
        setStepIndex(0);
        setDirection(1);
        setTourOpen(true);
      }
    } catch {
      // Ignore storage access errors
    }
  }, [setTourCompleted, setTourOpen]);

  // Reset to step 1 whenever user opens the tour
  useEffect(() => {
    if (tourOpen) {
      setStepIndex(0);
      setDirection(1);
    }
  }, [tourOpen]);

  const measureCurrentTarget = useCallback((idx: number) => {
    if (typeof window === 'undefined') return;
    const vw = window.innerWidth || 1280;
    const vh = window.innerHeight || 800;
    setViewport({ w: vw, h: vh });

    const el = findStepElement(idx);
    if (!el) {
      setTargetBox(null);
      return;
    }

    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) {
      setTargetBox(null);
      return;
    }

    // Clamp spotlight height if target section is taller than viewport so user always sees card + arrow
    const clampedTop = clamp(rect.top, 8, vh - 48);
    const maxVisibleHeight = Math.min(rect.height, Math.round(vh * 0.52));
    setTargetBox({
      top: clampedTop,
      left: clamp(rect.left, 8, vw - 40),
      width: Math.min(rect.width, vw - 16),
      height: maxVisibleHeight,
    });
  }, []);

  // Scroll target into view and measure on step change / resize / scroll
  useEffect(() => {
    if (!tourOpen || typeof window === 'undefined') return;

    const el = findStepElement(stepIndex);
    if (el && typeof el.scrollIntoView === 'function') {
      try {
        el.scrollIntoView({
          behavior: prefersReducedMotion ? 'auto' : 'smooth',
          block: stepIndex === 0 ? 'nearest' : 'center',
        });
      } catch {
        // Fallback for older or synthetic environments
      }
    }

    measureCurrentTarget(stepIndex);
    const settleTimer = window.setTimeout(() => measureCurrentTarget(stepIndex), 340);

    const handleViewportUpdate = () => measureCurrentTarget(stepIndex);
    window.addEventListener('resize', handleViewportUpdate, { passive: true });
    window.addEventListener('scroll', handleViewportUpdate, { passive: true });

    return () => {
      window.clearTimeout(settleTimer);
      window.removeEventListener('resize', handleViewportUpdate);
      window.removeEventListener('scroll', handleViewportUpdate);
    };
  }, [measureCurrentTarget, prefersReducedMotion, stepIndex, tourOpen]);

  const handleNext = useCallback(() => {
    if (stepIndex + 1 >= totalSteps) {
      completeAndCloseTour();
      return;
    }
    setDirection(1);
    setStepIndex((prev) => Math.min(totalSteps - 1, prev + 1));
  }, [completeAndCloseTour, stepIndex, totalSteps]);

  const handleBack = useCallback(() => {
    if (stepIndex <= 0) return;
    setDirection(-1);
    setStepIndex((prev) => Math.max(0, prev - 1));
  }, [stepIndex]);

  // Keyboard navigation while tour is open
  useEffect(() => {
    if (!tourOpen || typeof window === 'undefined') return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        completeAndCloseTour();
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        event.stopPropagation();
        handleNext();
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        event.stopPropagation();
        handleBack();
      }
    };

    window.addEventListener('keydown', handleKeyDown, { capture: true });
    return () => window.removeEventListener('keydown', handleKeyDown, { capture: true });
  }, [completeAndCloseTour, handleBack, handleNext, tourOpen]);

  if (!tourOpen) return null;

  const cardWidth = Math.min(420, viewport.w - 24);
  const cardEstimatedHeight = 252;

  // Determine card placement & directional pointer arrow geometry
  let cardTop = Math.max(24, Math.round((viewport.h - cardEstimatedHeight) / 2));
  let cardLeft = Math.max(12, Math.round((viewport.w - cardWidth) / 2));
  let arrowDirection: 'up' | 'down' = 'up';
  let arrowLeft = Math.round(viewport.w / 2);
  let arrowTop = Math.max(12, cardTop - 40);

  if (targetBox) {
    const targetCenterX = targetBox.left + targetBox.width / 2;
    const spaceBelow = viewport.h - (targetBox.top + targetBox.height);
    const placeBelow = spaceBelow >= cardEstimatedHeight + 48 || targetBox.top < viewport.h * 0.42;

    cardLeft = clamp(
      Math.round(targetCenterX - cardWidth / 2),
      12,
      Math.max(12, viewport.w - cardWidth - 12),
    );
    arrowLeft = clamp(Math.round(targetCenterX), 28, Math.max(28, viewport.w - 28));

    if (placeBelow) {
      arrowDirection = 'up';
      arrowTop = Math.round(targetBox.top + targetBox.height + 10);
      cardTop = clamp(arrowTop + 38, 16, Math.max(16, viewport.h - cardEstimatedHeight - 16));
    } else {
      arrowDirection = 'down';
      cardTop = clamp(
        Math.round(targetBox.top - cardEstimatedHeight - 48),
        16,
        Math.max(16, viewport.h - cardEstimatedHeight - 16),
      );
      arrowTop = Math.max(12, Math.round(targetBox.top - 42));
    }
  }

  const handleSelectLocale = (locale: UiLocale) => {
    setUiLocale(locale);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Interactive Studio Guide"
      data-testid="guided-tour"
      data-tour-step={stepIndex + 1}
      className="fixed inset-0 z-50 overflow-hidden"
    >
      {/* Dimmed Backdrop / Animated Spotlight Cutout */}
      {targetBox ? (
        <motion.div
          data-testid="tour-spotlight"
          aria-hidden="true"
          initial={false}
          animate={{
            top: targetBox.top - 6,
            left: targetBox.left - 6,
            width: targetBox.width + 12,
            height: targetBox.height + 12,
          }}
          transition={
            prefersReducedMotion ? { duration: 0 } : { duration: 0.42, ease: [0.65, 0, 0.35, 1] }
          }
          className="pointer-events-none fixed rounded-[22px] border-2 border-[#FFFFFF] shadow-[0_0_0_9999px_rgba(10,10,10,0.58)]"
        />
      ) : (
        <div aria-hidden="true" className="pointer-events-none fixed inset-0 bg-[#0A0A0A]/58" />
      )}

      {/* Animated Directional Pointer Arrow Pointing Directly at Target */}
      <motion.div
        data-testid="tour-pointer-arrow"
        data-arrow-direction={arrowDirection}
        aria-hidden="true"
        initial={false}
        animate={{
          top: arrowTop,
          left: arrowLeft - 18,
          y: prefersReducedMotion ? 0 : arrowDirection === 'up' ? [0, -7, 0] : [0, 7, 0],
        }}
        transition={{
          top: prefersReducedMotion
            ? { duration: 0 }
            : { duration: 0.35, ease: [0.65, 0, 0.35, 1] },
          left: prefersReducedMotion
            ? { duration: 0 }
            : { duration: 0.35, ease: [0.65, 0, 0.35, 1] },
          y: prefersReducedMotion
            ? { duration: 0 }
            : { duration: 1.1, repeat: Infinity, ease: 'easeInOut' },
        }}
        className="pointer-events-none fixed z-50 flex h-9 w-9 items-center justify-center rounded-full border border-[#0A0A0A] bg-[#FFFFFF] text-[#0A0A0A] shadow-[0_8px_24px_rgba(10,10,10,0.28)]"
      >
        <svg
          width="18"
          height="18"
          viewBox="0 0 20 20"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className={arrowDirection === 'down' ? 'rotate-180' : ''}
        >
          <path
            d="M10 16V4M10 4L4.5 9.5M10 4L15.5 9.5"
            stroke="#0A0A0A"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </motion.div>

      {/* Step Card Container */}
      <motion.div
        initial={false}
        animate={{ top: cardTop, left: cardLeft, width: cardWidth }}
        transition={
          prefersReducedMotion ? { duration: 0 } : { duration: 0.38, ease: [0.65, 0, 0.35, 1] }
        }
        className="fixed z-50"
      >
        <div
          data-testid="tour-card"
          className="overflow-hidden rounded-[26px] border border-[#0A0A0A] bg-[#FFFFFF] p-5 text-[#0A0A0A] shadow-[0_24px_64px_rgba(10,10,10,0.32)] sm:p-6"
        >
          {/* Card Top Header: Step Badge + Quick VIE/ENG + Skip */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span
                data-testid="tour-step-badge"
                className="rounded-full bg-[#0A0A0A] px-3 py-1 text-[11px] font-bold tracking-tight text-[#FFFFFF]"
              >
                {tourCopy.stepBadge(stepIndex + 1, totalSteps)}
              </span>

              <div className="inline-flex items-center rounded-full border border-[#EDEDED] bg-[#F6F6F6] p-0.5">
                <button
                  type="button"
                  data-testid="tour-locale-vi"
                  onClick={() => handleSelectLocale('vi')}
                  className={`cursor-pointer rounded-full px-2 py-0.5 text-[10px] font-extrabold tracking-[0.06em] transition-colors ${
                    uiLocale === 'vi'
                      ? 'bg-[#0A0A0A] text-[#FFFFFF]'
                      : 'text-[#6B6B6B] hover:text-[#0A0A0A]'
                  }`}
                >
                  VIE
                </button>
                <button
                  type="button"
                  data-testid="tour-locale-en"
                  onClick={() => handleSelectLocale('en')}
                  className={`cursor-pointer rounded-full px-2 py-0.5 text-[10px] font-extrabold tracking-[0.06em] transition-colors ${
                    uiLocale === 'en'
                      ? 'bg-[#0A0A0A] text-[#FFFFFF]'
                      : 'text-[#6B6B6B] hover:text-[#0A0A0A]'
                  }`}
                >
                  ENG
                </button>
              </div>
            </div>

            <button
              type="button"
              data-testid="tour-skip-btn"
              onClick={completeAndCloseTour}
              className="cursor-pointer rounded-full px-2.5 py-1 text-xs font-semibold text-[#6B6B6B] transition-colors hover:bg-[#F6F6F6] hover:text-[#0A0A0A]"
            >
              {tourCopy.skip}
            </button>
          </div>

          {/* Animated Step Content (Next / Back slide transition) */}
          <div className="mt-4 min-h-[96px]">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={`tour-step-${stepIndex}-${uiLocale}`}
                initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, x: direction * 24 }}
                animate={{ opacity: 1, x: 0 }}
                exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, x: -direction * 20 }}
                transition={{ duration: 0.24, ease: [0.65, 0, 0.35, 1] }}
              >
                <h3
                  data-testid="tour-step-title"
                  className="text-base font-extrabold tracking-tight text-[#0A0A0A] sm:text-lg"
                >
                  {currentStep.title}
                </h3>
                <p
                  data-testid="tour-step-body"
                  className="mt-2 text-xs leading-relaxed text-[#6B6B6B] sm:text-[13.5px]"
                >
                  {currentStep.body}
                </p>
              </motion.div>
            </AnimatePresence>
          </div>

          {/* Footer Controls: Progress Dots + Back + Next/Finish */}
          <div className="mt-5 flex items-center justify-between gap-3 border-t border-[#EEEEEE] pt-3.5">
            <div className="flex items-center gap-1.5" aria-label="Tour progress">
              {tourCopy.steps.map((_, idx) => {
                const active = idx === stepIndex;
                return (
                  <button
                    key={idx}
                    type="button"
                    aria-label={`Go to step ${idx + 1}`}
                    onClick={() => {
                      setDirection(idx >= stepIndex ? 1 : -1);
                      setStepIndex(idx);
                    }}
                    className={`h-1.5 cursor-pointer rounded-full transition-all duration-300 ${
                      active ? 'w-5 bg-[#0A0A0A]' : 'w-1.5 bg-[#DCDCDC] hover:bg-[#6B6B6B]'
                    }`}
                  />
                );
              })}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                data-testid="tour-back-btn"
                onClick={handleBack}
                disabled={stepIndex === 0}
                className="cursor-pointer rounded-full border border-[#E5E5E5] bg-[#FFFFFF] px-3.5 py-1.5 text-xs font-semibold text-[#0A0A0A] transition-colors hover:border-[#0A0A0A] disabled:cursor-not-allowed disabled:opacity-35"
              >
                {tourCopy.back}
              </button>

              <button
                type="button"
                data-testid="tour-next-btn"
                onClick={handleNext}
                className="cursor-pointer rounded-full bg-[#0A0A0A] px-4 py-1.5 text-xs font-bold text-[#FFFFFF] transition-opacity hover:opacity-90"
              >
                {stepIndex + 1 === totalSteps ? tourCopy.finish : tourCopy.next}
              </button>
            </div>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
