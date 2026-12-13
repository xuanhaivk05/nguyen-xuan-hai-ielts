import barRaw from '@/data/task1/bar.json';
import lineRaw from '@/data/task1/line.json';
import mapRaw from '@/data/task1/map.json';
import mixedRaw from '@/data/task1/mixed.json';
import pieRaw from '@/data/task1/pie.json';
import processRaw from '@/data/task1/process.json';
import tableRaw from '@/data/task1/table.json';
import task2Raw from '@/data/task2.json';
import {
  TASK1_TYPES,
  TASK2_TOPICS,
  Task1DatasetSchema,
  Task2DatasetSchema,
  type SavedAttempt,
  type Task1PromptItem,
  type Task1Type,
  type Task2PromptItem,
  type Task2Topic,
  type TaskItemStatus,
} from '@/types/contracts';

export const COMPLETED_PROMPTS_STORAGE_KEY = 'nxh-ielts-completed-prompts' as const;
export const DRAFT_STORAGE_PREFIX = 'nxh-ielts-draft:' as const;
export const RECENT_SHOWN_STORAGE_KEY = 'nxh-ielts-recent-shown-v1' as const;
export const GENERATED_TASK1_STORAGE_KEY = 'nxh-ielts-generated-task1-v1' as const;
export const GENERATED_TASK2_STORAGE_KEY = 'nxh-ielts-generated-task2-v1' as const;

const MIN_BY_TASK1_TYPE: Record<Task1Type, number> = {
  line_graph: 6,
  bar_chart: 6,
  pie_chart: 4,
  table: 5,
  mixed_charts: 4,
  map: 6,
  process: 12,
};

const combinedTask1Raw: unknown[] = [
  ...(lineRaw as unknown[]),
  ...(barRaw as unknown[]),
  ...(pieRaw as unknown[]),
  ...(tableRaw as unknown[]),
  ...(mixedRaw as unknown[]),
  ...(processRaw as unknown[]),
  ...(mapRaw as unknown[]),
];

function validateTask1Catalog(raw: unknown): readonly Task1PromptItem[] {
  const parsed = Task1DatasetSchema.parse(raw);

  const ids = new Set<string>();
  for (const item of parsed) {
    if (ids.has(item.id)) {
      throw new Error(`Duplicate Task 1 prompt ID detected: "${item.id}"`);
    }
    ids.add(item.id);
  }

  for (const type of TASK1_TYPES) {
    const count = parsed.filter((item) => item.type === type).length;
    const minRequired = MIN_BY_TASK1_TYPE[type];
    if (count < minRequired) {
      throw new Error(
        `Task 1 type "${type}" requires at least ${minRequired} prompts, found ${count}.`,
      );
    }
  }

  const processPrompts = parsed.filter((item) => item.visual.kind === 'process');
  const hasNaturalCycle = processPrompts.some(
    (item) => item.visual.kind === 'process' && item.visual.variant === 'natural_cycle',
  );
  const hasManufacturing = processPrompts.some(
    (item) => item.visual.kind === 'process' && item.visual.variant === 'manufacturing',
  );
  if (!hasNaturalCycle || !hasManufacturing) {
    throw new Error(
      'Task 1 process prompts must include both "natural_cycle" and "manufacturing" variants.',
    );
  }

  return parsed;
}

function validateTask2Catalog(raw: unknown): readonly Task2PromptItem[] {
  const parsed = Task2DatasetSchema.parse(raw);

  const ids = new Set<string>();
  for (const item of parsed) {
    if (ids.has(item.id)) {
      throw new Error(`Duplicate Task 2 prompt ID detected: "${item.id}"`);
    }
    ids.add(item.id);
  }

  for (const topic of TASK2_TOPICS) {
    const inTopic = parsed.filter((item) => item.topic === topic);
    if (inTopic.length !== 3) {
      throw new Error(
        `Task 2 topic "${topic}" must contain exact 3 prompts, found ${inTopic.length}.`,
      );
    }
    const questionTypes = new Set(inTopic.map((item) => item.questionType));
    if (questionTypes.size !== 3) {
      throw new Error(`Task 2 topic "${topic}" must contain 3 distinct questionTypes.`);
    }
  }

  return parsed;
}

export const TASK1_PROMPTS: readonly Task1PromptItem[] = validateTask1Catalog(combinedTask1Raw);
export const TASK2_PROMPTS: readonly Task2PromptItem[] = validateTask2Catalog(task2Raw);

