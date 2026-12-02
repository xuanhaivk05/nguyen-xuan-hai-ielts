'use client';

import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import type { ProcessSpec } from '@/types/contracts';
import {
  AUX_LABEL_FONT_SIZE,
  computeProcessLayout,
  PROCESS_VIEWBOX_H,
  PROCESS_VIEWBOX_W,
  STAGE_LABEL_FONT_SIZE,
  type ComputedProcessLayout,
} from './processGeometry';
import { ProcessIcon } from './ProcessIcons';

export interface ProcessDiagramProps {
  spec: ProcessSpec;
  title?: string;
  subtitle?: string;
}

const ZOOM_STEPS = [1, 1.75, 2.5] as const;
type ZoomStep = (typeof ZOOM_STEPS)[number];

export function buildNeutralProcessAriaLabel(title?: string, specId?: string): string {
  const raw = (title ?? specId ?? 'process').trim().replace(/[-_]+/g, ' ');
  const cleaned = raw.replace(/\s+/g, ' ');
  if (/^diagram\b/i.test(cleaned)) {
    return cleaned;
  }
  return `Diagram showing ${cleaned.charAt(0).toLowerCase()}${cleaned.slice(1)}`;
}

function ProcessSvgCanvas({
  spec,
  layout,
  ariaLabel,
  markerId,
  className,
}: {
  spec: ProcessSpec;
  layout: ComputedProcessLayout;
  ariaLabel: string;
  markerId: string;
  className?: string;
}) {
  return (
    <svg
      role="img"
      aria-label={ariaLabel}
      viewBox={`0 0 ${PROCESS_VIEWBOX_W} ${PROCESS_VIEWBOX_H}`}
      className={className ?? 'block h-auto w-full select-none'}
    >
      <defs>
        <marker
          id={markerId}
          viewBox="0 0 12 12"
          refX="9.5"
          refY="6"
          markerWidth="7"
          markerHeight="7"
          orient="auto-start-reverse"
        >
          <path d="M 1 2 L 10.5 6 L 1 10 z" fill="#0A0A0A" />
        </marker>
      </defs>

      {/* Crisp white booklet background */}
      <rect
        x="2"
        y="2"
        width={PROCESS_VIEWBOX_W - 4}
        height={PROCESS_VIEWBOX_H - 4}
        rx="18"
        fill="#FFFFFF"
        stroke="#EDEDED"
        strokeWidth={2}
      />

      {/* Layer 1: Connectors */}
      {layout.connectors.map((conn) => (
        <g key={conn.id} data-connector={`${conn.connector.from}->${conn.connector.to}`}>
          <path
            d={conn.svgPath}
            fill="none"
            stroke="#0A0A0A"
            strokeWidth={2.2}
            strokeLinecap="round"
            strokeLinejoin="round"
            markerEnd={`url(#${markerId})`}
          />
          {conn.labelBox && conn.connector.label && (
            <g>
              <rect
                x={conn.labelBox.x1}
                y={conn.labelBox.y1}
                width={conn.labelBox.x2 - conn.labelBox.x1}
                height={conn.labelBox.y2 - conn.labelBox.y1}
                rx="14"
                fill="#FFFFFF"
                stroke="#0A0A0A"
                strokeWidth={1.6}
              />
              <text
                x={(conn.labelBox.x1 + conn.labelBox.x2) / 2}
                y={(conn.labelBox.y1 + conn.labelBox.y2) / 2 + 7}
                textAnchor="middle"
                fill="#0A0A0A"
                fontSize={AUX_LABEL_FONT_SIZE}
                fontWeight={600}
              >
                {conn.connector.label}
              </text>
            </g>
          )}
        </g>
      ))}

      {/* Layer 2: Quantitative Callouts */}
      {layout.callouts.map((callout) => (
        <g key={callout.id} data-callout={callout.stageId}>
          <line
            x1={callout.anchorPoint.x}
            y1={callout.anchorPoint.y}
            x2={callout.stageEdgePoint.x}
            y2={callout.stageEdgePoint.y}
            stroke="#0A0A0A"
            strokeWidth={1.6}
            strokeDasharray="3 3"
          />
          <rect
            x={callout.box.x1}
            y={callout.box.y1}
            width={callout.box.x2 - callout.box.x1}
            height={callout.box.y2 - callout.box.y1}
            rx="8"
            fill="#F6F6F6"
            stroke="#0A0A0A"
            strokeWidth={1.8}
          />
          <text
            x={(callout.box.x1 + callout.box.x2) / 2}
            y={(callout.box.y1 + callout.box.y2) / 2 + 7}
            textAnchor="middle"
            fill="#0A0A0A"
            fontSize={AUX_LABEL_FONT_SIZE}
            fontWeight={700}
          >
            {callout.text}
          </text>
        </g>
      ))}

      {/* Layer 3: Stage Icon Frames, 48-Kit Monochrome Line Art & Stage Labels */}
      {layout.stages.map((st) => (
        <g key={st.stage.id} data-stage-id={st.stage.id}>
          <rect
            x={st.iconBox.x1}
            y={st.iconBox.y1}
            width={st.iconBox.x2 - st.iconBox.x1}
            height={st.iconBox.y2 - st.iconBox.y1}
            rx="14"
            fill="#FFFFFF"
            stroke="#0A0A0A"
            strokeWidth={2}
          />

          <ProcessIcon name={st.stage.icon} cx={st.cx} cy={st.cy} />

          {spec.numbered && st.stepBadgeBox && (
            <g data-testid={`process-step-badge-${st.stepNumber}`}>
              <rect
                x={st.stepBadgeBox.x1}
                y={st.stepBadgeBox.y1}
                width={st.stepBadgeBox.x2 - st.stepBadgeBox.x1}
                height={st.stepBadgeBox.y2 - st.stepBadgeBox.y1}
                rx="14"
                fill="#0A0A0A"
              />
              <text
                x={(st.stepBadgeBox.x1 + st.stepBadgeBox.x2) / 2}
                y={(st.stepBadgeBox.y1 + st.stepBadgeBox.y2) / 2 + 7}
                textAnchor="middle"
                fill="#FFFFFF"
                fontSize={AUX_LABEL_FONT_SIZE}
                fontWeight={700}
              >
                {st.stepNumber}
              </text>
            </g>
          )}

          <rect
            x={st.labelBox.x1}
            y={st.labelBox.y1}
            width={st.labelBox.x2 - st.labelBox.x1}
            height={st.labelBox.y2 - st.labelBox.y1}
            rx="8"
            fill="#FFFFFF"
            fillOpacity={0.96}
          />
          <text
            x={st.cx}
            y={st.labelBox.y1 + 22}
            textAnchor="middle"
            fill="#0A0A0A"
            fontSize={STAGE_LABEL_FONT_SIZE}
            fontWeight={700}
          >
            {st.labelLines.map((line, lineIdx) => (
              <tspan key={lineIdx} x={st.cx} dy={lineIdx === 0 ? 0 : 24}>
                {line}
              </tspan>
            ))}
          </text>
        </g>
      ))}
    </svg>
  );
}

