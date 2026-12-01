import type { SavedAttempt } from '@/types/contracts';

export const IDB_DATABASE_NAME = 'nxh-ielts-db';
export const IDB_DATABASE_VERSION = 1;
export const IDB_ATTEMPTS_STORE = 'attempts';
export const ATTEMPTS_STORAGE_NAME = 'nxh-ielts-attempts-v1';
export const COMPLETED_PROMPTS_STORAGE_NAME = 'nxh-ielts-completed-prompts';
export const ATTEMPTS_UPDATED_EVENT = 'nxh-ielts-attempts-updated';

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

function readLocalStorageAttempts(): SavedAttempt[] {
  if (!isBrowser()) return [];
  try {
    const raw = window.localStorage.getItem(ATTEMPTS_STORAGE_NAME);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is SavedAttempt =>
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

function writeLocalStorageAttempts(attempts: SavedAttempt[]): void {
  if (!isBrowser()) return;
  try {
    window.localStorage.setItem(ATTEMPTS_STORAGE_NAME, JSON.stringify(attempts));
  } catch {
    // Ignore quota or storage restriction errors cleanly
  }
}

function syncCompletedPromptIdsAndNotify(attempts: SavedAttempt[]): void {
  if (!isBrowser()) return;
  const promptIds = Array.from(
    new Set(
      attempts
        .map((attempt) => attempt.promptId?.trim())
        .filter((id): id is string => Boolean(id && id.length > 0)),
    ),
  );

  try {
    window.localStorage.setItem(COMPLETED_PROMPTS_STORAGE_NAME, JSON.stringify(promptIds));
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

  if (hasIndexedDB()) {
    try {
      const rows = await idbGetAllAttempts();
      return sortAttemptsNewestFirst(rows);
    } catch {
      // Transparent fallback to localStorage
    }
  }

  return sortAttemptsNewestFirst(readLocalStorageAttempts());
}

export async function saveAttempt(attempt: SavedAttempt): Promise<void> {
  if (!isBrowser()) return;

  let allAttempts: SavedAttempt[] | null = null;

  if (hasIndexedDB()) {
    try {
      await idbPutAttempt(attempt);
      allAttempts = sortAttemptsNewestFirst(await idbGetAllAttempts());
      writeLocalStorageAttempts(allAttempts);
    } catch {
      allAttempts = null;
    }
  }

  if (allAttempts === null) {
    const existing = readLocalStorageAttempts().filter((item) => item.id !== attempt.id);
    allAttempts = sortAttemptsNewestFirst([attempt, ...existing]);
    writeLocalStorageAttempts(allAttempts);
  }

  syncCompletedPromptIdsAndNotify(allAttempts);
}

export async function deleteAttempt(id: string): Promise<void> {
  if (!isBrowser()) return;

  let remaining: SavedAttempt[] | null = null;

  if (hasIndexedDB()) {
    try {
      await idbDeleteAttempt(id);
      remaining = sortAttemptsNewestFirst(await idbGetAllAttempts());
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
      await idbClearAttempts();
    } catch {
      // Fall through to localStorage cleanup
    }
  }

  writeLocalStorageAttempts([]);
  syncCompletedPromptIdsAndNotify([]);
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
    const raw = window.localStorage.getItem(COMPLETED_PROMPTS_STORAGE_NAME);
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