export function slugifyTopic(topic: Task2Topic): string {
  return topic
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

export function getTask1PromptsByType(
  type: Task1Type,
  extraItems: readonly Task1PromptItem[] = [],
): Task1PromptItem[] {
  const base = TASK1_PROMPTS.filter((item) => item.type === type);
  const extras = extraItems.filter(
    (item) => item.type === type && !base.some((b) => b.id === item.id),
  );
  return [...base, ...extras];
}

export function getTask2PromptsByTopic(
  topic: Task2Topic,
  extraItems: readonly Task2PromptItem[] = [],
): Task2PromptItem[] {
  const base = TASK2_PROMPTS.filter((item) => item.topic === topic);
  const extras = extraItems.filter(
    (item) => item.topic === topic && !base.some((b) => b.id === item.id),
  );
  return [...base, ...extras];
}

/**
 * Selects a random prompt from `pool`, prioritising unseen prompts (not in `completedPromptIds`)
 * AND avoiding repeating the last 5 shown IDs (`recentIds`) whenever alternatives exist.
 */
export function pickUnseenPrompt<T extends { id: string }>(
  pool: readonly T[],
  completedPromptIds: readonly string[] = [],
  currentId?: string,
  rng: () => number = Math.random,
  recentIds: readonly string[] = [],
): T {
  if (pool.length === 0) {
    throw new Error('Cannot pick a prompt from an empty pool.');
  }

  const completedSet = new Set(completedPromptIds);
  const recentSet = new Set(recentIds.slice(-5));

  const withoutCurrent =
    currentId && pool.length > 1 ? pool.filter((item) => item.id !== currentId) : [...pool];

  const unseenAndFresh = withoutCurrent.filter(
    (item) => !completedSet.has(item.id) && !recentSet.has(item.id),
  );
  const unseenOnly = withoutCurrent.filter((item) => !completedSet.has(item.id));
  const freshOnly = withoutCurrent.filter((item) => !recentSet.has(item.id));

  const candidates =
    unseenAndFresh.length > 0
      ? unseenAndFresh
      : unseenOnly.length > 0
        ? unseenOnly
        : freshOnly.length > 0
          ? freshOnly
          : withoutCurrent;

  const index = Math.min(candidates.length - 1, Math.max(0, Math.floor(rng() * candidates.length)));

  return candidates[index]!;
}

export function shuffleTask1Prompt(
  type: Task1Type,
  completedPromptIds: readonly string[] = [],
  currentId?: string,
  rng: () => number = Math.random,
  recentIds: readonly string[] = [],
  extraItems: readonly Task1PromptItem[] = [],
): Task1PromptItem {
  const pool = getTask1PromptsByType(type, extraItems);
  return pickUnseenPrompt(pool, completedPromptIds, currentId, rng, recentIds);
}

export function pickRandomTask2InTopic(
  topic: Task2Topic,
  completedPromptIds: readonly string[] = [],
  currentId?: string,
  rng: () => number = Math.random,
  recentIds: readonly string[] = [],
): Task2PromptItem {
  const pool = getTask2PromptsByTopic(topic);
  return pickUnseenPrompt(pool, completedPromptIds, currentId, rng, recentIds);
}

export function pickSurpriseTask2Prompt(
  completedPromptIds: readonly string[] = [],
  currentId?: string,
  rng: () => number = Math.random,
  recentIds: readonly string[] = [],
): Task2PromptItem {
  return pickUnseenPrompt(TASK2_PROMPTS, completedPromptIds, currentId, rng, recentIds);
}

export function readCompletedPromptIds(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(COMPLETED_PROMPTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((id): id is string => typeof id === 'string' && id.length > 0);
  } catch {
    return [];
  }
}

export function markPromptCompleted(promptId: string): string[] {
  if (typeof window === 'undefined' || !promptId) return [];
  const existing = readCompletedPromptIds();
  if (existing.includes(promptId)) return existing;
  const next = [...existing, promptId];
  try {
    window.localStorage.setItem(COMPLETED_PROMPTS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
  return next;
}

export function readRecentShownIds(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(RECENT_SHOWN_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((id): id is string => typeof id === 'string').slice(-5);
  } catch {
    return [];
  }
}

export function recordRecentShownId(promptId: string): string[] {
  if (typeof window === 'undefined' || !promptId) return [];
  const prev = readRecentShownIds().filter((id) => id !== promptId);
  const next = [...prev, promptId].slice(-5);
  try {
    window.localStorage.setItem(RECENT_SHOWN_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
  return next;
}

export type TaskStatusInfo = {
  status: TaskItemStatus;
  bestBand?: number;
};

export function resolveTaskStatusMap(promptIds: readonly string[]): Record<string, TaskStatusInfo> {
  const result: Record<string, TaskStatusInfo> = {};
  for (const id of promptIds) {
    result[id] = { status: 'new' };
  }
  if (typeof window === 'undefined') return result;

  try {
    for (const id of promptIds) {
      const draftRaw = window.localStorage.getItem(`${DRAFT_STORAGE_PREFIX}${id}`);
      if (draftRaw) {
        const parsed = JSON.parse(draftRaw) as { essay?: string };
        if (typeof parsed.essay === 'string' && parsed.essay.trim().length > 0) {
          result[id] = { status: 'draft' };
        }
      }
    }
  } catch {
    // Ignore draft parse errors
  }

  try {
    const attemptsRaw = window.localStorage.getItem('nxh-ielts-attempts-v1');
    if (attemptsRaw) {
      const attempts = JSON.parse(attemptsRaw) as SavedAttempt[];
      if (Array.isArray(attempts)) {
        for (const attempt of attempts) {
          if (attempt?.promptId && result[attempt.promptId]) {
            const band = attempt.result?.overallBand;
            const prevBest = result[attempt.promptId]?.bestBand;
            result[attempt.promptId] = {
              status: 'graded',
              bestBand:
                typeof band === 'number'
                  ? typeof prevBest === 'number'
                    ? Math.max(prevBest, band)
                    : band
                  : prevBest,
            };
          }
        }
      }
    }
  } catch {
    // Ignore attempt parse errors
  }

  return result;
}
