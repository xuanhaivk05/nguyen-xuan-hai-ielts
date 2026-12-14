import { getActiveAccountScope } from '@/lib/auth/account-store';
import type { SavedAttempt } from '@/types/contracts';

export const IDB_DATABASE_NAME = 'nxh-ielts-db';
export const IDB_DATABASE_VERSION = 1;
export const IDB_ATTEMPTS_STORE = 'attempts';
export const ATTEMPTS_STORAGE_NAME = 'nxh-ielts-attempts-v1';
export const COMPLETED_PROMPTS_STORAGE_NAME = 'nxh-ielts-completed-prompts';
export const ATTEMPTS_UPDATED_EVENT = 'nxh-ielts-attempts-updated';

type ScopedAttempt = SavedAttempt & { accountUsername?: string };

function getScopedStorageKey(base: string): string {
  const scope = getActiveAccountScope();
  return scope ? `${base}:${scope}` : base;
}

function belongsToActiveAccount(item: ScopedAttempt): boolean {
  const scope = getActiveAccountScope();
  if (!scope) {
    return !item.accountUsername;
  }
  return item.accountUsername === scope;
}

function isBrowser(): boolean {
  return typeof window !== 'undefined';
}

function hasIndexedDB(): boolean {
  return isBrowser() && typeof window.indexedDB !== 'undefined' && window.indexedDB !== null;
}

function sortAttemptsNewestFirst(attempts: SavedAttempt[]): SavedAttempt[] {
  return [...attempts].sort((a, b) => {
    const timeA = Date.parse(a.createdAt);
    const timeB = Date.parse(b.createdAt);
    if (!Number.isNaN(timeA) && !Number.isNaN(timeB) && timeB !== timeA) {
      return timeB - timeA;
    }
    return b.createdAt.localeCompare(a.createdAt);
  });
}

function readLocalStorageAttempts(): ScopedAttempt[] {
  if (!isBrowser()) return [];
  try {
    const raw = window.localStorage.getItem(getScopedStorageKey(ATTEMPTS_STORAGE_NAME));
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is ScopedAttempt =>
        Boolean(item) &&
        typeof item === 'object' &&
        'id' in item &&
        typeof item.id === 'string' &&
        'createdAt' in item &&
        typeof item.createdAt === 'string',
    );
  } catch {
    return [];
  }
}

function writeLocalStorageAttempts(attempts: ScopedAttempt[]): void {
  if (!isBrowser()) return;
  try {
    window.localStorage.setItem(
      getScopedStorageKey(ATTEMPTS_STORAGE_NAME),
      JSON.stringify(attempts),
    );
  } catch {
    // Ignore quota or storage restriction errors cleanly
  }
}

function syncCompletedPromptIdsAndNotify(attempts: ScopedAttempt[]): void {
  if (!isBrowser()) return;
  const promptIds = Array.from(
    new Set(
      attempts
        .map((attempt) => attempt.promptId?.trim())
        .filter((id): id is string => Boolean(id && id.length > 0)),
    ),
  );

  try {
    window.localStorage.setItem(
      getScopedStorageKey(COMPLETED_PROMPTS_STORAGE_NAME),
      JSON.stringify(promptIds),
    );
  } catch {
    // Ignore storage quota errors
  }

  window.dispatchEvent(new CustomEvent(ATTEMPTS_UPDATED_EVENT));
}

function openAttemptsDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    try {
      const request = window.indexedDB.open(IDB_DATABASE_NAME, IDB_DATABASE_VERSION);

      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(IDB_ATTEMPTS_STORE)) {
          db.createObjectStore(IDB_ATTEMPTS_STORE, { keyPath: 'id' });
        }
      };

      request.onsuccess = () => resolve(request.result);
      request.onerror = () =>
        reject(request.error ?? new Error('Failed to open IndexedDB database.'));
    } catch (err) {
      reject(err);
    }
  });
}

async function idbGetAllAttempts(): Promise<SavedAttempt[]> {
  const db = await openAttemptsDatabase();
  return new Promise((resolve, reject) => {
    try {
      const tx = db.transaction(IDB_ATTEMPTS_STORE, 'readonly');
      const store = tx.objectStore(IDB_ATTEMPTS_STORE);
      const request = store.getAll();

      request.onsuccess = () => {
        const rows = Array.isArray(request.result) ? (request.result as SavedAttempt[]) : [];
        db.close();
        resolve(rows);
      };
      request.onerror = () => {
        db.close();
        reject(request.error ?? new Error('IndexedDB getAll failed.'));
      };
    } catch (err) {
      db.close();
      reject(err);
    }
  });
}

async function idbPutAttempt(attempt: SavedAttempt): Promise<void> {
  const db = await openAttemptsDatabase();
  return new Promise((resolve, reject) => {
    try {
      const tx = db.transaction(IDB_ATTEMPTS_STORE, 'readwrite');
      const store = tx.objectStore(IDB_ATTEMPTS_STORE);
      store.put(attempt);

      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error ?? new Error('IndexedDB put failed.'));
      };
    } catch (err) {
      db.close();
      reject(err);
    }
  });
}

async function idbDeleteAttempt(id: string): Promise<void> {
  const db = await openAttemptsDatabase();
  return new Promise((resolve, reject) => {
    try {
      const tx = db.transaction(IDB_ATTEMPTS_STORE, 'readwrite');
      const store = tx.objectStore(IDB_ATTEMPTS_STORE);
      store.delete(id);

      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error ?? new Error('IndexedDB delete failed.'));
      };
    } catch (err) {
      db.close();
      reject(err);
    }
  });
}