export function ProcessDiagram({ spec, title, subtitle }: ProcessDiagramProps) {
  const uid = useId().replace(/:/g, '');
  const layout = useMemo(() => computeProcessLayout(spec), [spec]);
  const ariaLabel = useMemo(() => buildNeutralProcessAriaLabel(title, spec.id), [title, spec.id]);

  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [zoom, setZoom] = useState<ZoomStep>(1.75);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const dragRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
  }>({
    active: false,
    startX: 0,
    startY: 0,
    originX: 0,
    originY: 0,
  });

  useEffect(() => {
    if (!lightboxOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setLightboxOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxOpen]);

  const flowBadgeLabel =
    spec.flow === 'cycle'
      ? 'Cyclical Natural Process'
      : spec.flow === 'branched'
        ? 'Branched Process Diagram'
        : spec.kind === 'natural'
          ? 'Natural Geological Process'
          : 'Linear Manufacturing Sequence';

  const handleOpenLightbox = () => {
    setZoom(1.75);
    setPan({ x: 0, y: 0 });
    setLightboxOpen(true);
  };

  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    dragRef.current = {
      active: true,
      startX: event.clientX,
      startY: event.clientY,
      originX: pan.x,
      originY: pan.y,
    };
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active) return;
    const dx = event.clientX - dragRef.current.startX;
    const dy = event.clientY - dragRef.current.startY;
    setPan({
      x: dragRef.current.originX + dx,
      y: dragRef.current.originY + dy,
    });
  };

  const handlePointerUp = () => {
    dragRef.current.active = false;
  };

  return (
    <figure
      data-testid="task1-visual-process"
      aria-label={ariaLabel}
      className="w-full rounded-2xl border border-[#EDEDED] bg-white p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EDEDED] pb-3">
        <div>
          <h3 className="text-sm font-bold tracking-tight text-[#0A0A0A]">
            {title ?? 'Process Diagram'}
          </h3>
          {subtitle && <p className="mt-0.5 text-xs text-[#6B6B6B]">{subtitle}</p>}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span
            data-testid="process-cycle-badge"
            className="inline-flex items-center gap-1.5 rounded-full border border-[#0A0A0A] bg-[#F6F6F6] px-2.5 py-0.5 text-[11px] font-semibold text-[#0A0A0A]"
          >
            <span aria-hidden="true">
              {spec.flow === 'cycle' ? '↻' : spec.flow === 'branched' ? '⑂' : '→'}
            </span>
            <span>{flowBadgeLabel}</span>
          </span>

          <button
            type="button"
            data-testid="process-zoom-trigger"
            onClick={handleOpenLightbox}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#EDEDED] bg-[#F6F6F6] px-3 py-1 text-[11px] font-semibold text-[#0A0A0A] transition-colors hover:border-[#0A0A0A]"
          >
            <span aria-hidden="true">⊕</span>
            <span>Zoom diagram</span>
          </button>
        </div>
      </div>

      {/* Responsive Full-Width Booklet Figure (tappable for zoom on mobile & desktop) */}
      <div
        onClick={handleOpenLightbox}
        className="mt-3 w-full cursor-zoom-in overflow-hidden rounded-xl bg-white"
        title="Click or tap to open pan & zoom view"
      >
        <ProcessSvgCanvas
          spec={spec}
          layout={layout}
          ariaLabel={ariaLabel}
          markerId={`proc-arrow-${uid}`}
          className="block h-auto w-full select-none"
        />
      </div>

      <figcaption className="mt-2.5 flex items-center justify-between text-[11px] text-[#6B6B6B]">
        <span>
          {spec.numbered
            ? 'Numbered stages indicate sequence.'
            : 'Follow the directional arrows to trace the sequence.'}
        </span>
        <span className="font-medium text-[#0A0A0A] sm:hidden">Tap diagram to pan &amp; zoom</span>
      </figcaption>

      {/* Accessible Monochrome Pan & Zoom Lightbox */}
      {lightboxOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`${title ?? 'Process diagram'} zoom viewer`}
          data-testid="process-lightbox"
          className="fixed inset-0 z-50 flex flex-col bg-[#0A0A0A]/80 p-3 sm:p-6"
        >
          <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col overflow-hidden rounded-2xl border border-[#EDEDED] bg-white">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EDEDED] bg-[#F6F6F6] px-4 py-3">
              <div>
                <p className="text-sm font-bold text-[#0A0A0A]">{title ?? 'Process Diagram'}</p>
                <p className="text-[11px] text-[#6B6B6B]">
                  Drag to pan · Select magnification · Press Esc to close
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {ZOOM_STEPS.map((step) => {
                  const testSuffix = step === 1 ? '1x' : step === 1.75 ? '175x' : '25x';
                  return (
                    <button
                      key={step}
                      type="button"
                      data-testid={`process-zoom-${testSuffix}`}
                      onClick={() => setZoom(step)}
                      className={`rounded-full px-3 py-1 text-xs font-bold tabular-nums transition-colors ${
                        zoom === step
                          ? 'bg-[#0A0A0A] text-white'
                          : 'border border-[#EDEDED] bg-white text-[#0A0A0A] hover:border-[#0A0A0A]'
                      }`}
                    >
                      {step}x
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => setPan({ x: 0, y: 0 })}
                  className="rounded-full border border-[#EDEDED] bg-white px-3 py-1 text-xs font-medium text-[#6B6B6B] hover:border-[#0A0A0A] hover:text-[#0A0A0A]"
                >
                  Center
                </button>
                <button
                  type="button"
                  data-testid="process-lightbox-close"
                  onClick={() => setLightboxOpen(false)}
                  className="rounded-full bg-[#0A0A0A] px-3.5 py-1 text-xs font-bold text-white hover:opacity-90"
                >
                  Close ✕
                </button>
              </div>
            </div>

            <div
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              className="relative flex-1 cursor-grab overflow-auto bg-[#FAFAFA] p-4 active:cursor-grabbing"
            >
              <div
                style={{
                  width: `${Math.round(zoom * 920)}px`,
                  transform: `translate(${pan.x}px, ${pan.y}px)`,
                  transformOrigin: 'top left',
                }}
                className="mx-auto transition-transform duration-75"
              >
                <ProcessSvgCanvas
                  spec={spec}
                  layout={layout}
                  ariaLabel={ariaLabel}
                  markerId={`proc-zoom-arrow-${uid}`}
                  className="block h-auto w-full rounded-xl border border-[#EDEDED] bg-white shadow-sm select-none"
                />
              </div>
            </div>
          </div>
        </div>
      )}
    </figure>
  );
}
