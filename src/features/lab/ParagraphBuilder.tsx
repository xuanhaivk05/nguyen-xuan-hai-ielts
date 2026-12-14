'use client';

import { useMemo, useState } from 'react';
import { UI_COPY } from '@/lib/i18n/uiCopy';
import { useStudioStore } from '@/store/studioStore';
import {
  LAB_REFERENCE_DISCLAIMER,
  LAB_TARGET_BANDS,
  LabParagraphResultSchema,
  PARAGRAPH_LENGTHS,
  PARAGRAPH_POSITIONS,
  PARAGRAPH_ROLES,
  type CollocationItem,
  type IdeaItem,
  type LabGeneratedParagraph,
  type LabParagraphRequest,
  type LabParagraphResult,
  type OutputParagraphRole,
  type ParagraphLength,
  type ParagraphPartLabel,
  type ParagraphPosition,
  type ParagraphRole,
  type Task2QuestionType,
  type Task2Topic,
} from '@/types/contracts';

const ROLE_LABELS: Record<ParagraphRole, string> = {
  introduction: 'Introduction',
  body_1: 'Body 1',
  body_2: 'Body 2',
  conclusion: 'Conclusion',
  full_essay: 'Full essay',
};

const OUTPUT_ROLE_LABELS: Record<OutputParagraphRole, string> = {
  introduction: 'Introduction',
  body_1: 'Body Paragraph 1',
  body_2: 'Body Paragraph 2',
  conclusion: 'Conclusion',
};

const UNDERLINE_STYLE_BY_PART: Record<ParagraphPartLabel, string> = {
  Paraphrase: 'decoration-[#0A0A0A] decoration-solid decoration-2 underline-offset-4',
  Thesis: 'decoration-[#0A0A0A] decoration-double decoration-2 underline-offset-4',
  Outline: 'decoration-[#6B6B6B] decoration-dashed decoration-1 underline-offset-4',
  'Topic sentence': 'decoration-[#0A0A0A] decoration-solid decoration-2 underline-offset-4',
  Explanation: 'decoration-[#6B6B6B] decoration-dashed decoration-1 underline-offset-4',
  Example: 'decoration-[#0A0A0A] decoration-dotted decoration-2 underline-offset-4',
  Link: 'decoration-[#0A0A0A] decoration-double decoration-2 underline-offset-4',
  Restatement: 'decoration-[#0A0A0A] decoration-solid decoration-2 underline-offset-4',
  Summary: 'decoration-[#6B6B6B] decoration-dashed decoration-1 underline-offset-4',
};

function segmentStructuredParagraph(
  para: LabGeneratedParagraph,
): Array<
  | { kind: 'plain'; text: string; key: string }
  | { kind: 'part'; text: string; label: ParagraphPartLabel; key: string }
> {
  const segments: Array<
    | { kind: 'plain'; text: string; key: string }
    | { kind: 'part'; text: string; label: ParagraphPartLabel; key: string }
  > = [];
  let cursor = 0;

  para.parts.forEach((part, idx) => {
    if (!part.quote) return;
    const foundAt = para.text.indexOf(part.quote, cursor);
    if (foundAt === -1) return;
    if (foundAt > cursor) {
      segments.push({
        kind: 'plain',
        text: para.text.slice(cursor, foundAt),
        key: `p-${idx}-${cursor}`,
      });
    }
    segments.push({
      kind: 'part',
      text: part.quote,
      label: part.label,
      key: `part-${idx}-${foundAt}`,
    });
    cursor = foundAt + part.quote.length;
  });

  if (cursor < para.text.length) {
    segments.push({
      kind: 'plain',
      text: para.text.slice(cursor),
      key: `tail-${cursor}`,
    });
  }

  return segments;
}

export interface ParagraphBuilderProps {
  topic: Task2Topic;
  questionText: string;
  questionType: Task2QuestionType;
  selectedIdeas: readonly IdeaItem[];
  pinnedCollocations: readonly CollocationItem[];
  allTopicCollocationPhrases: readonly string[];
  onUnpinIdea: (id: string) => void;
  onUnpinCollocation: (id: string) => void;
  onSaveResult: (result: LabParagraphResult, targetBand: number) => void;
  onWriteOwnVersion: (position: ParagraphPosition, targetBand: number) => void;
}

