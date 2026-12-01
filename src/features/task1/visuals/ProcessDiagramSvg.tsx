'use client';

import { useId } from 'react';
import type { ProcessStageIcon, ProcessVisualData } from '@/types/contracts';

export interface ProcessDiagramSvgProps {
  visual: ProcessVisualData;
}

function wrapSvgText(text: string, maxCharsPerLine: number, maxLines = 3): string[] {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= maxCharsPerLine) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);

  if (lines.length <= maxLines) return lines;
  const truncated = lines.slice(0, maxLines);
  const last = truncated[maxLines - 1]!;
  truncated[maxLines - 1] =
    last.length > maxCharsPerLine - 1 ? `${last.slice(0, maxCharsPerLine - 1)}…` : `${last}…`;
  return truncated;
}

function StageGlyph({
  icon = 'gear',
  cx,
  cy,
}: {
  icon?: ProcessStageIcon;
  cx: number;
  cy: number;
}) {
  return (
    <g
      transform={`translate(${cx - 10}, ${cy - 10})`}
      fill="none"
      stroke="#0A0A0A"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {icon === 'sun' && (
        <>
          <circle cx="10" cy="10" r="4" />
          <path d="M10 2v2M10 16v2M2 10h2M16 10h2M4.4 4.4l1.4 1.4M14.2 14.2l1.4 1.4M15.6 4.4l-1.4 1.4M5.8 14.2l-1.4 1.4" />
        </>
      )}
      {icon === 'cloud' && (
        <path d="M5.5 15.5h9a3.5 3.5 0 0 0 .4-6.97A4.8 4.8 0 0 0 5.6 7.3a3.8 3.8 0 0 0-.1 8.2Z" />
      )}
      {icon === 'water' && (
        <path d="M10 2.5C10 2.5 4.5 9 4.5 12.8a5.5 5.5 0 0 0 11 0C15.5 9 10 2.5 10 2.5Z" />
      )}
      {icon === 'leaf' && (
        <>
          <path d="M4 16C4 9 9.5 4 16.5 4 16.5 11 11.5 16 4 16Z" />
          <path d="M4 16l7.5-7.5" />
        </>
      )}
      {icon === 'factory' && <path d="M3 17V9l4.5 3V9l4.5 3V5h5v12H3Z" />}
      {icon === 'filter' && <path d="M3 4.5h14l-5.5 6.2v4.8l-3 1.5v-6.3L3 4.5Z" />}
      {icon === 'heat' && (
        <path d="M6 16.5c0-2.5 2-3.5 2-6s-2-3.5-2-6M10 16.5c0-2.5 2-3.5 2-6s-2-3.5-2-6M14 16.5c0-2.5 2-3.5 2-6s-2-3.5-2-6" />
      )}
      {icon === 'gear' && (
        <>
          <circle cx="10" cy="10" r="3.2" />
          <path d="M10 2.5v2M10 15.5v2M2.5 10h2M15.5 10h2M4.7 4.7l1.5 1.5M13.8 13.8l1.5 1.5M15.3 4.7l-1.5 1.5M6.2 13.8l-1.5 1.5" />
        </>
      )}
      {icon === 'package' && (
        <>
          <path d="M10 2.5 17 6.3v7.4L10 17.5 3 13.7V6.3L10 2.5Z" />
          <path d="M3 6.3 10 10l7-3.7M10 10v7.5" />
        </>
      )}
      {icon === 'recycle' && (
        <>
          <path d="M7 4.5h6l2.5 4.3" />
          <path d="m13.5 9 2.2-.1.8-2" />
          <path d="M15.5 13.2 12.5 17H6.5" />
          <path d="m8.2 15.2-1.8 1.8 1.8 1.8" />
          <path d="M4.5 13 7 8.2" />
        </>
      )}
    </g>
  );
}