async function idbClearAttempts(): Promise<void> {
  const db = await openAttemptsDatabase();
  return new Promise((resolve, reject) => {
    try {
      const tx = db.transaction(IDB_ATTEMPTS_STORE, 'readwrite');
      const store = tx.objectStore(IDB_ATTEMPTS_STORE);
      store.clear();

      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error ?? new Error('IndexedDB clear failed.'));
      };
    } catch (err) {
      db.close();
      reject(err);
    }
  });
}

export async function listAttempts(): Promise<SavedAttempt[]> {
  if (!isBrowser()) return [];

  const scope = getActiveAccountScope();
  if (scope && typeof fetch === 'function') {
    try {
      const res = await fetch('/api/attempts', {
        method: 'GET',
        credentials: 'include',
        cache: 'no-store',
      });
      const data = (await res.json()) as { configured?: boolean; attempts?: SavedAttempt[] };
      if (data.configured && res.ok && Array.isArray(data.attempts)) {
        const sorted = sortAttemptsNewestFirst(data.attempts);
        writeLocalStorageAttempts(sorted.map((item) => ({ ...item, accountUsername: scope })));
        return sorted;
      }
    } catch {
      // Fallback to local storage when offline or in unit tests
    }
  }

  if (hasIndexedDB()) {
    try {
      const rows = (await idbGetAllAttempts()) as ScopedAttempt[];
      return sortAttemptsNewestFirst(rows.filter(belongsToActiveAccount));
    } catch {
      // Transparent fallback to localStorage
    }
  }

  return sortAttemptsNewestFirst(readLocalStorageAttempts().filter(belongsToActiveAccount));
}

export async function saveAttempt(attempt: SavedAttempt): Promise<void> {
  if (!isBrowser()) return;

  const scope = getActiveAccountScope();
  const scopedAttempt: ScopedAttempt = scope
    ? { ...attempt, accountUsername: scope }
    : { ...attempt };

  let allAttempts: ScopedAttempt[] | null = null;

  if (hasIndexedDB()) {
    try {
      await idbPutAttempt(scopedAttempt);
      const rows = (await idbGetAllAttempts()) as ScopedAttempt[];
      allAttempts = sortAttemptsNewestFirst(rows.filter(belongsToActiveAccount));
      writeLocalStorageAttempts(allAttempts);
    } catch {
      allAttempts = null;
    }
  }

  if (allAttempts === null) {
    const existing = readLocalStorageAttempts().filter((item) => item.id !== attempt.id);
    allAttempts = sortAttemptsNewestFirst([scopedAttempt, ...existing]);
    writeLocalStorageAttempts(allAttempts);
  }

  syncCompletedPromptIdsAndNotify(allAttempts);

  if (scope && typeof fetch === 'function') {
    try {
      await fetch('/api/attempts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(attempt),
      });
    } catch {
      // Ignore network errors; local copy is preserved
    }
  }
}

export async function deleteAttempt(id: string): Promise<void> {
  if (!isBrowser()) return;

  let remaining: ScopedAttempt[] | null = null;

  if (hasIndexedDB()) {
    try {
      await idbDeleteAttempt(id);
      const rows = (await idbGetAllAttempts()) as ScopedAttempt[];
      remaining = sortAttemptsNewestFirst(rows.filter(belongsToActiveAccount));
      writeLocalStorageAttempts(remaining);
    } catch {
      remaining = null;
    }
  }

  if (remaining === null) {
    remaining = sortAttemptsNewestFirst(
      readLocalStorageAttempts().filter((item) => item.id !== id),
    );
    writeLocalStorageAttempts(remaining);
  }

  syncCompletedPromptIdsAndNotify(remaining);
}

export async function clearAttempts(): Promise<void> {
  if (!isBrowser()) return;

  if (hasIndexedDB()) {
    try {
      const scope = getActiveAccountScope();
      if (!scope) {
        await idbClearAttempts();
      } else {
        const rows = (await idbGetAllAttempts()) as ScopedAttempt[];
        for (const row of rows) {
          if (row.accountUsername === scope) {
            await idbDeleteAttempt(row.id);
          }
        }
      }
    } catch {
      // Fall through to localStorage cleanup
    }
  }

  writeLocalStorageAttempts([]);
  syncCompletedPromptIdsAndNotify([]);

  const scope = getActiveAccountScope();
  if (scope && typeof fetch === 'function') {
    try {
      await fetch('/api/attempts', {
        method: 'DELETE',
        credentials: 'include',
      });
    } catch {
      // Ignore network errors
    }
  }
}

export async function getCompletedPromptIds(): Promise<string[]> {
  if (!isBrowser()) return [];

  const attempts = await listAttempts();
  if (attempts.length > 0) {
    return Array.from(
      new Set(
        attempts
          .map((attempt) => attempt.promptId?.trim())
          .filter((id): id is string => Boolean(id && id.length > 0)),
      ),
    );
  }

  try {
    const raw = window.localStorage.getItem(getScopedStorageKey(COMPLETED_PROMPTS_STORAGE_NAME));
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return Array.from(
      new Set(parsed.filter((id): id is string => typeof id === 'string' && id.trim().length > 0)),
    );
  } catch {
    return [];
  }
}
