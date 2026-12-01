'use client';

import { useMemo, useSyncExternalStore } from 'react';
import {
  ArcElement,
  BarController,
  BarElement,
  CategoryScale,
  Chart as ChartJS,
  Legend,
  LinearScale,
  LineController,
  LineElement,
  PieController,
  PointElement,
  Tooltip,
  type ChartData,
  type ChartDataset,
  type ChartOptions,
} from 'chart.js';
import { Bar, Chart, Line, Pie } from 'react-chartjs-2';
import type { ChartVisualData, SeriesPattern } from '@/types/contracts';
import {
  createMonochromeFill,
  DEFAULT_DASH_CYCLE,
  DEFAULT_PATTERN_CYCLE,
  DEFAULT_POINT_STYLES,
  getBorderDash,
  getPatternSwatchCss,
  hasCanvas2DSupport,
} from './patterns';

ChartJS.register(
  CategoryScale,
  LinearScale,
  BarElement,
  LineElement,
  PointElement,
  ArcElement,
  Tooltip,
  Legend,
  BarController,
  LineController,
  PieController,
);

const noopSubscribe = () => () => {};

function useCanvasAvailable(): boolean {
  return useSyncExternalStore(
    noopSubscribe,
    () => hasCanvas2DSupport(),
    () => false,
  );
}

const FONT_FAMILY =
  'var(--font-plus-jakarta-sans), ui-sans-serif, system-ui, -apple-system, sans-serif';

export interface MonochromeChartProps {
  visual: ChartVisualData;
}

