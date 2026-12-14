import { AuthGateModal } from '@/components/auth/AuthGateModal';
import { TopNav } from '@/components/nav/TopNav';
import { GuidedTour } from '@/components/onboarding/GuidedTour';
import { StudioHistorySection } from '@/components/ui/StudioHistorySection';
import { PracticeBook } from '@/features/book/PracticeBook';
import { HeroSection } from '@/features/hero/HeroSection';
import { IdeaLabSection } from '@/features/lab/IdeaLabSection';

export default function HomePage() {
  return (
    <main className="mx-auto max-w-[1600px] overflow-x-clip rounded-[var(--shell-radius)] border border-[#E6E6E6] bg-[#FFFFFF] shadow-[0_12px_48px_-24px_rgba(10,10,10,0.08)]">
      {/* Required Account Registration / Login Gate (blurred over main studio) */}
      <AuthGateModal />

      {/* Interactive Step-by-Step Onboarding Tour (Auto-shows on first visit + via Guide button) */}
      <GuidedTour />

      {/* Minimal Framed Studio Navigation */}
      <TopNav />

      {/* Page 1: Full-Viewport Extruded 3D Studio Hero (Scroll hand-off -> Page 2 #lab) */}
      <HeroSection />

      {/* Page 2: Pre-Writing Idea Lab (#lab) */}
      <IdeaLabSection />

      {/* Page 3: Pinned 3D Spine-Hinged Practice Book (#task1, #task2) */}
      <PracticeBook />

      {/* Signature Dark Rounded Progress History & Band Trajectory */}
      <StudioHistorySection />

      {/* Minimal Monochrome Studio Footer */}
      <footer className="border-t border-[#EEEEEE] bg-[#FFFFFF] px-5 py-7 sm:px-8 md:px-12">
        <div className="mx-auto flex max-w-[1440px] flex-col items-start justify-between gap-3 text-xs text-[#6B6B6B] sm:flex-row sm:items-center">
          <div className="flex items-center gap-2.5">
            <span className="font-bold tracking-tight text-[#0A0A0A]">Nguyen Xuan Hai IELTS</span>
            <span aria-hidden="true">·</span>
            <span>Personal Academic Writing Studio</span>
          </div>
          <p>
            Rubric-aligned AI band estimate for personal practice — not an official IELTS score.
          </p>
        </div>
      </footer>
    </main>
  );
}
