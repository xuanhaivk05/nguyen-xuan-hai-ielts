import { TopNav } from '@/components/nav/TopNav';
import { EditorialReveal } from '@/components/ui/EditorialReveal';
import { StudioHistorySection } from '@/components/ui/StudioHistorySection';
import { HeroSection } from '@/features/hero/HeroSection';
import { PracticeBook } from '@/features/book/PracticeBook';

const STUDIO_PILLARS = [
  {
    code: '01 · VISUAL & DATA SYNTHESIS',
    title: '7 Task 1 Formats',
    detail:
      'Line graphs, bar charts, pie charts, tables, mixed charts, processes, and before/after maps rendered strictly in monochrome.',
  },
  {
    code: '02 · DISCURSIVE ARCHITECTURE',
    title: '10 Task 2 Themes',
    detail:
      'Curated academic essay prompts spanning Opinion, Discuss Both Views, Advantages, Problem & Solution, and Two-Part structures.',
  },
  {
    code: '03 · EXAMINER CALIBRATION',
    title: '4 Official Criteria',
    detail:
      'Half-band rubric scoring across Task Achievement/Response, Coherence & Cohesion, Lexical Resource, and Grammar with inline quote fixes.',
  },
] as const;

export default function HomePage() {
  return (
    <main className="mx-auto max-w-[1600px] overflow-x-clip rounded-[var(--shell-radius)] border border-[#E6E6E6] bg-[#FFFFFF] shadow-[0_12px_48px_-24px_rgba(10,10,10,0.08)]">
      {/* Minimal Framed Studio Navigation */}
      <TopNav />

      {/* Page 1: Full-Viewport Extruded 3D Studio Hero */}
      <HeroSection />

      {/* Architectural Method Strip (Cardless Editorial Columns) */}
      <section
        id="method"
        aria-label="Studio Method Overview"
        className="border-t border-[#EEEEEE] bg-[#FFFFFF] px-5 py-10 sm:px-8 md:px-12 md:py-14"
      >
        <div className="mx-auto max-w-[1440px]">
          <EditorialReveal>
            <div className="grid grid-cols-1 divide-y divide-[#EEEEEE] md:grid-cols-3 md:divide-x md:divide-y-0">
              {STUDIO_PILLARS.map((pillar, idx) => (
                <div
                  key={pillar.code}
                  className={`py-6 md:py-2 ${
                    idx === 0 ? 'md:pr-8' : idx === 1 ? 'md:px-8' : 'md:pl-8'
                  }`}
                >
                  <p className="eyebrow-label">{pillar.code}</p>
                  <h2 className="mt-2.5 text-xl font-bold tracking-[-0.02em] text-[#0A0A0A] lg:text-2xl">
                    {pillar.title}
                  </h2>
                  <p className="mt-2 text-sm leading-relaxed text-[#0A0A0A]/70">{pillar.detail}</p>
                </div>
              ))}
            </div>
          </EditorialReveal>
        </div>
      </section>

      {/* Page 2: Sticky 3D Spine-Hinged Practice Book */}
      <PracticeBook />

      {/* Progress History & Band Trajectory */}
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
