/**
 * threadFigures.ts
 *
 * Normalized SVG path definitions for the red thread data figures.
 * All paths use ONLY cubic Bézier curves (C and S commands) - zero L commands.
 * All corners have rounded fillets (minimum radius 6px / 18px).
 *
 * Each figure specifies:
 * - viewBox: [minX, minY, width, height]
 * - entry: { point: {x, y}, tangent: {x, y} }
 * - exit: { point: {x, y}, tangent: {x, y} }
 * - d: normalized SVG path string (relative or absolute to viewBox)
 * - nodes: optional key data node positions inside the figure
 */

export interface Vec2 {
  x: number;
  y: number;
}

export interface FigureDef {
  id: string;
  name: string;
  viewBox: [number, number, number, number]; // [minX, minY, width, height]
  entry: { x: number; y: number; tangent: Vec2 };
  exit: { x: number; y: number; tangent: Vec2 };
  d: string;
  nodes?: Vec2[];
}

export const K_CIRCLE = 0.5522847498307936;

export function normalizeVec(v: Vec2): Vec2 {
  const len = Math.hypot(v.x, v.y) || 1;
  return { x: v.x / len, y: v.y / len };
}

/**
 * 1. HOME: 3-Band Database Cylinder (Data Analyst Emblem)
 * Tapa superior: elipse completa. Bandas intermedias: solo arco frontal (media elipse inferior).
 * 3 bandas en total (2 intermedias + base), lados verticales, proporción 1:1.15.
 * Orden de trazo con el scroll: tapa -> lado izquierdo -> base -> lado derecho -> bandas.
 * ViewBox: [0, 0, 120, 165] (cilindro x=6..106 ancho 100, y=22..137 alto 115)
 */
export const HOME_FIGURE: FigureDef = {
  id: 'home-figure',
  name: 'Home 3-Band Database Cylinder',
  viewBox: [0, 0, 120, 165],
  entry: {
    x: 6,
    y: 22,
    tangent: { x: 0, y: 1 },
  },
  exit: {
    x: 116,
    y: 165,
    tangent: { x: 0, y: 1 },
  },
  d:
    'M 6 22 ' +
    // 1. Tapa superior (elipse completa CCW desde (6,22))
    'C 6 31.94, 28.39 40, 56 40 ' +
    'C 83.61 40, 106 31.94, 106 22 ' +
    'C 106 12.06, 83.61 4, 56 4 ' +
    'C 28.39 4, 6 12.06, 6 22 ' +
    // 2. Lado izquierdo (22 -> 137) con curvatura sutil para evitar tramos rectos > 140px
    'C 4.6 60, 4.6 99, 6 137 ' +
    // 3. Base (media elipse inferior 6 -> 106)
    'C 6 146.94, 28.39 155, 56 155 ' +
    'C 83.61 155, 106 146.94, 106 137 ' +
    // 4. Lado derecho (137 -> 22) con curvatura sutil
    'C 107.4 99, 107.4 60, 106 22 ' +
    // 5. Bandas intermedias (solo arco frontal)
    'C 106 35, 106 47, 106 60 ' +
    'C 106 69.94, 83.61 78, 56 78 ' +
    'C 28.39 78, 6 69.94, 6 60 ' +
    'C 6 73, 6 85, 6 98 ' +
    'C 6 107.94, 28.39 116, 56 116 ' +
    'C 83.61 116, 106 107.94, 106 98 ' +
    // 6. Salida suave desde el lateral derecho hacia abajo
    'C 106 88, 115 94, 116 118 ' +
    'C 117 140, 116 153, 116 165',
  nodes: [
    { x: 6, y: 60 },
    { x: 6, y: 98 },
    { x: 6, y: 137 },
  ],
};

/**
 * 2. PROJECTS: Ascending Bar Chart
 * 3 barras ascendentes (corta, media, alta) trazadas con esquinas redondeadas
 * sobre una línea base continua, sin bucles apretados ni cruces.
 * ViewBox: [0, 0, 170, 220]
 */
export const PROJECTS_FIGURE: FigureDef = {
  id: 'projects-figure',
  name: 'Projects Ascending Bar Chart',
  viewBox: [0, 0, 170, 220],
  entry: {
    x: 16,
    y: 0,
    tangent: { x: 0, y: 1 },
  },
  exit: {
    x: 152,
    y: 220,
    tangent: { x: 0, y: 1 },
  },
  d:
    'M 16 0 ' +
    'C 16 60, 12 125, 18 144 ' +
    'C 22 154, 28 156, 32 156 ' +
    'C 35 156, 36 153, 36 146 ' +
    'C 36 135, 36 126, 36 120 ' +
    'C 36 108, 60 108, 60 120 ' +
    'C 60 126, 60 138, 60 146 ' +
    'C 60 153, 63 156, 68 156 ' +
    'C 73 156, 76 153, 76 146 ' +
    'C 76 125, 76 96, 76 84 ' +
    'C 76 72, 100 72, 100 84 ' +
    'C 100 96, 100 125, 100 146 ' +
    'C 100 153, 103 156, 108 156 ' +
    'C 113 156, 116 153, 116 146 ' +
    'C 116 115, 116 62, 116 48 ' +
    'C 116 36, 140 36, 140 48 ' +
    'C 140 62, 140 115, 140 146 ' +
    'C 140 153, 143 156, 148 156 ' +
    'C 155 156, 156 168, 154 188 ' +
    'C 153 202, 152 212, 152 220',
  nodes: [
    { x: 48, y: 111 },   // bar 1 top center
    { x: 88, y: 75 },    // bar 2 top center
    { x: 128, y: 39 },   // bar 3 top center
  ],
};

