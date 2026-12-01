import { Task1Module } from '@/features/task1/Task1Module';
import { Task2Module } from '@/features/task2/Task2Module';
import { ProgressHistory } from '@/features/history/ProgressHistory';

export default function HomePage() {
  return (
    <main className="mx-auto max-w-[1600px] overflow-hidden rounded-[var(--shell-radius)] border border-[#E6E6E6] bg-white">
      <section className="flex min-h-[85vh] flex-col justify-between p-8 md:p-14">
        <p className="eyebrow-label">IELTS Writing Studio</p>
        <h1 className="hero-headline">Nguyen Xuan Hai IELTS</h1>
        <p className="max-w-xl text-base text-[#0A0A0A]/70 md:text-lg">
          Academic Writing Task 1 &amp; Task 2 practice book with strict examiner feedback.
        </p>
      </section>
      <section id="practice-book" className="border-t border-[#EEEEEE] p-8 md:p-14">
        <Task1Module />
        <Task2Module />
      </section>
      <section id="history" className="p-8 md:p-14">
        <ProgressHistory />
      </section>
    </main>
  );
}
