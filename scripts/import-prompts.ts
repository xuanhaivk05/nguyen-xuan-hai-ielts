import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  SOURCE_NOTE_LITERAL,
  Task1PromptItemSchema,
  Task2PromptItemSchema,
  type Task1PromptItem,
  type Task2PromptItem,
} from '../src/types/contracts';

export type ImportTaskKind = 'task1' | 'task2';
export type ImportFileFormat = 'json' | 'csv';

/**
 * Full RFC-4180 CSV parser returning an array of header-keyed row objects.
 * Supports quoted fields containing commas, CRLF/LF newlines, and escaped "" quotes.
 */
export function parseRfc4180Csv(csvText: string): Record<string, string>[] {
  const cleaned = csvText.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentField = '';
  let inQuotes = false;

  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i]!;

    if (inQuotes) {
      if (ch === '"') {
        if (cleaned[i + 1] === '"') {
          currentField += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        currentField += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      currentRow.push(currentField);
      currentField = '';
    } else if (ch === '\r') {
      if (cleaned[i + 1] === '\n') i++;
      currentRow.push(currentField);
      rows.push(currentRow);
      currentRow = [];
      currentField = '';
    } else if (ch === '\n') {
      currentRow.push(currentField);
      rows.push(currentRow);
      currentRow = [];
      currentField = '';
    } else {
      currentField += ch;
    }
  }

  if (inQuotes) {
    throw new Error('Malformed CSV: unterminated quoted field.');
  }

  if (currentField.length > 0 || currentRow.length > 0) {
    currentRow.push(currentField);
    rows.push(currentRow);
  }

  const nonEmptyRows = rows.filter((r) => r.some((cell) => cell.trim().length > 0));
  if (nonEmptyRows.length < 2) {
    return [];
  }

  const headers = nonEmptyRows[0]!.map((h) => h.trim());
  return nonEmptyRows.slice(1).map((cells) => {
    const obj: Record<string, string> = {};
    headers.forEach((header, idx) => {
      if (header) {
        obj[header] = (cells[idx] ?? '').trim();
      }
    });
    return obj;
  });
}

function ensureSourceNote(rawNote: unknown): typeof SOURCE_NOTE_LITERAL {
  if (
    rawNote === undefined ||
    rawNote === null ||
    (typeof rawNote === 'string' && rawNote.trim() === '')
  ) {
    return SOURCE_NOTE_LITERAL;
  }
  if (rawNote !== SOURCE_NOTE_LITERAL) {
    throw new Error(
      `Invalid sourceNote "${String(rawNote)}". Every prompt must carry sourceNote: "${SOURCE_NOTE_LITERAL}".`,
    );
  }
  return SOURCE_NOTE_LITERAL;
}

function coerceTask1RawRecord(raw: unknown): unknown {
  if (!raw || typeof raw !== 'object') return raw;
  const rec = { ...(raw as Record<string, unknown>) };

  rec.sourceNote = ensureSourceNote(rec.sourceNote);
  if (!rec.questionType) {
    rec.questionType = 'academic_report';
  }

  if (typeof rec.visual === 'string') {
    rec.visual = JSON.parse(rec.visual) as unknown;
  }

  if (typeof rec.hiddenExaminerNotes === 'string') {
    const trimmed = rec.hiddenExaminerNotes.trim();
    if (trimmed.startsWith('[')) {
      rec.hiddenExaminerNotes = JSON.parse(trimmed) as unknown;
    } else {
      rec.hiddenExaminerNotes = trimmed
        .split('|')
        .map((s) => s.trim())
        .filter(Boolean);
    }
  }

  return rec;
}

function coerceTask2RawRecord(raw: unknown): unknown {
  if (!raw || typeof raw !== 'object') return raw;
  const rec = { ...(raw as Record<string, unknown>) };
  rec.sourceNote = ensureSourceNote(rec.sourceNote);
  return rec;
}

export function parseTask1ImportContent(
  content: string,
  format: ImportFileFormat,
): Task1PromptItem[] {
  const rawItems: unknown[] =
    format === 'json'
      ? (() => {
          const parsed: unknown = JSON.parse(content);
          if (!Array.isArray(parsed)) {
            throw new Error('JSON import file must contain a top-level array.');
          }
          return parsed;
        })()
      : parseRfc4180Csv(content);

  return rawItems.map((item, idx) => {
    const coerced = coerceTask1RawRecord(item);
    const validated = Task1PromptItemSchema.safeParse(coerced);
    if (!validated.success) {
      throw new Error(
        `Task 1 record at index ${idx} failed schema validation: ${validated.error.message}`,
      );
    }
    return validated.data;
  });
}

export function parseTask2ImportContent(
  content: string,
  format: ImportFileFormat,
): Task2PromptItem[] {
  const rawItems: unknown[] =
    format === 'json'
      ? (() => {
          const parsed: unknown = JSON.parse(content);
          if (!Array.isArray(parsed)) {
            throw new Error('JSON import file must contain a top-level array.');
          }
          return parsed;
        })()
      : parseRfc4180Csv(content);

  return rawItems.map((item, idx) => {
    const coerced = coerceTask2RawRecord(item);
    const validated = Task2PromptItemSchema.safeParse(coerced);
    if (!validated.success) {
      throw new Error(
        `Task 2 record at index ${idx} failed schema validation: ${validated.error.message}`,
      );
    }
    return validated.data;
  });
}

