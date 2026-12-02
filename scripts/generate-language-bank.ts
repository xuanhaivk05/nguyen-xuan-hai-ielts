/**
 * Two-Pass IELTS Task 2 Language Bank Generator & Lexical Auditor (CR-001 §2.7)
 *
 * Usage:
 *   pnpm exec tsx scripts/generate-language-bank.ts
 *   pnpm exec tsx scripts/generate-language-bank.ts --topic "Education"
 *   pnpm exec tsx scripts/generate-language-bank.ts --topic "Technology" --dry-run
 *
 * Environment (.env.local):
 *   GEMINI_API_KEY   Required when live expansion or lexical auditing runs
 *   GEMINI_MODEL     Optional; defaults to "gemini-2.5-pro"
 *
 * Architecture:
 *   - Pass 1 (Structured Expansion): Expands any topic below MIN_COLLOCATIONS (30) or
 *     MIN_IDEAS (12) using Gemini structured JSON output, validates every candidate against
 *     CollocationItemSchema / IdeaItemSchema, deduplicates by normalized phrase / headline,
 *     and marks all generated items `reviewed: false`.
 *   - Pass 2 (Separate Lexical-Naturalness Auditor): Sends unreviewed collocations
 *     (`reviewed: false`) to an independent strict lexical audit prompt that flags awkward,
 *     non-idiomatic, or memorised cliché phrases, removes flagged entries automatically,
 *     repairs idea `linkedCollocationIds` if needed, and writes validated JSON back to
 *     `src/data/lab/topics/<slug>.json`.
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { GoogleGenAI, Type } from '@google/genai';
import {
  COLLOCATION_FUNCTIONS,
  COLLOCATION_LEVELS,
  CollocationItemSchema,
  IDEA_SIDES,
  IdeaItemSchema,
  TASK2_QUESTION_TYPES,
  TASK2_TOPICS,
  TopicLanguageBankSchema,
  type CollocationItem,
  type IdeaItem,
  type Task2Topic,
  type TopicLanguageBank,
} from '../src/types/contracts';
import { TOPIC_SLUGS } from '../src/data/lab';

export const MIN_COLLOCATIONS_PER_TOPIC = 30;
export const MIN_IDEAS_PER_TOPIC = 12;

export const ALLOWED_PATTERNS = [
  'verb + noun',
  'adjective + noun',
  'adverb + adjective',
  'noun + preposition + noun',
  'verb + adverb',
] as const;

export interface CliOptions {
  topicFilter: Task2Topic | null;
  dryRun: boolean;
}

export interface AuditVerdictItem {
  id: string;
  phrase: string;
  flagged: boolean;
  reason?: string;
}

export function normalizeLookupKey(text: string): string {
  return text
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function deduplicateCollocations(
  existing: CollocationItem[],
  incoming: CollocationItem[],
): CollocationItem[] {
  const seenIds = new Set<string>();
  const seenPhrases = new Set<string>();
  const merged: CollocationItem[] = [];

  for (const item of [...existing, ...incoming]) {
    const parsed = CollocationItemSchema.safeParse(item);
    if (!parsed.success) continue;

    const normPhrase = normalizeLookupKey(parsed.data.phrase);
    if (!normPhrase || seenIds.has(parsed.data.id) || seenPhrases.has(normPhrase)) {
      continue;
    }

    seenIds.add(parsed.data.id);
    seenPhrases.add(normPhrase);
    merged.push(parsed.data);
  }

  return merged;
}

export function deduplicateIdeas(
  existing: IdeaItem[],
  incoming: IdeaItem[],
  validCollocationIds: Set<string>,
): IdeaItem[] {
  const seenIds = new Set<string>();
  const seenHeadlines = new Set<string>();
  const merged: IdeaItem[] = [];
  const fallbackIds = Array.from(validCollocationIds);

  for (const rawIdea of [...existing, ...incoming]) {
    const validLinks = rawIdea.linkedCollocationIds.filter((id) => validCollocationIds.has(id));
    const repairedLinks = Array.from(new Set(validLinks)).slice(0, 5);

    if (repairedLinks.length < 3 && fallbackIds.length >= 3) {
      for (const fallbackId of fallbackIds) {
        if (!repairedLinks.includes(fallbackId)) {
          repairedLinks.push(fallbackId);
        }
        if (repairedLinks.length >= 3) break;
      }
    }

    const candidate: IdeaItem = {
      ...rawIdea,
      linkedCollocationIds: repairedLinks,
    };

    const parsed = IdeaItemSchema.safeParse(candidate);
    if (!parsed.success) continue;

    const normHeadline = normalizeLookupKey(parsed.data.headline);
    if (!normHeadline || seenIds.has(parsed.data.id) || seenHeadlines.has(normHeadline)) {
      continue;
    }

    seenIds.add(parsed.data.id);
    seenHeadlines.add(normHeadline);
    merged.push(parsed.data);
  }

  return merged;
}

export function filterAuditFlaggedCollocations(
  collocations: CollocationItem[],
  verdicts: AuditVerdictItem[],
): { kept: CollocationItem[]; removed: AuditVerdictItem[] } {
  const flaggedById = new Map<string, AuditVerdictItem>();
  const flaggedByPhrase = new Map<string, AuditVerdictItem>();

  for (const verdict of verdicts) {
    if (!verdict.flagged) continue;
    flaggedById.set(verdict.id, verdict);
    flaggedByPhrase.set(normalizeLookupKey(verdict.phrase), verdict);
  }

  const kept: CollocationItem[] = [];
  const removed: AuditVerdictItem[] = [];

  for (const item of collocations) {
    // Hand-reviewed seed items are never auto-deleted by Pass 2
    if (item.reviewed) {
      kept.push(item);
      continue;
    }

    const hit = flaggedById.get(item.id) ?? flaggedByPhrase.get(normalizeLookupKey(item.phrase));
    if (hit) {
      removed.push(hit);
    } else {
      kept.push(item);
    }
  }

  return { kept, removed };
}

export function validateTopicBankIntegrity(bank: TopicLanguageBank): TopicLanguageBank {
  const parsed = TopicLanguageBankSchema.parse(bank);
  const subThemes = new Set(parsed.subThemes);
  const colIds = new Set<string>();

  for (const col of parsed.collocations) {
    if (!subThemes.has(col.subTheme)) {
      throw new Error(`Collocation ${col.id} uses invalid subTheme "${col.subTheme}".`);
    }
    colIds.add(col.id);
  }

  for (const idea of parsed.ideas) {
    for (const linked of idea.linkedCollocationIds) {
      if (!colIds.has(linked)) {
        throw new Error(`Idea ${idea.id} links missing collocation "${linked}".`);
      }
    }
  }

  return parsed;
}

export function parseCliArgs(argv: string[]): CliOptions {
  let topicFilter: Task2Topic | null = null;
  let dryRun = false;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--dry-run') {
      dryRun = true;
    } else if (arg === '--topic') {
      const val = argv[i + 1];
      i += 1;
      if (!val) {
        throw new Error('Missing value after --topic.');
      }
      const matched = TASK2_TOPICS.find((t) => t.toLowerCase() === val.trim().toLowerCase());
      if (!matched) {
        throw new Error(`Unknown topic "${val}". Expected one of: ${TASK2_TOPICS.join(', ')}`);
      }
      topicFilter = matched;
    }
  }

  return { topicFilter, dryRun };
}

async function loadEnvLocal(projectRoot: string): Promise<void> {
  const envPath = path.join(projectRoot, '.env.local');
  try {
    const raw = await fs.readFile(envPath, 'utf8');
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eqIdx = trimmed.indexOf('=');
      if (eqIdx === -1) continue;
      const key = trimmed.slice(0, eqIdx).trim();
      const val = trimmed
        .slice(eqIdx + 1)
        .trim()
        .replace(/^['"]|['"]$/g, '');
      if (key && process.env[key] === undefined) {
        process.env[key] = val;
      }
    }
  } catch {
    // .env.local is optional if environment variables are already exported
  }
}

async function runPass1Expansion(
  ai: GoogleGenAI,
  model: string,
  bank: TopicLanguageBank,
): Promise<TopicLanguageBank> {
  const neededCollocations = Math.max(0, MIN_COLLOCATIONS_PER_TOPIC - bank.collocations.length);
  const neededIdeas = Math.max(0, MIN_IDEAS_PER_TOPIC - bank.ideas.length);

  if (neededCollocations === 0 && neededIdeas === 0) {
    return bank;
  }

  let updatedCollocations = [...bank.collocations];

  if (neededCollocations > 0) {
    const prompt = [
      `You are an IELTS Academic Writing lexicographer expanding the topic "${bank.topic}".`,
      `Allowed subThemes (MUST match one exactly): ${JSON.stringify(bank.subThemes)}`,
      `Allowed patterns: ${JSON.stringify(ALLOWED_PATTERNS)}`,
      `Existing phrases (DO NOT repeat): ${bank.collocations.map((c) => c.phrase).join('; ')}`,
      `Generate ${neededCollocations + 4} natural, corpus-attested academic English collocations (Band 6.0 to 8.0+) with concise English meanings, natural Vietnamese glosses, and realistic IELTS-register example sentences without invented statistics.`,
    ].join('\n');

    const response = await ai.models.generateContent({
      model,
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            required: [
              'subTheme',
              'phrase',
              'pattern',
              'meaningEn',
              'meaningVi',
              'example',
              'level',
              'functionTag',
            ],
            properties: {
              subTheme: { type: Type.STRING, enum: [...bank.subThemes] },
              phrase: { type: Type.STRING },
              pattern: { type: Type.STRING, enum: [...ALLOWED_PATTERNS] },
              meaningEn: { type: Type.STRING },
              meaningVi: { type: Type.STRING },
              example: { type: Type.STRING },
              level: { type: Type.STRING, enum: [...COLLOCATION_LEVELS] },
              functionTag: { type: Type.STRING, enum: [...COLLOCATION_FUNCTIONS] },
            },
          },
        },
      },
    });

    const rawItems = JSON.parse(response.text ?? '[]') as Array<Record<string, unknown>>;
    const slugPrefix = TOPIC_SLUGS[bank.topic].slice(0, 4);
    const incoming: CollocationItem[] = rawItems.map((item, idx) => ({
      id: `col-${slugPrefix}-gen-${bank.collocations.length + idx + 1}`,
      topic: bank.topic,
      subTheme: String(item.subTheme ?? bank.subThemes[0]),
      phrase: String(item.phrase ?? ''),
      pattern: String(item.pattern ?? 'adjective + noun'),
      meaningEn: String(item.meaningEn ?? ''),
      meaningVi: item.meaningVi ? String(item.meaningVi) : undefined,
      example: String(item.example ?? ''),
      level: (item.level as CollocationItem['level']) ?? '7.0',
      functionTag: (item.functionTag as CollocationItem['functionTag']) ?? 'opinion',
      reviewed: false,
    }));

    updatedCollocations = deduplicateCollocations(updatedCollocations, incoming);
  }

  let updatedIdeas = [...bank.ideas];
  const validColIds = new Set(updatedCollocations.map((c) => c.id));

  if (neededIdeas > 0) {
    const colCatalog = updatedCollocations.map((c) => `${c.id}: "${c.phrase}"`).join('\n');

    const ideaPrompt = [
      `You are an IELTS Academic Writing Task 2 curriculum designer expanding ideas for "${bank.topic}".`,
      `Generate ${neededIdeas + 2} general, defensible Task 2 arguments.`,
      `CRITICAL RULES:`,
      `- ZERO invented statistics, percentages, fake studies, or named institutions in headline, explanation, or exampleAngle.`,
      `- Each idea MUST link 3 to 5 IDs chosen ONLY from this collocation catalogue:\n${colCatalog}`,
      `- Existing headlines (DO NOT repeat): ${bank.ideas.map((i) => i.headline).join(' | ')}`,
    ].join('\n');

    const response = await ai.models.generateContent({
      model,
      contents: ideaPrompt,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            required: [
              'side',
              'headline',
              'explanation',
              'exampleAngle',
              'linkedCollocationIds',
              'questionTypes',
            ],
            properties: {
              side: { type: Type.STRING, enum: [...IDEA_SIDES] },
              headline: { type: Type.STRING },
              explanation: { type: Type.STRING },
              exampleAngle: { type: Type.STRING },
              linkedCollocationIds: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              questionTypes: {
                type: Type.ARRAY,
                items: { type: Type.STRING, enum: [...TASK2_QUESTION_TYPES] },
              },
            },
          },
        },
      },
    });

    const rawIdeas = JSON.parse(response.text ?? '[]') as Array<Record<string, unknown>>;
    const slugPrefix = TOPIC_SLUGS[bank.topic].slice(0, 4);
    const incomingIdeas: IdeaItem[] = rawIdeas.map((item, idx) => ({
      id: `idea-${slugPrefix}-gen-${bank.ideas.length + idx + 1}`,
      topic: bank.topic,
      side: (item.side as IdeaItem['side']) ?? 'agree',
      headline: String(item.headline ?? ''),
      explanation: String(item.explanation ?? ''),
      exampleAngle: String(item.exampleAngle ?? ''),
      linkedCollocationIds: Array.isArray(item.linkedCollocationIds)
        ? item.linkedCollocationIds.map(String)
        : [],
      questionTypes: Array.isArray(item.questionTypes)
        ? (item.questionTypes as IdeaItem['questionTypes'])
        : ['opinion'],
      reviewed: false,
    }));

    updatedIdeas = deduplicateIdeas(updatedIdeas, incomingIdeas, validColIds);
  }

  return {
    ...bank,
    collocations: updatedCollocations,
    ideas: updatedIdeas,
  };
}

async function runPass2NaturalnessAudit(
  ai: GoogleGenAI,
  model: string,
  bank: TopicLanguageBank,
): Promise<{ bank: TopicLanguageBank; removedCount: number }> {
  const unreviewed = bank.collocations.filter((c) => !c.reviewed);
  if (unreviewed.length === 0) {
    return { bank, removedCount: 0 };
  }

  const auditPrompt = [
    `You are an independent Cambridge/IELTS Senior Lexical Auditor conducting Pass 2 quality control.`,
    `Inspect the following unreviewed English collocations for the topic "${bank.topic}".`,
    `Set "flagged": true ONLY if a phrase is:`,
    `  1. Non-idiomatic, awkward, or unattested "translationese" in formal academic prose;`,
    `  2. An empty memorised IELTS template cliché (e.g. "double-edged sword", "hotly debated topic");`,
    `  3. Paired with an example sentence containing fake statistics or unnatural usage.`,
    `Candidates:\n${JSON.stringify(
      unreviewed.map((c) => ({ id: c.id, phrase: c.phrase, example: c.example })),
      null,
      2,
    )}`,
  ].join('\n');

  const response = await ai.models.generateContent({
    model,
    contents: auditPrompt,
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          required: ['id', 'phrase', 'flagged'],
          properties: {
            id: { type: Type.STRING },
            phrase: { type: Type.STRING },
            flagged: { type: Type.BOOLEAN },
            reason: { type: Type.STRING },
          },
        },
      },
    },
  });

  const verdicts = JSON.parse(response.text ?? '[]') as AuditVerdictItem[];
  const { kept, removed } = filterAuditFlaggedCollocations(bank.collocations, verdicts);
  const validColIds = new Set(kept.map((c) => c.id));
  const repairedIdeas = deduplicateIdeas([], bank.ideas, validColIds);

  return {
    bank: {
      ...bank,
      collocations: kept,
      ideas: repairedIdeas,
    },
    removedCount: removed.length,
  };
}

async function main(): Promise<void> {
  const projectRoot = process.cwd();
  await loadEnvLocal(projectRoot);
  const options = parseCliArgs(process.argv.slice(2));

  const topicsToProcess = options.topicFilter ? [options.topicFilter] : [...TASK2_TOPICS];
  const topicsDir = path.join(projectRoot, 'src', 'data', 'lab', 'topics');

  const apiKey = process.env.GEMINI_API_KEY;
  const model = process.env.GEMINI_MODEL ?? 'gemini-2.5-pro';

  let ai: GoogleGenAI | null = null;
  if (apiKey) {
    ai = new GoogleGenAI({ apiKey });
  }

  for (const topic of topicsToProcess) {
    const slug = TOPIC_SLUGS[topic];
    const filePath = path.join(topicsDir, `${slug}.json`);
    const rawJson = await fs.readFile(filePath, 'utf8');
    let bank = validateTopicBankIntegrity(JSON.parse(rawJson));

    const needsExpansion =
      bank.collocations.length < MIN_COLLOCATIONS_PER_TOPIC ||
      bank.ideas.length < MIN_IDEAS_PER_TOPIC;

    if (ai) {
      bank = await runPass1Expansion(ai, model, bank);
      const auditResult = await runPass2NaturalnessAudit(ai, model, bank);
      bank = validateTopicBankIntegrity(auditResult.bank);

      if (!options.dryRun) {
        await fs.writeFile(filePath, `${JSON.stringify(bank, null, 2)}\n`, 'utf8');
      }

      console.log(
        `[${options.dryRun ? 'DRY-RUN' : 'UPDATED'}] ${topic}: ${bank.collocations.length} collocations, ${bank.ideas.length} ideas (${auditResult.removedCount} flagged in Pass 2).`,
      );
    } else {
      if (needsExpansion) {
        throw new Error(
          `Topic "${topic}" is below target thresholds (${bank.collocations.length}/${MIN_COLLOCATIONS_PER_TOPIC} collocations, ${bank.ideas.length}/${MIN_IDEAS_PER_TOPIC} ideas) and GEMINI_API_KEY is not set.`,
        );
      }
      console.log(
        `[VERIFIED OFFLINE] ${topic}: ${bank.collocations.length} collocations across ${bank.subThemes.length} sub-themes, ${bank.ideas.length} ideas.`,
      );
    }
  }
}

const isExecutedDirectly =
  typeof process !== 'undefined' &&
  Boolean(process.argv[1]) &&
  import.meta.url === pathToFileURL(process.argv[1]).href;

if (isExecutedDirectly) {
  main().catch((err: unknown) => {
    console.error(err instanceof Error ? err.message : err);
    process.exitCode = 1;
  });
}