export function ProcessDiagramSvg({ visual }: ProcessDiagramSvgProps) {
  const uid = useId().replace(/:/g, '');
  const arrowId = `proc-arrow-${uid}`;

  const CARD_W = 286;
  const CARD_H = 114;
  const LEFT_X = 36;
  const RIGHT_X = 374;
  const TOP_Y = 24;
  const ROW_GAP = 40;
  const VIEW_W = 696;

  const stages = visual.stages;
  const rowCount = Math.ceil(stages.length / 2);
  const loopExtraHeight = visual.isCyclic ? 56 : 20;
  const viewH = TOP_Y + rowCount * CARD_H + (rowCount - 1) * ROW_GAP + loopExtraHeight;

  const positions = stages.map((stage, idx) => {
    const row = Math.floor(idx / 2);
    const isEvenRow = row % 2 === 0;
    const isFirstInRow = idx % 2 === 0;
    const col = isEvenRow ? (isFirstInRow ? 0 : 1) : isFirstInRow ? 1 : 0;
    const x = col === 0 ? LEFT_X : RIGHT_X;
    const y = TOP_Y + row * (CARD_H + ROW_GAP);
    return { stage, x, y, row, col };
  });

  const lastPos = positions[positions.length - 1]!;
  const firstPos = positions[0]!;
  const loopY = viewH - 22;

  const variantBadgeText = visual.isCyclic
    ? 'Cyclical Natural Process'
    : 'Linear Manufacturing Sequence';

  return (
    <figure
      data-testid="task1-visual-process"
      aria-label={`${visual.title} (${variantBadgeText})`}
      className="rounded-2xl border border-[#EDEDED] bg-white p-5"
    >
      <div className="border-b border-[#EDEDED] pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold tracking-tight text-[#0A0A0A]">{visual.title}</h3>
          <span
            data-testid="process-cycle-badge"
            className="inline-flex items-center gap-1.5 rounded-full border border-[#0A0A0A] bg-[#F6F6F6] px-2.5 py-0.5 text-[11px] font-semibold text-[#0A0A0A]"
          >
            <span>{visual.isCyclic ? '↻' : '→'}</span>
            <span>{variantBadgeText}</span>
          </span>
        </div>
        {visual.subtitle && <p className="mt-1 text-xs text-[#6B6B6B]">{visual.subtitle}</p>}
      </div>

      <div className="mt-4 w-full overflow-x-auto">
        <svg
          role="img"
          aria-label={visual.title}
          viewBox={`0 0 ${VIEW_W} ${viewH}`}
          className="h-auto w-full min-w-[520px] select-none"
        >
          <defs>
            <marker
              id={arrowId}
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="6.5"
              markerHeight="6.5"
              orient="auto-start-reverse"
            >
              <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill="#0A0A0A" />
            </marker>
          </defs>

          {/* Connectors between consecutive stages */}
          {positions.slice(0, -1).map((curr, idx) => {
            const next = positions[idx + 1]!;
            let pathD = '';

            if (curr.row === next.row) {
              if (curr.col === 0 && next.col === 1) {
                const startX = curr.x + CARD_W + 2;
                const endX = next.x - 6;
                const midY = curr.y + CARD_H / 2;
                pathD = `M ${startX} ${midY} L ${endX} ${midY}`;
              } else {
                const startX = curr.x - 2;
                const endX = next.x + CARD_W + 6;
                const midY = curr.y + CARD_H / 2;
                pathD = `M ${startX} ${midY} L ${endX} ${midY}`;
              }
            } else {
              const centerX = curr.x + CARD_W / 2;
              const startY = curr.y + CARD_H + 2;
              const endY = next.y - 6;
              pathD = `M ${centerX} ${startY} L ${centerX} ${endY}`;
            }

            return (
              <path
                key={`edge-${curr.stage.step}-${next.stage.step}`}
                d={pathD}
                fill="none"
                stroke="#0A0A0A"
                strokeWidth="1.9"
                markerEnd={`url(#${arrowId})`}
              />
            );
          })}

          {/* Return feedback arc for natural cyclical processes */}
          {visual.isCyclic && positions.length > 1 && (
            <g data-testid="process-return-arc">
              <path
                d={`M ${lastPos.x + CARD_W / 2} ${lastPos.y + CARD_H + 2} L ${
                  lastPos.x + CARD_W / 2
                } ${loopY} L 14 ${loopY} L 14 ${
                  firstPos.y + CARD_H / 2
                } L ${firstPos.x - 6} ${firstPos.y + CARD_H / 2}`}
                fill="none"
                stroke="#0A0A0A"
                strokeWidth="1.8"
                strokeDasharray="6 4"
                markerEnd={`url(#${arrowId})`}
              />
              <rect
                x={VIEW_W / 2 - 118}
                y={loopY - 10}
                width="236"
                height="20"
                rx="10"
                fill="#FFFFFF"
                stroke="#0A0A0A"
                strokeWidth="1.2"
              />
              <text
                x={VIEW_W / 2}
                y={loopY + 3.5}
                textAnchor="middle"
                fill="#0A0A0A"
                fontSize="10"
                fontWeight="700"
              >
                CYCLE REPEATS CONTINUOUSLY → STAGE 01
              </text>
            </g>
          )}

          {/* Stage Cards */}
          {positions.map(({ stage, x, y }) => {
            const stepNum = String(stage.step).padStart(2, '0');
            const descLines = wrapSvgText(stage.description, 40, 3);
            const labelLines = wrapSvgText(stage.label, 25, 2);

            return (
              <g key={stage.step} transform={`translate(${x}, ${y})`}>
                <rect
                  width={CARD_W}
                  height={CARD_H}
                  rx="14"
                  fill="#FFFFFF"
                  stroke="#0A0A0A"
                  strokeWidth="1.5"
                />
                {/* Top Header Strip */}
                <path
                  d={`M 14 0 H ${CARD_W - 14} A 14 14 0 0 1 ${CARD_W} 14 V 38 H 0 V 14 A 14 14 0 0 1 14 0 Z`}
                  fill="#F6F6F6"
                />
                <line x1="0" y1="38" x2={CARD_W} y2="38" stroke="#EDEDED" strokeWidth="1.2" />

                {/* Step Number Pill */}
                <rect x="10" y="8" width="32" height="22" rx="11" fill="#0A0A0A" />
                <text
                  x="26"
                  y="22.5"
                  textAnchor="middle"
                  fill="#FFFFFF"
                  fontSize="10.5"
                  fontWeight="700"
                >
                  {stepNum}
                </text>

                {/* Stage Title */}
                <text
                  x="50"
                  y={labelLines.length > 1 ? 16 : 23}
                  fill="#0A0A0A"
                  fontSize="11.5"
                  fontWeight="700"
                >
                  {labelLines.map((ln, idx) => (
                    <tspan key={idx} x="50" dy={idx === 0 ? 0 : 12}>
                      {ln}
                    </tspan>
                  ))}
                </text>

                {/* Monochrome Vector Icon Badge */}
                <circle
                  cx={CARD_W - 22}
                  cy="19"
                  r="13"
                  fill="#FFFFFF"
                  stroke="#0A0A0A"
                  strokeWidth="1.2"
                />
                <StageGlyph icon={stage.icon} cx={CARD_W - 22} cy={19} />

                {/* Stage Description */}
                <text x="14" y="57" fill="#3A3A3A" fontSize="10.5" fontWeight="400">
                  {descLines.map((ln, idx) => (
                    <tspan key={idx} x="14" dy={idx === 0 ? 0 : 15}>
                      {ln}
                    </tspan>
                  ))}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </figure>
  );
}
