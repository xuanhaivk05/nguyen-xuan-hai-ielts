import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import HomePage from '@/app/page';
import { PracticeBook } from '@/features/book/PracticeBook';
import { useStudioStore } from '@/store/studioStore';

let triggerMockSceneReady: (() => void) | null = null;

vi.mock('@/features/hero/HeroCanvas', () => ({
  default: ({ onSceneReady }: { onSceneReady?: () => void }) => {
    triggerMockSceneReady = onSceneReady ?? null;
    return <div data-testid="hero-3d-canvas-mock" aria-hidden="true" />;
  },
}));

function mockMatchMedia(prefersReducedMotion: boolean) {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: (query: string) => ({
      matches: query.includes('prefers-reduced-motion') ? prefersReducedMotion : false,
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    }),
  });
}

describe('Stream A — Studio Shell, 3D Hero & Spine-Hinged Practice Book', () => {
  beforeEach(() => {
    triggerMockSceneReady = null;
    useStudioStore.getState().resetStudioStore();
    window.history.replaceState(null, '', '/');
    mockMatchMedia(false);
  });

  afterEach(() => {
    cleanup();
  });

  it('renders accessible <h1> "Nguyen Xuan Hai IELTS" before and after 3D scene hydration', async () => {
    render(<HomePage />);

    const h1 = screen.getByRole('heading', {
      level: 1,
      name: /Nguyen Xuan Hai IELTS/i,
    });
    expect(h1).toBeInTheDocument();

    // Wait for next/dynamic HeroCanvas chunk to mount in standard motion mode
    await screen.findByTestId('hero-3d-canvas-mock');

    act(() => {
      triggerMockSceneReady?.();
    });

    const hydratedH1 = screen.getByRole('heading', {
      level: 1,
      name: /Nguyen Xuan Hai IELTS/i,
    });
    expect(hydratedH1).toBeInTheDocument();
    expect(hydratedH1.parentElement).toHaveClass('sr-only');
  });

  it('switches PracticeBook module to Task 2 when clicking "Start writing" in TopNav and renders 3-page layout', () => {
    render(<HomePage />);

    expect(screen.getByTestId('hero-section')).toBeInTheDocument();
    expect(screen.getByTestId('idea-lab')).toBeInTheDocument();
    expect(screen.getByTestId('practice-book')).toBeInTheDocument();

    const startWritingBtn = screen.getByTestId('nav-start-writing');
    fireEvent.click(startWritingBtn);
    expect(window.location.hash).toBe('#task2');
    expect(screen.getByTestId('book-tab-task2')).toHaveAttribute('aria-selected', 'true');

    const ideaLabLink = screen.getByTestId('nav-idea-lab');
    fireEvent.click(ideaLabLink);
    expect(window.location.hash).toBe('#lab');
  });

  it('renders PracticeBook role="tablist" with Task 1 and Task 2 tabs and switches via click and ArrowLeft/ArrowRight with URL hash sync', () => {
    render(<PracticeBook />);

    const tablist = screen.getByRole('tablist', { name: /Practice book modules/i });
    expect(tablist).toBeInTheDocument();

    const task1Tab = screen.getByTestId('book-tab-task1');
    const task2Tab = screen.getByTestId('book-tab-task2');

    expect(task1Tab).toHaveAttribute('role', 'tab');
    expect(task2Tab).toHaveAttribute('role', 'tab');
    expect(task1Tab).toHaveAttribute('aria-selected', 'true');
    expect(task2Tab).toHaveAttribute('aria-selected', 'false');
    expect(screen.getByTestId('task1-module')).toBeInTheDocument();

    // Click Task 2 bookmark tab -> switches to task2, updates hash to #task2, mounts 3D turning leaf
    fireEvent.click(task2Tab);
    expect(task2Tab).toHaveAttribute('aria-selected', 'true');
    expect(task1Tab).toHaveAttribute('aria-selected', 'false');
    expect(window.location.hash).toBe('#task2');
    expect(screen.getByTestId('task2-module')).toBeInTheDocument();
    expect(screen.getByTestId('book-turning-leaf')).toBeInTheDocument();

    // Press ArrowLeft on tablist -> flips back to Task 1 and updates hash to #task1
    fireEvent.keyDown(tablist, { key: 'ArrowLeft' });
    expect(task1Tab).toHaveAttribute('aria-selected', 'true');
    expect(window.location.hash).toBe('#task1');
    expect(screen.getByTestId('task1-module')).toBeInTheDocument();

    // Press ArrowRight on window -> flips forward to Task 2 and updates hash to #task2
    fireEvent.keyDown(window, { key: 'ArrowRight' });
    expect(task2Tab).toHaveAttribute('aria-selected', 'true');
    expect(window.location.hash).toBe('#task2');
    expect(screen.getByTestId('task2-module')).toBeInTheDocument();
  });

  it('ignores ArrowLeft/ArrowRight keystrokes while typing inside a textarea', () => {
    render(
      <div>
        <PracticeBook />
        <textarea aria-label="Essay draft input" />
      </div>,
    );

    const textarea = screen.getByLabelText('Essay draft input');
    textarea.focus();

    fireEvent.keyDown(textarea, { key: 'ArrowRight', bubbles: true });
    expect(screen.getByTestId('book-tab-task1')).toHaveAttribute('aria-selected', 'true');
    expect(window.location.hash).toBe('');
  });

  it('flips modules when dragging the bottom-right page corner trigger', () => {
    render(<PracticeBook />);

    const cornerHandle = screen.getByTestId('page-corner-drag');
    fireEvent.pointerDown(cornerHandle, { pointerId: 1, clientX: 600 });
    fireEvent.pointerMove(cornerHandle, { pointerId: 1, clientX: 480 });
    fireEvent.pointerUp(cornerHandle, { pointerId: 1, clientX: 480 });

    expect(screen.getByTestId('book-tab-task2')).toHaveAttribute('aria-selected', 'true');
    expect(window.location.hash).toBe('#task2');
  });

  it('syncs bidirectionally with initial URL hash and hashchange events', () => {
    window.history.replaceState(null, '', '#task2');
    render(<PracticeBook />);

    expect(screen.getByTestId('book-tab-task2')).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByTestId('task2-module')).toBeInTheDocument();

    act(() => {
      window.history.replaceState(null, '', '#task1');
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    });

    expect(screen.getByTestId('book-tab-task1')).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByTestId('task1-module')).toBeInTheDocument();
  });

  it('disables 3D flip rotation and 3D hero canvas cleanly under prefers-reduced-motion: reduce', () => {
    mockMatchMedia(true);
    render(<HomePage />);

    // Hero skips mounting 3D canvas and keeps visible static poster <h1>
    expect(screen.queryByTestId('hero-3d-canvas-mock')).not.toBeInTheDocument();
    const h1 = screen.getByRole('heading', {
      level: 1,
      name: /Nguyen Xuan Hai IELTS/i,
    });
    expect(h1).toBeVisible();
    expect(h1.parentElement).not.toHaveClass('sr-only');

    // PracticeBook sets fade flip mode and never mounts 3D rotateY turning leaf
    const book = screen.getByTestId('practice-book');
    expect(book).toHaveAttribute('data-flip-mode', 'fade');

    fireEvent.click(screen.getByTestId('book-tab-task2'));
    expect(screen.getByTestId('book-tab-task2')).toHaveAttribute('aria-selected', 'true');
    expect(window.location.hash).toBe('#task2');
    expect(screen.queryByTestId('book-turning-leaf')).not.toBeInTheDocument();
  });

  it('renders symmetric 2-box BilingualTranslator on PracticeBook left leaf and translates active prompt', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          translatedText: 'Biểu đồ đường dưới đây minh họa sản lượng điện tái tạo.',
          engine: 'offline',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    render(<PracticeBook />);

    expect(screen.getAllByTestId('bilingual-translator').length).toBeGreaterThan(0);

    // Swap direction toggle works
    const swapBtns = screen.getAllByTestId('translator-swap-btn');
    fireEvent.click(swapBtns[0]!);
    expect(screen.getAllByTestId('translator-source-lang')[0]).toHaveTextContent('English');

    // Clicking "Dịch đề sang Tiếng Việt" populates the active prompt and translates it
    fireEvent.click(screen.getByTestId('workspace-translate-prompt-btn'));

    expect(fetchSpy).toHaveBeenCalledWith(
      '/api/translate',
      expect.objectContaining({ method: 'POST' }),
    );
    expect(
      await screen.findAllByText('Biểu đồ đường dưới đây minh họa sản lượng điện tái tạo.'),
    ).not.toHaveLength(0);

    fetchSpy.mockRestore();
  });

  it('simplifies Idea Lab to prominent CHOOSE TOPIC, switches VIE/ENG selectively, and runs GuidedTour Next/Back/Skip', () => {
    window.localStorage.clear();
    render(<HomePage />);

    // 1. Idea Lab displays prominent CHOOSE TOPIC without Target Question & Essay Structure
    expect(screen.getByTestId('lab-choose-topic')).toHaveTextContent('CHOOSE TOPIC');
    expect(screen.queryByText(/TARGET QUESTION & ESSAY STRUCTURE/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Paste custom question/i)).not.toBeInTheDocument();

    // 2. VIE / ENG switcher translates helper UI while keeping IELTS topics in English
    expect(screen.getByTestId('nav-start-writing')).toHaveTextContent('Start writing');
    fireEvent.click(screen.getByTestId('locale-btn-vi'));
    expect(screen.getByTestId('nav-start-writing')).toHaveTextContent('Bắt đầu viết');
    expect(screen.getByTestId('grade-button')).toHaveTextContent('Chấm bài với Gemini');
    expect(screen.getByTestId('lab-topic-education')).toHaveTextContent('Education');

    // Switch back to ENG
    fireEvent.click(screen.getByTestId('locale-btn-en'));
    expect(screen.getByTestId('nav-start-writing')).toHaveTextContent('Start writing');

    // 3. Open interactive GuidedTour -> verify pointer arrow, Next, Back, VIE switch, and Skip
    fireEvent.click(screen.getByTestId('open-tour-btn'));
    const tour = screen.getByTestId('guided-tour');
    expect(tour).toBeInTheDocument();
    expect(tour).toHaveAttribute('data-tour-step', '1');
    expect(screen.getByTestId('tour-pointer-arrow')).toBeInTheDocument();
    expect(screen.getByTestId('tour-back-btn')).toBeDisabled();

    // Advance to step 2 -> Back becomes enabled
    fireEvent.click(screen.getByTestId('tour-next-btn'));
    expect(screen.getByTestId('guided-tour')).toHaveAttribute('data-tour-step', '2');
    expect(screen.getByTestId('tour-back-btn')).not.toBeDisabled();

    // Step back to step 1
    fireEvent.click(screen.getByTestId('tour-back-btn'));
    expect(screen.getByTestId('guided-tour')).toHaveAttribute('data-tour-step', '1');

    // Switch tour language to Vietnamese inline
    fireEvent.click(screen.getByTestId('tour-locale-vi'));
    expect(screen.getByTestId('tour-step-badge')).toHaveTextContent('Bước 1 / 6');

    // Skip closes the tour cleanly
    fireEvent.click(screen.getByTestId('tour-skip-btn'));
    expect(screen.queryByTestId('guided-tour')).not.toBeInTheDocument();
  });

  it('switches PracticeBook between Practice and Actual Test modes and removes translator in Actual Test', () => {
    render(<PracticeBook />);
    expect(screen.getByTestId('practice-book')).toHaveAttribute('data-writing-mode', 'practice');
    expect(screen.getAllByTestId('bilingual-translator').length).toBeGreaterThan(0);

    fireEvent.click(screen.getByTestId('mode-btn-actual-test'));
    expect(screen.getByTestId('practice-book')).toHaveAttribute('data-writing-mode', 'actual_test');
    expect(screen.queryByTestId('bilingual-translator')).not.toBeInTheDocument();
    expect(screen.getByTestId('actual-test-split-layout')).toBeInTheDocument();
  });
});
