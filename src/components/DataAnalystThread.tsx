import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { SectionId } from './NavigationHeader';
import {
  ALL_FIGURES,
  scaleFigure,
  normalizeVec,
  Vec2,
} from './threadFigures';

/**
 * DataAnalystThread - Continuous 2px Vermillion SVG thread.
 *
 * Requirements:
 * - Pure cubic Bézier curves (C commands) across all pieces - zero L commands.
 * - Tangent continuity at every figure entry and exit.
 * - Smooth S-curves along margins (amplitude >= 4% length, min 24px).
 * - Work timeline: 12px catenary waves between milestones with horizontal tangents.
 * - Work exit: moves forward & down into right margin without looping back.
 * - Skills: stays in margin, never crosses the legend horizontally.
 * - Contact: clean circle with rounded checkmark inside.
 * - Monotonic scroll mapping (400 samples per section) with rAF direct DOM writes.
 * - Debug mode (?thread-debug=1) logs turn angles, minimum radius, and renders blue debug markers.
 */

const THREAD_COLOR = '#ff3e00';
const SAMPLES_PER_SECTION = 36;
const THREAD_INTRO_MS = 1900;
const THREAD_RESTORE_MIN_MS = 900;
const THREAD_RESTORE_MAX_MS = 1800;
const HOME_ENTRY_WAIT_MS = 350;

const CONTACT_FIGURE = {
  widthPct: 0.76,
  maxWidth: 1200,
  bleedLeftPct: -0.02,
  rotateDeg: -3,
  overText: false,
} as const;

interface Point {
  x: number;
  y: number;
}

interface ThreadPiece {
  id: string;
  section: string;
  d: string;
  opacity: number;
  rail?: boolean;
  nodes?: Point[];
}

interface SecBounds {
  id: string;
  top: number;
  bottom: number;
  contentTop: number;
  contentBottom: number;
  contentLeft: number;
  contentRight: number;
  mlX: number;
  mrX: number;
}

const SECTION_ORDER = [
  'hero-section',
  'work-section',
  'projects-section',
  'skills-section',
  'about-section',
  'sql-section',
  'contact-section',
];

const round1 = (v: number) => Math.round(v * 10) / 10;

/**
 * Builds a smooth cubic Bézier S-connector between two anchored points with tangents.
 * Guarantees handle lengths between 25% and 45% of chord and amplitude >= 24px.
 */
function buildCubicConnector(
  p0: Point,
  t0: Vec2,
  p1: Point,
  t1: Vec2,
  marginSign = 1
): string {
  const dx = p1.x - p0.x;
  const dy = p1.y - p0.y;
  const L = Math.hypot(dx, dy);

  if (L < 32) {
    const h = L * 0.35;
    const cp1x = round1(p0.x + t0.x * h);
    const cp1y = round1(p0.y + t0.y * h);
    const cp2x = round1(p1.x - t1.x * h);
    const cp2y = round1(p1.y - t1.y * h);
    return `C ${cp1x} ${cp1y}, ${cp2x} ${cp2y}, ${round1(p1.x)} ${round1(p1.y)}`;
  }

  // Smooth S-curve with amplitude >= 24px and >= 4.5% of chord
  const amp = Math.max(24, 0.045 * L) * marginSign;
  const nx = -dy / L;
  const ny = dx / L;

  const midX = p0.x + dx * 0.5 + nx * amp;
  const midY = p0.y + dy * 0.5 + ny * amp;
  const tMid = normalizeVec({ x: dx, y: dy });

  const L1 = Math.hypot(midX - p0.x, midY - p0.y);
  const h0 = L1 * 0.35;
  const hMid0 = L1 * 0.35;
  const cp1x = round1(p0.x + t0.x * h0);
  const cp1y = round1(p0.y + t0.y * h0);
  const cp2x = round1(midX - tMid.x * hMid0);
  const cp2y = round1(midY - tMid.y * hMid0);

  const L2 = Math.hypot(p1.x - midX, p1.y - midY);
  const hMid1 = L2 * 0.35;
  const h1 = L2 * 0.35;
  const cp3x = round1(midX + tMid.x * hMid1);
  const cp3y = round1(midY + tMid.y * hMid1);
  const cp4x = round1(p1.x - t1.x * h1);
  const cp4y = round1(p1.y - t1.y * h1);

  return (
    `C ${cp1x} ${cp1y}, ${cp2x} ${cp2y}, ${round1(midX)} ${round1(midY)} ` +
    `C ${cp3x} ${cp3y}, ${cp4x} ${cp4y}, ${round1(p1.x)} ${round1(p1.y)}`
  );
}

/** Suspended catenary between two work milestone nodes with horizontal tangents */
function catenarySegment(pA: Point, pB: Point, amp = 12): string {
  const dx = pB.x - pA.x;
  const midX = (pA.x + pB.x) / 2;
  const midY = (pA.y + pB.y) / 2 + amp;
  const k = (dx / 2) * 0.42;

  const cp1x = round1(pA.x + k);
  const cp1y = round1(pA.y);
  const cp2x = round1(midX - k);
  const cp2y = round1(midY);

  const cp3x = round1(midX + k);
  const cp3y = round1(midY);
  const cp4x = round1(pB.x - k);
  const cp4y = round1(pB.y);

  return (
    `C ${cp1x} ${cp1y}, ${cp2x} ${cp2y}, ${round1(midX)} ${round1(midY)} ` +
    `C ${cp3x} ${cp3y}, ${cp4x} ${cp4y}, ${round1(pB.x)} ${round1(pB.y)}`
  );
}

/**
 * Smooth vertical S-curve segment between two waypoints with vertical tangents.
 */
function smoothMarginSegment(p0: Point, p1: Point): string {
  const dy = p1.y - p0.y;
  const h = Math.max(24, dy * 0.45);
  return (
    `C ${p0.x} ${round1(p0.y + h)}, ` +
    `${p1.x} ${round1(p1.y - h)}, ` +
    `${p1.x} ${p1.y}`
  );
}

/**
 * Smoothly sweeps horizontally across a section boundary (between empty padding)
 * from p0 (vertical tangent down) to p1 (vertical tangent down) on the opposite margin,
 * with a natural flowing S-wave so it never looks like a ruler-straight line.
 */
