import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { AuthGateModal } from '@/components/auth/AuthGateModal';
import { TopNav } from '@/components/nav/TopNav';
import { GuidedTour } from '@/components/onboarding/GuidedTour';
import { FeedbackPanel } from '@/features/feedback/FeedbackPanel';
import { ProgressHistory } from '@/features/history/ProgressHistory';
import {
  CARTOON_AVATARS,
  loginAccount,
  logoutAccount,
  registerAccount,
} from '@/lib/auth/account-store';
import {
  createSessionToken,
  hashPasswordScrypt,
  verifyPasswordScrypt,
  verifySessionToken,
} from '@/lib/server/session';
import { clearAttempts, listAttempts, saveAttempt } from '@/lib/storage/attempts-store';
import { useStudioStore } from '@/store/studioStore';
import type { GradeResult, SavedAttempt } from '@/types/contracts';

const SAMPLE_RESULT: GradeResult = {
  overallBand: 7.5,
  criteria: [
    { key: 'TA', band: 7.5, strengths: [], weaknesses: [], toReachTarget: [] },
    { key: 'CC', band: 7.5, strengths: [], weaknesses: [], toReachTarget: [] },
    { key: 'LR', band: 7.5, strengths: [], weaknesses: [], toReachTarget: [] },
    { key: 'GRA', band: 7.5, strengths: [], weaknesses: [], toReachTarget: [] },
  ],
  wordCount: 255,
  geminiFeedback: 'Bài viết rất mạch lạc và tự nhiên.',
  issues: [],
  vocabularyUpgrades: [],
  paragraphFeedback: [],
  topPriorities: [],
  bandUpSample: '',
};

