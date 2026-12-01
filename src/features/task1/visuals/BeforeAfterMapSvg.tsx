'use client';

import { useId } from 'react';
import type { MapFeature, MapFillTone, MapVisualData } from '@/types/contracts';

export interface BeforeAfterMapSvgProps {
  visual: MapVisualData;
}

const SHAPE_Z_ORDER: Record<MapFeature['shape'], number> = {
  river: 1,
  park: 2,
  road_h: 3,
  road_v: 3,
  rect: 4,
  circle: 4,
  bridge: 5,
};

function resolveSvgFill(tone: MapFillTone, uid: string): string {
  switch (tone) {
    case 'black':
      return '#0A0A0A';
    case 'dark_grey':
      return '#525252';
    case 'light_grey':
      return '#E4E4E4';
    case 'white':
      return '#FFFFFF';
    case 'hatch':
      return `url(#map-hatch-${uid})`;
    case 'dots':
      return `url(#map-dots-${uid})`;
  }
}

function MapDefs({ uid }: { uid: string }) {
  return (
    <defs>
      <pattern
        id={`map-hatch-${uid}`}
        width="8"
        height="8"
        patternUnits="userSpaceOnUse"
        patternTransform="rotate(45)"
      >
        <rect width="8" height="8" fill="#FFFFFF" />
        <line x1="0" y1="0" x2="0" y2="8" stroke="#0A0A0A" strokeWidth="2.2" />
      </pattern>
      <pattern id={`map-dots-${uid}`} width="8" height="8" patternUnits="userSpaceOnUse">
        <rect width="8" height="8" fill="#F8F8F8" />
        <circle cx="2.2" cy="2.2" r="1.15" fill="#0A0A0A" />
        <circle cx="6.2" cy="6.2" r="1.15" fill="#0A0A0A" />
      </pattern>
    </defs>
  );
}