function buildBoundaryCrossSweep(p0: Point, p1: Point, boundaryY: number): string {
  const dx = p1.x - p0.x;
  const dir = dx >= 0 ? 1 : -1;
  const span = Math.max(120, Math.abs(dx));
  const turnOffset = Math.min(110, Math.max(40, span * 0.14));

  const baseY = Math.max(p0.y + 22, boundaryY + 16);
  const crossStart: Point = { x: round1(p0.x + dir * turnOffset), y: round1(baseY) };
  const crossEnd: Point = { x: round1(p1.x - dir * turnOffset), y: round1(baseY + 12) };

  const sweepDx = crossEnd.x - crossStart.x;
  const w1: Point = { x: round1(crossStart.x + sweepDx * 0.34), y: round1(baseY + 34) };
  const w2: Point = { x: round1(crossStart.x + sweepDx * 0.68), y: round1(baseY - 4) };

  const dyEntry = crossStart.y - p0.y;
  const dxEntry = Math.abs(crossStart.x - p0.x);
  const cTurnIn =
    `C ${p0.x} ${round1(p0.y + dyEntry * 0.65)}, ` +
    `${round1(crossStart.x - dir * dxEntry * 0.65)} ${crossStart.y}, ` +
    `${crossStart.x} ${crossStart.y}`;

  // Flowing 3-segment S-wave across the gap (strictly within baseY-4 .. baseY+34)
  const seg1Span = Math.abs(w1.x - crossStart.x) * 0.45;
  const seg2Span = Math.abs(w2.x - w1.x) * 0.45;
  const seg3Span = Math.abs(crossEnd.x - w2.x) * 0.45;
  const cSweep =
    `C ${round1(crossStart.x + dir * seg1Span)} ${crossStart.y}, ${round1(w1.x - dir * seg1Span)} ${w1.y}, ${w1.x} ${w1.y} ` +
    `C ${round1(w1.x + dir * seg2Span)} ${w1.y}, ${round1(w2.x - dir * seg2Span)} ${w2.y}, ${w2.x} ${w2.y} ` +
    `C ${round1(w2.x + dir * seg3Span)} ${w2.y}, ${round1(crossEnd.x - dir * seg3Span)} ${crossEnd.y}, ${crossEnd.x} ${crossEnd.y}`;

  const targetY = Math.max(p1.y, baseY + 58);
  const dxExit = Math.abs(p1.x - crossEnd.x);
  const dyExit = targetY - crossEnd.y;
  const cTurnDown =
    `C ${round1(crossEnd.x + dir * dxExit * 0.65)} ${crossEnd.y}, ` +
    `${p1.x} ${round1(targetY - dyExit * 0.65)}, ` +
    `${p1.x} ${round1(targetY)}`;

  return `${cTurnIn} ${cSweep} ${cTurnDown}`;
}

/**
 * Builds the complete thread route across all sections.
 */
