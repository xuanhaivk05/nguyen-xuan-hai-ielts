import type { ProcessSpec, ProcessSpecConnector, ProcessSpecStage } from '@/types/contracts';

export const PROCESS_VIEWBOX_W = 1200;
export const PROCESS_VIEWBOX_H = 800;
export const DESKTOP_MIN_SVG_WIDTH_PX = 720;

export const STAGE_LABEL_FONT_SIZE = 23;
export const AUX_LABEL_FONT_SIZE = 22;

export const STAGE_ICON_W = 96;
export const STAGE_ICON_H = 74;

export interface Point2D {
  x: number;
  y: number;
}

export interface BoundingBox2D {
  id: string;
  kind: 'stage_icon' | 'stage_step_badge' | 'stage_label' | 'callout' | 'connector_label';
  ownerId: string;
  text?: string;
  fontSize?: number;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface Segment2D {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface ComputedStageLayout {
  stage: ProcessSpecStage;
  stepNumber: number;
  cx: number;
  cy: number;
  iconBox: BoundingBox2D;
  stepBadgeBox?: BoundingBox2D;
  labelLines: string[];
  labelBox: BoundingBox2D;
  topEnvelopeY: number;
  bottomEnvelopeY: number;
  leftEnvelopeX: number;
  rightEnvelopeX: number;
}

export interface ComputedCalloutLayout {
  id: string;
  stageId: string;
  text: string;
  placement: 'top' | 'bottom' | 'left' | 'right';
  box: BoundingBox2D;
  anchorPoint: Point2D;
  stageEdgePoint: Point2D;
}

export interface ComputedConnectorLayout {
  id: string;
  connector: ProcessSpecConnector;
  points: Point2D[];
  segments: Segment2D[];
  svgPath: string;
  labelBox?: BoundingBox2D;
}

export interface ComputedProcessLayout {
  viewBoxWidth: number;
  viewBoxHeight: number;
  stages: ComputedStageLayout[];
  callouts: ComputedCalloutLayout[];
  connectors: ComputedConnectorLayout[];
  allTextBoxes: BoundingBox2D[];
  allObstacleBoxes: BoundingBox2D[];
}

export function colToSvgX(col: number): number {
  return Math.round((92 + (col - 1) * 92.4) * 10) / 10;
}

export function rowToSvgY(row: number): number {
  return Math.round((96 + (row - 1) * 86) * 10) / 10;
}

export function countLabelWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).filter(Boolean).length;
}

export function wrapStageLabelLines(label: string, maxCharsPerLine = 15): string[] {
  const words = label.trim().split(/\s+/).filter(Boolean);
  if (words.length <= 1 || label.trim().length <= maxCharsPerLine) {
    return [label.trim()];
  }

  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= maxCharsPerLine || !current) {
      current = candidate;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);

  if (lines.length <= 2) return lines;
  return [lines[0]!, lines.slice(1).join(' ')];
}

export function boxesOverlap(a: BoundingBox2D, b: BoundingBox2D, padding = 0): boolean {
  return !(
    a.x2 + padding <= b.x1 ||
    b.x2 + padding <= a.x1 ||
    a.y2 + padding <= b.y1 ||
    b.y2 + padding <= a.y1
  );
}

function pointInBox(px: number, py: number, box: BoundingBox2D, pad = 0): boolean {
  return px >= box.x1 - pad && px <= box.x2 + pad && py >= box.y1 - pad && py <= box.y2 + pad;
}

