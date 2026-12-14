'use client';

import { useEffect, useRef, useState } from 'react';
import { PillButton } from '@/components/ui/PillButton';
import { useReducedMotionPreference } from '@/components/ui/useReducedMotionPreference';
import { logoutAccount, updateActiveUserProfile } from '@/lib/auth/account-store';
import { UI_COPY, UI_LOCALE_STORAGE_KEY } from '@/lib/i18n/uiCopy';
import { processUploadedPromptImage } from '@/lib/prompts/image-upload';
import { scrollToSection, syncUrlHash, useStudioStore } from '@/store/studioStore';

function MonogramMark() {
  return (
    <span
      aria-hidden="true"
      className="relative inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#0A0A0A]"
    >
      <svg
        width="18"
        height="18"
        viewBox="0 0 18 18"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <circle cx="9" cy="9" r="6.5" stroke="#FFFFFF" strokeWidth="1.75" />
        <circle cx="12.25" cy="5.75" r="2.25" fill="#0A0A0A" />
        <circle cx="12.25" cy="5.75" r="1.15" fill="#FFFFFF" />
        <path d="M5.6 12.4L12.4 5.6" stroke="#FFFFFF" strokeWidth="1.5" strokeLinecap="round" />
      </svg>
    </span>
  );
}

export function TopNav() {
  const activeModule = useStudioStore((s) => s.activeModule);
  const requestModuleFlip = useStudioStore((s) => s.requestModuleFlip);
  const uiLocale = useStudioStore((s) => s.uiLocale);
  const setUiLocale = useStudioStore((s) => s.setUiLocale);
  const setTourOpen = useStudioStore((s) => s.setTourOpen);
  const currentUser = useStudioStore((s) => s.currentUser);
  const setCurrentUser = useStudioStore((s) => s.setCurrentUser);
  const openAuthModal = useStudioStore((s) => s.openAuthModal);
  const prefersReducedMotion = useReducedMotionPreference();
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const avatarInputRef = useRef<HTMLInputElement | null>(null);

  const handleAvatarUpload = async (file: File | undefined | null) => {
    if (!file || !file.type.startsWith('image/')) return;
    try {
      const processed = await processUploadedPromptImage(file);
      const updated = updateActiveUserProfile({ avatarUrl: processed.previewDataUrl });
      if (updated) setCurrentUser(updated);
      setUserMenuOpen(false);
    } catch {
      // Ignore invalid image errors
    }
  };

  const t = UI_COPY[uiLocale];

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(UI_LOCALE_STORAGE_KEY);
      if (saved === 'vi' || saved === 'en') {
        setUiLocale(saved);
      }
    } catch {
      // Ignore storage errors
    }
  }, [setUiLocale]);

  const handleIdeaLabNav = () => {
    syncUrlHash('lab');
    scrollToSection('lab', prefersReducedMotion);
  };

  const handlePracticeNav = () => {
    syncUrlHash(activeModule);
    scrollToSection('practice-book', prefersReducedMotion);
  };

  const handleStartWriting = () => {
    syncUrlHash('task2');
    requestModuleFlip('task2');
    scrollToSection('practice-book', prefersReducedMotion);
  };

  return (
    <header
      data-testid="top-nav"
      className="relative z-30 border-b border-[#EEEEEE] bg-[#FFFFFF]/95 px-4 py-3.5 backdrop-blur-sm sm:px-7 md:px-10 md:py-4"
    >
      <div className="flex items-center justify-between gap-3">
        {/* Brand Monogram / User Avatar + Display Name */}
        <div className="relative flex items-center gap-2">
          <a
            href="#hero-studio"
            onClick={(event) => {
              event.preventDefault();
              scrollToSection('hero-studio', prefersReducedMotion);
            }}
            data-testid="topnav-brand"
            className="group inline-flex items-center gap-2.5 rounded-full py-0.5 pr-2 text-[#0A0A0A] transition-opacity duration-300 hover:opacity-80"
          >
            {currentUser ? (
              <img
                src={currentUser.avatarUrl}
                alt={currentUser.displayName}
                data-testid="topnav-user-avatar"
                className="h-8 w-8 shrink-0 rounded-full border border-[#E5E5E5] bg-[#F6F6F6] object-cover"
              />
            ) : (
              <MonogramMark />
            )}
            <span
              data-testid="topnav-user-name"
              className="text-[15px] font-bold tracking-[-0.02em] sm:text-base"
            >
              {currentUser ? currentUser.displayName : 'Nguyen Xuan Hai'}
            </span>
            <span className="hidden rounded-full border border-[#EEEEEE] bg-[#F6F6F6] px-2 py-0.5 text-[10px] font-semibold tracking-[0.12em] text-[#6B6B6B] uppercase lg:inline-block">
              IELTS
            </span>
          </a>

          {currentUser && (
            <div className="relative">
              <button
                type="button"
                data-testid="topnav-user-menu-btn"
                onClick={() => setUserMenuOpen((o) => !o)}
                aria-expanded={userMenuOpen}
                aria-label="Account menu"
                className="inline-flex h-6 w-6 items-center justify-center rounded-full border border-[#E5E5E5] bg-[#F6F6F6] text-[10px] font-bold text-[#6B6B6B] hover:border-[#0A0A0A] hover:text-[#0A0A0A]"
              >
                ▾
              </button>
              {userMenuOpen && (
                <div className="absolute left-0 top-8 z-40 w-48 rounded-2xl border border-[#E5E5E5] bg-white p-2 shadow-lg">
                  <p className="truncate px-2.5 py-1 text-[11px] font-semibold text-[#6B6B6B]">
                    @{currentUser.username}
                  </p>
                  <button
                    type="button"
                    onClick={() => avatarInputRef.current?.click()}
                    className="w-full rounded-xl px-2.5 py-1.5 text-left text-xs font-semibold text-[#0A0A0A] hover:bg-[#F6F6F6]"
                  >
                    Đổi ảnh đại diện
                  </button>
                  <input
                    ref={avatarInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    onChange={(e) => void handleAvatarUpload(e.target.files?.[0])}
                    className="hidden"
                  />
                  <button
                    type="button"
                    data-testid="topnav-logout-btn"
                    onClick={() => {
                      logoutAccount();
                      setUserMenuOpen(false);
                    }}
                    className="w-full rounded-xl px-2.5 py-1.5 text-left text-xs font-semibold text-[#7D2727] hover:bg-[#F9ECEC]"
                  >
                    Đăng xuất / Đổi tài khoản
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Links + Guide Trigger + VIE/ENG Switcher + Primary CTA */}
        <div className="flex items-center gap-1.5 sm:gap-2.5 md:gap-3.5">
          <nav aria-label="Primary studio navigation" className="hidden items-center gap-1 md:flex">
            <a
              href="#lab"
              data-testid="nav-idea-lab"
              onClick={(event) => {
                event.preventDefault();
                handleIdeaLabNav();
              }}
              className="rounded-full px-3.5 py-1.5 text-sm font-medium text-[#6B6B6B] transition-all duration-500 ease-[cubic-bezier(0.65,0,0.35,1)] hover:bg-[#F6F6F6] hover:text-[#0A0A0A]"
            >
              {t.nav.ideaLab}
            </a>
            <a
              href="#practice-book"
              data-testid="nav-practice"
              onClick={(event) => {
                event.preventDefault();
                handlePracticeNav();
              }}
              className="rounded-full px-3.5 py-1.5 text-sm font-medium text-[#6B6B6B] transition-all duration-500 ease-[cubic-bezier(0.65,0,0.35,1)] hover:bg-[#F6F6F6] hover:text-[#0A0A0A]"
            >
              {t.nav.practice}
            </a>
            <a
              href="#history"
              onClick={(event) => {
                event.preventDefault();
                scrollToSection('history', prefersReducedMotion);
              }}
              className="rounded-full px-3 py-1.5 text-sm font-medium text-[#6B6B6B] transition-all duration-500 ease-[cubic-bezier(0.65,0,0.35,1)] hover:bg-[#F6F6F6] hover:text-[#0A0A0A]"
            >
              {t.nav.history}
            </a>
          </nav>

          {!currentUser && (
            <button
              type="button"
              data-testid="topnav-login-btn"
              onClick={openAuthModal}
              className="inline-flex cursor-pointer items-center rounded-full border border-[#0A0A0A] bg-white px-3 py-1.5 text-xs font-bold text-[#0A0A0A] transition-colors hover:bg-[#0A0A0A] hover:text-white"
            >
              {uiLocale === 'vi' ? 'Đăng nhập' : 'Sign in'}
            </button>
          )}

          {/* Re-open Guided Tour Button */}
          <button
            type="button"
            data-testid="open-tour-btn"
            onClick={() => setTourOpen(true)}
            className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[#E5E5E5] bg-[#FFFFFF] px-2.5 py-1.5 text-xs font-semibold text-[#0A0A0A] transition-colors hover:border-[#0A0A0A]"
          >
            <span aria-hidden="true" className="font-bold">
              ?
            </span>
            <span className="hidden sm:inline">{t.nav.guide}</span>
          </button>

          {/* Segmented VIE / ENG Toggle */}
          <div
            role="group"
            aria-label="Interface language"
            data-testid="locale-toggle"
            data-tour="nav-locale"
            className="inline-flex items-center rounded-full border border-[#E5E5E5] bg-[#F6F6F6] p-0.5"
          >
            <button
              type="button"
              data-testid="locale-btn-vi"
              aria-pressed={uiLocale === 'vi'}
              onClick={() => setUiLocale('vi')}
              className={`cursor-pointer rounded-full px-2.5 py-1 text-[11px] font-bold tracking-wide transition-colors ${
                uiLocale === 'vi'
                  ? 'bg-[#0A0A0A] text-[#FFFFFF]'
                  : 'text-[#6B6B6B] hover:text-[#0A0A0A]'
              }`}
            >
              VIE
            </button>
            <button
              type="button"
              data-testid="locale-btn-en"
              aria-pressed={uiLocale === 'en'}
              onClick={() => setUiLocale('en')}
              className={`cursor-pointer rounded-full px-2.5 py-1 text-[11px] font-bold tracking-wide transition-colors ${
                uiLocale === 'en'
                  ? 'bg-[#0A0A0A] text-[#FFFFFF]'
                  : 'text-[#6B6B6B] hover:text-[#0A0A0A]'
              }`}
            >
              ENG
            </button>
          </div>

          <PillButton
            variant="primary"
            size="sm"
            data-testid="nav-start-writing"
            onClick={handleStartWriting}
            className="sm:h-10 sm:px-5 sm:text-[13px]"
          >
            {t.nav.startWriting}
          </PillButton>
        </div>
      </div>

      {/* Compact Mobile Sub-Bar (< 768px) */}
      <nav
        aria-label="Mobile studio navigation"
        className="mt-2.5 flex items-center gap-1.5 overflow-x-auto border-t border-[#F1F1F1] pt-2 md:hidden"
      >
        <a
          href="#lab"
          onClick={(event) => {
            event.preventDefault();
            handleIdeaLabNav();
          }}
          className="shrink-0 rounded-full bg-[#F6F6F6] px-3 py-1 text-xs font-semibold text-[#0A0A0A]"
        >
          {t.nav.ideaLab}
        </a>
        <a
          href="#practice-book"
          onClick={(event) => {
            event.preventDefault();
            handlePracticeNav();
          }}
          className="shrink-0 rounded-full bg-[#F6F6F6] px-3 py-1 text-xs font-semibold text-[#0A0A0A]"
        >
          {t.nav.practice}
        </a>
        <a
          href="#history"
          onClick={(event) => {
            event.preventDefault();
            scrollToSection('history', prefersReducedMotion);
          }}
          className="shrink-0 rounded-full bg-[#F6F6F6] px-3 py-1 text-xs font-medium text-[#6B6B6B]"
        >
          {t.nav.history}
        </a>
      </nav>
    </header>
  );
}
