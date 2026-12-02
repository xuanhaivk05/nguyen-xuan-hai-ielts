'use client';

import { PillButton } from '@/components/ui/PillButton';
import { useReducedMotionPreference } from '@/components/ui/useReducedMotionPreference';
import { scrollToSection, syncUrlHash, useStudioStore } from '@/store/studioStore';

function MonogramMark() {
  return (
    <span
      aria-hidden="true"
      className="relative inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#0A0A0A]"
    >
      <svg
        width="18"
        height="18"
        viewBox="0 0 18 18"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <circle cx="9" cy="9" r="6.5" stroke="#FFFFFF" strokeWidth="1.75" />
        <circle cx="12.25" cy="5.75" r="2.25" fill="#0A0A0A" />
        <circle cx="12.25" cy="5.75" r="1.15" fill="#FFFFFF" />
        <path d="M5.6 12.4L12.4 5.6" stroke="#FFFFFF" strokeWidth="1.5" strokeLinecap="round" />
      </svg>
    </span>
  );
}

export function TopNav() {
  const activeModule = useStudioStore((s) => s.activeModule);
  const requestModuleFlip = useStudioStore((s) => s.requestModuleFlip);
  const prefersReducedMotion = useReducedMotionPreference();

  const handleIdeaLabNav = () => {
    syncUrlHash('lab');
    scrollToSection('lab', prefersReducedMotion);
  };

  const handlePracticeNav = () => {
    syncUrlHash(activeModule);
    scrollToSection('practice-book', prefersReducedMotion);
  };

  const handleStartWriting = () => {
    syncUrlHash('task2');
    requestModuleFlip('task2');
    scrollToSection('practice-book', prefersReducedMotion);
  };

  return (
    <header
      data-testid="top-nav"
      className="relative z-30 border-b border-[#EEEEEE] bg-[#FFFFFF]/95 px-4 py-3.5 backdrop-blur-sm sm:px-7 md:px-10 md:py-4"
    >
      <div className="flex items-center justify-between gap-3">
        {/* Brand Monogram + Wordmark */}
        <a
          href="#hero-studio"
          onClick={(event) => {
            event.preventDefault();
            scrollToSection('hero-studio', prefersReducedMotion);
          }}
          className="group inline-flex items-center gap-2.5 rounded-full py-0.5 pr-2 text-[#0A0A0A] transition-opacity duration-300 hover:opacity-80"
        >
          <MonogramMark />
          <span className="text-[15px] font-bold tracking-[-0.02em] sm:text-base">
            Nguyen Xuan Hai
          </span>
          <span className="hidden rounded-full border border-[#EEEEEE] bg-[#F6F6F6] px-2 py-0.5 text-[10px] font-semibold tracking-[0.12em] text-[#6B6B6B] uppercase lg:inline-block">
            IELTS
          </span>
        </a>

        {/* Links: "Idea Lab" & "Practice" + Black Pill CTA "Start writing" (-> #task2) */}
        <div className="flex items-center gap-1.5 sm:gap-2 md:gap-4">
          <nav aria-label="Primary studio navigation" className="hidden items-center gap-1 md:flex">
            <a
              href="#lab"
              data-testid="nav-idea-lab"
              onClick={(event) => {
                event.preventDefault();
                handleIdeaLabNav();
              }}
              className="rounded-full px-4 py-1.5 text-sm font-medium text-[#6B6B6B] transition-all duration-500 ease-[cubic-bezier(0.65,0,0.35,1)] hover:bg-[#F6F6F6] hover:text-[#0A0A0A]"
            >
              Idea Lab
            </a>
            <a
              href="#practice-book"
              data-testid="nav-practice"
              onClick={(event) => {
                event.preventDefault();
                handlePracticeNav();
              }}
              className="rounded-full px-4 py-1.5 text-sm font-medium text-[#6B6B6B] transition-all duration-500 ease-[cubic-bezier(0.65,0,0.35,1)] hover:bg-[#F6F6F6] hover:text-[#0A0A0A]"
            >
              Practice
            </a>
            <a
              href="#history"
              onClick={(event) => {
                event.preventDefault();
                scrollToSection('history', prefersReducedMotion);
              }}
              className="rounded-full px-3.5 py-1.5 text-sm font-medium text-[#6B6B6B] transition-all duration-500 ease-[cubic-bezier(0.65,0,0.35,1)] hover:bg-[#F6F6F6] hover:text-[#0A0A0A]"
            >
              History
            </a>
          </nav>

          <PillButton
            variant="primary"
            size="sm"
            data-testid="nav-start-writing"
            onClick={handleStartWriting}
            className="sm:h-10 sm:px-5 sm:text-[13px]"
          >
            Start writing
          </PillButton>
        </div>
      </div>

      {/* Compact Mobile Sub-Bar (< 768px) */}
      <nav
        aria-label="Mobile studio navigation"
        className="mt-2.5 flex items-center gap-1.5 overflow-x-auto border-t border-[#F1F1F1] pt-2 md:hidden"
      >
        <a
          href="#lab"
          onClick={(event) => {
            event.preventDefault();
            handleIdeaLabNav();
          }}
          className="shrink-0 rounded-full bg-[#F6F6F6] px-3 py-1 text-xs font-semibold text-[#0A0A0A]"
        >
          Idea Lab
        </a>
        <a
          href="#practice-book"
          onClick={(event) => {
            event.preventDefault();
            handlePracticeNav();
          }}
          className="shrink-0 rounded-full bg-[#F6F6F6] px-3 py-1 text-xs font-semibold text-[#0A0A0A]"
        >
          Practice
        </a>
        <a
          href="#history"
          onClick={(event) => {
            event.preventDefault();
            scrollToSection('history', prefersReducedMotion);
          }}
          className="shrink-0 rounded-full bg-[#F6F6F6] px-3 py-1 text-xs font-medium text-[#6B6B6B]"
        >
          History
        </a>
      </nav>
    </header>
  );
}