export function mergePromptsById<T extends { id: string }>(
  existing: readonly T[],
  incoming: readonly T[],
): { merged: T[]; added: number; updated: number } {
  const merged = [...existing];
  const indexById = new Map<string, number>();
  merged.forEach((item, idx) => indexById.set(item.id, idx));

  let added = 0;
  let updated = 0;

  for (const item of incoming) {
    const existingIdx = indexById.get(item.id);
    if (existingIdx !== undefined) {
      merged[existingIdx] = item;
      updated++;
    } else {
      indexById.set(item.id, merged.length);
      merged.push(item);
      added++;
    }
  }

  return { merged, added, updated };
}

export interface CliOptions {
  task: ImportTaskKind;
  filePath: string;
  dryRun: boolean;
  targetPath?: string;
}

export function parseImportCliArgs(argv: readonly string[]): CliOptions {
  let task: ImportTaskKind | undefined;
  let filePath: string | undefined;
  let targetPath: string | undefined;
  let dryRun = false;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]!;
    if (arg === '--dry-run') {
      dryRun = true;
    } else if (arg === '--task') {
      const val = argv[++i];
      if (val !== 'task1' && val !== 'task2') {
        throw new Error('Expected --task to be "task1" or "task2".');
      }
      task = val;
    } else if (arg.startsWith('--task=')) {
      const val = arg.slice('--task='.length);
      if (val !== 'task1' && val !== 'task2') {
        throw new Error('Expected --task to be "task1" or "task2".');
      }
      task = val;
    } else if (arg === '--file') {
      filePath = argv[++i];
    } else if (arg.startsWith('--file=')) {
      filePath = arg.slice('--file='.length);
    } else if (arg === '--out') {
      targetPath = argv[++i];
    } else if (arg.startsWith('--out=')) {
      targetPath = arg.slice('--out='.length);
    }
  }

  if (!task || !filePath) {
    throw new Error(
      'Usage: pnpm import-prompts --task <task1|task2> --file <path.json|path.csv> [--dry-run]',
    );
  }

  return { task, filePath, dryRun, targetPath };
}

export interface ImportSummary {
  task: ImportTaskKind;
  added: number;
  updated: number;
  total: number;
  dryRun: boolean;
  destinationPath: string;
}

export function runImportCli(argv: readonly string[]): ImportSummary {
  const opts = parseImportCliArgs(argv);
  const resolvedInput = path.resolve(opts.filePath);
  const ext = path.extname(resolvedInput).toLowerCase();
  const format: ImportFileFormat =
    ext === '.csv'
      ? 'csv'
      : ext === '.json'
        ? 'json'
        : (() => {
            throw new Error(`Unsupported file extension "${ext}". Use .json or .csv.`);
          })();

  const rawContent = fs.readFileSync(resolvedInput, 'utf8');
  const scriptDir = path.dirname(fileURLToPath(import.meta.url));
  const repoRoot = path.resolve(scriptDir, '..');
  const defaultDest = path.join(
    repoRoot,
    'src',
    'data',
    opts.task === 'task1' ? 'task1.json' : 'task2.json',
  );
  const destinationPath = opts.targetPath ? path.resolve(opts.targetPath) : defaultDest;

  if (opts.task === 'task1') {
    const incoming = parseTask1ImportContent(rawContent, format);
    const existingRaw = fs.existsSync(destinationPath)
      ? (JSON.parse(fs.readFileSync(destinationPath, 'utf8')) as Task1PromptItem[])
      : [];
    const { merged, added, updated } = mergePromptsById(existingRaw, incoming);

    if (!opts.dryRun) {
      fs.writeFileSync(destinationPath, `${JSON.stringify(merged, null, 2)}\n`, 'utf8');
    }

    return {
      task: 'task1',
      added,
      updated,
      total: merged.length,
      dryRun: opts.dryRun,
      destinationPath,
    };
  }

  const incoming = parseTask2ImportContent(rawContent, format);
  const existingRaw = fs.existsSync(destinationPath)
    ? (JSON.parse(fs.readFileSync(destinationPath, 'utf8')) as Task2PromptItem[])
    : [];
  const { merged, added, updated } = mergePromptsById(existingRaw, incoming);

  if (!opts.dryRun) {
    fs.writeFileSync(destinationPath, `${JSON.stringify(merged, null, 2)}\n`, 'utf8');
  }

  return {
    task: 'task2',
    added,
    updated,
    total: merged.length,
    dryRun: opts.dryRun,
    destinationPath,
  };
}

const isDirectExecution =
  typeof process !== 'undefined' &&
  Array.isArray(process.argv) &&
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isDirectExecution) {
  try {
    const summary = runImportCli(process.argv.slice(2));
    const modeLabel = summary.dryRun ? '[DRY RUN] ' : '';
    console.log(
      `${modeLabel}Imported ${summary.task}: +${summary.added} added, ~${summary.updated} updated (${summary.total} total) -> ${summary.destinationPath}`,
    );
  } catch (error) {
    console.error(error instanceof Error ? error.message : 'Prompt import failed.');
    process.exit(1);
  }
}
