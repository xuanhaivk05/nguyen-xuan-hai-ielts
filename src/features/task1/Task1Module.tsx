'use client';

import type { Task1ModuleProps } from '@/types/contracts';

export function Task1Module(_props: Task1ModuleProps) {
  return (
    <div data-testid="task1-module-stub" className="rounded-[26px] border border-[#EEEEEE] p-6">
      <p className="eyebrow-label">Module 01</p>
      <h2 className="mt-2 text-2xl font-bold tracking-tight">Writing Task 1</h2>
    </div>
  );
}
