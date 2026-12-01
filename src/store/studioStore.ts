import { create } from 'zustand';
import type { ActiveModuleId, SavedAttempt } from '@/types/contracts';

export interface StudioState {
  activeModule: ActiveModuleId;
  flipRequest: { target: ActiveModuleId; nonce: number } | null;
  completedPromptIds: string[];
  refreshToken: number;
  inspectedAttempt: SavedAttempt | null;
  setActiveModule: (module: ActiveModuleId) => void;
  requestModuleFlip: (target: ActiveModuleId) => void;
  setCompletedPromptIds: (ids: string[]) => void;
  recordCompletedAttempt: (attempt: SavedAttempt) => void;
  setInspectedAttempt: (attempt: SavedAttempt | null) => void;
  resetStudioStore: () => void;
}

export function syncUrlModuleHash(module: ActiveModuleId): void {
  if (typeof window === 'undefined') return;
  const nextHash = `#${module}`;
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

export function parseModuleFromHash(hash: string): ActiveModuleId | null {
  const normalized = hash.replace(/^#/, '').trim().toLowerCase();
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
  flipRequest: null,
  completedPromptIds: [],
  refreshToken: 0,
  inspectedAttempt: null,

  setActiveModule: (module) =>
    set({
      activeModule: module,
    }),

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

  resetStudioStore: () =>
    set({
      activeModule: 'task1',
      flipRequest: null,
      completedPromptIds: [],
      refreshToken: 0,
      inspectedAttempt: null,
    }),
}));