describe('Account Registration, Duplicate Guard, Per-Account Reports & Duration Display', () => {
  beforeEach(async () => {
    window.localStorage.clear();
    useStudioStore.getState().resetStudioStore();
    logoutAccount();
    await clearAttempts();
  });

  it('prevents duplicate usernames, verifies passwords, and isolates writing reports per account', async () => {
    const regA = await registerAccount({
      username: 'minhanh',
      password: 'secret123',
      displayName: 'Minh Anh',
      avatarUrl: CARTOON_AVATARS[0].src,
    });
    expect(regA.ok).toBe(true);

    // Duplicate username (case-insensitive) must fail with clear warning
    const dupA = await registerAccount({
      username: 'MinhAnh',
      password: 'otherpassword',
      displayName: 'Fake User',
      avatarUrl: CARTOON_AVATARS[1].src,
    });
    expect(dupA.ok).toBe(false);
    if (!dupA.ok) {
      expect(dupA.error).toMatch(/Tên tài khoản đã được sử dụng/i);
    }

    // Save attempt under Minh Anh
    const attemptA: SavedAttempt = {
      id: 'att-a1',
      createdAt: '2026-12-14T10:00:00.000Z',
      task: 'task2',
      promptId: 't2-edu-01',
      subtype: 'opinion',
      topicOrTypeLabel: 'Education',
      prompt: 'Some people believe libraries are unnecessary.',
      essay: 'Libraries remain vital.',
      targetBand: 7.5,
      durationSeconds: 1125, // 18:45
      result: SAMPLE_RESULT,
    };
    await saveAttempt(attemptA);
    expect((await listAttempts()).map((a) => a.id)).toEqual(['att-a1']);

    // Register second account -> must have empty report list (isolated from Minh Anh)
    const regB = await registerAccount({
      username: 'tuananh',
      password: 'password99',
      displayName: 'Tuan Anh',
      avatarUrl: CARTOON_AVATARS[2].src,
    });
    expect(regB.ok).toBe(true);
    expect(await listAttempts()).toEqual([]);

    // Log back into Minh Anh -> Minh Anh's report is still there
    const loginA = await loginAccount({ username: 'minhanh', password: 'secret123' });
    expect(loginA.ok).toBe(true);
    expect((await listAttempts()).map((a) => a.id)).toEqual(['att-a1']);
  });

  it('renders blurred AuthGateModal, warns on duplicate username, and replaces TopNav brand with user name & cartoon avatar', async () => {
    await registerAccount({
      username: 'existinguser',
      password: 'pass1234',
      displayName: 'Existing',
      avatarUrl: CARTOON_AVATARS[0].src,
    });
    logoutAccount();

    render(
      <>
        <TopNav />
        <GuidedTour />
        <AuthGateModal />
      </>,
    );

    // Before tour finishes AND after tour finishes, AuthGateModal must NOT block default browsing
    expect(screen.queryByTestId('auth-gate-modal')).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId('tour-skip-btn'));
    expect(screen.queryByTestId('auth-gate-modal')).not.toBeInTheDocument();

    // Clicking a feature / sign-in trigger when logged out opens AuthGateModal
    fireEvent.click(screen.getByTestId('topnav-login-btn'));
    expect(screen.getByTestId('auth-gate-modal')).toBeInTheDocument();

    // Typing an existing username does not warn prematurely; error appears on submit
    fireEvent.change(screen.getByTestId('auth-displayname-input'), {
      target: { value: 'Ngọc Hân' },
    });
    fireEvent.change(screen.getByTestId('auth-username-input'), {
      target: { value: 'existinguser' },
    });
    fireEvent.change(screen.getByTestId('auth-password-input'), {
      target: { value: '123456' },
    });
    expect(screen.queryByTestId('auth-error-alert')).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId('auth-submit-btn'));
    expect(await screen.findByTestId('auth-error-alert')).toHaveTextContent(
      'Tên tài khoản đã được sử dụng.',
    );

    // Register a new unique user with display name + Panda cartoon avatar
    fireEvent.change(screen.getByTestId('auth-username-input'), {
      target: { value: 'ngochan2026' },
    });
    fireEvent.click(screen.getByTestId('auth-avatar-panda'));
    fireEvent.click(screen.getByTestId('auth-submit-btn'));

    await waitFor(() => {
      expect(screen.queryByTestId('auth-gate-modal')).not.toBeInTheDocument();
    });

    expect(screen.getByTestId('topnav-user-name')).toHaveTextContent('Ngọc Hân');
    expect(screen.getByTestId('topnav-user-avatar')).toHaveAttribute('src', '/avatars/panda.svg');

    // Open settings button -> rename display name -> logout
    fireEvent.click(screen.getByTestId('topnav-user-menu-btn'));
    expect(screen.getByTestId('topnav-settings-menu')).toBeInTheDocument();
    fireEvent.change(screen.getByTestId('topnav-rename-input'), {
      target: { value: 'Ngọc Hân IELTS' },
    });
    fireEvent.click(screen.getByTestId('topnav-rename-save-btn'));
    expect(screen.getByTestId('topnav-user-name')).toHaveTextContent('Ngọc Hân IELTS');

    fireEvent.click(screen.getByTestId('topnav-logout-btn'));
    expect(screen.getByTestId('topnav-login-btn')).toBeInTheDocument();
  });

  it('displays writing duration in FeedbackPanel and ProgressHistory report with essay review', async () => {
    const attempt: SavedAttempt = {
      id: 'att-time-1',
      createdAt: '2026-12-14T11:00:00.000Z',
      task: 'task2',
      promptId: 't2-tech-01',
      subtype: 'opinion',
      topicOrTypeLabel: 'Technology',
      prompt: 'Artificial intelligence is reshaping modern workplaces.',
      essay: 'This is my complete IELTS essay submitted in 18 minutes and 45 seconds.',
      targetBand: 8.0,
      durationSeconds: 1125, // 18:45
      result: SAMPLE_RESULT,
    };

    const { unmount } = render(
      <FeedbackPanel
        task="task2"
        essay={attempt.essay}
        targetBand={8.0}
        durationSeconds={1125}
        result={SAMPLE_RESULT}
      />,
    );
    expect(screen.getByTestId('feedback-duration-badge')).toHaveTextContent('18:45');
    expect(screen.getByTestId('submitted-essay-review')).toHaveTextContent(attempt.essay);
    unmount();

    render(<ProgressHistory attempts={[attempt]} />);
    expect(screen.getByTestId('history-attempt-duration')).toHaveTextContent('18:45');
  });

  it('hashes passwords with scrypt and signs/verifies server session tokens', () => {
    const stored = hashPasswordScrypt('my-secret-pass');
    expect(verifyPasswordScrypt('my-secret-pass', stored)).toBe(true);
    expect(verifyPasswordScrypt('wrong-pass', stored)).toBe(false);

    const token = createSessionToken('xuanhai99');
    expect(verifySessionToken(token)).toBe('xuanhai99');
    expect(verifySessionToken(`${token}tampered`)).toBeNull();
  });
});
