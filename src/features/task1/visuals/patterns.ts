import type { LineDashStyle, SeriesPattern } from '@/types/contracts';

export const MONOCHROME_PALETTE = {
  black: '#0A0A0A',
  darkGrey: '#3A3A3A',
  midGrey: '#6B6B6B',
  borderGrey: '#D4D4D4',
  lightGrey: '#EDEDED',
  surfaceGrey: '#F6F6F6',
  white: '#FFFFFF',
} as const;

export const DEFAULT_PATTERN_CYCLE: readonly SeriesPattern[] = [
  'solid_black',
  'diagonal_hatch',
  'dots',
  'cross_hatch',
  'horizontal_stripe',
  'solid_mid_grey',
  'solid_light_grey',
] as const;

export const DEFAULT_DASH_CYCLE: readonly LineDashStyle[] = [
  'solid',
  'dashed',
  'dotted',
  'dash_dot',
] as const;

export type ChartPointStyle = 'circle' | 'rectRot' | 'triangle' | 'rect';

export const DEFAULT_POINT_STYLES: readonly ChartPointStyle[] = [
  'circle',
  'rectRot',
  'triangle',
  'rect',
] as const;

export function getBorderDash(style: LineDashStyle | undefined, index = 0): number[] {
  const resolved = style ?? DEFAULT_DASH_CYCLE[index % DEFAULT_DASH_CYCLE.length]!;
  switch (resolved) {
    case 'solid':
      return [];
    case 'dashed':
      return [8, 4];
    case 'dotted':
      return [2, 4];
    case 'dash_dot':
      return [10, 4, 2, 4];
  }
}

export function getFallbackFillTone(pattern: SeriesPattern): string {
  switch (pattern) {
    case 'solid_black':
      return '#0A0A0A';
    case 'solid_mid_grey':
      return '#6B6B6B';
    case 'solid_light_grey':
      return '#D9D9D9';
    case 'diagonal_hatch':
      return '#4A4A4A';
    case 'cross_hatch':
      return '#2E2E2E';
    case 'dots':
      return '#8A8A8A';
    case 'horizontal_stripe':
      return '#5C5C5C';
  }
}

export function hasCanvas2DSupport(): boolean {
  if (typeof document === 'undefined' || typeof HTMLCanvasElement === 'undefined') {
    return false;
  }
  if (typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent)) {
    const fn = HTMLCanvasElement.prototype.getContext as unknown as { mock?: unknown };
    if (!fn || !fn.mock) {
      return false;
    }
  }
  try {
    const probe = document.createElement('canvas');
    return Boolean(probe.getContext('2d'));
  } catch {
    return false;
  }
}

const patternCache = new Map<SeriesPattern, CanvasPattern | string>();

/**
 * Generates a crisp monochrome CanvasPattern for bar/pie fills so series remain
 * unambiguously distinguishable without colour. Falls back cleanly to grayscale
 * hex strings when Canvas 2D is unavailable.
 */
export function createMonochromeFill(
  pattern: SeriesPattern,
  useCache = true,
): CanvasPattern | string {
  if (useCache && patternCache.has(pattern)) {
    return patternCache.get(pattern)!;
  }

  if (pattern === 'solid_black') return '#0A0A0A';
  if (pattern === 'solid_mid_grey') return '#6B6B6B';
  if (pattern === 'solid_light_grey') return '#E2E2E2';

  if (!hasCanvas2DSupport()) {
    return getFallbackFillTone(pattern);
  }

  const tile = document.createElement('canvas');
  tile.width = 12;
  tile.height = 12;
  const ctx = tile.getContext('2d');
  if (!ctx) {
    return getFallbackFillTone(pattern);
  }

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, 12, 12);
  ctx.strokeStyle = '#0A0A0A';
  ctx.fillStyle = '#0A0A0A';
  ctx.lineWidth = 1.6;

  switch (pattern) {
    case 'diagonal_hatch': {
      ctx.beginPath();
      ctx.moveTo(-3, 12);
      ctx.lineTo(12, -3);
      ctx.moveTo(0, 15);
      ctx.lineTo(15, 0);
      ctx.moveTo(-3, 3);
      ctx.lineTo(3, -3);
      ctx.stroke();
      break;
    }
    case 'cross_hatch': {
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.moveTo(0, 12);
      ctx.lineTo(12, 0);
      ctx.moveTo(0, 0);
      ctx.lineTo(12, 12);
      ctx.stroke();
      break;
    }
    case 'dots': {
      ctx.beginPath();
      ctx.arc(3, 3, 1.5, 0, Math.PI * 2);
      ctx.arc(9, 9, 1.5, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'horizontal_stripe': {
      ctx.fillRect(0, 2, 12, 2);
      ctx.fillRect(0, 8, 12, 2);
      break;
    }
  }

  const canvasPattern = ctx.createPattern(tile, 'repeat');
  const resolved = canvasPattern ?? getFallbackFillTone(pattern);
  if (useCache && canvasPattern) {
    patternCache.set(pattern, resolved);
  }
  return resolved;
}

export function clearPatternCache(): void {
  patternCache.clear();
}

/**
 * CSS background style matching each monochrome SeriesPattern for HTML legends.
 */
export function getPatternSwatchCss(pattern: SeriesPattern): {
  backgroundColor: string;
  backgroundImage?: string;
  backgroundSize?: string;
} {
  switch (pattern) {
    case 'solid_black':
      return { backgroundColor: '#0A0A0A' };
    case 'solid_mid_grey':
      return { backgroundColor: '#6B6B6B' };
    case 'solid_light_grey':
      return { backgroundColor: '#E2E2E2' };
    case 'diagonal_hatch':
      return {
        backgroundColor: '#FFFFFF',
        backgroundImage:
          'repeating-linear-gradient(-45deg, #0A0A0A 0px, #0A0A0A 2px, #FFFFFF 2px, #FFFFFF 6px)',
      };
    case 'cross_hatch':
      return {
        backgroundColor: '#FFFFFF',
        backgroundImage:
          'repeating-linear-gradient(45deg, #0A0A0A 0px, #0A0A0A 1.5px, transparent 1.5px, transparent 6px), repeating-linear-gradient(-45deg, #0A0A0A 0px, #0A0A0A 1.5px, #FFFFFF 1.5px, #FFFFFF 6px)',
      };
    case 'dots':
      return {
        backgroundColor: '#FFFFFF',
        backgroundImage: 'radial-gradient(#0A0A0A 1.4px, transparent 1.4px)',
        backgroundSize: '6px 6px',
      };
    case 'horizontal_stripe':
      return {
        backgroundColor: '#FFFFFF',
        backgroundImage:
          'repeating-linear-gradient(0deg, #0A0A0A 0px, #0A0A0A 2px, #FFFFFF 2px, #FFFFFF 6px)',
      };
  }
}
