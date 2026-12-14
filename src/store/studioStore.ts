import { create } from 'zustand';
import type { UserProfile } from '@/lib/auth/account-store';
import { UI_LOCALE_STORAGE_KEY, type UiLocale } from '@/lib/i18n/uiCopy';
import type { ActiveModuleId, PinnedLabBrief, SavedAttempt } from '@/types/contracts';

export type StudioHashTarget = 'lab' | 'task1' | 'task2';
export type WritingMode = 'practice' | 'actual_test';

export interface StudioState {
  activeModule: ActiveModuleId;
  writingMode: WritingMode;
  flipRequest: { target: ActiveModuleId; nonce: number } | null;
  completedPromptIds: string[];
  refreshToken: number;
  inspectedAttempt: SavedAttempt | null;
  pinnedLabBrief: PinnedLabBrief | null;
  activePromptText: string;
  translatePromptNonce: number;
  uiLocale: UiLocale;
  tourOpen: boolean;
  tourCompleted: boolean;
  authModalOpen: boolean;
  currentUser: UserProfile | null;
  setActiveModule: (module: ActiveModuleId) => void;
  setWritingMode: (mode: WritingMode) => void;
  setCurrentUser: (user: UserProfile | null) => void;
  setTourCompleted: (completed: boolean) => void;
  openAuthModal: () => void;
  closeAuthModal: () => void;
  requestModuleFlip: (target: ActiveModuleId) => void;
  setCompletedPromptIds: (ids: string[]) => void;
  recordCompletedAttempt: (attempt: SavedAttempt) => void;
  setInspectedAttempt: (attempt: SavedAttempt | null) => void;
  setPinnedLabBrief: (brief: PinnedLabBrief | null) => void;
  setActivePromptText: (text: string) => void;
  requestPromptTranslation: (text?: string) => void;
  setUiLocale: (locale: UiLocale) => void;
  setTourOpen: (open: boolean) => void;
  openTask2FromLab: (brief: PinnedLabBrief, reducedMotion?: boolean) => void;
  resetStudioStore: () => void;
}

export function syncUrlHash(target: StudioHashTarget): void {
  if (typeof window === 'undefined') return;
  const nextHash = `#${target}`;
  if (window.location.hash === nextHash) return;
  try {
    window.history.replaceState(null, '', nextHash);
  } catch {
    window.location.hash = nextHash;
  }
  if (window.location.hash !== nextHash) {
    window.location.hash = nextHash;
  }
}

export function syncUrlModuleHash(module: ActiveModuleId): void {
  syncUrlHash(module);
}

export function parseModuleFromHash(hash: string): ActiveModuleId | null {
  const normalized = hash.replace(/^#/, '').trim().toLowerCase();
  if (normalized === 'task1') return 'task1';
  if (normalized === 'task2') return 'task2';
  return null;
}

export function parseStudioHash(hash: string): StudioHashTarget | null {
  const normalized = hash.replace(/^#/, '').trim().toLowerCase();
  if (normalized === 'lab') return 'lab';
  if (normalized === 'task1') return 'task1';
  if (normalized === 'task2') return 'task2';
  return null;
}

export function scrollToSection(sectionId: string, reducedMotion = false): void {
  if (typeof document === 'undefined') return;
  const element = document.getElementById(sectionId);
  if (!element || typeof element.scrollIntoView !== 'function') return;
  element.scrollIntoView({
    behavior: reducedMotion ? 'auto' : 'smooth',
    block: 'start',
  });
}

export const useStudioStore = create<StudioState>((set) => ({
  activeModule: 'task1',
  writingMode: 'practice',
  flipRequest: null,
  completedPromptIds: [],
  refreshToken: 0,
  inspectedAttempt: null,
  pinnedLabBrief: null,
  activePromptText: '',
  translatePromptNonce: 0,
  uiLocale: 'en',
  tourOpen: false,
  tourCompleted: false,
  authModalOpen: false,
  currentUser: null,

  setActiveModule: (module) =>
    set({
      activeModule: module,
    }),

  setWritingMode: (mode) =>
    set({
      writingMode: mode,
    }),

  setCurrentUser: (user) =>
    set((state) => ({
      currentUser: user,
      authModalOpen: user ? false : state.authModalOpen,
      refreshToken: state.refreshToken + 1,
    })),

  openAuthModal: () => set({ authModalOpen: true }),

  closeAuthModal: () => set({ authModalOpen: false }),

  requestModuleFlip: (target) =>
    set((state) => ({
      flipRequest: {
        target,
        nonce: (state.flipRequest?.nonce ?? 0) + 1,
      },
    })),

  setCompletedPromptIds: (ids) =>
    set({
      completedPromptIds: Array.from(new Set(ids)),
    }),

  recordCompletedAttempt: (attempt) =>
    set((state) => ({
      completedPromptIds: state.completedPromptIds.includes(attempt.promptId)
        ? state.completedPromptIds
        : [...state.completedPromptIds, attempt.promptId],
      refreshToken: state.refreshToken + 1,
    })),

  setInspectedAttempt: (attempt) =>
    set({
      inspectedAttempt: attempt,
    }),

  setPinnedLabBrief: (brief) =>
    set({
      pinnedLabBrief: brief,
    }),

  setActivePromptText: (text) =>
    set({
      activePromptText: text,
    }),

  requestPromptTranslation: (text) =>
    set((state) => ({
      activePromptText: text ?? state.activePromptText,
      translatePromptNonce: state.translatePromptNonce + 1,
    })),

  setUiLocale: (locale) => {
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(UI_LOCALE_STORAGE_KEY, locale);
      } catch {
        // Ignore storage errors
      }
    }
    set({ uiLocale: locale });
  },

  setTourOpen: (open) => set({ tourOpen: open }),

  setTourCompleted: (completed) => set({ tourCompleted: completed }),

  openTask2FromLab: (brief, reducedMotion = false) => {
    set((state) => ({
      pinnedLabBrief: brief,
      activeModule: 'task2',
      flipRequest: {
        target: 'task2',
        nonce: (state.flipRequest?.nonce ?? 0) + 1,
      },
    }));
    syncUrlHash('task2');
    scrollToSection('practice-book', reducedMotion);
  },

  resetStudioStore: () =>
    set({
      activeModule: 'task1',
      writingMode: 'practice',
      flipRequest: null,
      completedPromptIds: [],
      refreshToken: 0,
      inspectedAttempt: null,
      pinnedLabBrief: null,
      activePromptText: '',
      translatePromptNonce: 0,
      uiLocale: 'en',
      tourOpen: false,
      tourCompleted: false,
      authModalOpen: false,
      currentUser: null,
    }),
}));