function segmentsProperlyOrCollinearlyIntersect(
  ax1: number,
  ay1: number,
  ax2: number,
  ay2: number,
  bx1: number,
  by1: number,
  bx2: number,
  by2: number,
): boolean {
  const minAx = Math.min(ax1, ax2);
  const maxAx = Math.max(ax1, ax2);
  const minAy = Math.min(ay1, ay2);
  const maxAy = Math.max(ay1, ay2);
  const minBx = Math.min(bx1, bx2);
  const maxBx = Math.max(bx1, bx2);
  const minBy = Math.min(by1, by2);
  const maxBy = Math.max(by1, by2);

  if (maxAx < minBx || maxBx < minAx || maxAy < minBy || maxBy < minAy) {
    return false;
  }

  const cross = (ux: number, uy: number, vx: number, vy: number) => ux * vy - uy * vx;
  const d1 = cross(bx2 - bx1, by2 - by1, ax1 - bx1, ay1 - by1);
  const d2 = cross(bx2 - bx1, by2 - by1, ax2 - bx1, ay2 - by1);
  const d3 = cross(ax2 - ax1, ay2 - ay1, bx1 - ax1, by1 - ay1);
  const d4 = cross(ax2 - ax1, ay2 - ay1, bx2 - ax1, by2 - ay1);

  const eps = 1e-6;
  if (
    ((d1 > eps && d2 < -eps) || (d1 < -eps && d2 > eps)) &&
    ((d3 > eps && d4 < -eps) || (d3 < -eps && d4 > eps))
  ) {
    return true;
  }

  const onSeg = (px: number, py: number, qx1: number, qy1: number, qx2: number, qy2: number) =>
    px >= Math.min(qx1, qx2) - eps &&
    px <= Math.max(qx1, qx2) + eps &&
    py >= Math.min(qy1, qy2) - eps &&
    py <= Math.max(qy1, qy2) + eps;

  if (Math.abs(d1) <= eps && onSeg(ax1, ay1, bx1, by1, bx2, by2)) return true;
  if (Math.abs(d2) <= eps && onSeg(ax2, ay2, bx1, by1, bx2, by2)) return true;
  if (Math.abs(d3) <= eps && onSeg(bx1, by1, ax1, ay1, ax2, ay2)) return true;
  if (Math.abs(d4) <= eps && onSeg(bx2, by2, ax1, ay1, ax2, ay2)) return true;

  return false;
}

export function segmentIntersectsBox(seg: Segment2D, box: BoundingBox2D, pad = 0): boolean {
  const expanded: BoundingBox2D = {
    ...box,
    x1: box.x1 - pad,
    y1: box.y1 - pad,
    x2: box.x2 + pad,
    y2: box.y2 + pad,
  };

  if (pointInBox(seg.x1, seg.y1, expanded, 0) || pointInBox(seg.x2, seg.y2, expanded, 0)) {
    return true;
  }

  const edges: [number, number, number, number][] = [
    [expanded.x1, expanded.y1, expanded.x2, expanded.y1],
    [expanded.x2, expanded.y1, expanded.x2, expanded.y2],
    [expanded.x2, expanded.y2, expanded.x1, expanded.y2],
    [expanded.x1, expanded.y2, expanded.x1, expanded.y1],
  ];

  return edges.some(([ex1, ey1, ex2, ey2]) =>
    segmentsProperlyOrCollinearlyIntersect(seg.x1, seg.y1, seg.x2, seg.y2, ex1, ey1, ex2, ey2),
  );
}

function pointsToSegments(points: Point2D[]): Segment2D[] {
  const cleaned: Point2D[] = [];
  for (const pt of points) {
    const prev = cleaned[cleaned.length - 1];
    if (!prev || Math.hypot(pt.x - prev.x, pt.y - prev.y) > 0.5) {
      cleaned.push(pt);
    }
  }
  const segs: Segment2D[] = [];
  for (let i = 0; i < cleaned.length - 1; i++) {
    const a = cleaned[i]!;
    const b = cleaned[i + 1]!;
    segs.push({ x1: a.x, y1: a.y, x2: b.x, y2: b.y });
  }
  return segs;
}

function buildRoundedSvgPath(points: Point2D[], radius: number): string {
  const cleaned: Point2D[] = [];
  for (const pt of points) {
    const prev = cleaned[cleaned.length - 1];
    if (!prev || Math.hypot(pt.x - prev.x, pt.y - prev.y) > 0.5) {
      cleaned.push(pt);
    }
  }
  if (cleaned.length === 0) return '';
  if (cleaned.length === 1) return `M ${cleaned[0]!.x} ${cleaned[0]!.y}`;
  if (cleaned.length === 2 || radius <= 0) {
    return cleaned.map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');
  }

  let d = `M ${cleaned[0]!.x} ${cleaned[0]!.y}`;
  for (let i = 1; i < cleaned.length - 1; i++) {
    const prev = cleaned[i - 1]!;
    const curr = cleaned[i]!;
    const next = cleaned[i + 1]!;

    const lenIn = Math.hypot(curr.x - prev.x, curr.y - prev.y);
    const lenOut = Math.hypot(next.x - curr.x, next.y - curr.y);
    const r = Math.min(radius, lenIn * 0.42, lenOut * 0.42);

    if (r < 1.5) {
      d += ` L ${curr.x} ${curr.y}`;
      continue;
    }

    const inX = curr.x - ((curr.x - prev.x) / lenIn) * r;
    const inY = curr.y - ((curr.y - prev.y) / lenIn) * r;
    const outX = curr.x + ((next.x - curr.x) / lenOut) * r;
    const outY = curr.y + ((next.y - curr.y) / lenOut) * r;

    d += ` L ${Math.round(inX * 10) / 10} ${Math.round(inY * 10) / 10} Q ${curr.x} ${curr.y} ${Math.round(outX * 10) / 10} ${Math.round(outY * 10) / 10}`;
  }

  const last = cleaned[cleaned.length - 1]!;
  d += ` L ${last.x} ${last.y}`;
  return d;
}

