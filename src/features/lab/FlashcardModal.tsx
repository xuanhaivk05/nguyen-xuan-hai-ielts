'use client';

import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { useReducedMotionPreference } from '@/components/ui/useReducedMotionPreference';
import type { CollocationItem } from '@/types/contracts';

const FLIP_EASE: [number, number, number, number] = [0.65, 0, 0.35, 1];

export interface FlashcardModalProps {
  items: readonly CollocationItem[];
  showVietnamese: boolean;
  onClose: () => void;
}

export function FlashcardModal({ items, showVietnamese, onClose }: FlashcardModalProps) {
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const prefersReducedMotion = useReducedMotionPreference();

  const safeItems = items.length > 0 ? items : [];
  const current = safeItems[index % Math.max(1, safeItems.length)];

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      } else if (event.key === ' ' || event.key === 'Enter') {
        if ((event.target as HTMLElement)?.tagName === 'BUTTON') return;
        event.preventDefault();
        setFlipped((f) => !f);
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        setFlipped(false);
        setIndex((i) => (i + 1) % Math.max(1, safeItems.length));
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        setFlipped(false);
        setIndex((i) => (i - 1 + Math.max(1, safeItems.length)) % Math.max(1, safeItems.length));
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose, safeItems.length]);

  if (!current) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Collocation flashcard review"
      data-testid="lab-flashcard-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0A0A0A]/55 p-4 backdrop-blur-xs"
    >
      <div className="w-full max-w-xl rounded-[28px] border border-[#EEEEEE] bg-white p-6 sm:p-8">
        <div className="flex items-center justify-between gap-3 border-b border-[#EEEEEE] pb-4">
          <div>
            <p className="eyebrow-label">Flashcard Deck · {current.topic}</p>
            <p className="mt-0.5 text-xs font-semibold tabular-nums text-[#0A0A0A]">
              Card {index + 1} of {safeItems.length} · {current.subTheme}
            </p>
          </div>
          <button
            type="button"
            data-testid="close-flashcards-btn"
            onClick={onClose}
            className="rounded-full border border-[#EDEDED] bg-[#F6F6F6] px-3.5 py-1.5 text-xs font-semibold text-[#0A0A0A] hover:border-[#0A0A0A]"
          >
            Close
          </button>
        </div>

        {/* 3D Page-Flip Flashcard Stage */}
        <div className="perspective-book my-6">
          {prefersReducedMotion ? (
            <button
              type="button"
              data-testid="flashcard-flip-surface"
              onClick={() => setFlipped((f) => !f)}
              className="flex min-h-[250px] w-full cursor-pointer flex-col justify-between rounded-[24px] border border-[#0A0A0A] bg-[#FAFAFA] p-6 text-left transition-opacity duration-200"
            >
              {!flipped ? (
                <>
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="rounded-full bg-[#0A0A0A] px-2.5 py-0.5 font-bold text-white">
                      Band {current.level}
                    </span>
                    <span className="rounded-full border border-[#E5E5E5] bg-white px-2.5 py-0.5 font-medium text-[#6B6B6B]">
                      {current.pattern}
                    </span>
                  </div>
                  <p className="my-6 text-2xl font-extrabold tracking-[-0.02em] text-[#0A0A0A] sm:text-3xl">
                    {current.phrase}
                  </p>
                  <p className="text-xs text-[#6B6B6B]">
                    Click card to reveal meaning &amp; example
                  </p>
                </>
              ) : (
                <>
                  <p className="text-xs font-bold uppercase tracking-[0.12em] text-[#6B6B6B]">
                    Meaning &amp; Usage
                  </p>
                  <div className="my-4 space-y-2.5">
                    <p className="text-base font-bold text-[#0A0A0A]">{current.meaningEn}</p>
                    {showVietnamese && current.meaningVi && (
                      <p className="text-sm font-medium text-[#6B6B6B]">{current.meaningVi}</p>
                    )}
                    <p className="rounded-xl border border-[#EEEEEE] bg-white p-3.5 text-sm leading-relaxed text-[#0A0A0A]">
                      “{current.example}”
                    </p>
                  </div>
                  <p className="text-xs text-[#6B6B6B]">Click card to flip back</p>
                </>
              )}
            </button>
          ) : (
            <motion.button
              type="button"
              data-testid="flashcard-flip-surface"
              onClick={() => setFlipped((f) => !f)}
              animate={{ rotateY: flipped ? -180 : 0 }}
              transition={{ duration: 0.72, ease: FLIP_EASE }}
              style={{ transformOrigin: 'center center' }}
              className="preserve-3d relative min-h-[260px] w-full cursor-pointer text-left"
            >
              {/* Front Leaf */}
              <div className="backface-hidden absolute inset-0 flex flex-col justify-between rounded-[24px] border border-[#0A0A0A] bg-[#FAFAFA] p-6">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="rounded-full bg-[#0A0A0A] px-2.5 py-0.5 font-bold text-white">
                    Band {current.level}
                  </span>
                  <span className="rounded-full border border-[#E5E5E5] bg-white px-2.5 py-0.5 font-medium text-[#6B6B6B]">
                    {current.pattern}
                  </span>
                </div>
                <p className="my-auto text-2xl font-extrabold tracking-[-0.02em] text-[#0A0A0A] sm:text-3xl">
                  {current.phrase}
                </p>
                <div className="flex items-center justify-between text-xs text-[#6B6B6B]">
                  <span>Tap or press Space to flip</span>
                  {current.functionTag && <span className="uppercase">{current.functionTag}</span>}
                </div>
              </div>

              {/* Back Leaf */}
              <div
                style={{ transform: 'rotateY(180deg)' }}
                className="backface-hidden absolute inset-0 flex flex-col justify-between rounded-[24px] border border-[#0A0A0A] bg-white p-6"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#6B6B6B]">
                    {current.phrase}
                  </span>
                  <span className="rounded-full bg-[#F6F6F6] px-2.5 py-0.5 text-[11px] font-semibold text-[#0A0A0A]">
                    Band {current.level}
                  </span>
                </div>
                <div className="my-auto space-y-2.5">
                  <p className="text-base font-bold text-[#0A0A0A]">{current.meaningEn}</p>
                  {showVietnamese && current.meaningVi && (
                    <p className="text-sm font-medium text-[#6B6B6B]">{current.meaningVi}</p>
                  )}
                  <p className="rounded-xl border border-[#EEEEEE] bg-[#FAFAFA] p-3.5 text-sm leading-relaxed text-[#0A0A0A]">
                    “{current.example}”
                  </p>
                </div>
                <p className="text-xs text-[#6B6B6B]">Tap to flip back</p>
              </div>
            </motion.button>
          )}
        </div>

        {/* Deck Controls */}
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            data-testid="flashcard-prev"
            onClick={() => {
              setFlipped(false);
              setIndex((i) => (i - 1 + safeItems.length) % safeItems.length);
            }}
            className="rounded-full border border-[#EDEDED] bg-[#F6F6F6] px-4 py-2 text-xs font-semibold text-[#0A0A0A] hover:border-[#0A0A0A]"
          >
            ← Previous
          </button>
          <button
            type="button"
            data-testid="flashcard-flip-btn"
            onClick={() => setFlipped((f) => !f)}
            className="rounded-full bg-[#0A0A0A] px-5 py-2 text-xs font-bold text-white hover:opacity-90"
          >
            {flipped ? 'Show phrase' : 'Flip card'}
          </button>
          <button
            type="button"
            data-testid="flashcard-next"
            onClick={() => {
              setFlipped(false);
              setIndex((i) => (i + 1) % safeItems.length);
            }}
            className="rounded-full border border-[#EDEDED] bg-[#F6F6F6] px-4 py-2 text-xs font-semibold text-[#0A0A0A] hover:border-[#0A0A0A]"
          >
            Next →
          </button>
        </div>
      </div>
    </div>
  );
}
