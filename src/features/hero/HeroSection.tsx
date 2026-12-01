'use client';

import { useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { PillButton } from '@/components/ui/PillButton';
import { useReducedMotionPreference } from '@/components/ui/useReducedMotionPreference';
import { scrollToSection, syncUrlHash, useStudioStore } from '@/store/studioStore';

const HeroCanvas = dynamic(() => import('./HeroCanvas'), {
  ssr: false,
});

function ArchitecturalArcBackdrop() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 1440 900"
      fill="none"
      preserveAspectRatio="xMidYMid slice"
      className="pointer-events-none absolute inset-0 h-full w-full select-none"
    >
      <circle cx="720" cy="430" r="240" stroke="#F1F1F1" strokeWidth="1" />
      <circle cx="720" cy="430" r="390" stroke="#F1F1F1" strokeWidth="1" />
      <circle cx="720" cy="430" r="555" stroke="#F1F1F1" strokeWidth="1" />
      <circle cx="720" cy="430" r="735" stroke="#F1F1F1" strokeWidth="1" />
      <path d="M120 760C360 585 1080 585 1320 760" stroke="#F1F1F1" strokeWidth="1" />
      <path d="M180 140C420 295 1020 295 1260 140" stroke="#F1F1F1" strokeWidth="1" />
      <line x1="720" y1="36" x2="720" y2="864" stroke="#F5F5F5" strokeWidth="1" />
    </svg>
  );
}

export function HeroSection() {
  const sectionRef = useRef<HTMLElement>(null);
  const scrollProgressRef = useRef(0);
  const prefersReducedMotion = useReducedMotionPreference();
  const [sceneHydrated, setSceneHydrated] = useState(false);
  const requestModuleFlip = useStudioStore((s) => s.requestModuleFlip);

  useEffect(() => {
    if (prefersReducedMotion) return;

    const handleScroll = () => {
      const el = sectionRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const total = Math.max(rect.height, 1);
      const progress = Math.min(1, Math.max(0, -rect.top / total));
      scrollProgressRef.current = progress;
    };

    handleScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, [prefersReducedMotion]);

  const showStaticPosterHeadline = prefersReducedMotion || !sceneHydrated;

  const handleStartWriting = () => {
    syncUrlHash('task2');
    requestModuleFlip('task2');
    scrollToSection('practice-book', prefersReducedMotion);
  };

  const handleExploreIdeaLab = () => {
    syncUrlHash('lab');
    scrollToSection('lab', prefersReducedMotion);
  };

  return (
    <section
      id="hero-studio"
      ref={sectionRef}
      data-testid="hero-section"
      className="relative flex min-h-[calc(100svh-7.5rem)] flex-col justify-between overflow-hidden bg-[#FFFFFF] px-5 pt-6 pb-6 sm:px-8 md:min-h-[calc(100svh-6.25rem)] md:px-12 md:pt-8 md:pb-8"
    >
      {/* Subtle Architectural Concentric Hairlines (#F1F1F1) */}
      <ArchitecturalArcBackdrop />

      {/* Dynamic WebGL Extruded 3D Studio Scene (disabled cleanly under prefers-reduced-motion) */}
      {!prefersReducedMotion && (
        <div
          className={`pointer-events-auto absolute inset-x-0 top-0 bottom-24 transition-opacity duration-700 ease-[cubic-bezier(0.65,0,0.35,1)] md:bottom-20 ${
            sceneHydrated ? 'opacity-100' : 'opacity-0'
          }`}
        >
          <HeroCanvas
            scrollProgressRef={scrollProgressRef}
            onSceneReady={() => setSceneHydrated(true)}
          />
        </div>
      )}

      {/* Top Editorial Eyebrow Row */}
      <div className="relative z-10 flex items-center justify-between gap-4">
        <p className="eyebrow-label">Academic Writing Studio · Task 1 &amp; Task 2</p>
        <span className="hidden rounded-full border border-[#EEEEEE] bg-[#F6F6F6] px-3 py-1 text-[11px] font-semibold tracking-[0.1em] text-[#6B6B6B] uppercase sm:inline-flex">
          Band 6.0 – 8.5 Rubric
        </span>
      </div>

      {/* Central Poster Anchor:
          - Visually prominent before WebGL hydration AND in prefers-reduced-motion mode.
          - Switches cleanly to sr-only once 3D scene hydrates so assistive tech & SEO always read <h1>Nguyen Xuan Hai IELTS</h1> without duplicate visual text. */}
      <div
        className={
          showStaticPosterHeadline
            ? 'relative z-10 my-auto py-8 text-center transition-opacity duration-500 ease-[cubic-bezier(0.65,0,0.35,1)] md:py-12'
            : 'sr-only'
        }
      >
        <h1 className="hero-headline mx-auto max-w-[14ch] tracking-[-0.035em]">
          Nguyen Xuan Hai IELTS
        </h1>
      </div>

      {/* Calm Bottom Editorial Action Bar + Scroll Cue */}
      <div className="relative z-10 mt-auto flex flex-col gap-6 pt-6 md:flex-row md:items-end md:justify-between">
        <div className="max-w-lg space-y-4">
          <p className="text-base leading-relaxed text-[#0A0A0A]/70 md:text-[17px]">
            Practise Academic Writing Task 1 charts, processes, and maps alongside Task 2 essays
            with strict criterion-by-criterion examiner feedback.
          </p>
          <div className="flex flex-wrap items-center gap-2.5">
            <PillButton variant="primary" size="lg" onClick={handleStartWriting}>
              Start writing
            </PillButton>
            <PillButton variant="secondary" size="lg" onClick={handleExploreIdeaLab}>
              Explore Idea Lab
            </PillButton>
          </div>
        </div>

        {/* Refined Monochrome Scroll Cue -> Page 2: Idea Lab (#lab) */}
        <a
          href="#lab"
          onClick={(event) => {
            event.preventDefault();
            handleExploreIdeaLab();
          }}
          aria-label="Scroll to Idea Lab"
          className="group inline-flex items-center gap-2.5 self-start rounded-full border border-[#EEEEEE] bg-[#FFFFFF]/90 px-4 py-2 text-[11px] font-semibold tracking-[0.12em] text-[#6B6B6B] uppercase transition-colors duration-300 hover:border-[#0A0A0A] hover:text-[#0A0A0A] md:self-end"
        >
          <span>Scroll</span>
          <span
            aria-hidden="true"
            className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-[#F6F6F6] text-[#0A0A0A] transition-transform duration-500 ease-[cubic-bezier(0.65,0,0.35,1)] group-hover:translate-y-0.5"
          >
            ↓
          </span>
        </a>
      </div>
    </section>
  );
}
