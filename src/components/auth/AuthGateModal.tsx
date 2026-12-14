'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  AUTH_UPDATED_EVENT,
  CARTOON_AVATARS,
  getActiveUser,
  isUsernameTaken,
  loginAccount,
  registerAccount,
} from '@/lib/auth/account-store';
import { TOUR_COMPLETED_STORAGE_KEY } from '@/lib/i18n/uiCopy';
import { processUploadedPromptImage } from '@/lib/prompts/image-upload';
import { useStudioStore } from '@/store/studioStore';

export function AuthGateModal() {
  const currentUser = useStudioStore((s) => s.currentUser);
  const setCurrentUser = useStudioStore((s) => s.setCurrentUser);
  const tourOpen = useStudioStore((s) => s.tourOpen);
  const tourCompleted = useStudioStore((s) => s.tourCompleted);
  const setTourCompleted = useStudioStore((s) => s.setTourCompleted);

  const [hydrated, setHydrated] = useState(false);
  const [tab, setTab] = useState<'register' | 'login'>('register');

  // Register fields
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [selectedAvatar, setSelectedAvatar] = useState<string>(CARTOON_AVATARS[0].src);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const sync = () => {
      setCurrentUser(getActiveUser());
      try {
        if (window.localStorage.getItem(TOUR_COMPLETED_STORAGE_KEY) === '1') {
          setTourCompleted(true);
        }
      } catch {
        // Ignore storage errors
      }
      setHydrated(true);
    };
    sync();
    window.addEventListener(AUTH_UPDATED_EVENT, sync);
    return () => window.removeEventListener(AUTH_UPDATED_EVENT, sync);
  }, [setCurrentUser, setTourCompleted]);

  const usernameDuplicateWarning =
    tab === 'register' && username.trim().length >= 3 && isUsernameTaken(username)
      ? `Tài khoản "${username.trim().toLowerCase()}" đã tồn tại! Vui lòng chọn tên khác.`
      : null;

  // Only require login/registration AFTER the web introduction tour has finished
  if (!hydrated || currentUser || tourOpen || !tourCompleted) {
    return null;
  }

  const handleUploadAvatar = async (file: File | undefined | null) => {
    if (!file || !file.type.startsWith('image/')) return;
    try {
      const processed = await processUploadedPromptImage(file);
      setSelectedAvatar(processed.previewDataUrl);
    } catch {
      setError('Không thể đọc ảnh đại diện. Vui lòng thử lại.');
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setError(null);
    setIsSubmitting(true);

    try {
      if (tab === 'register') {
        const res = await registerAccount({
          username,
          password,
          displayName,
          avatarUrl: selectedAvatar,
        });
        if (!res.ok) {
          setError(res.error);
          return;
        }
        setCurrentUser(res.user);
      } else {
        const res = await loginAccount({ username, password });
        if (!res.ok) {
          setError(res.error);
          return;
        }
        setCurrentUser(res.user);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Đăng ký hoặc đăng nhập tài khoản"
      data-testid="auth-gate-modal"
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[#0A0A0A]/45 p-4 backdrop-blur-md"
    >
      <div className="my-auto w-full max-w-md rounded-[28px] border border-[#E5E5E5] bg-white p-6 shadow-[0_24px_80px_rgba(10,10,10,0.28)] sm:p-7">
        <div className="text-center">
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#6B6B6B]">
            IELTS Writing Studio
          </p>
          <h2 className="mt-1 text-2xl font-extrabold tracking-tight text-[#0A0A0A]">
            {tab === 'register' ? 'Tạo tài khoản học tập' : 'Đăng nhập tài khoản'}
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-[#6B6B6B]">
            Lưu trữ bài viết, thời gian làm bài và báo cáo điểm theo từng tài khoản riêng biệt.
          </p>
        </div>

        {/* Register / Login Tab Switcher */}
        <div className="mt-5 grid grid-cols-2 gap-1 rounded-full border border-[#EDEDED] bg-[#F6F6F6] p-1">
          <button
            type="button"
            data-testid="auth-tab-register"
            onClick={() => {
              setTab('register');
              setError(null);
            }}
            className={`rounded-full py-2 text-xs font-bold transition-colors ${
              tab === 'register' ? 'bg-[#0A0A0A] text-white' : 'text-[#6B6B6B] hover:text-[#0A0A0A]'
            }`}
          >
            Đăng ký mới
          </button>
          <button
            type="button"
            data-testid="auth-tab-login"
            onClick={() => {
              setTab('login');
              setError(null);
            }}
            className={`rounded-full py-2 text-xs font-bold transition-colors ${
              tab === 'login' ? 'bg-[#0A0A0A] text-white' : 'text-[#6B6B6B] hover:text-[#0A0A0A]'
            }`}
          >
            Đăng nhập
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="mt-5 space-y-4">
          {tab === 'register' && (
            <>
              {/* Display Name */}
              <div>
                <label className="block text-xs font-bold text-[#0A0A0A]">
                  Tên hiển thị (Tên của bạn)
                  <input
                    type="text"
                    required
                    data-testid="auth-displayname-input"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="VD: Minh Anh, Xuân Hải..."
                    className="mt-1 w-full rounded-2xl border border-[#E2E2E2] bg-[#FAFAFA] px-4 py-2.5 text-sm text-[#0A0A0A] placeholder:text-[#6B6B6B]/70 focus:border-[#0A0A0A] focus:bg-white focus:outline-none"
                  />
                </label>
              </div>

              {/* Cartoon Avatar Picker + Custom Upload */}
              <div>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#0A0A0A]">
                    Chọn nhân vật hoạt hình hoặc tải ảnh
                  </span>
                  <button
                    type="button"
                    data-testid="auth-upload-avatar-btn"
                    onClick={() => fileInputRef.current?.click()}
                    className="text-[11px] font-bold text-[#0A0A0A] underline underline-offset-2 hover:opacity-75"
                  >
                    + Tải ảnh từ máy
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    onChange={(e) => void handleUploadAvatar(e.target.files?.[0])}
                    className="hidden"
                  />
                </div>

                <div className="mt-2 grid grid-cols-6 gap-2">
                  {CARTOON_AVATARS.map((av) => {
                    const isSelected = selectedAvatar === av.src;
                    return (
                      <button
                        key={av.id}
                        type="button"
                        data-testid={`auth-avatar-${av.id}`}
                        title={av.label}
                        onClick={() => setSelectedAvatar(av.src)}
                        className={`overflow-hidden rounded-full border-2 p-0.5 transition-all ${
                          isSelected
                            ? 'scale-105 border-[#0A0A0A] ring-2 ring-[#0A0A0A]/20'
                            : 'border-[#EDEDED] hover:border-[#0A0A0A]/40'
                        }`}
                      >
                        <img
                          src={av.src}
                          alt={av.label}
                          className="h-11 w-11 rounded-full object-cover"
                        />
                      </button>
                    );
                  })}
                </div>

                {!CARTOON_AVATARS.some((a) => a.src === selectedAvatar) && (
                  <div className="mt-2 flex items-center gap-2 rounded-xl bg-[#F6F6F6] p-2">
                    <img
                      src={selectedAvatar}
                      alt="Uploaded avatar preview"
                      className="h-9 w-9 rounded-full border border-[#0A0A0A] object-cover"
                    />
                    <span className="text-[11px] font-semibold text-[#0A0A0A]">
                      Đã chọn ảnh tải lên từ máy
                    </span>
                  </div>
                )}
              </div>
            </>
          )}

          {/* Username */}
          <div>
            <label className="block text-xs font-bold text-[#0A0A0A]">
              Tên tài khoản (không trùng nhau)
              <input
                type="text"
                required
                data-testid="auth-username-input"
                value={username}
                onChange={(e) => {
                  setUsername(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="VD: haiielts2026"
                className="mt-1 w-full rounded-2xl border border-[#E2E2E2] bg-[#FAFAFA] px-4 py-2.5 text-sm text-[#0A0A0A] placeholder:text-[#6B6B6B]/70 focus:border-[#0A0A0A] focus:bg-white focus:outline-none"
              />
            </label>
            {usernameDuplicateWarning && (
              <p
                role="alert"
                data-testid="auth-duplicate-warning"
                className="mt-1.5 text-xs font-semibold text-[#7D2727]"
              >
                ⚠ {usernameDuplicateWarning}
              </p>
            )}
          </div>

          {/* Password */}
          <div>
            <label className="block text-xs font-bold text-[#0A0A0A]">
              Mật khẩu
              <input
                type="password"
                required
                data-testid="auth-password-input"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Tối thiểu 4 ký tự"
                className="mt-1 w-full rounded-2xl border border-[#E2E2E2] bg-[#FAFAFA] px-4 py-2.5 text-sm text-[#0A0A0A] placeholder:text-[#6B6B6B]/70 focus:border-[#0A0A0A] focus:bg-white focus:outline-none"
              />
            </label>
          </div>

          {error && (
            <div
              role="alert"
              data-testid="auth-error-alert"
              className="rounded-xl border border-[#E8C5C5] bg-[#F9ECEC] px-3.5 py-2.5 text-xs font-semibold text-[#7D2727]"
            >
              {error}
            </div>
          )}

          <button
            type="submit"
            data-testid="auth-submit-btn"
            disabled={isSubmitting || Boolean(usernameDuplicateWarning)}
            className="w-full rounded-full bg-[#0A0A0A] py-3 text-sm font-bold text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-45"
          >
            {tab === 'register' ? 'Tạo tài khoản & Bắt đầu' : 'Đăng nhập'}
          </button>
        </form>
      </div>
    </div>
  );
}
