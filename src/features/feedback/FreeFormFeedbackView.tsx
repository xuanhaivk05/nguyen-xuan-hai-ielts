'use client';

import { Fragment, useState, type ReactNode } from 'react';

function renderInlineMarkdown(text: string): ReactNode[] {
  const tokens: ReactNode[] = [];
  const pattern = /(\*\*[^*]+\*\*|~~[^~]+~~|`[^`]+`|\*[^*\n]+\*)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let keyIdx = 0;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      tokens.push(<Fragment key={`t-${keyIdx++}`}>{text.slice(lastIndex, match.index)}</Fragment>);
    }

    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**')) {
      tokens.push(
        <strong key={`b-${keyIdx++}`} className="font-bold text-[#0A0A0A]">
          {token.slice(2, -2)}
        </strong>,
      );
    } else if (token.startsWith('~~') && token.endsWith('~~')) {
      tokens.push(
        <span key={`s-${keyIdx++}`} className="text-[#7D2727] line-through decoration-[#7D2727]/60">
          {token.slice(2, -2)}
        </span>,
      );
    } else if (token.startsWith('`') && token.endsWith('`')) {
      tokens.push(
        <code
          key={`c-${keyIdx++}`}
          className="rounded-md border border-[#EDEDED] bg-[#F6F6F6] px-1.5 py-0.5 font-mono text-[13px] text-[#0A0A0A]"
        >
          {token.slice(1, -1)}
        </code>,
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      tokens.push(
        <em key={`i-${keyIdx++}`} className="italic text-[#0A0A0A]">
          {token.slice(1, -1)}
        </em>,
      );
    }

    lastIndex = pattern.lastIndex;
  }

  if (lastIndex < text.length) {
    tokens.push(<Fragment key={`t-${keyIdx++}`}>{text.slice(lastIndex)}</Fragment>);
  }

  return tokens;
}

type Block =
  | { type: 'heading'; level: number; text: string }
  | { type: 'hr' }
  | { type: 'blockquote'; lines: string[] }
  | { type: 'ul'; items: string[] }
  | { type: 'ol'; items: string[] }
  | { type: 'paragraph'; text: string };

function parseMarkdownBlocks(markdown: string): Block[] {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const blocks: Block[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i] ?? '';
    const trimmed = line.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    if (/^([-*_])\1{2,}$/.test(trimmed)) {
      blocks.push({ type: 'hr' });
      i += 1;
      continue;
    }

    const headingMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
    if (headingMatch) {
      blocks.push({
        type: 'heading',
        level: headingMatch[1]!.length,
        text: headingMatch[2]!.trim(),
      });
      i += 1;
      continue;
    }

    if (trimmed.startsWith('>')) {
      const quoteLines: string[] = [];
      while (i < lines.length && (lines[i] ?? '').trim().startsWith('>')) {
        quoteLines.push((lines[i] ?? '').trim().replace(/^>\s?/, ''));
        i += 1;
      }
      blocks.push({ type: 'blockquote', lines: quoteLines });
      continue;
    }

    if (/^[-*•]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*•]\s+/.test((lines[i] ?? '').trim())) {
        items.push((lines[i] ?? '').trim().replace(/^[-*•]\s+/, ''));
        i += 1;
      }
      blocks.push({ type: 'ul', items });
      continue;
    }

    if (/^\d+[.)]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+[.)]\s+/.test((lines[i] ?? '').trim())) {
        items.push((lines[i] ?? '').trim().replace(/^\d+[.)]\s+/, ''));
        i += 1;
      }
      blocks.push({ type: 'ol', items });
      continue;
    }

    const paragraphLines: string[] = [];
    while (i < lines.length) {
      const current = (lines[i] ?? '').trim();
      if (
        !current ||
        /^#{1,4}\s+/.test(current) ||
        /^([-*_])\1{2,}$/.test(current) ||
        current.startsWith('>') ||
        /^[-*•]\s+/.test(current) ||
        /^\d+[.)]\s+/.test(current)
      ) {
        break;
      }
      paragraphLines.push(current);
      i += 1;
    }
    if (paragraphLines.length > 0) {
      blocks.push({ type: 'paragraph', text: paragraphLines.join(' ') });
    }
  }

  return blocks;
}

export function FreeFormFeedbackView({ content }: { content: string }) {
  const [copied, setCopied] = useState(false);
  const blocks = parseMarkdownBlocks(content);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(content);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failures in restricted environments
    }
  };

  return (
    <div
      data-testid="gemini-freeform-feedback"
      className="rounded-[24px] border border-[#EEEEEE] bg-[#FAFAFA] p-6 md:p-7"
    >
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-[#EDEDED] pb-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#6B6B6B]">
            Gemini Examiner Commentary
          </p>
          <h4 className="mt-0.5 text-lg font-bold tracking-tight text-[#0A0A0A]">
            Nhận xét &amp; Chữa bài chi tiết từ Gemini
          </h4>
        </div>
        <button
          type="button"
          onClick={() => void handleCopy()}
          className="rounded-full border border-[#EDEDED] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#0A0A0A] transition-colors hover:border-[#0A0A0A]"
        >
          {copied ? 'Đã sao chép ✓' : 'Sao chép bài chữa'}
        </button>
      </div>

      <div className="space-y-4 text-[15px] leading-relaxed text-[#0A0A0A]">
        {blocks.map((block, idx) => {
          switch (block.type) {
            case 'hr':
              return <hr key={idx} className="my-4 border-[#EDEDED]" />;
            case 'heading': {
              const sizeClass =
                block.level === 1
                  ? 'text-xl font-extrabold pt-2'
                  : block.level === 2
                    ? 'text-lg font-bold pt-2'
                    : 'text-base font-bold pt-1';
              return (
                <h5 key={idx} className={`tracking-tight text-[#0A0A0A] ${sizeClass}`}>
                  {renderInlineMarkdown(block.text)}
                </h5>
              );
            }
            case 'blockquote':
              return (
                <blockquote
                  key={idx}
                  className="space-y-1.5 rounded-r-2xl border-l-2 border-[#0A0A0A] bg-white px-4 py-3 text-sm leading-relaxed text-[#0A0A0A]"
                >
                  {block.lines.map((line, lIdx) => (
                    <p key={lIdx}>{renderInlineMarkdown(line)}</p>
                  ))}
                </blockquote>
              );
            case 'ul':
              return (
                <ul key={idx} className="space-y-2 pl-5 list-disc marker:text-[#6B6B6B]">
                  {block.items.map((item, iIdx) => (
                    <li key={iIdx} className="leading-relaxed">
                      {renderInlineMarkdown(item)}
                    </li>
                  ))}
                </ul>
              );
            case 'ol':
              return (
                <ol
                  key={idx}
                  className="space-y-2 pl-5 list-decimal marker:font-semibold marker:text-[#6B6B6B]"
                >
                  {block.items.map((item, iIdx) => (
                    <li key={iIdx} className="leading-relaxed">
                      {renderInlineMarkdown(item)}
                    </li>
                  ))}
                </ol>
              );
            case 'paragraph':
              return (
                <p key={idx} className="leading-relaxed text-[#0A0A0A]">
                  {renderInlineMarkdown(block.text)}
                </p>
              );
          }
        })}
      </div>
    </div>
  );
}
