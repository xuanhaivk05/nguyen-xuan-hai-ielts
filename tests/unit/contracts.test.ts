import { describe, expect, it } from 'vitest';
import {
  calculateOverallBand,
  countParagraphs,
  countWords,
  GradeResultSchema,
  TASK1_TYPES,
  TASK2_TOPICS,
} from '@/types/contracts';

describe('IELTS shared contracts & helpers', () => {
  it('rounds IELTS 4-criteria means according to official half-band rules', () => {
    expect(calculateOverallBand([6.0, 6.0, 6.0, 6.0])).toBe(6.0);
    // 6.125 -> 6.0
    expect(calculateOverallBand([6.5, 6.0, 6.0, 6.0])).toBe(6.0);
    // 6.25 -> rounds UP to 6.5
    expect(calculateOverallBand([6.5, 6.5, 6.0, 6.0])).toBe(6.5);
    // 6.625 -> 6.5
    expect(calculateOverallBand([7.0, 6.5, 6.5, 6.5])).toBe(6.5);
    // 6.75 -> rounds UP to 7.0
    expect(calculateOverallBand([7.0, 7.0, 6.5, 6.5])).toBe(7.0);
  });

  it('counts words and paragraphs accurately', () => {
    expect(countWords('')).toBe(0);
    expect(countWords('   ')).toBe(0);
    expect(countWords('The chart illustrates three distinct trends.')).toBe(6);
    expect(countParagraphs('First paragraph.\n\nSecond paragraph.\n\n\nThird paragraph.')).toBe(3);
  });

  it('locks exact 7 Task 1 types and 10 Task 2 topics', () => {
    expect(TASK1_TYPES).toHaveLength(7);
    expect(TASK2_TOPICS).toHaveLength(10);
  });

  it('validates GradeResultSchema strictly', () => {
    const sample = {
      overallBand: 7.0,
      criteria: [
        {
          key: 'TA',
          band: 7.0,
          strengths: ['Clear overview'],
          weaknesses: [],
          toReachTarget: ['Sharper figures'],
        },
        {
          key: 'CC',
          band: 7.0,
          strengths: ['Cohesive'],
          weaknesses: [],
          toReachTarget: ['Less mechanical'],
        },
        {
          key: 'LR',
          band: 7.0,
          strengths: ['Precise'],
          weaknesses: [],
          toReachTarget: ['Collocations'],
        },
        {
          key: 'GRA',
          band: 6.5,
          strengths: ['Complex clauses'],
          weaknesses: ['Articles'],
          toReachTarget: ['Accuracy'],
        },
      ],
      wordCount: 182,
      issues: [
        {
          quote: 'increased dramatically',
          suggestion: 'rose markedly',
          category: 'vocabulary',
          explanation: 'More measured academic register.',
        },
      ],
      vocabularyUpgrades: [
        { original: 'big change', alternatives: ['pronounced shift'], note: 'Academic register.' },
      ],
      paragraphFeedback: [{ paragraph: 1, comment: 'Effective paraphrase.' }],
      topPriorities: [
        'Refine overview comparisons',
        'Polish article usage',
        'Vary clause openings',
      ],
      bandUpSample: 'Overall, urban rail ridership surged substantially over the two decades.',
    };
    expect(() => GradeResultSchema.parse(sample)).not.toThrow();
  });
});