/**
 * 3. SKILLS: 4-Node Constellation in Margin
 * Constelación de 4 nodos conectados por lazos elásticos suaves en el margen libre.
 * ViewBox: [0, 0, 120, 180]
 */
export const SKILLS_FIGURE: FigureDef = {
  id: 'skills-figure',
  name: 'Skills 4-Node Constellation',
  viewBox: [0, 0, 120, 180],
  entry: {
    x: 60,
    y: 0,
    tangent: { x: 0, y: 1 },
  },
  exit: {
    x: 60,
    y: 180,
    tangent: { x: 0, y: 1 },
  },
  d: 'M 60 0 C 60 15, 60 22, 60 30 C 60 48, 92 50, 95 70 C 98 90, 85 105, 75 120 C 65 135, 32 110, 30 85 C 28 60, 48 42, 60 30 C 72 40, 75 80, 68 120 C 64 145, 60 160, 60 180',
  nodes: [
    { x: 60, y: 30 },
    { x: 95, y: 70 },
    { x: 75, y: 120 },
    { x: 30, y: 85 },
  ],
};

/**
 * 4. ABOUT: 3-Node Vertical Axis
 * Eje vertical suave con 3 hitos de datos, sin zigzags bruscos.
 * ViewBox: [0, 0, 80, 240]
 */
export const ABOUT_FIGURE: FigureDef = {
  id: 'about-figure',
  name: 'About 3-Node Axis',
  viewBox: [0, 0, 80, 240],
  entry: {
    x: 40,
    y: 0,
    tangent: { x: 0, y: 1 },
  },
  exit: {
    x: 40,
    y: 240,
    tangent: { x: 0, y: 1 },
  },
  d: 'M 40 0 C 40 20, 52 35, 52 55 C 52 75, 28 95, 28 120 C 28 145, 52 165, 52 185 C 52 205, 40 220, 40 240',
  nodes: [
    { x: 52, y: 55 },
    { x: 28, y: 120 },
    { x: 52, y: 185 },
  ],
};

/**
 * 5. CONSOLE: Command Prompt `>_`
 * Símbolo `>` redondeado (radio 10px) y cursor de bloque continuo.
 * ViewBox: [0, 0, 120, 140]
 */
export const CONSOLE_FIGURE: FigureDef = {
  id: 'console-figure',
  name: 'SQL Console Prompt',
  viewBox: [0, 0, 120, 140],
  entry: {
    x: 25,
    y: 0,
    tangent: { x: 0, y: 1 },
  },
  exit: {
    x: 60,
    y: 140,
    tangent: { x: 0, y: 1 },
  },
  d: 'M 25 0 C 25 15, 30 25, 40 35 C 50 45, 58 50, 62 55 C 64 57, 64 59, 62 61 C 56 67, 45 75, 35 82 C 28 87, 24 90, 28 94 C 35 98, 48 95, 55 95 C 68 95, 82 95, 90 95 C 95 95, 97 97, 97 100 C 97 103, 95 105, 90 105 C 78 105, 65 105, 55 105 C 45 105, 52 120, 60 140',
  nodes: [
    { x: 62, y: 58 },
    { x: 75, y: 100 },
  ],
};

/**
 * 6. CONTACT: Large Envelope with Seal (1000×620 normalized, R=28 rounded corners)
 * Solo curvas Bézier cúbicas (cero L).
 * 1. Entra vertical en (40, 148)
 * 2. Cuerpo: baja izq -> (40,580) -> (960,580) -> (960,120) -> (40,120) -> solapa hasta (40,168)
 * 3. Solapa en U simétrica: (40,168) -> (500,430) tangente horizontal -> (960,168) tangente vertical arriba
 */