export function ParagraphBuilder({
  topic,
  questionText,
  questionType,
  selectedIdeas,
  pinnedCollocations,
  allTopicCollocationPhrases,
  onUnpinIdea,
  onUnpinCollocation,
  onSaveResult,
  onWriteOwnVersion,
}: ParagraphBuilderProps) {
  const uiLocale = useStudioStore((s) => s.uiLocale);
  const currentUser = useStudioStore((s) => s.currentUser);
  const openAuthModal = useStudioStore((s) => s.openAuthModal);
  const t = UI_COPY[uiLocale];

  const [role, setRole] = useState<ParagraphRole>('body_1');
  const [position, setPosition] = useState<ParagraphPosition>('agree');
  const [targetBand, setTargetBand] = useState<number>(7.5);
  const [length, setLength] = useState<ParagraphLength>('standard');

  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<LabParagraphResult | null>(null);
  const [copied, setCopied] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  const showPositionControl =
    questionType === 'opinion' ||
    questionType === 'discuss_both_views' ||
    questionType === 'advantages_disadvantages';

  const runGenerate = async (overrideBand?: number) => {
    if (!currentUser) {
      openAuthModal();
      return;
    }
    if (selectedIdeas.length === 0) {
      setError('Select at least 1 idea card on the left before generating a reference paragraph.');
      return;
    }

    const effectiveBand = Math.min(8.5, Math.max(6.0, overrideBand ?? targetBand));
    if (overrideBand !== undefined) {
      setTargetBand(effectiveBand);
    }

    setIsLoading(true);
    setError(null);
    setSavedNotice(false);

    const candidatePhrases = Array.from(
      new Set([
        ...pinnedCollocations.map((c) => c.phrase),
        ...allTopicCollocationPhrases.slice(0, 40),
      ]),
    );

    const payload: LabParagraphRequest = {
      topic,
      questionText,
      questionType,
      ...(showPositionControl ? { position } : {}),
      role,
      selectedIdeaIds: selectedIdeas.map((i) => i.id),
      selectedIdeas: selectedIdeas.map((i) => ({
        id: i.id,
        side: i.side,
        headline: i.headline,
        explanation: i.explanation,
        exampleAngle: i.exampleAngle,
      })),
      pinnedCollocationIds: pinnedCollocations.map((c) => c.id),
      pinnedCollocationPhrases: candidatePhrases,
      targetBand: effectiveBand,
      length,
    };

    try {
      const res = await fetch('/api/lab/paragraph', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const body: unknown = await res.json().catch(() => null);
      if (!res.ok) {
        const msg =
          body && typeof body === 'object' && 'error' in body && typeof body.error === 'string'
            ? body.error
            : `Failed to generate paragraph (status ${res.status}).`;
        setError(msg);
        return;
      }

      const parsed = LabParagraphResultSchema.safeParse(body);
      if (!parsed.success) {
        setError('Unexpected response format from paragraph service.');
        return;
      }

      setResult(parsed.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Network error contacting Paragraph Builder.');
    } finally {
      setIsLoading(false);
    }
  };

  const activeLegendLabels = useMemo(() => {
    if (!result) return [];
    const labels = new Set<ParagraphPartLabel>();
    for (const p of result.paragraphs) {
      for (const part of p.parts) {
        labels.add(part.label);
      }
    }
    return Array.from(labels);
  }, [result]);

  const handleCopyOutput = async () => {
    if (!result) return;
    const text = result.paragraphs.map((p) => p.text).join('\n\n');
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      }
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // Ignore clipboard errors
    }
  };

  return (
    <section
      aria-label="AI Paragraph Builder"
      data-testid="paragraph-builder-section"
      className="rounded-[28px] border border-[#E5E5E5] bg-white p-6 sm:p-8"
    >
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] lg:items-start">
        {/* LEFT COLUMN: Controls, Selected Ideas & Actions */}
        <div className="space-y-5">
          <div>
            <p className="eyebrow-label">Step 03 · Reference Structure</p>
            <h3 className="mt-1 text-xl font-extrabold tracking-[-0.02em] text-[#0A0A0A]">
              {t.lab.paragraphBuilderTitle}
            </h3>
            <p className="mt-0.5 text-xs text-[#6B6B6B]">{t.lab.paragraphBuilderHint}</p>
          </div>

          {/* Role Pills */}
          <div>
            <span className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[#6B6B6B]">
              Paragraph role
            </span>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {PARAGRAPH_ROLES.map((r) => (
                <button
                  key={r}
                  type="button"
                  data-testid={`builder-role-${r}`}
                  onClick={() => setRole(r)}
                  className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                    role === r
                      ? 'bg-[#0A0A0A] text-white'
                      : 'border border-[#E6E6E6] bg-[#F6F6F6] text-[#0A0A0A] hover:border-[#0A0A0A]'
                  }`}
                >
                  {ROLE_LABELS[r]}
                </button>
              ))}
            </div>
          </div>

          {/* Position + Band + Length Controls */}
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            {showPositionControl && (
              <div>
                <label className="block text-[11px] font-semibold text-[#6B6B6B]">
                  Position
                  <select
                    data-testid="builder-position-select"
                    value={position}
                    onChange={(e) => setPosition(e.target.value as ParagraphPosition)}
                    className="mt-1 w-full rounded-full border border-[#E6E6E6] bg-[#F6F6F6] px-3 py-1.5 text-xs font-bold text-[#0A0A0A] focus:border-[#0A0A0A] focus:outline-none"
                  >
                    {PARAGRAPH_POSITIONS.map((pos) => (
                      <option key={pos} value={pos}>
                        {pos.charAt(0).toUpperCase() + pos.slice(1)}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            )}

            <div>
              <label className="block text-[11px] font-semibold text-[#6B6B6B]">
                Target band
                <select
                  data-testid="builder-band-select"
                  value={targetBand.toFixed(1)}
                  onChange={(e) => setTargetBand(Number(e.target.value))}
                  className="mt-1 w-full rounded-full border border-[#E6E6E6] bg-[#F6F6F6] px-3 py-1.5 text-xs font-bold tabular-nums text-[#0A0A0A] focus:border-[#0A0A0A] focus:outline-none"
                >
                  {[6.0, ...LAB_TARGET_BANDS].map((b) => (
                    <option key={b} value={b.toFixed(1)}>
                      Band {b.toFixed(1)}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-[#6B6B6B]">
                Length
                <select
                  data-testid="builder-length-select"
                  value={length}
                  onChange={(e) => setLength(e.target.value as ParagraphLength)}
                  className="mt-1 w-full rounded-full border border-[#E6E6E6] bg-[#F6F6F6] px-3 py-1.5 text-xs font-bold text-[#0A0A0A] focus:border-[#0A0A0A] focus:outline-none"
                >
                  {PARAGRAPH_LENGTHS.map((len) => (
                    <option key={len} value={len}>
                      {len === 'standard' ? 'Standard' : 'Compact (-30%)'}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </div>

          {/* Selected Ideas & Pinned Collocations Summary */}
          <div className="space-y-2.5 rounded-2xl border border-[#EEEEEE] bg-[#FAFAFA] p-3.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-bold text-[#0A0A0A]">
                Selected ideas ({selectedIdeas.length}/4)
              </span>
              {pinnedCollocations.length > 0 && (
                <span className="text-[11px] text-[#6B6B6B]">
                  {pinnedCollocations.length} pinned collocations
                </span>
              )}
            </div>

            {selectedIdeas.length === 0 ? (
              <p className="text-[#6B6B6B]">{t.lab.pickIdeasHint}</p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {selectedIdeas.map((idea) => (
                  <span
                    key={idea.id}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#0A0A0A] px-2.5 py-1 text-[11px] font-semibold text-white"
                  >
                    <span className="max-w-[220px] truncate">{idea.headline}</span>
                    <button
                      type="button"
                      aria-label={`Remove idea ${idea.headline}`}
                      onClick={() => onUnpinIdea(idea.id)}
                      className="text-white/75 hover:text-white"
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            )}

            {pinnedCollocations.length > 0 && (
              <div className="flex flex-wrap gap-1.5 border-t border-[#E8E8E8] pt-2">
                {pinnedCollocations.map((col) => (
                  <span
                    key={col.id}
                    className="inline-flex items-center gap-1 rounded-full border border-[#E0E0E0] bg-white px-2.5 py-0.5 text-[11px] font-medium text-[#0A0A0A]"
                  >
                    <span>{col.phrase}</span>
                    <button
                      type="button"
                      aria-label={`Unpin ${col.phrase}`}
                      onClick={() => onUnpinCollocation(col.id)}
                      className="text-[#6B6B6B] hover:text-[#0A0A0A]"
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Primary Generate & Cross-Link Buttons */}
          <div className="flex flex-col gap-2 sm:flex-row">
            <button
              type="button"
              data-testid="create-paragraph-btn"
              disabled={isLoading || selectedIdeas.length === 0}
              onClick={() => void runGenerate()}
              className="flex-1 rounded-full bg-[#0A0A0A] px-5 py-3 text-xs font-bold tracking-tight text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {isLoading ? t.lab.creatingParagraph : t.lab.createParagraph}
            </button>

            <button
              type="button"
              data-testid="write-own-version-btn"
              onClick={() => onWriteOwnVersion(position, targetBand)}
              className="flex-1 rounded-full border border-[#0A0A0A] bg-white px-5 py-2.5 text-xs font-bold tracking-tight text-[#0A0A0A] transition-colors hover:bg-[#0A0A0A] hover:text-white"
            >
              {t.lab.writeOwnVersion}
            </button>
          </div>

          {error && (
            <div
              role="alert"
              data-testid="paragraph-builder-error"
              className="rounded-xl border border-[#0A0A0A] bg-[#F6F6F6] p-3 text-xs font-medium text-[#0A0A0A]"
            >
              {error}
            </div>
          )}
        </div>

        {/* RIGHT COLUMN: Generated Reference Paragraph Output or Empty Guide */}
        <div>
          {result ? (
            <div
              data-testid="paragraph-output-card"
              className="space-y-4 rounded-[24px] border border-[#0A0A0A] bg-white p-5"
            >
              {/* Monochrome Structure Legend */}
              {activeLegendLabels.length > 0 && (
                <div className="flex flex-wrap items-center gap-2 border-b border-[#EEEEEE] pb-3 text-[11px]">
                  <span className="font-bold uppercase tracking-[0.1em] text-[#6B6B6B]">
                    Structure:
                  </span>
                  {activeLegendLabels.map((lbl) => (
                    <span
                      key={lbl}
                      className={`font-semibold text-[#0A0A0A] underline ${UNDERLINE_STYLE_BY_PART[lbl]}`}
                    >
                      {lbl}
                    </span>
                  ))}
                </div>
              )}

              {/* Labelled Paragraphs */}
              <div className="space-y-4">
                {result.paragraphs.map((para, pIdx) => {
                  const segments = segmentStructuredParagraph(para);
                  return (
                    <div key={`${para.role}-${pIdx}`} className="space-y-1.5">
                      <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#6B6B6B]">
                        {OUTPUT_ROLE_LABELS[para.role]}
                      </p>
                      <p className="text-sm leading-8 text-[#0A0A0A]">
                        {segments.map((seg) =>
                          seg.kind === 'plain' ? (
                            <span key={seg.key}>{seg.text}</span>
                          ) : (
                            <span
                              key={seg.key}
                              data-testid="labelled-structure-part"
                              data-part-label={seg.label}
                              className={`underline ${UNDERLINE_STYLE_BY_PART[seg.label]}`}
                            >
                              <span className="mr-1 inline-block rounded bg-[#F6F6F6] px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#0A0A0A] no-underline">
                                {seg.label}
                              </span>
                              {seg.text}
                            </span>
                          ),
                        )}
                      </p>
                    </div>
                  );
                })}
              </div>

              {/* Collocations Used */}
              {result.collocationsUsed.length > 0 && (
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#6B6B6B]">
                    Collocations used
                  </p>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {result.collocationsUsed.map((phrase) => (
                      <span
                        key={phrase}
                        data-testid="used-collocation-chip"
                        className="rounded-full bg-[#F6F6F6] px-2.5 py-0.5 text-[11px] font-semibold text-[#0A0A0A]"
                      >
                        {phrase}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Why this works & Make it your own */}
              <div className="grid grid-cols-1 gap-3 border-t border-[#EEEEEE] pt-3 text-xs sm:grid-cols-2">
                <div>
                  <p className="font-bold text-[#0A0A0A]">Why this works</p>
                  <ul className="mt-1 list-disc space-y-1 pl-4 text-[#0A0A0A]/80">
                    {result.whyThisWorks.map((pt, idx) => (
                      <li key={idx}>{pt}</li>
                    ))}
                  </ul>
                </div>

                <div>
                  <p className="font-bold text-[#0A0A0A]">Make it your own</p>
                  <ul className="mt-1 list-disc space-y-1 pl-4 text-[#0A0A0A]/80">
                    {result.makeItYourOwn.map((tip, idx) => (
                      <li key={idx}>{tip}</li>
                    ))}
                  </ul>
                </div>
              </div>

              {/* Output Action Buttons */}
              <div className="flex flex-wrap items-center gap-1.5 border-t border-[#EEEEEE] pt-3">
                <button
                  type="button"
                  onClick={() => void runGenerate()}
                  disabled={isLoading}
                  className="rounded-full border border-[#E6E6E6] bg-[#F6F6F6] px-3 py-1 text-[11px] font-semibold text-[#0A0A0A] hover:border-[#0A0A0A]"
                >
                  Regenerate
                </button>
                <button
                  type="button"
                  onClick={() => void runGenerate(Math.max(6.0, targetBand - 0.5))}
                  disabled={isLoading || targetBand <= 6.0}
                  className="rounded-full border border-[#E6E6E6] bg-[#F6F6F6] px-3 py-1 text-[11px] font-semibold text-[#0A0A0A] hover:border-[#0A0A0A] disabled:opacity-40"
                >
                  Simpler (-0.5)
                </button>
                <button
                  type="button"
                  onClick={() => void runGenerate(Math.min(8.5, targetBand + 0.5))}
                  disabled={isLoading || targetBand >= 8.5}
                  className="rounded-full border border-[#E6E6E6] bg-[#F6F6F6] px-3 py-1 text-[11px] font-semibold text-[#0A0A0A] hover:border-[#0A0A0A] disabled:opacity-40"
                >
                  Stronger (+0.5)
                </button>
                <button
                  type="button"
                  onClick={() => void handleCopyOutput()}
                  className="rounded-full border border-[#E6E6E6] bg-white px-3 py-1 text-[11px] font-semibold text-[#0A0A0A] hover:border-[#0A0A0A]"
                >
                  {copied ? 'Copied ✓' : 'Copy'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onSaveResult(result, targetBand);
                    setSavedNotice(true);
                  }}
                  className="rounded-full border border-[#E6E6E6] bg-white px-3 py-1 text-[11px] font-semibold text-[#0A0A0A] hover:border-[#0A0A0A]"
                >
                  {savedNotice ? 'Saved ✓' : 'Save'}
                </button>
              </div>

              {/* Fixed Honest Reference Note */}
              <p
                data-testid="lab-honest-disclaimer"
                className="rounded-xl bg-[#F6F6F6] px-3.5 py-2.5 text-[11px] font-medium leading-relaxed text-[#6B6B6B]"
              >
                {LAB_REFERENCE_DISCLAIMER}
              </p>
            </div>
          ) : (
            <div className="flex min-h-[280px] flex-col justify-center rounded-[24px] border border-dashed border-[#DFDFDF] bg-[#FAFAFA] p-6 text-center">
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#6B6B6B]">
                {uiLocale === 'vi' ? 'Bản xem trước đoạn văn mẫu' : 'Reference Paragraph Output'}
              </p>
              <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-[#0A0A0A]/75">
                {uiLocale === 'vi'
                  ? 'Chọn 1–4 thẻ luận điểm ở Bước 02 và ghim collocations ở Bước 01, sau đó bấm "Tạo đoạn văn tham khảo" để xem cách triển khai chuẩn cấu trúc IELTS.'
                  : 'Select 1–4 idea cards from Step 02 and pin collocations from Step 01, then click "Create reference paragraph" to inspect IELTS paragraph architecture.'}
              </p>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
