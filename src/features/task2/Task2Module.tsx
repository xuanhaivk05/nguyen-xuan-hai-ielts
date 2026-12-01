'use client';

import type { Task2ModuleProps } from '@/types/contracts';

export function Task2Module(_props: Task2ModuleProps) {
  return (
    <div data-testid="task2-module-stub" className="rounded-[26px] border border-[#EEEEEE] p-6">
      <p className="eyebrow-label">Module 02</p>
      <h2 className="mt-2 text-2xl font-bold tracking-tight">Writing Task 2</h2>
    </div>
  );
}