export const CONTACT_FIGURE: FigureDef = {
  id: 'contact-figure',
  name: 'Contact Envelope',
  viewBox: [0, 0, 1000, 620],
  entry: {
    x: 40,
    y: 148,
    tangent: { x: 0, y: 1 },
  },
  exit: {
    x: 960,
    y: 152,
    tangent: { x: 0, y: -1 },
  },
  d:
    'M 40 148 ' +
    // Borde izquierdo hacia abajo (148 -> 552)
    'C 40 282.7, 40 417.3, 40 552 ' +
    // Esquina inferior izquierda (R=28)
    'C 40 567.46, 52.54 580, 68 580 ' +
    // Borde inferior hacia la derecha (68 -> 932)
    'C 356 580, 644 580, 932 580 ' +
    // Esquina inferior derecha (R=28)
    'C 947.46 580, 960 567.46, 960 552 ' +
    // Borde derecho hacia arriba (552 -> 148)
    'C 960 417.3, 960 282.7, 960 148 ' +
    // Esquina superior derecha (R=28)
    'C 960 132.54, 947.46 120, 932 120 ' +
    // Borde superior hacia la izquierda (932 -> 68)
    'C 644 120, 356 120, 68 120 ' +
    // Esquina superior izquierda (R=28)
    'C 52.54 120, 40 132.54, 40 148 ' +
    // Solapamiento sutil por el borde izquierdo (148 -> 152)
    'C 40 149.3, 40 150.7, 40 152 ' +
    // Solapa superior despejada (encima del texto): (40,152) -> (500,208) -> (960,152)
    'C 40 188, 335 208, 500 208 ' +
    'C 665 208, 960 188, 960 152',
  nodes: [],
};

export const ALL_FIGURES: Record<string, FigureDef> = {
  home: HOME_FIGURE,
  projects: PROJECTS_FIGURE,
  skills: SKILLS_FIGURE,
  about: ABOUT_FIGURE,
  console: CONSOLE_FIGURE,
  contact: CONTACT_FIGURE,
};

/**
 * Transforms a normalized figure's path and anchors into screen coordinates.
 */
export function scaleFigure(
  fig: FigureDef,
  targetZone: { x: number; y: number; width: number; height: number },
  alignTo: 'center' | 'entry' = 'center',
  rotateDeg = 0
): {
  d: string;
  entryPoint: Vec2;
  entryTangent: Vec2;
  exitPoint: Vec2;
  exitTangent: Vec2;
  nodes: Vec2[];
  scale: number;
} {
  const [minX, minY, viewW, viewH] = fig.viewBox;
  const scale = Math.min(targetZone.width / viewW, targetZone.height / viewH);

  let offsetX: number;
  let offsetY: number;
  const placedW = viewW * scale;
  const placedH = viewH * scale;
  if (alignTo === 'entry') {
    offsetX = targetZone.x - (fig.entry.x - minX) * scale;
    offsetY = targetZone.y - (fig.entry.y - minY) * scale;
  } else {
    offsetX = targetZone.x + (targetZone.width - placedW) / 2;
    offsetY = targetZone.y + (targetZone.height - placedH) / 2;
  }

  const cx = offsetX + placedW / 2;
  const cy = offsetY + placedH / 2;
  const rad = (rotateDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);

  const transformPoint = (x: number, y: number): Vec2 => {
    const sx = offsetX + (x - minX) * scale;
    const sy = offsetY + (y - minY) * scale;
    if (rotateDeg === 0) {
      return {
        x: Math.round(sx * 10) / 10,
        y: Math.round(sy * 10) / 10,
      };
    }
    const dx = sx - cx;
    const dy = sy - cy;
    return {
      x: Math.round((cx + dx * cos - dy * sin) * 10) / 10,
      y: Math.round((cy + dx * sin + dy * cos) * 10) / 10,
    };
  };

  // Tokenize commands and coordinates, transforming pairs so rotation works cleanly
  let scaledD = '';
  const tokens = fig.d.match(/([a-zA-Z])|([-+]?[0-9]*\.?[0-9]+)/g) || [];
  let pendingX: number | null = null;

  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (/^[a-zA-Z]$/.test(t)) {
      pendingX = null;
      scaledD += (scaledD ? ' ' : '') + t;
    } else {
      const val = parseFloat(t);
      if (pendingX === null) {
        pendingX = val;
      } else {
        const pt = transformPoint(pendingX, val);
        scaledD += ` ${pt.x} ${pt.y}`;
        pendingX = null;
      }
    }
  }

  const entryPoint = transformPoint(fig.entry.x, fig.entry.y);
  const exitPoint = transformPoint(fig.exit.x, fig.exit.y);

  const rotateVec = (v: Vec2): Vec2 => {
    const nv = normalizeVec(v);
    if (rotateDeg === 0) return nv;
    return normalizeVec({
      x: nv.x * cos - nv.y * sin,
      y: nv.x * sin + nv.y * cos,
    });
  };

  const entryTangent = rotateVec(fig.entry.tangent);
  const exitTangent = rotateVec(fig.exit.tangent);

  const nodes = (fig.nodes || []).map((n) => transformPoint(n.x, n.y));

  return {
    d: scaledD,
    entryPoint,
    entryTangent,
    exitPoint,
    exitTangent,
    nodes,
    scale,
  };
}
