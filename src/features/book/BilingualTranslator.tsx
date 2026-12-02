'use client';

import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { useStudioStore } from '@/store/studioStore';
import { countWords } from '@/types/contracts';

type LangCode = 'vi' | 'en';

export function BilingualTranslator() {
  const inputId = useId();
  const activePromptText = useStudioStore((s) => s.activePromptText);
  const translatePromptNonce = useStudioStore((s) => s.translatePromptNonce);

  const [sourceLang, setSourceLang] = useState<LangCode>('vi');
  const [sourceText, setSourceText] = useState('');
  const [translatedText, setTranslatedText] = useState('');
  const [alternatives, setAlternatives] = useState<string[]>([]);
  const [isTranslating, setIsTranslating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const targetLang: LangCode = sourceLang === 'vi' ? 'en' : 'vi';
  const lastHandledNonceRef = useRef(0);
  const containerRef = useRef<HTMLDivElement>(null);

  const runTranslate = useCallback(
    async (textToTranslate: string, from: LangCode, to: LangCode) => {
      const trimmed = textToTranslate.trim();
      if (!trimmed) {
        setTranslatedText('');
        setAlternatives([]);
        setError(null);
        return;
      }

      setIsTranslating(true);
      setError(null);

      try {
        const res = await fetch('/api/translate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: trimmed, from, to }),
        });

        const body: unknown = await res.json().catch(() => null);
        if (!res.ok) {
          const msg =
            body && typeof body === 'object' && 'error' in body && typeof body.error === 'string'
              ? body.error
              : 'Không thể dịch lúc này. Vui lòng thử lại.';
          setError(msg);
          return;
        }

        const data = body as { translatedText?: string; alternatives?: string[] };
        setTranslatedText(data.translatedText ?? '');
        setAlternatives(Array.isArray(data.alternatives) ? data.alternatives : []);
      } catch {
        setError('Lỗi kết nối khi dịch văn bản.');
      } finally {
        setIsTranslating(false);
      }
    },
    [],
  );

  // Listen to one-click "Dịch đề bài" trigger from either Workspace or Translator header
  useEffect(() => {
    if (translatePromptNonce === 0 || translatePromptNonce === lastHandledNonceRef.current) return;
    lastHandledNonceRef.current = translatePromptNonce;
    const text = useStudioStore.getState().activePromptText.trim();
    if (!text) return;

    setSourceLang('en');
    setSourceText(text);
    void runTranslate(text, 'en', 'vi');
  }, [runTranslate, translatePromptNonce]);

  const handleSwapDirection = () => {
    const nextSource: LangCode = sourceLang === 'vi' ? 'en' : 'vi';
    const nextTarget: LangCode = nextSource === 'vi' ? 'en' : 'vi';
    setSourceLang(nextSource);

    if (translatedText.trim()) {
      const carryOver = translatedText;
      setSourceText(carryOver);
      setTranslatedText(sourceText);
      setAlternatives([]);
      void runTranslate(carryOver, nextSource, nextTarget);
    }
  };

  const handleTranslateActivePrompt = () => {
    const text = activePromptText.trim();
    if (!text) return;
    setSourceLang('en');
    setSourceText(text);
    void runTranslate(text, 'en', 'vi');
  };

  const handleCopy = async (value: string) => {
    if (!value.trim()) return;
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(value);
      }
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // Ignore clipboard errors
    }
  };

  const sourceWordCount = countWords(sourceText);
  const targetWordCount = countWords(translatedText);

  return (
    <div
      ref={containerRef}
      data-testid="bilingual-translator"
      className="rounded-[24px] border border-[#E6E6E6] bg-[#FFFFFF] p-4 lg:p-5"
    >
      {/* Header Row */}
      <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#6B6B6B]">
            Trợ lý Song ngữ · Parallel Aid
          </p>
          <h3 className="mt-0.5 text-sm font-extrabold tracking-tight text-[#0A0A0A]">
            Dịch đối chiếu Việt ↔ Anh
          </h3>
        </div>

        {activePromptText.trim().length > 0 && (
          <button
            type="button"
            data-testid="translate-active-prompt-btn"
            onClick={handleTranslateActivePrompt}
            disabled={isTranslating}
            className="rounded-full border border-[#E2E2E2] bg-[#F6F6F6] px-3 py-1 text-[11px] font-semibold text-[#0A0A0A] transition-colors hover:border-[#0A0A0A] hover:bg-[#FFFFFF] disabled:opacity-50"
          >
            Dịch đề đang mở
          </button>
        )}
      </div>

      {/* SYMMETRIC TOP BOX: Source Language Input */}
      <div className="flex min-h-[138px] flex-col justify-between rounded-[18px] border border-[#E6E6E6] bg-[#FAFAFA] p-3.5 transition-colors focus-within:border-[#0A0A0A] focus-within:bg-[#FFFFFF]">
        <div className="flex items-center justify-between gap-2">
          <span
            data-testid="translator-source-lang"
            className="inline-flex items-center gap-1.5 rounded-full bg-[#0A0A0A] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.1em] text-white"
          >
            {sourceLang === 'vi' ? 'Tiếng Việt' : 'English'}
          </span>

          <div className="flex items-center gap-2 text-[11px] text-[#6B6B6B]">
            {sourceWordCount > 0 && <span className="tabular-nums">{sourceWordCount} từ</span>}
            {sourceText.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setSourceText('');
                  setTranslatedText('');
                  setAlternatives([]);
                  setError(null);
                }}
                className="font-semibold text-[#6B6B6B] hover:text-[#0A0A0A]"
              >
                Xóa
              </button>
            )}
          </div>
        </div>

        <label htmlFor={inputId} className="sr-only">
          Văn bản cần dịch
        </label>
        <textarea
          id={inputId}
          data-testid="translator-input"
          value={sourceText}
          onChange={(e) => setSourceText(e.target.value)}
          onKeyDown={(e) => {
            if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
              e.preventDefault();
              void runTranslate(sourceText, sourceLang, targetLang);
            }
          }}
          rows={3}
          placeholder={
            sourceLang === 'vi'
              ? 'Nhập ý tiếng Việt để chuyển sang tiếng Anh học thuật (Ctrl/Cmd + Enter)...'
              : 'Dán câu hoặc từ vựng tiếng Anh để dịch sang tiếng Việt...'
          }
          className="mt-2 w-full flex-1 resize-none bg-transparent text-[13px] leading-relaxed text-[#0A0A0A] placeholder:text-[#6B6B6B]/70 focus:outline-none"
        />
      </div>

      {/* BALANCED CENTER DIVIDER: Swap Direction + Translate Trigger */}
      <div className="relative my-2.5 flex items-center justify-between gap-2">
        <div aria-hidden="true" className="h-px flex-1 bg-[#EEEEEE]" />

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            data-testid="translator-swap-btn"
            onClick={handleSwapDirection}
            title="Đổi chiều dịch Việt ↔ Anh"
            className="inline-flex items-center gap-1 rounded-full border border-[#E2E2E2] bg-[#FFFFFF] px-3 py-1 text-[11px] font-semibold text-[#0A0A0A] transition-colors hover:border-[#0A0A0A]"
          >
            <span aria-hidden="true">⇅</span>
            <span>{sourceLang === 'vi' ? 'Việt → Anh' : 'Anh → Việt'}</span>
          </button>

          <button
            type="button"
            data-testid="translator-submit-btn"
            disabled={isTranslating || sourceText.trim().length === 0}
            onClick={() => void runTranslate(sourceText, sourceLang, targetLang)}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#0A0A0A] px-3.5 py-1 text-[11px] font-bold text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {isTranslating ? 'Đang dịch...' : 'Dịch song song'}
          </button>
        </div>

        <div aria-hidden="true" className="h-px flex-1 bg-[#EEEEEE]" />
      </div>

      {/* SYMMETRIC BOTTOM BOX: Target Language Output (matching min-h-[138px]) */}
      <div
        data-testid="translator-output-box"
        className="flex min-h-[138px] flex-col justify-between rounded-[18px] border border-[#EEEEEE] bg-[#F6F6F6] p-3.5"
      >
        <div className="flex items-center justify-between gap-2">
          <span
            data-testid="translator-target-lang"
            className="inline-flex items-center gap-1.5 rounded-full border border-[#E0E0E0] bg-[#FFFFFF] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.1em] text-[#0A0A0A]"
          >
            {targetLang === 'en' ? 'English · IELTS' : 'Tiếng Việt'}
          </span>

          <div className="flex items-center gap-2 text-[11px] text-[#6B6B6B]">
            {targetWordCount > 0 && <span className="tabular-nums">{targetWordCount} từ</span>}
            {translatedText.trim().length > 0 && (
              <button
                type="button"
                data-testid="translator-copy-btn"
                onClick={() => void handleCopy(translatedText)}
                className="rounded-full border border-[#E0E0E0] bg-[#FFFFFF] px-2.5 py-0.5 font-semibold text-[#0A0A0A] hover:border-[#0A0A0A]"
              >
                {copied ? 'Đã chép ✓' : 'Sao chép'}
              </button>
            )}
          </div>
        </div>

        <div className="my-2 flex-1">
          {error ? (
            <p className="text-xs font-medium text-[#0A0A0A]">{error}</p>
          ) : isTranslating ? (
            <div className="space-y-2 py-1">
              <div className="h-3 w-4/5 animate-pulse rounded bg-[#E2E2E2]" />
              <div className="h-3 w-3/5 animate-pulse rounded bg-[#E2E2E2]" />
            </div>
          ) : translatedText ? (
            <p
              data-testid="translator-output-text"
              className="whitespace-pre-wrap text-[13px] font-medium leading-relaxed text-[#0A0A0A]"
            >
              {translatedText}
            </p>
          ) : (
            <p className="text-[13px] leading-relaxed text-[#6B6B6B]/70">
              {targetLang === 'en'
                ? 'Bản dịch tiếng Anh học thuật sẽ hiển thị cân đối tại đây...'
                : 'Bản dịch nghĩa tiếng Việt sẽ hiển thị tại đây...'}
            </p>
          )}
        </div>

        {alternatives.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 border-t border-[#E6E6E6] pt-2">
            <span className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[#6B6B6B]">
              Academic upgrades:
            </span>
            {alternatives.map((alt, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => void handleCopy(alt)}
                title="Bấm để sao chép cụm học thuật này"
                className="rounded-full border border-[#E2E2E2] bg-[#FFFFFF] px-2.5 py-0.5 text-[11px] font-semibold text-[#0A0A0A] hover:border-[#0A0A0A]"
              >
                {alt}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
