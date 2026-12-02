import {
  CollocationItemSchema,
  IdeaItemSchema,
  type CollocationItem,
  type IdeaItem,
  type LabParagraphResult,
  type Task2Topic,
} from '@/types/contracts';

export const LAB_SAVED_COLLOCATIONS_KEY = 'nxh-ielts-lab-saved-collocations' as const;
export const LAB_HIDDEN_COLLOCATIONS_KEY = 'nxh-ielts-lab-hidden-collocations' as const;
export const LAB_SELECTED_IDEAS_KEY = 'nxh-ielts-lab-selected-ideas' as const;
export const LAB_EXTRA_COLLOCATIONS_KEY = 'nxh-ielts-lab-extra-collocations' as const;
export const LAB_EXTRA_IDEAS_KEY = 'nxh-ielts-lab-extra-ideas' as const;
export const LAB_SAVED_PARAGRAPHS_KEY = 'nxh-ielts-lab-saved-paragraphs' as const;

export interface SavedLabParagraph {
  id: string;
  createdAt: string;
  topic: Task2Topic;
  questionText: string;
  targetBand: number;
  result: LabParagraphResult;
}

function readJson<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors
  }
}

export function readStringList(key: string): string[] {
  const parsed = readJson<unknown>(key, []);
  if (!Array.isArray(parsed)) return [];
  return parsed.filter((v): v is string => typeof v === 'string');
}

export function writeStringList(key: string, list: string[]): void {
  writeJson(key, Array.from(new Set(list)));
}

export function readSelectedIdeasMap(): Partial<Record<Task2Topic, string[]>> {
  const parsed = readJson<unknown>(LAB_SELECTED_IDEAS_KEY, {});
  if (!parsed || typeof parsed !== 'object') return {};
  return parsed as Partial<Record<Task2Topic, string[]>>;
}

export function writeSelectedIdeasForTopic(topic: Task2Topic, ids: string[]): void {
  const current = readSelectedIdeasMap();
  current[topic] = ids.slice(0, 4);
  writeJson(LAB_SELECTED_IDEAS_KEY, current);
}

export function readExtraCollocations(): CollocationItem[] {
  const raw = readJson<unknown>(LAB_EXTRA_COLLOCATIONS_KEY, []);
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item) => CollocationItemSchema.safeParse(item))
    .filter((r) => r.success)
    .map((r) => r.data);
}

export function appendExtraCollocations(items: CollocationItem[]): CollocationItem[] {
  const existing = readExtraCollocations();
  const seen = new Set(existing.map((c) => c.phrase.toLowerCase()));
  const merged = [...existing];
  for (const item of items) {
    if (!seen.has(item.phrase.toLowerCase())) {
      seen.add(item.phrase.toLowerCase());
      merged.push(item);
    }
  }
  writeJson(LAB_EXTRA_COLLOCATIONS_KEY, merged);
  return merged;
}

export function readExtraIdeas(): IdeaItem[] {
  const raw = readJson<unknown>(LAB_EXTRA_IDEAS_KEY, []);
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item) => IdeaItemSchema.safeParse(item))
    .filter((r) => r.success)
    .map((r) => r.data);
}

export function appendExtraIdeas(items: IdeaItem[]): IdeaItem[] {
  const existing = readExtraIdeas();
  const seen = new Set(existing.map((i) => i.headline.toLowerCase()));
  const merged = [...existing];
  for (const item of items) {
    if (!seen.has(item.headline.toLowerCase())) {
      seen.add(item.headline.toLowerCase());
      merged.push(item);
    }
  }
  writeJson(LAB_EXTRA_IDEAS_KEY, merged);
  return merged;
}

export function saveLabParagraph(entry: SavedLabParagraph): SavedLabParagraph[] {
  const existing = readJson<SavedLabParagraph[]>(LAB_SAVED_PARAGRAPHS_KEY, []);
  const safeList = Array.isArray(existing) ? existing : [];
  const next = [entry, ...safeList].slice(0, 25);
  writeJson(LAB_SAVED_PARAGRAPHS_KEY, next);
  return next;
}