function buildThread(
  W: number,
  H: number,
  sy: number
): {
  pieces: ThreadPiece[];
  homeStart: Point;
  contactTailD: string;
  debugAnchors: { name: string; point: Point; tangent?: Vec2 }[];
} {
  const pieces: ThreadPiece[] = [];
  const debugAnchors: { name: string; point: Point; tangent?: Vec2 }[] = [];

  // 1. Measure section bounding rects
  const bounds: Record<string, SecBounds> = {};
  for (const id of SECTION_ORDER) {
    const el = document.getElementById(id);
    if (!el) continue;
    const r = el.getBoundingClientRect();
    const contentEl = el.querySelector('[data-thread-content]') as HTMLElement | null;
    const cr = contentEl ? contentEl.getBoundingClientRect() : null;

    const estContentW = Math.min(W - 64, 1280);
    const estLeft = Math.max(0, (W - estContentW) / 2);
    const estRight = Math.min(W, estLeft + estContentW);

    const cLeft = cr ? cr.left : estLeft;
    const cRight = cr ? cr.right : estRight;
    const leftMargin = Math.max(0, cLeft);
    const rightMargin = Math.max(0, W - cRight);

    bounds[id] = {
      id,
      top: r.top + sy,
      bottom: r.bottom + sy,
      contentTop: (cr ? cr.top : r.top) + sy,
      contentBottom: (cr ? cr.bottom : r.bottom) + sy,
      contentLeft: cLeft,
      contentRight: cRight,
      mlX: leftMargin < 56 ? 16 : cLeft / 2,
      mrX: rightMargin < 56 ? W - 16 : cRight + rightMargin / 2,
    };
  }

  const heroB = bounds['hero-section'] || { top: 0, bottom: H, mlX: 40, mrX: W - 40 };
  const workB = bounds['work-section'] || { top: H, bottom: H * 2, mlX: 40, mrX: W - 40 };
  const projB = bounds['projects-section'] || { top: H * 2, bottom: H * 3, mlX: 40, mrX: W - 40 };
  const skillsB = bounds['skills-section'] || { top: H * 3, bottom: H * 4, mlX: 40, mrX: W - 40 };
  const aboutB = bounds['about-section'] || { top: H * 4, bottom: H * 5, mlX: 40, mrX: W - 40 };
  const sqlB = bounds['sql-section'] || { top: H * 5, bottom: H * 6, mlX: 40, mrX: W - 40 };
  const contactB = bounds['contact-section'] || { top: H * 6, bottom: H * 7, mlX: 40, mrX: W - 40 };

  // Origin: culminating node from HomePage chart (measure the circle, plus START label & tallest bar)
  const startAnchorEl = document.querySelector('[data-thread-anchor="home-start"]');
  let homeStart: Point = { x: W * 0.72, y: heroB.top + H * 0.28 };
  let startLabelBounds = { left: homeStart.x - 24, right: homeStart.x + 24, top: homeStart.y + 12, bottom: homeStart.y + 34 };
  let chartBarsRight = 0;

  if (startAnchorEl) {
    const circles = startAnchorEl.querySelectorAll('circle');
    const circleEl = circles[1] || circles[0] || startAnchorEl;
    const ar = circleEl.getBoundingClientRect();
    homeStart = {
      x: round1(ar.left + ar.width / 2),
      y: round1(ar.top + sy + ar.height / 2),
    };

    const labelEl = startAnchorEl.querySelector('text');
    if (labelEl) {
      const lr = labelEl.getBoundingClientRect();
      startLabelBounds = {
        left: lr.left - 8,
        right: lr.right + 8,
        top: lr.top + sy - 8,
        bottom: lr.bottom + sy + 8,
      };
    }

    const heroSvg = startAnchorEl.closest('svg');
    if (heroSvg) {
      const rects = heroSvg.querySelectorAll('rect');
      rects.forEach((rectEl) => {
        const rr = rectEl.getBoundingClientRect();
        if (rr.right > chartBarsRight) chartBarsRight = rr.right;
      });
    }
  }
  debugAnchors.push({ name: 'home-start', point: homeStart, tangent: { x: 1, y: 0 } });

  /* ===================== SECTION 0: HOME ===================== */
  const infoStripEl = document.querySelector('#hero-section .border-t');
  const heroInfoTop = infoStripEl ? infoStripEl.getBoundingClientRect().top + sy : heroB.bottom - 140;

  const freeLeft = chartBarsRight > 0 ? round1(chartBarsRight + 16) : round1(homeStart.x - 40);
  const freeRight = W >= 1024 ? W - 46 : W - 16;
  const freeWidth = freeRight - freeLeft;

  const cylAreaTop = round1(Math.max(startLabelBounds.bottom + 24, heroB.top + H * 0.31));
  const cylAreaBottom = round1(heroInfoTop - 20);
  const availHeight = cylAreaBottom - cylAreaTop;

  const homeExitPoint: Point = {
    x: round1(Math.min(freeRight, Math.max(freeLeft + 24, heroB.mrX))),
    y: round1(Math.max(cylAreaTop + 170, heroB.bottom - 105)),
  };
  const homeExitTangent: Vec2 = { x: 0, y: 1 };

  // Smooth vertical S-curve helper with vertical tangents at both ends and >= 5% / >= 20px amplitude
  const buildVerticalSCurve = (p0: Point, p1: Point, dirSign = -1): string => {
    const dy = p1.y - p0.y;
    const len = Math.hypot(p1.x - p0.x, dy);
    const amp = Math.max(20, len * 0.065) * dirSign;
    const midX = round1(Math.max(freeLeft + 8, Math.min(freeRight, (p0.x + p1.x) / 2 + amp)));
    const midY = round1((p0.y + p1.y) / 2);
    const h1 = Math.max(24, (midY - p0.y) * 0.45);
    const h2 = Math.max(24, (p1.y - midY) * 0.45);
    return (
      `C ${p0.x} ${round1(p0.y + h1)}, ${midX} ${round1(midY - h1)}, ${midX} ${midY} ` +
      `C ${midX} ${round1(midY + h2)}, ${p1.x} ${round1(p1.y - h2)}, ${p1.x} ${p1.y}`
    );
  };

  let homePath: string;
  let homeNodes: Point[] = [];
  let homeFigExit: Point = homeStart;

  if (freeWidth >= 96 && availHeight >= 135) {
    // Fit cylinder width between 96 and 160 px inside freeWidth (viewBox cylinder is 100/120 of width)
    const maxZoneW = Math.min(freeWidth, 160 * 1.2);
    const zoneW = Math.max(96 * 1.15, maxZoneW);
    const zoneH = Math.min(availHeight, zoneW * (165 / 120));
    const zoneX = round1(freeLeft + (freeWidth - zoneW) / 2);
    const zoneY = round1(cylAreaTop);

    const homeFig = scaleFigure(ALL_FIGURES.home, { x: zoneX, y: zoneY, width: zoneW, height: zoneH }, 'center');
    homeFigExit = homeFig.exitPoint;
    homeNodes = homeFig.nodes;

    // Route around START label (+8px margin) on the outside right with a flowing organic S-curve into cylinder entry
    const clearRightX = round1(Math.min(W - 14, Math.max(homeStart.x + 36, startLabelBounds.right + 18)));
    const midRightY = round1(homeStart.y + 18);
    const dyApproach = Math.max(28, homeFig.entryPoint.y - midRightY);

    const dEntryAroundStart =
      `M ${homeStart.x} ${homeStart.y} ` +
      `C ${round1(homeStart.x + (clearRightX - homeStart.x) * 0.55)} ${round1(homeStart.y - 14)}, ` +
      `${clearRightX} ${round1(homeStart.y - 2)}, ` +
      `${clearRightX} ${midRightY} ` +
      `C ${clearRightX} ${round1(midRightY + dyApproach * 0.58)}, ` +
      `${homeFig.entryPoint.x} ${round1(homeFig.entryPoint.y - dyApproach * 0.58)}, ` +
      `${homeFig.entryPoint.x} ${homeFig.entryPoint.y}`;

    const sCurveEnd: Point = {
      x: homeExitPoint.x,
      y: round1(Math.max(homeFig.exitPoint.y + 120, homeExitPoint.y)),
    };
    homeExitPoint.y = sCurveEnd.y;

    homePath =
      `${dEntryAroundStart} ` +
      `${homeFig.d.replace(/^M\s+[-\d.]+\s+[-\d.]+\s*/, '')} ` +
      buildVerticalSCurve(homeFig.exitPoint, homeExitPoint, -1);
  } else {
    // Free corridor < 96 px: omit cylinder and draw a single smooth S-curve around START down to homeExitPoint
    const clearRightX = round1(Math.min(freeRight - 4, Math.max(homeStart.x + 24, startLabelBounds.right + 10)));
    const clearBelowY = round1(startLabelBounds.bottom + 14);
    const approachPt: Point = { x: homeExitPoint.x, y: clearBelowY };
    homePath =
      `M ${homeStart.x} ${homeStart.y} ` +
      `C ${clearRightX} ${homeStart.y}, ${clearRightX} ${clearBelowY}, ${approachPt.x} ${approachPt.y} ` +
      buildVerticalSCurve(approachPt, homeExitPoint, -1);
  }

  pieces.push({
    id: 'home-thread',
    section: 'hero-section',
    d: homePath,
    opacity: 1,
    nodes: homeNodes,
  });
  debugAnchors.push({ name: 'home-fig-exit', point: homeFigExit, tangent: { x: 0, y: 1 } });
  debugAnchors.push({ name: 'home-exit', point: homeExitPoint, tangent: homeExitTangent });

  /* ===================== SECTION 1: WORK (THROUGH THE YEARS) ===================== */
  const milestoneIds = ['work-node-2024', 'work-node-2025', 'work-node-2026'];
  const workNodes: Point[] = milestoneIds.map((nodeId, idx) => {
    const nodeEl = document.getElementById(nodeId);
    if (nodeEl) {
      const nr = nodeEl.getBoundingClientRect();
      return {
        x: round1(nr.left + nr.width / 2),
        y: round1(nr.top + sy + nr.height / 2),
      };
    }
    const defaultX = workB.mlX + (idx + 1) * ((W - 2 * workB.mlX) / 4);
    return { x: defaultX, y: workB.top + H * 0.45 };
  });

  const n1 = workNodes[0];
  const n2 = workNodes[1];
  const n3 = workNodes[2];

  // Work rail (faint grey catenary)
  const railD = `M ${n1.x} ${n1.y} ${catenarySegment(n1, n2, 12)} ${catenarySegment(n2, n3, 12)}`;
  pieces.push({
    id: 'work-rail',
    section: 'work-section',
    d: railD,
    opacity: 1,
    rail: true,
  });

  // Home to Work connector: sweeps cleanly across Work's top padding into left margin, then into n1
  const workApproachMid: Point = { x: workB.mlX, y: round1(workB.top + 88) };
  const dHomeToWork =
    `M ${homeExitPoint.x} ${homeExitPoint.y} ` +
    buildBoundaryCrossSweep(homeExitPoint, workApproachMid, workB.top) + ' ' +
    buildCubicConnector(workApproachMid, { x: 0, y: 1 }, n1, { x: 1, y: 0 }, 1);

  const dWorkTimeline = `${catenarySegment(n1, n2, 12)} ${catenarySegment(n2, n3, 12)}`;

  const workExitPoint: Point = {
    x: workB.mrX,
    y: round1(Math.min(workB.bottom - 24, Math.max(workB.top + (workB.bottom - workB.top) * 0.78, n3.y + 60))),
  };
  const exitChord = Math.hypot(workExitPoint.x - n3.x, workExitPoint.y - n3.y);
  const hExit = exitChord * 0.38;
  const dWorkExit =
    ` C ${round1(n3.x + hExit)} ${n3.y}, ${round1(workExitPoint.x)} ${round1(workExitPoint.y - hExit)}, ` +
    `${workExitPoint.x} ${workExitPoint.y}`;

  pieces.push({
    id: 'work-thread',
    section: 'work-section',
    d: `${dHomeToWork} ${dWorkTimeline} ${dWorkExit}`,
    opacity: 1,
    nodes: [n1, n2, n3],
  });

  /* ===================== SECTIONS 2..6: LONG ORGANIC CURVES (NO FIGURES) ===================== */
  // t in [0..1]: 0 = inner edge (near content), 1 = outer edge (near viewport border)
  const rightMarginX = (b: SecBounds, t: number): number => {
    const rightSpace = W - b.contentRight;
    if (rightSpace < 56) {
      return round1(Math.min(W - 8, Math.max(b.contentRight + 6, W - 18 + t * 10)));
    }
    const minX = b.contentRight + 18;
    const maxX = W - 46;
    if (minX >= maxX) return round1(b.mrX);
    return round1(minX + (maxX - minX) * t);
  };

  const leftMarginX = (b: SecBounds, t: number): number => {
    const leftSpace = b.contentLeft;
    if (leftSpace < 56) {
      return round1(Math.max(8, Math.min(b.contentLeft - 6, 18 - t * 10)));
    }
    const minX = 18;
    const maxX = b.contentLeft - 18;
    if (minX >= maxX) return round1(b.mlX);
    // t=0 is inner edge (maxX), t=1 is outer edge (minX)
    return round1(maxX - (maxX - minX) * t);
  };

  const buildMarginWave = (start: Point, pts: Point[]): string => {
    let d = `M ${start.x} ${start.y}`;
    let cur = start;
    for (const pt of pts) {
      if (pt.y > cur.y + 8) {
        d += ' ' + smoothMarginSegment(cur, pt);
        cur = pt;
      }
    }
    return d;
  };

  // 2. Projects: sweeping S-curves down right margin
  const projPts: Point[] = [
    { x: rightMarginX(projB, 0.08), y: round1(projB.top + (projB.bottom - projB.top) * 0.24) },
    { x: rightMarginX(projB, 0.92), y: round1(projB.top + (projB.bottom - projB.top) * 0.52) },
    { x: rightMarginX(projB, 0.12), y: round1(projB.top + (projB.bottom - projB.top) * 0.80) },
  ];
  const projEnd = projPts[projPts.length - 1];
  pieces.push({
    id: 'projects-thread',
    section: 'projects-section',
    d: buildMarginWave(workExitPoint, projPts),
    opacity: 1,
  });

  // 3. Skills: sweeping S-curves down right margin
  const skillsPts: Point[] = [
    { x: rightMarginX(skillsB, 0.90), y: round1(skillsB.top + (skillsB.bottom - skillsB.top) * 0.26) },
    { x: rightMarginX(skillsB, 0.10), y: round1(skillsB.top + (skillsB.bottom - skillsB.top) * 0.56) },
    { x: rightMarginX(skillsB, 0.85), y: round1(skillsB.top + (skillsB.bottom - skillsB.top) * 0.84) },
  ];
  const skillsEnd = skillsPts[skillsPts.length - 1];
  pieces.push({
    id: 'skills-thread',
    section: 'skills-section',
    d: buildMarginWave(projEnd, skillsPts),
    opacity: 1,
  });

  // 4. About: crosses smoothly at About top boundary from right margin to left margin, then sweeps down left margin
  const aboutEntry: Point = { x: leftMarginX(aboutB, 0.78), y: round1(aboutB.top + 86) };
  const aboutPts: Point[] = [
    { x: leftMarginX(aboutB, 0.10), y: round1(aboutB.top + (aboutB.bottom - aboutB.top) * 0.38) },
    { x: leftMarginX(aboutB, 0.90), y: round1(aboutB.top + (aboutB.bottom - aboutB.top) * 0.64) },
    { x: leftMarginX(aboutB, 0.22), y: round1(aboutB.top + (aboutB.bottom - aboutB.top) * 0.86) },
  ];
  const aboutEnd = aboutPts[aboutPts.length - 1];
  pieces.push({
    id: 'about-thread',
    section: 'about-section',
    d:
      `M ${skillsEnd.x} ${skillsEnd.y} ` +
      `${buildBoundaryCrossSweep(skillsEnd, aboutEntry, aboutB.top)} ` +
      buildMarginWave(aboutEntry, aboutPts).replace(/^M\s+[-\d.]+\s+[-\d.]+\s*/, ''),
    opacity: 1,
  });

  // 5. SQL Console: crosses smoothly at SQL top boundary from left margin to right margin, then sweeps down right margin
  const sqlEntry: Point = { x: rightMarginX(sqlB, 0.78), y: round1(sqlB.top + 86) };
  const sqlPts: Point[] = [
    { x: rightMarginX(sqlB, 0.10), y: round1(sqlB.top + (sqlB.bottom - sqlB.top) * 0.40) },
    { x: rightMarginX(sqlB, 0.90), y: round1(sqlB.top + (sqlB.bottom - sqlB.top) * 0.66) },
    { x: rightMarginX(sqlB, 0.20), y: round1(sqlB.top + (sqlB.bottom - sqlB.top) * 0.86) },
  ];
  const sqlEnd = sqlPts[sqlPts.length - 1];
  pieces.push({
    id: 'sql-thread',
    section: 'sql-section',
    d:
      `M ${aboutEnd.x} ${aboutEnd.y} ` +
      `${buildBoundaryCrossSweep(aboutEnd, sqlEntry, sqlB.top)} ` +
      buildMarginWave(sqlEntry, sqlPts).replace(/^M\s+[-\d.]+\s+[-\d.]+\s*/, ''),
    opacity: 1,
  });

  // 6. Contact: crosses smoothly at Contact top boundary from right margin to left margin,
  // curves with an S-wave down the left margin into the large rotated envelope,
  // and exits from the flap right edge to wrap around the "Write to me" button.
  const contactEl = document.getElementById('contact-section');
  const contactRect = contactEl ? contactEl.getBoundingClientRect() : null;
  const contactHeaderEl = contactEl?.querySelector('.border-b') as HTMLElement | null;
  const contactFooterEl = contactEl?.querySelector('[data-thread-anchor="contact-footer"]') as HTMLElement | null;
  const ctaBtnEl = contactEl?.querySelector('[data-cursor-contrast="true"]') as HTMLElement | null;

  const secLeft = contactRect ? contactRect.left : 0;
  const secWidth = contactRect ? contactRect.width : W;
  const headerBottom = contactHeaderEl ? contactHeaderEl.getBoundingClientRect().bottom + sy : contactB.top + 100;
  const footerTop = contactFooterEl ? contactFooterEl.getBoundingClientRect().top + sy : contactB.bottom - 64;

  const bandTop = headerBottom + 14;
  const bandBottom = footerTop - 6;
  const availH = Math.max(120, bandBottom - bandTop);

  const effectiveWidthPct = W < 1024 ? 0.94 : CONTACT_FIGURE.widthPct;
  let envW = Math.min(secWidth * effectiveWidthPct, CONTACT_FIGURE.maxWidth);
  let envH = envW * (620 / 1000);
  const rotRad = (Math.abs(CONTACT_FIGURE.rotateDeg) * Math.PI) / 180;
  // Visible envelope spans y=120..580 (460/620 of viewBox height)
  const visibleH = envW * (460 / 1000);
  const effVisibleH = visibleH * Math.cos(rotRad) + envW * Math.sin(rotRad);
  if (effVisibleH > availH) {
    const shrink = availH / effVisibleH;
    envW *= shrink;
    envH *= shrink;
  }

  const envLeft = round1(secLeft - secWidth * CONTACT_FIGURE.bleedLeftPct);
  const visibleEnvH = envW * (460 / 1000);
  const topPadInBox = envH * (120 / 620);
  const envTop = round1(bandTop + (availH - visibleEnvH) / 2 - topPadInBox - 18);

  const envFig = scaleFigure(
    ALL_FIGURES.contact,
    { x: envLeft, y: envTop, width: envW, height: envH },
    'center',
    CONTACT_FIGURE.rotateDeg
  );

  const contactEntry: Point = { x: round1(Math.max(envFig.entryPoint.x + 28, leftMarginX(contactB, 0.95))), y: round1(contactB.top + 82) };
  const connSpanY = Math.max(48, envFig.entryPoint.y - contactEntry.y);
  const waveMid: Point = {
    x: round1(Math.max(10, envFig.entryPoint.x - 36)),
    y: round1(contactEntry.y + connSpanY * 0.52),
  };
  const h1 = Math.max(20, (waveMid.y - contactEntry.y) * 0.55);
  const h2 = Math.max(20, (envFig.entryPoint.y - waveMid.y) * 0.55);
  const envConnectorD =
    `C ${contactEntry.x} ${round1(contactEntry.y + h1)}, ${waveMid.x} ${round1(waveMid.y - h1)}, ${waveMid.x} ${waveMid.y} ` +
    `C ${waveMid.x} ${round1(waveMid.y + h2)}, ` +
    `${round1(envFig.entryPoint.x - envFig.entryTangent.x * h2)} ${round1(envFig.entryPoint.y - envFig.entryTangent.y * h2)}, ` +
    `${envFig.entryPoint.x} ${envFig.entryPoint.y}`;

  // Exit from envelope right flap (960, 168) and wrap gracefully around the "Write to me" button
  let buttonWrapD = '';
  let contactEndPoint = envFig.exitPoint;
  let contactEndTangent = envFig.exitTangent;

  if (ctaBtnEl) {
    const br = ctaBtnEl.getBoundingClientRect();
    if (br.width > 0 && br.left > envFig.exitPoint.x + 20) {
      // Walk offsetTop up to contactEl so CSS transforms (e.g. ScrollReveal translateY) never offset the loop
      let btnTopInSection = 0;
      let cur: HTMLElement | null = ctaBtnEl as HTMLElement;
      while (cur && cur !== contactEl) {
        btnTopInSection += cur.offsetTop;
        cur = cur.offsetParent as HTMLElement | null;
      }
      const bx = round1(br.left + br.width / 2);
      const by = round1((contactEl ? contactB.top + btnTopInSection : br.top + sy) + (ctaBtnEl as HTMLElement).offsetHeight / 2);
      const rx = round1(br.width / 2 + 22);
      const ry = round1((ctaBtnEl as HTMLElement).offsetHeight / 2 + 20);

      const ex = envFig.exitPoint;
      const et = envFig.exitTangent;
      const archApex: Point = {
        x: round1(ex.x + (bx - ex.x) * 0.36),
        y: round1(ex.y - 36),
      };
      const topApproach: Point = { x: round1(bx - rx * 0.25), y: round1(by - ry - 14) };
      const rightPt: Point = { x: round1(bx + rx), y: by };
      const botPt: Point = { x: bx, y: round1(by + ry) };
      const leftPt: Point = { x: round1(bx - rx), y: by };
      const topPt: Point = { x: bx, y: round1(by - ry + 4) };
      const tailPt: Point = { x: round1(bx + rx * 0.92), y: round1(by + ry * 0.78) };

      const archSpanX = Math.max(24, (archApex.x - ex.x) * 0.52);
      const dropSpanX = Math.max(30, (topApproach.x - archApex.x) * 0.45);
      buttonWrapD =
        // Wide smooth arch up-right off the envelope corner (no tight hairpin)
        `C ${round1(ex.x + et.x * 36)} ${round1(ex.y + et.y * 36)}, ` +
        `${round1(archApex.x - archSpanX)} ${archApex.y}, ` +
        `${archApex.x} ${archApex.y} ` +
        // Flowing S-curve down toward the "Write to me" loop
        `C ${round1(archApex.x + dropSpanX)} ${archApex.y}, ` +
        `${round1(topApproach.x - dropSpanX)} ${round1(topApproach.y - 10)}, ` +
        `${topApproach.x} ${topApproach.y} ` +
        // Loop clockwise around the "Write to me" pill
        `C ${round1(bx + rx * 0.55)} ${round1(by - ry - 8)}, ${rightPt.x} ${round1(by - ry * 0.65)}, ${rightPt.x} ${rightPt.y} ` +
        `C ${rightPt.x} ${round1(by + ry * 0.65)}, ${round1(bx + rx * 0.55)} ${botPt.y}, ${botPt.x} ${botPt.y} ` +
        `C ${round1(bx - rx * 0.55)} ${botPt.y}, ${leftPt.x} ${round1(by + ry * 0.65)}, ${leftPt.x} ${leftPt.y} ` +
        `C ${leftPt.x} ${round1(by - ry * 0.65)}, ${round1(bx - rx * 0.55)} ${topPt.y}, ${topPt.x} ${topPt.y} ` +
        `C ${round1(bx + rx * 0.55)} ${topPt.y}, ${round1(tailPt.x + 12)} ${round1(by - ry * 0.2)}, ${tailPt.x} ${tailPt.y}`;

      contactEndPoint = tailPt;
      contactEndTangent = { x: 0.4, y: 0.9 };
    }
  }

  const envAndButtonD = `${envFig.d}${buttonWrapD ? ` ${buttonWrapD}` : ''}`;

  pieces.push({
    id: 'contact-thread',
    section: 'contact-section',
    d:
      `M ${sqlEnd.x} ${sqlEnd.y} ` +
      `${buildBoundaryCrossSweep(sqlEnd, contactEntry, contactB.top)} ` +
      `${envConnectorD} ` +
      envFig.d.replace(/^M\s+[-\d.]+\s+[-\d.]+\s*/, '') +
      (buttonWrapD ? ` ${buttonWrapD}` : ''),
    opacity: 1,
    nodes: envFig.nodes,
  });

  debugAnchors.push({ name: 'work-n1', point: n1, tangent: { x: 1, y: 0 } });
  debugAnchors.push({ name: 'work-n2', point: n2, tangent: { x: 1, y: 0 } });
  debugAnchors.push({ name: 'work-n3', point: n3, tangent: { x: 1, y: 0 } });
  debugAnchors.push({ name: 'contact-end', point: contactEndPoint, tangent: contactEndTangent });

  return {
    pieces,
    homeStart,
    contactTailD: envAndButtonD,
    debugAnchors,
  };
}