export function MonochromeChart({ visual }: MonochromeChartProps) {
  const canRenderCanvas = useCanvasAvailable();

  const ariaSummary = useMemo(() => {
    const seriesNames = visual.series.map((s) => s.label).join(', ');
    return `${visual.title}. Unit: ${visual.unit}${
      visual.secondaryUnit ? ` and ${visual.secondaryUnit}` : ''
    }. Categories: ${visual.labels.join(', ')}. Series: ${seriesNames}.`;
  }, [visual]);

  const piePatterns: SeriesPattern[] = useMemo(
    () => visual.labels.map((_, idx) => DEFAULT_PATTERN_CYCLE[idx % DEFAULT_PATTERN_CYCLE.length]!),
    [visual.labels],
  );

  const lineChartConfig = useMemo((): {
    data: ChartData<'line'>;
    options: ChartOptions<'line'>;
  } | null => {
    if (visual.kind !== 'line') return null;

    const datasets: ChartDataset<'line'>[] = visual.series.map((s, idx) => {
      const strokeTone = idx % 2 === 0 ? '#0A0A0A' : '#4A4A4A';
      const pointStyle = DEFAULT_POINT_STYLES[idx % DEFAULT_POINT_STYLES.length]!;
      return {
        label: s.label,
        data: s.data,
        borderColor: strokeTone,
        backgroundColor: idx % 2 === 0 ? '#0A0A0A' : '#FFFFFF',
        borderWidth: idx === 0 ? 2.6 : 2.1,
        borderDash: getBorderDash(s.dashStyle, idx),
        pointStyle,
        pointRadius: 4.5,
        pointHoverRadius: 6,
        pointBorderColor: strokeTone,
        pointBorderWidth: 2,
        tension: 0.2,
      };
    });

    return {
      data: { labels: visual.labels, datasets },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false },
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: '#0A0A0A',
            titleColor: '#FFFFFF',
            bodyColor: '#FFFFFF',
            borderColor: '#0A0A0A',
            borderWidth: 1,
            padding: 10,
            titleFont: { family: FONT_FAMILY, size: 12, weight: 'bold' },
            bodyFont: { family: FONT_FAMILY, size: 12 },
          },
        },
        scales: {
          x: {
            grid: { color: '#F0F0F0' },
            border: { color: '#0A0A0A' },
            ticks: { color: '#0A0A0A', font: { family: FONT_FAMILY, size: 11 } },
          },
          y: {
            beginAtZero: true,
            grid: { color: '#EDEDED' },
            border: { color: '#0A0A0A' },
            ticks: { color: '#6B6B6B', font: { family: FONT_FAMILY, size: 11 } },
            title: {
              display: true,
              text: visual.unit,
              color: '#0A0A0A',
              font: { family: FONT_FAMILY, size: 11, weight: 'bold' },
            },
          },
        },
      },
    };
  }, [visual, canRenderCanvas]);

  const barChartConfig = useMemo((): {
    data: ChartData<'bar'>;
    options: ChartOptions<'bar'>;
  } | null => {
    if (visual.kind !== 'bar') return null;

    const datasets: ChartDataset<'bar'>[] = visual.series.map((s, idx) => {
      const pattern = s.pattern ?? DEFAULT_PATTERN_CYCLE[idx % DEFAULT_PATTERN_CYCLE.length]!;
      return {
        label: s.label,
        data: s.data,
        backgroundColor: canRenderCanvas ? createMonochromeFill(pattern) : '#0A0A0A',
        borderColor: '#0A0A0A',
        borderWidth: 1.4,
        borderRadius: 3,
      };
    });

    return {
      data: { labels: visual.labels, datasets },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false },
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: '#0A0A0A',
            titleColor: '#FFFFFF',
            bodyColor: '#FFFFFF',
            padding: 10,
          },
        },
        scales: {
          x: {
            grid: { display: false },
            border: { color: '#0A0A0A' },
            ticks: { color: '#0A0A0A', font: { family: FONT_FAMILY, size: 11 } },
          },
          y: {
            beginAtZero: true,
            grid: { color: '#EDEDED' },
            border: { color: '#0A0A0A' },
            ticks: { color: '#6B6B6B', font: { family: FONT_FAMILY, size: 11 } },
            title: {
              display: true,
              text: visual.unit,
              color: '#0A0A0A',
              font: { family: FONT_FAMILY, size: 11, weight: 'bold' },
            },
          },
        },
      },
    };
  }, [visual, canRenderCanvas]);

  const mixedChartConfig = useMemo((): {
    data: ChartData<'bar' | 'line'>;
    options: ChartOptions<'bar' | 'line'>;
  } | null => {
    if (visual.kind !== 'mixed') return null;

    const datasets: ChartDataset<'bar' | 'line'>[] = visual.series.map((s, idx) => {
      const kind = s.chartType ?? (s.yAxisID === 'y1' ? 'line' : 'bar');
      const axis = s.yAxisID ?? (kind === 'line' ? 'y1' : 'y');

      if (kind === 'line') {
        return {
          type: 'line' as const,
          label: s.label,
          data: s.data,
          yAxisID: axis,
          order: 0,
          borderColor: '#0A0A0A',
          backgroundColor: '#FFFFFF',
          borderWidth: 2.6,
          borderDash: getBorderDash(s.dashStyle, 0),
          pointStyle: 'circle',
          pointRadius: 5,
          pointBorderColor: '#0A0A0A',
          pointBorderWidth: 2.2,
          tension: 0.2,
        };
      }

      const pattern = s.pattern ?? DEFAULT_PATTERN_CYCLE[idx % DEFAULT_PATTERN_CYCLE.length]!;
      return {
        type: 'bar' as const,
        label: s.label,
        data: s.data,
        yAxisID: axis,
        order: 1,
        backgroundColor: canRenderCanvas ? createMonochromeFill(pattern) : '#6B6B6B',
        borderColor: '#0A0A0A',
        borderWidth: 1.4,
        borderRadius: 3,
      };
    });

    return {
      data: { labels: visual.labels, datasets },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false },
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: '#0A0A0A',
            titleColor: '#FFFFFF',
            bodyColor: '#FFFFFF',
            padding: 10,
          },
        },
        scales: {
          x: {
            grid: { display: false },
            border: { color: '#0A0A0A' },
            ticks: { color: '#0A0A0A', font: { family: FONT_FAMILY, size: 11 } },
          },
          y: {
            type: 'linear',
            position: 'left',
            beginAtZero: true,
            grid: { color: '#EDEDED' },
            border: { color: '#0A0A0A' },
            ticks: { color: '#6B6B6B', font: { family: FONT_FAMILY, size: 11 } },
            title: {
              display: true,
              text: visual.unit,
              color: '#0A0A0A',
              font: { family: FONT_FAMILY, size: 11, weight: 'bold' },
            },
          },
          y1: {
            type: 'linear',
            position: 'right',
            beginAtZero: true,
            grid: { drawOnChartArea: false },
            border: { color: '#0A0A0A' },
            ticks: { color: '#0A0A0A', font: { family: FONT_FAMILY, size: 11 } },
            title: {
              display: Boolean(visual.secondaryUnit),
              text: visual.secondaryUnit ?? '',
              color: '#0A0A0A',
              font: { family: FONT_FAMILY, size: 11, weight: 'bold' },
            },
          },
        },
      },
    };
  }, [visual, canRenderCanvas]);

  const pieOptions: ChartOptions<'pie'> = useMemo(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: '#0A0A0A',
          titleColor: '#FFFFFF',
          bodyColor: '#FFFFFF',
          padding: 10,
        },
      },
    }),
    [],
  );

  return (
    <figure
      data-testid={`task1-visual-${visual.kind}`}
      aria-label={ariaSummary}
      className="rounded-2xl border border-[#EDEDED] bg-white p-5"
    >
      <div className="border-b border-[#EDEDED] pb-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="text-sm font-bold tracking-tight text-[#0A0A0A]">{visual.title}</h3>
          <span className="rounded-full border border-[#EDEDED] bg-[#F6F6F6] px-2.5 py-0.5 text-[11px] font-medium text-[#6B6B6B]">
            Unit: {visual.unit}
            {visual.secondaryUnit ? ` · ${visual.secondaryUnit}` : ''}
          </span>
        </div>
        {visual.subtitle && <p className="mt-1 text-xs text-[#6B6B6B]">{visual.subtitle}</p>}
      </div>

      {/* Custom Monochrome Pattern / Dash Legend */}
      <div
        aria-label="Chart legend"
        className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl bg-[#F6F6F6] px-3 py-2 text-xs text-[#0A0A0A]"
      >
        {visual.kind === 'pie'
          ? visual.labels.map((sliceLabel, idx) => {
              const pattern = piePatterns[idx]!;
              return (
                <span key={sliceLabel} className="inline-flex items-center gap-2">
                  <span
                    aria-hidden="true"
                    style={getPatternSwatchCss(pattern)}
                    className="inline-block h-3.5 w-3.5 shrink-0 rounded-[3px] border border-[#0A0A0A]"
                  />
                  <span className="font-medium">{sliceLabel}</span>
                </span>
              );
            })
          : visual.series.map((s, idx) => {
              const isLine =
                visual.kind === 'line' ||
                (visual.kind === 'mixed' && (s.chartType === 'line' || s.yAxisID === 'y1'));
              if (isLine) {
                const dash = s.dashStyle ?? DEFAULT_DASH_CYCLE[idx % DEFAULT_DASH_CYCLE.length]!;
                const strokeDasharray =
                  dash === 'dashed'
                    ? '6 3'
                    : dash === 'dotted'
                      ? '2 3'
                      : dash === 'dash_dot'
                        ? '7 3 2 3'
                        : undefined;
                return (
                  <span key={s.label} className="inline-flex items-center gap-2">
                    <svg
                      aria-hidden="true"
                      width="24"
                      height="12"
                      viewBox="0 0 24 12"
                      className="shrink-0"
                    >
                      <line
                        x1="1"
                        y1="6"
                        x2="23"
                        y2="6"
                        stroke="#0A0A0A"
                        strokeWidth="2.2"
                        strokeDasharray={strokeDasharray}
                      />
                      <circle
                        cx="12"
                        cy="6"
                        r="2.8"
                        fill={idx % 2 === 0 ? '#0A0A0A' : '#FFFFFF'}
                        stroke="#0A0A0A"
                        strokeWidth="1.8"
                      />
                    </svg>
                    <span className="font-medium">{s.label}</span>
                  </span>
                );
              }

              const pattern =
                s.pattern ?? DEFAULT_PATTERN_CYCLE[idx % DEFAULT_PATTERN_CYCLE.length]!;
              return (
                <span key={s.label} className="inline-flex items-center gap-2">
                  <span
                    aria-hidden="true"
                    style={getPatternSwatchCss(pattern)}
                    className="inline-block h-3.5 w-3.5 shrink-0 rounded-[3px] border border-[#0A0A0A]"
                  />
                  <span className="font-medium">{s.label}</span>
                </span>
              );
            })}
      </div>

      {/* Canvas Chart or SSR/No-Canvas Structured Preview */}
      <div className="mt-4">
        {canRenderCanvas ? (
          <>
            {visual.kind === 'line' && lineChartConfig && (
              <div className="h-72 w-full">
                <Line data={lineChartConfig.data} options={lineChartConfig.options} />
              </div>
            )}
            {visual.kind === 'bar' && barChartConfig && (
              <div className="h-72 w-full">
                <Bar data={barChartConfig.data} options={barChartConfig.options} />
              </div>
            )}
            {visual.kind === 'mixed' && mixedChartConfig && (
              <div className="h-72 w-full">
                <Chart type="bar" data={mixedChartConfig.data} options={mixedChartConfig.options} />
              </div>
            )}
            {visual.kind === 'pie' && (
              <div
                className={
                  visual.series.length > 1
                    ? 'grid grid-cols-1 gap-6 sm:grid-cols-2'
                    : 'mx-auto max-w-xs'
                }
              >
                {visual.series.map((s) => {
                  const pieData: ChartData<'pie'> = {
                    labels: visual.labels,
                    datasets: [
                      {
                        label: s.label,
                        data: s.data,
                        backgroundColor: piePatterns.map((p) => createMonochromeFill(p)),
                        borderColor: '#0A0A0A',
                        borderWidth: 1.5,
                      },
                    ],
                  };
                  return (
                    <div key={s.label} className="flex flex-col items-center">
                      <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-[#0A0A0A]">
                        {s.label}
                      </p>
                      <div className="h-56 w-full">
                        <Pie data={pieData} options={pieOptions} />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        ) : (
          <div
            data-testid="monochrome-chart-fallback"
            className="overflow-x-auto rounded-xl border border-[#EDEDED]"
          >
            <table className="w-full border-collapse text-left text-xs tabular-nums">
              <thead>
                <tr className="border-b border-[#EDEDED] bg-[#F6F6F6] text-[#0A0A0A]">
                  <th className="px-3 py-2 font-semibold">Category</th>
                  {visual.series.map((s) => (
                    <th key={s.label} className="px-3 py-2 text-right font-semibold">
                      {s.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {visual.labels.map((label, rowIdx) => (
                  <tr key={label} className="border-b border-[#EDEDED] last:border-b-0">
                    <td className="px-3 py-1.5 font-medium text-[#0A0A0A]">{label}</td>
                    {visual.series.map((s) => (
                      <td key={s.label} className="px-3 py-1.5 text-right text-[#0A0A0A]">
                        {s.data[rowIdx]}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Screen-reader data table when canvas is active */}
      {canRenderCanvas && (
        <table className="sr-only">
          <caption>{visual.title}</caption>
          <thead>
            <tr>
              <th scope="col">Category</th>
              {visual.series.map((s) => (
                <th key={s.label} scope="col">
                  {s.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {visual.labels.map((label, rowIdx) => (
              <tr key={label}>
                <th scope="row">{label}</th>
                {visual.series.map((s) => (
                  <td key={s.label}>{s.data[rowIdx]}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {visual.footnote && (
        <figcaption className="mt-3 border-t border-[#EDEDED] pt-2 text-[11px] text-[#6B6B6B]">
          {visual.footnote}
        </figcaption>
      )}
    </figure>
  );
}
