import type { ActiveModuleId } from '@/types/contracts';

export interface ModuleGuidanceCard {
  index: string;
  title: string;
  body: string;
}

export interface ModuleBriefing {
  id: ActiveModuleId;
  moduleCode: string;
  shortTabLabel: string;
  title: string;
  timingAndWordsPill: string;
  weightPill: string;
  summary: string;
  guidanceCards: readonly [ModuleGuidanceCard, ModuleGuidanceCard, ModuleGuidanceCard];
}

export const BOOK_BRIEFINGS: Record<ActiveModuleId, ModuleBriefing> = {
  task1: {
    id: 'task1',
    moduleCode: 'MODULE 01',
    shortTabLabel: 'Task 1',
    title: 'Academic Writing Task 1',
    timingAndWordsPill: '20 min · 150+ words',
    weightPill: '33% of Writing score',
    summary:
      'Summarise visual information across line graphs, bar charts, pie charts, tables, mixed charts, processes, and maps with objective analytical precision.',
    guidanceCards: [
      {
        index: '01',
        title: 'Overview Mandate',
        body: 'Isolate 2–3 overarching trends, stage sequences, or spatial transformations in a dedicated overview without raw figures.',
      },
      {
        index: '02',
        title: 'Key Comparisons',
        body: 'Group categories logically rather than listing mechanically, anchoring claims with exact data points, units, and years.',
      },
      {
        index: '03',
        title: 'Band Descriptors',
        body: 'Graded strictly across Task Achievement, Coherence & Cohesion, Lexical Resource, and Grammatical Range & Accuracy.',
      },
    ],
  },
  task2: {
    id: 'task2',
    moduleCode: 'MODULE 02',
    shortTabLabel: 'Task 2',
    title: 'Essay Writing Task 2',
    timingAndWordsPill: '40 min · 250+ words',
    weightPill: '67% of Writing score',
    summary:
      'Construct a well-reasoned academic discursive essay across all 10 recurring IELTS themes and 5 official question structures.',
    guidanceCards: [
      {
        index: '01',
        title: 'Thesis Clarity',
        body: 'Establish a direct, unambiguous position in your introduction and sustain that stance consistently until the conclusion.',
      },
      {
        index: '02',
        title: 'Paragraph Architecture',
        body: 'Build each body paragraph around a single controlling idea extended through logical explanation and concrete examples.',
      },
      {
        index: '03',
        title: 'Lexical Precision',
        body: 'Prioritise accurate topic-specific collocations and varied complex syntax over memorised essay templates.',
      },
    ],
  },
};