export function computeProcessLayout(spec: ProcessSpec): ComputedProcessLayout {
  const stages: ComputedStageLayout[] = spec.stages.map((stage, idx) => {
    const cx = colToSvgX(stage.col);
    const cy = rowToSvgY(stage.row);
    const stepNumber = idx + 1;

    const iconBox: BoundingBox2D = {
      id: `icon-${stage.id}`,
      kind: 'stage_icon',
      ownerId: stage.id,
      x1: cx - STAGE_ICON_W / 2,
      y1: cy - STAGE_ICON_H / 2,
      x2: cx + STAGE_ICON_W / 2,
      y2: cy + STAGE_ICON_H / 2,
    };

    const stepBadgeBox: BoundingBox2D | undefined = spec.numbered
      ? {
          id: `step-${stage.id}`,
          kind: 'stage_step_badge',
          ownerId: stage.id,
          text: String(stepNumber),
          fontSize: AUX_LABEL_FONT_SIZE,
          x1: cx - STAGE_ICON_W / 2 - 6,
          y1: cy - STAGE_ICON_H / 2 - 8,
          x2: cx - STAGE_ICON_W / 2 + 26,
          y2: cy - STAGE_ICON_H / 2 + 20,
        }
      : undefined;

    const labelLines = wrapStageLabelLines(stage.label, 15);
    const maxLineChars = Math.max(...labelLines.map((l) => l.length));
    const labelW = Math.max(88, Math.round(maxLineChars * 11.8 + 18));
    const labelH = labelLines.length === 1 ? 30 : 54;

    const labelBox: BoundingBox2D = {
      id: `label-${stage.id}`,
      kind: 'stage_label',
      ownerId: stage.id,
      text: stage.label,
      fontSize: STAGE_LABEL_FONT_SIZE,
      x1: Math.round((cx - labelW / 2) * 10) / 10,
      y1: cy + 43,
      x2: Math.round((cx + labelW / 2) * 10) / 10,
      y2: cy + 43 + labelH,
    };

    return {
      stage,
      stepNumber,
      cx,
      cy,
      iconBox,
      stepBadgeBox,
      labelLines,
      labelBox,
      topEnvelopeY: stepBadgeBox ? Math.min(iconBox.y1, stepBadgeBox.y1) : iconBox.y1,
      bottomEnvelopeY: labelBox.y2,
      leftEnvelopeX: stepBadgeBox ? Math.min(iconBox.x1, stepBadgeBox.x1) : iconBox.x1,
      rightEnvelopeX: iconBox.x2,
    };
  });

  const stageById = new Map<string, ComputedStageLayout>(stages.map((s) => [s.stage.id, s]));

  // Compute callouts and expand stage envelopes accordingly
  const callouts: ComputedCalloutLayout[] = (spec.callouts ?? []).map((callout, idx) => {
    const host = stageById.get(callout.stageId);
    if (!host) {
      throw new Error(`Callout references unknown stageId "${callout.stageId}".`);
    }
    const placement = callout.placement ?? 'top';
    const pillW = Math.max(76, Math.round(callout.text.length * 11.4 + 24));
    const pillH = 30;

    let x1 = host.cx - pillW / 2;
    let y1 = host.topEnvelopeY - 10 - pillH;
    let anchorPoint: Point2D = { x: host.cx, y: host.topEnvelopeY - 10 };
    let stageEdgePoint: Point2D = { x: host.cx, y: host.iconBox.y1 };

    if (placement === 'bottom') {
      x1 = host.cx - pillW / 2;
      y1 = host.labelBox.y2 + 8;
      anchorPoint = { x: host.cx, y: y1 };
      stageEdgePoint = { x: host.cx, y: host.labelBox.y2 + 2 };
    } else if (placement === 'left') {
      x1 = host.leftEnvelopeX - 10 - pillW;
      y1 = host.cy - pillH / 2;
      anchorPoint = { x: x1 + pillW, y: host.cy };
      stageEdgePoint = { x: host.iconBox.x1, y: host.cy };
    } else if (placement === 'right') {
      x1 = host.rightEnvelopeX + 10;
      y1 = host.cy - pillH / 2;
      anchorPoint = { x: x1, y: host.cy };
      stageEdgePoint = { x: host.iconBox.x2, y: host.cy };
    }

    // Clamp cleanly inside viewBox margins
    x1 = Math.max(16, Math.min(PROCESS_VIEWBOX_W - pillW - 16, x1));
    y1 = Math.max(12, Math.min(PROCESS_VIEWBOX_H - pillH - 12, y1));

    const box: BoundingBox2D = {
      id: `callout-${callout.stageId}-${idx}`,
      kind: 'callout',
      ownerId: callout.stageId,
      text: callout.text,
      fontSize: AUX_LABEL_FONT_SIZE,
      x1: Math.round(x1 * 10) / 10,
      y1: Math.round(y1 * 10) / 10,
      x2: Math.round((x1 + pillW) * 10) / 10,
      y2: Math.round((y1 + pillH) * 10) / 10,
    };

    if (placement === 'top') host.topEnvelopeY = Math.min(host.topEnvelopeY, box.y1);
    if (placement === 'bottom') host.bottomEnvelopeY = Math.max(host.bottomEnvelopeY, box.y2);
    if (placement === 'left') host.leftEnvelopeX = Math.min(host.leftEnvelopeX, box.x1);
    if (placement === 'right') host.rightEnvelopeX = Math.max(host.rightEnvelopeX, box.x2);

    return {
      id: box.id,
      stageId: callout.stageId,
      text: callout.text,
      placement,
      box,
      anchorPoint,
      stageEdgePoint,
    };
  });

  const staticObstacles: BoundingBox2D[] = [
    ...stages.map((s) => s.iconBox),
    ...stages.flatMap((s) => (s.stepBadgeBox ? [s.stepBadgeBox] : [])),
    ...stages.map((s) => s.labelBox),
    ...callouts.map((c) => c.box),
  ];

  const placedConnectorLabelBoxes: BoundingBox2D[] = [];

  const connectors: ComputedConnectorLayout[] = spec.connectors.map((conn, idx) => {
    const fromStage = stageById.get(conn.from);
    const toStage = stageById.get(conn.to);
    if (!fromStage || !toStage) {
      throw new Error(
        `Connector #${idx} references invalid stage IDs: "${conn.from}" -> "${conn.to}".`,
      );
    }

    const candidates = generateCandidateRoutes(fromStage, toStage, conn.route);
    const obstaclesForConn = [...staticObstacles, ...placedConnectorLabelBoxes];

    let bestPoints = candidates[0]!;
    let bestPenalty = Number.POSITIVE_INFINITY;

    for (const pts of candidates) {
      const segs = pointsToSegments(pts);
      let collisions = 0;

      for (const seg of segs) {
        for (const obs of obstaclesForConn) {
          // Stage icon/step badge of immediate endpoint is allowed within 1px of port,
          // UNLESS it is a text label or callout — text boxes must NEVER be intersected!
          const isEndpointIcon =
            (obs.kind === 'stage_icon' || obs.kind === 'stage_step_badge') &&
            (obs.ownerId === conn.from || obs.ownerId === conn.to);

          if (isEndpointIcon) {
            if (segmentIntersectsBox(seg, obs, -2)) {
              collisions += 1;
            }
          } else if (segmentIntersectsBox(seg, obs, 3)) {
            collisions += 1;
          }
        }
      }

      const length = segs.reduce((acc, s) => acc + Math.hypot(s.x2 - s.x1, s.y2 - s.y1), 0);
      const bends = Math.max(0, segs.length - 1);
      const penalty = collisions * 1_000_000 + bends * 140 + length;

      if (penalty < bestPenalty) {
        bestPenalty = penalty;
        bestPoints = pts;
      }
    }

    const segments = pointsToSegments(bestPoints);
    const cornerRadius = conn.route === 'curve' ? 28 : conn.route === 'elbow' ? 10 : 0;
    const svgPath = buildRoundedSvgPath(bestPoints, cornerRadius);

    let labelBox: BoundingBox2D | undefined;
    if (conn.label && segments.length > 0) {
      // Pick the longest segment to host the connector label pill
      const sortedSegs = [...segments].sort(
        (a, b) => Math.hypot(b.x2 - b.x1, b.y2 - b.y1) - Math.hypot(a.x2 - a.x1, a.y2 - a.y1),
      );
      const targetSeg = sortedSegs[0]!;
      const pillW = Math.max(68, Math.round(conn.label.length * 11.2 + 22));
      const pillH = 28;

      const tCandidates = [0.5, 0.38, 0.62];
      const isHorizontal = Math.abs(targetSeg.y2 - targetSeg.y1) < 2;
      const offsetCandidates = isHorizontal ? [-22, -56] : [0];

      outerSearch: for (const offsetY of offsetCandidates) {
        for (const t of tCandidates) {
          const mx = targetSeg.x1 + (targetSeg.x2 - targetSeg.x1) * t;
          const my = targetSeg.y1 + (targetSeg.y2 - targetSeg.y1) * t;
          const candidateBox: BoundingBox2D = {
            id: `conn-label-${idx}`,
            kind: 'connector_label',
            ownerId: `conn-${idx}`,
            text: conn.label,
            fontSize: AUX_LABEL_FONT_SIZE,
            x1: Math.round((mx - pillW / 2) * 10) / 10,
            y1: Math.round((my + offsetY - pillH / 2) * 10) / 10,
            x2: Math.round((mx + pillW / 2) * 10) / 10,
            y2: Math.round((my + offsetY + pillH / 2) * 10) / 10,
          };

          const overlapsAny = obstaclesForConn.some((obs) => boxesOverlap(candidateBox, obs, 3));
          if (!overlapsAny) {
            labelBox = candidateBox;
            break outerSearch;
          }
        }
      }

      if (!labelBox) {
        const mx = (targetSeg.x1 + targetSeg.x2) / 2;
        const my = (targetSeg.y1 + targetSeg.y2) / 2 - 20;
        labelBox = {
          id: `conn-label-${idx}`,
          kind: 'connector_label',
          ownerId: `conn-${idx}`,
          text: conn.label,
          fontSize: AUX_LABEL_FONT_SIZE,
          x1: Math.round((mx - pillW / 2) * 10) / 10,
          y1: Math.round((my - pillH / 2) * 10) / 10,
          x2: Math.round((mx + pillW / 2) * 10) / 10,
          y2: Math.round((my + pillH / 2) * 10) / 10,
        };
      }

      placedConnectorLabelBoxes.push(labelBox);
    }

    return {
      id: `conn-${idx}`,
      connector: conn,
      points: bestPoints,
      segments,
      svgPath,
      labelBox,
    };
  });

  const allTextBoxes: BoundingBox2D[] = [
    ...stages.flatMap((s) => (s.stepBadgeBox ? [s.stepBadgeBox] : [])),
    ...stages.map((s) => s.labelBox),
    ...callouts.map((c) => c.box),
    ...placedConnectorLabelBoxes,
  ];

  const allObstacleBoxes: BoundingBox2D[] = [...staticObstacles, ...placedConnectorLabelBoxes];

  return {
    viewBoxWidth: PROCESS_VIEWBOX_W,
    viewBoxHeight: PROCESS_VIEWBOX_H,
    stages,
    callouts,
    connectors,
    allTextBoxes,
    allObstacleBoxes,
  };
}

