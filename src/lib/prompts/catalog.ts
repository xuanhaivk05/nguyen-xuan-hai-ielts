import task1Raw from '@/data/task1.json';
import task2Raw from '@/data/task2.json';
import {
  TASK1_TYPES,
  TASK2_TOPICS,
  Task1DatasetSchema,
  Task2DatasetSchema,
  type Task1PromptItem,
  type Task1Type,
  type Task2PromptItem,
  type Task2Topic,
} from '@/types/contracts';

export const COMPLETED_PROMPTS_STORAGE_KEY = 'nxh-ielts-completed-prompts' as const;
export const DRAFT_STORAGE_PREFIX = 'nxh-ielts-draft:' as const;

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
    if (count < 3) {
      throw new Error(`Task 1 type "${type}" requires at least 3 prompts, found ${count}.`);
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

export const TASK1_PROMPTS: readonly Task1PromptItem[] = validateTask1Catalog(task1Raw);
export const TASK2_PROMPTS: readonly Task2PromptItem[] = validateTask2Catalog(task2Raw);

export function slugifyTopic(topic: Task2Topic): string {
  return topic
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

export function getTask1PromptsByType(type: Task1Type): Task1PromptItem[] {
  return TASK1_PROMPTS.filter((item) => item.type === type);
}

export function getTask2PromptsByTopic(topic: Task2Topic): Task2PromptItem[] {
  return TASK2_PROMPTS.filter((item) => item.topic === topic);
}

/**
 * Selects a random prompt from `pool`, prioritising unseen prompts (not in `completedPromptIds`).
 * Also avoids returning `currentId` whenever more than one eligible candidate exists.
 * Falls back cleanly to the full `pool` if every prompt in `pool` has already been attempted.
 */
export function pickUnseenPrompt<T extends { id: string }>(
  pool: readonly T[],
  completedPromptIds: readonly string[] = [],
  currentId?: string,
  rng: () => number = Math.random,
): T {
  if (pool.length === 0) {
    throw new Error('Cannot pick a prompt from an empty pool.');
  }

  const completedSet = new Set(completedPromptIds);
  const unseen = pool.filter((item) => !completedSet.has(item.id));
  const primaryCandidates = unseen.length > 0 ? unseen : [...pool];

  const distinctCandidates =
    currentId && primaryCandidates.length > 1
      ? primaryCandidates.filter((item) => item.id !== currentId)
      : primaryCandidates;

  const index = Math.min(
    distinctCandidates.length - 1,
    Math.max(0, Math.floor(rng() * distinctCandidates.length)),
  );

  return distinctCandidates[index]!;
}

export function shuffleTask1Prompt(
  type: Task1Type,
  completedPromptIds: readonly string[] = [],
  currentId?: string,
  rng: () => number = Math.random,
): Task1PromptItem {
  const pool = getTask1PromptsByType(type);
  return pickUnseenPrompt(pool, completedPromptIds, currentId, rng);
}

export function pickRandomTask2InTopic(
  topic: Task2Topic,
  completedPromptIds: readonly string[] = [],
  currentId?: string,
  rng: () => number = Math.random,
): Task2PromptItem {
  const pool = getTask2PromptsByTopic(topic);
  return pickUnseenPrompt(pool, completedPromptIds, currentId, rng);
}

export function pickSurpriseTask2Prompt(
  completedPromptIds: readonly string[] = [],
  currentId?: string,
  rng: () => number = Math.random,
): Task2PromptItem {
  return pickUnseenPrompt(TASK2_PROMPTS, completedPromptIds, currentId, rng);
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
    // Ignore storage quota errors in private browsing
  }
  return next;
}