function SingleMapPane({
  paneLabel,
  features,
  uid,
  testId,
}: {
  paneLabel: string;
  features: MapFeature[];
  uid: string;
  testId: string;
}) {
  const W = 400;
  const H = 300;
  const scaleX = (v: number) => (v / 100) * W;
  const scaleY = (v: number) => (v / 100) * H;

  const sorted = [...features].sort((a, b) => SHAPE_Z_ORDER[a.shape] - SHAPE_Z_ORDER[b.shape]);

  const labelAnchorFor = (f: MapFeature): { cx: number; cy: number } => {
    if (f.shape === 'circle') {
      return { cx: scaleX(f.x), cy: scaleY(f.y) };
    }
    const w = scaleX(f.width ?? 20);
    const h = scaleY(f.height ?? 12);
    if (f.shape === 'road_v') {
      return { cx: scaleX(f.x) + w / 2, cy: Math.min(H - 22, scaleY(f.y) + h * 0.24) };
    }
    if (f.shape === 'road_h') {
      return { cx: scaleX(f.x) + w * 0.28, cy: scaleY(f.y) + h / 2 };
    }
    if (f.shape === 'river') {
      return { cx: scaleX(f.x) + w * 0.22, cy: scaleY(f.y) + h / 2 };
    }
    return { cx: scaleX(f.x) + w / 2, cy: scaleY(f.y) + h / 2 };
  };

  return (
    <div
      data-testid={testId}
      className="flex flex-col rounded-xl border border-[#0A0A0A]/20 bg-[#FAFAFA] p-3"
    >
      <div className="mb-2 flex items-center justify-between">
        <span className="rounded-full bg-[#0A0A0A] px-3 py-1 text-xs font-bold tracking-tight text-white">
          {paneLabel}
        </span>
        <span className="text-[10px] font-semibold uppercase tracking-widest text-[#6B6B6B]">
          Plan View · Not to Scale
        </span>
      </div>

      <svg
        role="img"
        aria-label={paneLabel}
        viewBox={`0 0 ${W} ${H}`}
        className="h-auto w-full rounded-lg border border-[#0A0A0A] bg-white select-none"
      >
        <MapDefs uid={uid} />

        {/* Subtle Architectural Grid Lines */}
        {[25, 50, 75].map((pct) => (
          <g key={pct} stroke="#F0F0F0" strokeWidth="1">
            <line x1={scaleX(pct)} y1="0" x2={scaleX(pct)} y2={H} />
            <line x1="0" y1={scaleY(pct)} x2={W} y2={scaleY(pct)} />
          </g>
        ))}

        {/* Layer 1: Shapes */}
        {sorted.map((f) => {
          const fill = resolveSvgFill(f.fill, uid);
          const x = scaleX(f.x);
          const y = scaleY(f.y);
          const w = scaleX(f.width ?? 20);
          const h = scaleY(f.height ?? 14);

          if (f.shape === 'circle') {
            const r = (f.r ?? 8) * 3.4;
            return (
              <circle
                key={f.id}
                cx={x}
                cy={y}
                r={r}
                fill={fill}
                stroke="#0A0A0A"
                strokeWidth="1.8"
              />
            );
          }

          if (f.shape === 'river') {
            const midY = y + h / 2;
            return (
              <g key={f.id}>
                <rect
                  x={x}
                  y={y}
                  width={w}
                  height={h}
                  fill={fill}
                  stroke="#0A0A0A"
                  strokeWidth="1.4"
                />
                <path
                  d={`M ${x + 12} ${midY} Q ${x + w * 0.25} ${midY - 5}, ${
                    x + w * 0.5
                  } ${midY} T ${x + w - 12} ${midY}`}
                  fill="none"
                  stroke="#6B6B6B"
                  strokeWidth="1.2"
                  strokeDasharray="6 4"
                />
              </g>
            );
          }

          if (f.shape === 'road_h') {
            return (
              <g key={f.id}>
                <rect
                  x={x}
                  y={y}
                  width={w}
                  height={h}
                  fill={fill}
                  stroke="#0A0A0A"
                  strokeWidth="1.4"
                />
                <line
                  x1={x + 4}
                  y1={y + h / 2}
                  x2={x + w - 4}
                  y2={y + h / 2}
                  stroke={f.fill === 'black' || f.fill === 'dark_grey' ? '#FFFFFF' : '#0A0A0A'}
                  strokeWidth="1.2"
                  strokeDasharray="7 5"
                />
              </g>
            );
          }

          if (f.shape === 'road_v') {
            return (
              <g key={f.id}>
                <rect
                  x={x}
                  y={y}
                  width={w}
                  height={h}
                  fill={fill}
                  stroke="#0A0A0A"
                  strokeWidth="1.4"
                />
                <line
                  x1={x + w / 2}
                  y1={y + 4}
                  x2={x + w / 2}
                  y2={y + h - 4}
                  stroke={f.fill === 'black' || f.fill === 'dark_grey' ? '#FFFFFF' : '#0A0A0A'}
                  strokeWidth="1.2"
                  strokeDasharray="7 5"
                />
              </g>
            );
          }

          if (f.shape === 'park') {
            return (
              <rect
                key={f.id}
                x={x}
                y={y}
                width={w}
                height={h}
                rx="12"
                fill={fill}
                stroke="#0A0A0A"
                strokeWidth="1.5"
                strokeDasharray="4 2"
              />
            );
          }

          if (f.shape === 'bridge') {
            return (
              <g key={f.id}>
                <rect
                  x={x}
                  y={y}
                  width={w}
                  height={h}
                  rx="3"
                  fill={fill}
                  stroke="#0A0A0A"
                  strokeWidth="2"
                />
                <line x1={x + 3} y1={y} x2={x + 3} y2={y + h} stroke="#FFFFFF" strokeWidth="1.3" />
                <line
                  x1={x + w - 3}
                  y1={y}
                  x2={x + w - 3}
                  y2={y + h}
                  stroke="#FFFFFF"
                  strokeWidth="1.3"
                />
              </g>
            );
          }

          return (
            <rect
              key={f.id}
              x={x}
              y={y}
              width={w}
              height={h}
              rx="4"
              fill={fill}
              stroke="#0A0A0A"
              strokeWidth="1.7"
            />
          );
        })}

        {/* Layer 2: High-Contrast Callout Pill Labels */}
        {sorted.map((f) => {
          const { cx, cy } = labelAnchorFor(f);
          const pillW = Math.max(54, f.label.length * 6.1 + 14);
          const pillH = 18;
          const clampedX = Math.min(W - pillW / 2 - 4, Math.max(pillW / 2 + 4, cx));
          const clampedY = Math.min(H - pillH / 2 - 4, Math.max(pillH / 2 + 4, cy));

          return (
            <g key={`lbl-${f.id}`}>
              <rect
                x={clampedX - pillW / 2}
                y={clampedY - pillH / 2}
                width={pillW}
                height={pillH}
                rx="9"
                fill="#FFFFFF"
                fillOpacity="0.96"
                stroke="#0A0A0A"
                strokeWidth="1.15"
              />
              <text
                x={clampedX}
                y={clampedY + 3.5}
                textAnchor="middle"
                fill="#0A0A0A"
                fontSize="9.5"
                fontWeight="700"
              >
                {f.label}
              </text>
            </g>
          );
        })}

        {/* Layer 3: North Compass Rose */}
        <g
          data-testid={`compass-${testId}`}
          transform={`translate(${W - 26}, 26)`}
          aria-label="North compass"
        >
          <circle cx="0" cy="0" r="18" fill="#FFFFFF" stroke="#0A0A0A" strokeWidth="1.4" />
          <line x1="-11" y1="0" x2="11" y2="0" stroke="#6B6B6B" strokeWidth="1" />
          <line x1="0" y1="-11" x2="0" y2="11" stroke="#6B6B6B" strokeWidth="1" />
          <polygon points="0,-13 -4,-2 4,-2" fill="#0A0A0A" />
          <text x="0" y="12" textAnchor="middle" fill="#0A0A0A" fontSize="8.5" fontWeight="800">
            N
          </text>
        </g>
      </svg>
    </div>
  );
}