function generateCandidateRoutes(
  a: ComputedStageLayout,
  b: ComputedStageLayout,
  preferredRoute: ProcessSpecConnector['route'],
): Point2D[][] {
  const padOut = 6;
  const padIn = 8;

  const aRight: Point2D = { x: a.rightEnvelopeX + padOut, y: a.cy };
  const aLeft: Point2D = { x: a.leftEnvelopeX - padOut, y: a.cy };
  const aTop: Point2D = { x: a.cx, y: a.topEnvelopeY - padOut };
  const aBottom: Point2D = { x: a.cx, y: a.bottomEnvelopeY + padOut };

  const bRight: Point2D = { x: b.rightEnvelopeX + padIn, y: b.cy };
  const bLeft: Point2D = { x: b.leftEnvelopeX - padIn, y: b.cy };
  const bTop: Point2D = { x: b.cx, y: b.topEnvelopeY - padIn };
  const bBottom: Point2D = { x: b.cx, y: b.bottomEnvelopeY + padIn };

  const routes: Point2D[][] = [];

  // 1. Same row
  if (a.stage.row === b.stage.row) {
    if (b.cx > a.cx) {
      routes.push([aRight, bLeft]);
    } else {
      routes.push([aLeft, bRight]);
    }
    const overY = Math.max(20, Math.min(aTop.y, bTop.y) - 24);
    const underY = Math.min(776, Math.max(aBottom.y, bBottom.y) + 28);
    routes.push([aTop, { x: a.cx, y: overY }, { x: b.cx, y: overY }, bTop]);
    routes.push([aBottom, { x: a.cx, y: underY }, { x: b.cx, y: underY }, bBottom]);
  }

  // 2. Same column
  if (a.stage.col === b.stage.col) {
    if (b.cy > a.cy) {
      routes.push([aBottom, bTop]);
    } else {
      routes.push([aTop, bBottom]);
    }
    routes.push([aLeft, { x: 28, y: a.cy }, { x: 28, y: b.cy }, bLeft]);
    routes.push([aRight, { x: 1172, y: a.cy }, { x: 1172, y: b.cy }, bRight]);
  }

  // 3. Different row & different column
  if (a.stage.row !== b.stage.row && a.stage.col !== b.stage.col) {
    const hStart = b.cx > a.cx ? aRight : aLeft;
    const hEnd = b.cx > a.cx ? bLeft : bRight;
    const vStart = b.cy > a.cy ? aBottom : aTop;
    const vEnd = b.cy > a.cy ? bTop : bBottom;

    // L-bends
    if (preferredRoute === 'curve') {
      routes.push([hStart, { x: vEnd.x, y: hStart.y }, vEnd]);
      routes.push([vStart, { x: vStart.x, y: hEnd.y }, hEnd]);
    } else {
      routes.push([vStart, { x: vStart.x, y: hEnd.y }, hEnd]);
      routes.push([hStart, { x: vEnd.x, y: hStart.y }, vEnd]);
    }

    // Z-corridor between A's bottom and B's top (or vice versa)
    if (b.cy > a.cy && bTop.y > aBottom.y + 12) {
      const midY = Math.round(((aBottom.y + bTop.y) / 2) * 10) / 10;
      routes.push([aBottom, { x: a.cx, y: midY }, { x: b.cx, y: midY }, bTop]);
    } else if (b.cy < a.cy && aTop.y > bBottom.y + 12) {
      const midY = Math.round(((bBottom.y + aTop.y) / 2) * 10) / 10;
      routes.push([aTop, { x: a.cx, y: midY }, { x: b.cx, y: midY }, bBottom]);
    }

    // Mid-X horizontal Z-corridor
    const midX = Math.round(((hStart.x + hEnd.x) / 2) * 10) / 10;
    routes.push([hStart, { x: midX, y: a.cy }, { x: midX, y: b.cy }, hEnd]);
  }

  // 4. Outer perimeter gutters (guaranteed clear return paths for cycles)
  routes.push([aBottom, { x: a.cx, y: 768 }, { x: 28, y: 768 }, { x: 28, y: b.cy }, bLeft]);
  routes.push([aLeft, { x: 28, y: a.cy }, { x: 28, y: b.cy }, bLeft]);
  routes.push([aBottom, { x: a.cx, y: 768 }, { x: b.cx, y: 768 }, bBottom]);
  routes.push([
    aRight,
    { x: 1172, y: a.cy },
    { x: 1172, y: 768 },
    { x: 28, y: 768 },
    { x: 28, y: b.cy },
    bLeft,
  ]);
  routes.push([aTop, { x: a.cx, y: 22 }, { x: b.cx, y: 22 }, bTop]);

  return routes;
}
