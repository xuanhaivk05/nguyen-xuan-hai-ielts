'use client';

import type { ActiveModuleId } from '@/types/contracts';
import { scrollToSection, syncUrlModuleHash, useStudioStore } from '@/store/studioStore';
import { PillButton } from '@/components/ui/PillButton';
import { useReducedMotionPreference } from '@/components/ui/useReducedMotionPreference';

function MonogramMark() {
  return (
    <span
      aria-hidden="true"
      className="relative inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#0A0A0A]"
    >
      {/* Architectural circle-cutout monogram inspired by the Unique concept reference */}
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

  const handleModuleNav = (module: ActiveModuleId) => {
    syncUrlModuleHash(module);
    requestModuleFlip(module);
    scrollToSection('practice-book', prefersReducedMotion);
  };

  const handleSectionNav = (sectionId: string) => {
    scrollToSection(sectionId, prefersReducedMotion);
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
            handleSectionNav('hero-studio');
          }}
          className="group inline-flex items-center gap-2.5 rounded-full pr-2 py-0.5 text-[#0A0A0A] transition-opacity duration-300 hover:opacity-80"
        >
          <MonogramMark />
          <span className="text-[15px] font-bold tracking-[-0.02em] sm:text-base">
            Nguyen Xuan Hai
          </span>
          <span className="hidden rounded-full border border-[#EEEEEE] bg-[#F6F6F6] px-2 py-0.5 text-[10px] font-semibold tracking-[0.12em] text-[#6B6B6B] uppercase lg:inline-block">
            IELTS
          </span>
        </a>

        {/* Center / Right Navigation Links + Primary CTA */}
        <div className="flex items-center gap-1.5 sm:gap-2 md:gap-5">
          <nav aria-label="Primary studio navigation" className="hidden items-center gap-1 md:flex">
            <button
              type="button"
              onClick={() => handleModuleNav('task1')}
              aria-current={activeModule === 'task1' ? 'true' : undefined}
              className={`cursor-pointer rounded-full px-3.5 py-1.5 text-sm font-medium transition-all duration-500 ease-[cubic-bezier(0.65,0,0.35,1)] ${
                activeModule === 'task1'
                  ? 'bg-[#F6F6F6] font-semibold text-[#0A0A0A]'
                  : 'text-[#6B6B6B] hover:bg-[#F6F6F6] hover:text-[#0A0A0A]'
              }`}
            >
              Task 1
            </button>
            <button
              type="button"
              onClick={() => handleModuleNav('task2')}
              aria-current={activeModule === 'task2' ? 'true' : undefined}
              className={`cursor-pointer rounded-full px-3.5 py-1.5 text-sm font-medium transition-all duration-500 ease-[cubic-bezier(0.65,0,0.35,1)] ${
                activeModule === 'task2'
                  ? 'bg-[#F6F6F6] font-semibold text-[#0A0A0A]'
                  : 'text-[#6B6B6B] hover:bg-[#F6F6F6] hover:text-[#0A0A0A]'
              }`}
            >
              Task 2
            </button>
            <a
              href="#method"
              onClick={(event) => {
                event.preventDefault();
                handleSectionNav('method');
              }}
              className="rounded-full px-3.5 py-1.5 text-sm font-medium text-[#6B6B6B] transition-all duration-500 ease-[cubic-bezier(0.65,0,0.35,1)] hover:bg-[#F6F6F6] hover:text-[#0A0A0A]"
            >
              Method
            </a>
            <a
              href="#history"
              onClick={(event) => {
                event.preventDefault();
                handleSectionNav('history');
              }}
              className="rounded-full px-3.5 py-1.5 text-sm font-medium text-[#6B6B6B] transition-all duration-500 ease-[cubic-bezier(0.65,0,0.35,1)] hover:bg-[#F6F6F6] hover:text-[#0A0A0A]"
            >
              History
            </a>
          </nav>

          <PillButton
            variant="primary"
            size="sm"
            onClick={() => handleSectionNav('practice-book')}
            className="sm:h-10 sm:px-5 sm:text-[13px]"
          >
            Start writing
          </PillButton>
        </div>
      </div>

      {/* Compact Mobile Sub-Bar (< 768px) */}
      <nav
        aria-label="Mobile studio navigation"
        className="mt-2.5 flex items-center gap-1 overflow-x-auto pt-2 border-t border-[#F1F1F1] md:hidden"
      >
        <button
          type="button"
          onClick={() => handleModuleNav('task1')}
          className={`shrink-0 cursor-pointer rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
            activeModule === 'task1' ? 'bg-[#0A0A0A] text-[#FFFFFF]' : 'bg-[#F6F6F6] text-[#6B6B6B]'
          }`}
        >
          Task 1
        </button>
        <button
          type="button"
          onClick={() => handleModuleNav('task2')}
          className={`shrink-0 cursor-pointer rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
            activeModule === 'task2' ? 'bg-[#0A0A0A] text-[#FFFFFF]' : 'bg-[#F6F6F6] text-[#6B6B6B]'
          }`}
        >
          Task 2
        </button>
        <a
          href="#method"
          onClick={(event) => {
            event.preventDefault();
            handleSectionNav('method');
          }}
          className="shrink-0 rounded-full bg-[#F6F6F6] px-3 py-1 text-xs font-medium text-[#6B6B6B]"
        >
          Method
        </a>
        <a
          href="#history"
          onClick={(event) => {
            event.preventDefault();
            handleSectionNav('history');
          }}
          className="shrink-0 rounded-full bg-[#F6F6F6] px-3 py-1 text-xs font-medium text-[#6B6B6B]"
        >
          History
        </a>
      </nav>
    </header>
  );
}