export const DataAnalystThread: React.FC<{ activeSection: SectionId; introDone?: boolean }> = ({
  activeSection: _activeSection,
  introDone = true,
}) => {
  const [pieces, setPieces] = useState<ThreadPiece[]>([]);
  const [docHeight, setDocHeight] = useState(0);
  const [viewportWidth, setViewportWidth] = useState(0);
  const [originPoint, setOriginPoint] = useState<Point | null>(null);
  const [debugData, setDebugData] = useState<{ name: string; point: Point; tangent?: Vec2 }[]>([]);

  const isDebugRef = useRef(false);
  const mainPathRef = useRef<SVGPathElement | null>(null);
  const startMarkerRef = useRef<SVGGElement | null>(null);
  const tipRef = useRef<SVGGElement | null>(null);
  const totalLengthRef = useRef(0);
  const homeArcLengthRef = useRef(0);
  const contactTailDRef = useRef('');
  const contactEnvStartArcRef = useRef(Infinity);
  const contactDrawRafRef = useRef(0);
  const displayLengthRef = useRef<number | null>(null);
  const introFactorRef = useRef(0);
  const introStartTimeRef = useRef(0);
  const introAnimRafRef = useRef(0);
  const restoreFactorRef = useRef<number | null>(null);
  const restoreAnimRafRef = useRef(0);
  const initialScrollYRef = useRef<number | null>(null);
  const userScrolledDownRef = useRef(false);
  const scrollTableRef = useRef<{ effY: number; arcLength: number }[]>([]);
  const pointTableRef = useRef<{ x: number; y: number }[]>([]);
  const rafRef = useRef(0);
  const lastOffsetRef = useRef(-1);

  const computeScrollLength = React.useCallback((y: number, vh: number, table: { effY: number; arcLength: number }[]) => {
    const maxScroll = Math.max(1, (document.documentElement.scrollHeight || docHeight) - vh);
    const firstY = table[0].effY;
    const lastY = table[table.length - 1].effY;
    const homeEndArc = homeArcLengthRef.current;
    const envStartArc = contactEnvStartArcRef.current;

    let homeEndY = firstY;
    let envStartY = lastY;
    for (let i = 0; i < table.length; i++) {
      if (homeEndY === firstY && table[i].arcLength >= homeEndArc) {
        homeEndY = table[i].effY;
      }
      if (table[i].arcLength >= envStartArc) {
        envStartY = table[i].effY;
        break;
      }
    }

    const initY = initialScrollYRef.current ?? 0;
    const baseY = initY < vh * 0.45 ? initY : 0;
    // Map scroll 0 -> Contact arrival (40% viewport before bottom) linearly onto homeEndY -> envStartY
    const contactTriggerY = Math.max(baseY + 1, maxScroll - vh * 0.40);
    const scrollFrac = Math.max(0, Math.min(1, (y - baseY) / Math.max(1, contactTriggerY - baseY)));
    const targetY = homeEndY + scrollFrac * (envStartY - homeEndY);

    let lo = 0;
    let hi = table.length - 1;
    while (lo < hi - 1) {
      const mid = (lo + hi) >> 1;
      if (table[mid].effY <= targetY) {
        lo = mid;
      } else {
        hi = mid;
      }
    }

    const a = table[lo];
    const b = table[hi];
    const span = b.effY - a.effY;
    const t = span > 1e-4 ? Math.max(0, Math.min(1, (targetY - a.effY) / span)) : 0;
    return Math.min(envStartArc, a.arcLength + (b.arcLength - a.arcLength) * t);
  }, [docHeight]);

  const applyScrollProgress = React.useCallback(() => {
    const pathEl = mainPathRef.current;
    const tipEl = tipRef.current;
    const totalLen = totalLengthRef.current;
    const table = scrollTableRef.current;
    if (!pathEl || totalLen <= 0 || table.length < 2) return;

    const y = window.scrollY || window.pageYOffset;
    const vh = window.innerHeight || 800;
    if (initialScrollYRef.current === null) {
      initialScrollYRef.current = y;
    }

    const isRestoredLoad = initialScrollYRef.current >= vh * 0.45;
    if (y > initialScrollYRef.current + 4 || isRestoredLoad) {
      userScrolledDownRef.current = true;
    }

    // If user actively scrolls during a scroll-restore animation, complete it immediately without jumps
    if (
      restoreFactorRef.current !== null &&
      restoreFactorRef.current < 1 &&
      Math.abs(y - initialScrollYRef.current) > 4
    ) {
      restoreFactorRef.current = 1;
      if (restoreAnimRafRef.current) {
        cancelAnimationFrame(restoreAnimRafRef.current);
        restoreAnimRafRef.current = 0;
      }
    }

    let scrollLength = 0;
    if (userScrolledDownRef.current) {
      scrollLength = computeScrollLength(y, vh, table);
      if (isRestoredLoad && restoreFactorRef.current !== null && restoreFactorRef.current < 1) {
        scrollLength *= restoreFactorRef.current;
      }
    }

    const introLength = introFactorRef.current * homeArcLengthRef.current;
    const envStart = contactEnvStartArcRef.current;
    const isRestoring = isRestoredLoad && restoreFactorRef.current !== null && restoreFactorRef.current < 1;
    const maxScroll = Math.max(1, (document.documentElement.scrollHeight || docHeight) - vh);
    const initY = initialScrollYRef.current ?? 0;
    const baseY = initY < vh * 0.45 ? initY : 0;
    const contactTriggerY = Math.max(baseY + 1, maxScroll - vh * 0.40);

    let desiredLength: number;
    if (isRestoring) {
      desiredLength = scrollLength;
    } else if (userScrolledDownRef.current && y >= contactTriggerY && envStart < totalLen) {
      const contactFrac = Math.max(0, Math.min(1, (y - contactTriggerY) / Math.max(1, maxScroll - contactTriggerY)));
      desiredLength = Math.max(introLength, envStart + contactFrac * (totalLen - envStart));
    } else {
      desiredLength = Math.max(introLength, scrollLength);
    }

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const isHomeIntroActive = Boolean(introAnimRafRef.current) && !userScrolledDownRef.current;

    if (displayLengthRef.current === null || prefersReduced || isRestoring || isHomeIntroActive) {
      displayLengthRef.current = desiredLength;
    } else {
      const cur = displayLengthRef.current;
      const diff = desiredLength - cur;
      if (Math.abs(diff) <= 0.4) {
        displayLengthRef.current = desiredLength;
      } else if (diff > 0 && desiredLength > envStart) {
        // Gentle slow draw as the user enters Contact so the envelope weaves visibly
        displayLengthRef.current = cur + diff * 0.055;
      } else if (diff < 0 && (cur > envStart || y >= contactTriggerY)) {
        // Fast responsive retract when scrolling back up (follows fast scroll immediately)
        displayLengthRef.current = cur + diff * (y < contactTriggerY ? 0.5 : 0.32);
      } else {
        // Smooth 60fps glide across mouse-wheel notches in all middle sections
        displayLengthRef.current = cur + diff * 0.24;
      }
    }

    if (Math.abs(desiredLength - displayLengthRef.current) > 0.4) {
      if (!contactDrawRafRef.current) {
        contactDrawRafRef.current = requestAnimationFrame(() => {
          contactDrawRafRef.current = 0;
          applyScrollProgress();
        });
      }
    } else if (contactDrawRafRef.current) {
      cancelAnimationFrame(contactDrawRafRef.current);
      contactDrawRafRef.current = 0;
    }

    const targetLength = displayLengthRef.current;
    const targetOffset = Math.max(0, totalLen - targetLength);

    if (Math.abs(targetOffset - lastOffsetRef.current) > 0.02) {
      pathEl.style.strokeDashoffset = targetOffset.toFixed(2);
      lastOffsetRef.current = targetOffset;

      if (startMarkerRef.current) {
        startMarkerRef.current.style.opacity = targetLength > 2 ? '1' : '0';
      }

      if (tipEl) {
        const pts = pointTableRef.current;
        if (targetLength >= 24 && pts.length > 1) {
          const exactIdx = (targetLength / totalLen) * (pts.length - 1);
          const i0 = Math.max(0, Math.min(pts.length - 2, Math.floor(exactIdx)));
          const frac = exactIdx - i0;
          const p0 = pts[i0];
          const p1 = pts[i0 + 1];
          const px = p0.x + (p1.x - p0.x) * frac;
          const py = p0.y + (p1.y - p0.y) * frac;
          tipEl.style.transform = `translate3d(${px.toFixed(2)}px, ${py.toFixed(2)}px, 0)`;
          tipEl.style.opacity = '1';
        } else {
          tipEl.style.opacity = '0';
        }
      }
    }
  }, [computeScrollLength]);

  // Check ?thread-debug=1
  useEffect(() => {
    if (typeof window !== 'undefined') {
      isDebugRef.current = window.location.search.includes('thread-debug=1');
    }
  }, []);

  // Measurement & Route Assembly (deferred off first paint, debounced for resize/fonts)
  const rebuild = React.useCallback(() => {
    const W = window.innerWidth;
    const H = window.innerHeight;
    const sy = window.scrollY || window.pageYOffset;
    const mainEl = document.querySelector('main');
    const docH = mainEl
      ? Math.ceil(mainEl.getBoundingClientRect().bottom + sy)
      : Math.max(document.documentElement.scrollHeight, document.body.scrollHeight);

    const { pieces: builtPieces, homeStart, contactTailD, debugAnchors } = buildThread(W, H, sy);

    contactTailDRef.current = contactTailD;
    setPieces(builtPieces);
    setDocHeight(docH);
    setViewportWidth(W);
    setOriginPoint(homeStart);
    if (isDebugRef.current) {
      setDebugData(debugAnchors);
    }
  }, []);

  useEffect(() => {
    let debounceTimer = 0;
    let settleTimer = 0;
    let idleId = 0;
    let cancelled = false;

    const scheduleDebouncedRebuild = () => {
      window.clearTimeout(debounceTimer);
      debounceTimer = window.setTimeout(() => {
        if (!cancelled) rebuild();
      }, 120);
    };

    const handleSectionMounted = () => {
      scheduleDebouncedRebuild();
      window.clearTimeout(settleTimer);
      settleTimer = window.setTimeout(() => {
        if (!cancelled) rebuild();
      }, 750);
    };

    if (!introDone) return;

    // Defer initial thread assembly until after first paint / idle so Home FCP/LCP are never blocked
    const ric = (window as Window & { requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number }).requestIdleCallback;
    const cic = (window as Window & { cancelIdleCallback?: (id: number) => void }).cancelIdleCallback;

    const startInitialBuild = () => {
      if (cancelled) return;
      if (typeof ric === 'function') {
        idleId = ric(() => {
          if (!cancelled) rebuild();
        }, { timeout: 300 });
      } else {
        debounceTimer = window.setTimeout(() => {
          if (!cancelled) rebuild();
        }, 16);
      }
    };

    const rafInit = requestAnimationFrame(startInitialBuild);

    window.addEventListener('resize', scheduleDebouncedRebuild, { passive: true });
    window.addEventListener('load', scheduleDebouncedRebuild);
    window.addEventListener('thread:section-mounted', handleSectionMounted);

    let fontsHandled = false;
    document.fonts?.ready?.then(() => {
      if (!fontsHandled && !cancelled) {
        fontsHandled = true;
        scheduleDebouncedRebuild();
      }
    }).catch(() => {});

    let resizeObs: ResizeObserver | null = null;
    try {
      resizeObs = new ResizeObserver(scheduleDebouncedRebuild);
      resizeObs.observe(document.body);
    } catch {
      /* observer fallback */
    }

    return () => {
      cancelled = true;
      cancelAnimationFrame(rafInit);
      window.clearTimeout(debounceTimer);
      window.clearTimeout(settleTimer);
      if (idleId && typeof cic === 'function') cic(idleId);
      window.removeEventListener('resize', scheduleDebouncedRebuild);
      window.removeEventListener('load', scheduleDebouncedRebuild);
      window.removeEventListener('thread:section-mounted', handleSectionMounted);
      resizeObs?.disconnect();
    };
  }, [rebuild, introDone]);

  // Unified Path measurement & monotonic lookup table (built in idle/rAF without blocking paint)
  useLayoutEffect(() => {
    const pathEl = mainPathRef.current;
    if (!pathEl || pieces.length === 0) return;

    let len = 0;
    try {
      len = pathEl.getTotalLength();
    } catch {
      len = 0;
    }
    totalLengthRef.current = len;
    lastOffsetRef.current = -1;

    // Measure Home piece arc length for entrance animation
    const homePiece = pieces.find((p) => p.id === 'home-thread');
    if (homePiece && len > 0) {
      try {
        const tmp = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        tmp.setAttribute('d', homePiece.d);
        homeArcLengthRef.current = tmp.getTotalLength();
      } catch {
        homeArcLengthRef.current = Math.min(len, 800);
      }
    } else {
      homeArcLengthRef.current = 0;
    }

    // Measure Contact envelope + button wrap length so it draws smoothly when reaching Contact
    if (contactTailDRef.current && len > 0) {
      try {
        const tmp = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        tmp.setAttribute('d', contactTailDRef.current);
        contactEnvStartArcRef.current = Math.max(0, len - tmp.getTotalLength());
      } catch {
        contactEnvStartArcRef.current = len * 0.78;
      }
    } else {
      contactEnvStartArcRef.current = Infinity;
    }

    pathEl.style.strokeDasharray = `${len} ${len}`;
    pathEl.style.strokeDashoffset = `${len}`;

    // Build monotonic table + fast JS point lookup table (avoids per-frame DOM getPointAtLength)
    const totalSamples = SECTION_ORDER.length * SAMPLES_PER_SECTION;
    const rawYs: number[] = [];
    const pts: { x: number; y: number }[] = [];
    let prevMonoY = -Infinity;

    if (len > 0) {
      for (let i = 0; i <= totalSamples; i++) {
        const s = (i / totalSamples) * len;
        let px = 0;
        let py = 0;
        try {
          const pt = pathEl.getPointAtLength(s);
          px = pt.x;
          py = pt.y;
        } catch {
          py = prevMonoY > -Infinity ? prevMonoY : 0;
        }
        pts.push({ x: px, y: py });
        prevMonoY = Math.max(prevMonoY, py);
        rawYs.push(prevMonoY);
      }
    }
    pointTableRef.current = pts;

    const table: { effY: number; arcLength: number }[] = [];
    if (rawYs.length > 1) {
      const firstY = rawYs[0];
      const totalSpan = Math.max(1, rawYs[rawYs.length - 1] - firstY);
      for (let i = 0; i <= totalSamples; i++) {
        const frac = i / totalSamples;
        const s = frac * len;
        const effY = 0.9 * rawYs[i] + 0.1 * (firstY + frac * totalSpan);
        table.push({ effY, arcLength: s });
      }
    }
    scrollTableRef.current = table;

    const sy = window.scrollY || window.pageYOffset;
    const vh = window.innerHeight || 800;
    if (initialScrollYRef.current === null) {
      initialScrollYRef.current = sy;
    }

    // If page reloaded at an intermediate/lower scroll position, animate from 0 to restored position
    if (
      restoreFactorRef.current === null &&
      initialScrollYRef.current >= vh * 0.45 &&
      len > 0 &&
      table.length >= 2
    ) {
      const prefersReduced =
        typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

      if (prefersReduced) {
        restoreFactorRef.current = 1;
        introFactorRef.current = 1;
        applyScrollProgress();
      } else {
        restoreFactorRef.current = 0;
        introFactorRef.current = 1;
        const targetLen = computeScrollLength(initialScrollYRef.current, vh, table);
        const ratio = Math.max(0, Math.min(1, targetLen / Math.max(1, len)));
        const restoreDuration =
          THREAD_RESTORE_MIN_MS + ratio * (THREAD_RESTORE_MAX_MS - THREAD_RESTORE_MIN_MS);

        let restoreStart = 0;
        const tickRestore = (now: number) => {
          if (restoreFactorRef.current === 1) return;
          if (!restoreStart) restoreStart = now;
          const t = Math.min(1, (now - restoreStart) / restoreDuration);
          // Cubic ease-out
          restoreFactorRef.current = 1 - Math.pow(1 - t, 3);
          applyScrollProgress();
          if (t < 1) {
            restoreAnimRafRef.current = requestAnimationFrame(tickRestore);
          } else {
            restoreFactorRef.current = 1;
            restoreAnimRafRef.current = 0;
          }
        };
        restoreAnimRafRef.current = requestAnimationFrame(tickRestore);
      }
    } else {
      applyScrollProgress();
    }

    if (isDebugRef.current && len > 0) {
      console.log(`[THREAD-DEBUG] Total length: ${Math.round(len)}px | Pieces: ${pieces.length}`);
      console.log(`[THREAD-DEBUG] Monotonic lookup table: ${table.length} samples`);
    }
  }, [pieces, docHeight, applyScrollProgress, computeScrollLength]);

  // Home Entrance Animation: starts right after Home entry finishes, draws first figure in THREAD_INTRO_MS (1.6s) ease-out
  useEffect(() => {
    if (!introDone || pieces.length === 0) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const vh = window.innerHeight || 800;
    const sy = initialScrollYRef.current ?? (window.scrollY || window.pageYOffset);
    if (sy >= vh * 0.45) {
      // Scroll-restored load handles its own animation
      introFactorRef.current = 1;
      return;
    }

    if (prefersReduced || introFactorRef.current >= 1) {
      introFactorRef.current = 1;
      applyScrollProgress();
      return;
    }

    introStartTimeRef.current = 0;
    let waitStart = 0;

    const tick = (now: number) => {
      if (homeArcLengthRef.current <= 0) {
        introAnimRafRef.current = requestAnimationFrame(tick);
        return;
      }
      if (!waitStart) waitStart = now;
      if (now - waitStart < HOME_ENTRY_WAIT_MS) {
        introAnimRafRef.current = requestAnimationFrame(tick);
        return;
      }
      if (!introStartTimeRef.current) introStartTimeRef.current = now;
      const elapsed = now - introStartTimeRef.current;
      const t = Math.min(1, elapsed / THREAD_INTRO_MS);
      // Smooth ease-in-out so the thread starts gently from the origin dot without jumping
      introFactorRef.current =
        t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      applyScrollProgress();

      if (t < 1) {
        introAnimRafRef.current = requestAnimationFrame(tick);
      } else {
        introAnimRafRef.current = 0;
      }
    };

    introAnimRafRef.current = requestAnimationFrame(tick);
    return () => {
      if (introAnimRafRef.current) {
        cancelAnimationFrame(introAnimRafRef.current);
        introAnimRafRef.current = 0;
      }
    };
  }, [introDone, pieces.length, applyScrollProgress]);

  // RequestAnimationFrame motion engine (direct DOM writes, zero React state per frame)
  useEffect(() => {
    const onFrame = () => {
      rafRef.current = 0;
      applyScrollProgress();
    };

    const handleScroll = () => {
      if (!rafRef.current) {
        rafRef.current = requestAnimationFrame(onFrame);
      }
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    applyScrollProgress();

    return () => {
      window.removeEventListener('scroll', handleScroll);
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      if (contactDrawRafRef.current) {
        cancelAnimationFrame(contactDrawRafRef.current);
        contactDrawRafRef.current = 0;
      }
    };
  }, [applyScrollProgress]);

  // Combine non-rail piece paths into a SINGLE continuous path.
  // Each piece starts with "M x y" pointing to the exit of the previous piece,
  // so we strip the intermediate M commands to avoid discontinuous sub-paths
  // (strokeDasharray/strokeDashoffset restart per sub-path otherwise).
  const nonRailPieces = pieces.filter((p) => !p.rail);
  const activePathD = nonRailPieces
    .map((p, i) => {
      if (i === 0) return p.d; // keep the first M
      // Strip leading "M <number> <number>" from subsequent pieces
      return p.d.replace(/^M\s+[-\d.]+\s+[-\d.]+\s*/, '');
    })
    .join(' ');

  const railPieces = pieces.filter((p) => p.rail);

  return (
    <>
      <div
        className="absolute top-0 left-0 w-full pointer-events-none"
        data-thread-layer="path"
        style={{
          height: docHeight ? `${docHeight}px` : '100%',
          zIndex: 1,
          overflow: 'hidden',
          contain: 'layout paint',
          willChange: 'transform',
        }}
        aria-hidden="true"
      >
        <svg
          width={viewportWidth || undefined}
          height={docHeight || undefined}
          fill="none"
          style={{
            display: 'block',
            contain: 'layout paint',
            willChange: 'transform',
            shapeRendering: 'geometricPrecision',
          }}
        >
          {/* Static Rails (Work timeline background catenary) */}
          {railPieces.map((rail, idx) => (
            <path
              key={`rail-${idx}`}
              d={rail.d}
              stroke="#ffffff"
              strokeWidth={1.5}
              strokeOpacity={0.12}
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeDasharray="4 6"
              fill="none"
              style={{ vectorEffect: 'non-scaling-stroke' }}
            />
          ))}

          {/* Ghost outline path */}
          <path
            d={activePathD}
            stroke={THREAD_COLOR}
            strokeWidth={1}
            strokeOpacity={0.06}
            strokeDasharray="4 6"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
            style={{ vectorEffect: 'non-scaling-stroke' }}
          />

          {/* Main Continuous Vermillion Thread */}
          <path
            ref={mainPathRef}
            d={activePathD}
            stroke={THREAD_COLOR}
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
            style={{
              vectorEffect: 'non-scaling-stroke',
              transition: 'none',
            }}
          />

          {/* Origin Marker at START */}
          {originPoint && (
            <g
              ref={startMarkerRef}
              transform={`translate(${originPoint.x}, ${originPoint.y})`}
              pointerEvents="none"
              style={{ opacity: 0, transition: 'opacity 150ms ease' }}
            >
              <circle r={4.5} fill={THREAD_COLOR} />
              <circle r={8} fill="none" stroke={THREAD_COLOR} strokeWidth={1.5} strokeOpacity={0.4} />
            </g>
          )}

          {/* Moving Tip Marker Following getPointAtLength */}
          <g ref={tipRef} pointerEvents="none" style={{ opacity: 0, transition: 'opacity 150ms ease' }}>
            <circle r={4.5} fill={THREAD_COLOR} />
            <circle r={8} fill="none" stroke={THREAD_COLOR} strokeWidth={1.5} strokeOpacity={0.4} />
          </g>

          {/* Debug overlay (?thread-debug=1) */}
          {debugData.length > 0 && (
            <g pointerEvents="none">
              {debugData.map((d, i) => (
                <g key={`dbg-${i}`} transform={`translate(${d.point.x}, ${d.point.y})`}>
                  <circle r={4} fill="#00ffff" />
                  <text x={8} y={4} fill="#00ffff" fontSize={10} fontFamily="monospace">
                    {d.name}
                  </text>
                  {d.tangent && (
                    <line
                      x1={0}
                      y1={0}
                      x2={d.tangent.x * 24}
                      y2={d.tangent.y * 24}
                      stroke="#00ffff"
                      strokeWidth={1.5}
                    />
                  )}
                </g>
              ))}
            </g>
          )}
        </svg>
      </div>
    </>
  );
};