export function BeforeAfterMapSvg({ visual }: BeforeAfterMapSvgProps) {
  const uid = useId().replace(/:/g, '');

  return (
    <figure
      data-testid="task1-visual-map"
      aria-label={`${visual.title}: ${visual.beforeLabel} and ${visual.afterLabel}`}
      className="rounded-2xl border border-[#EDEDED] bg-white p-5"
    >
      <div className="border-b border-[#EDEDED] pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold tracking-tight text-[#0A0A0A]">{visual.title}</h3>
          <span className="rounded-full border border-[#EDEDED] bg-[#F6F6F6] px-2.5 py-0.5 text-[11px] font-medium text-[#6B6B6B]">
            Comparative Site Plans
          </span>
        </div>
      </div>

      {/* Side-by-side Before & After SVG Plans */}
      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-2">
        <SingleMapPane
          paneLabel={visual.beforeLabel}
          features={visual.beforeFeatures}
          uid={`${uid}-before`}
          testId="map-pane-before"
        />
        <SingleMapPane
          paneLabel={visual.afterLabel}
          features={visual.afterFeatures}
          uid={`${uid}-after`}
          testId="map-pane-after"
        />
      </div>

      {/* Shared Monochrome SVG Legend */}
      <div
        data-testid="map-legend"
        aria-label="Map legend"
        className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 rounded-xl border border-[#EDEDED] bg-[#F6F6F6] px-3.5 py-2.5 text-xs text-[#0A0A0A]"
      >
        <span className="text-[11px] font-bold uppercase tracking-wider text-[#6B6B6B]">Key:</span>
        {visual.legend.map((item) => {
          const swatchId = `${uid}-leg-${item.label.replace(/[^a-z0-9]/gi, '')}`;
          return (
            <span key={item.label} className="inline-flex items-center gap-2">
              <svg
                aria-hidden="true"
                width="18"
                height="14"
                viewBox="0 0 18 14"
                className="shrink-0"
              >
                <MapDefs uid={swatchId} />
                <rect
                  x="1"
                  y="1"
                  width="16"
                  height="12"
                  rx="2.5"
                  fill={resolveSvgFill(item.fill, swatchId)}
                  stroke="#0A0A0A"
                  strokeWidth="1.3"
                />
              </svg>
              <span className="font-medium">{item.label}</span>
            </span>
          );
        })}
      </div>
    </figure>
  );
}
