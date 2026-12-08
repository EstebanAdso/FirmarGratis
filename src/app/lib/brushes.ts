// Pinceles de firma basados en perfect-freehand (la misma técnica de trazo que usa Excalidraw/tldraw).
import { getStroke, type StrokeOptions } from 'perfect-freehand';

export type BrushId = 'boligrafo' | 'pluma' | 'marcador' | 'pincel';
export type ThicknessId = 'fino' | 'medio' | 'grueso';

export interface Brush { id: BrushId; label: string; sizeMul: number; options: StrokeOptions }

export const BRUSHES: Brush[] = [
  // Trazo casi uniforme, como un bolígrafo de tinta
  { id: 'boligrafo', label: 'Bolígrafo', sizeMul: 1, options: { thinning: 0.25, smoothing: 0.6, streamline: 0.45, start: { taper: 0, cap: true }, end: { taper: 0, cap: true } } },
  // Varía con la velocidad y afina los extremos, como una estilográfica
  { id: 'pluma', label: 'Pluma', sizeMul: 1.25, options: { thinning: 0.65, smoothing: 0.55, streamline: 0.5, start: { taper: 18, cap: true }, end: { taper: 28, cap: true } } },
  // Grueso y parejo
  { id: 'marcador', label: 'Marcador', sizeMul: 1.9, options: { thinning: 0, smoothing: 0.6, streamline: 0.5, start: { cap: true }, end: { cap: true } } },
  // Muy expresivo, con puntas largas
  { id: 'pincel', label: 'Pincel', sizeMul: 1.8, options: { thinning: 0.82, smoothing: 0.5, streamline: 0.45, start: { taper: 40, cap: true }, end: { taper: 60, cap: true } } },
];

export const THICKNESS: { id: ThicknessId; label: string; mul: number }[] = [
  { id: 'fino', label: 'Fino', mul: 0.7 },
  { id: 'medio', label: 'Medio', mul: 1 },
  { id: 'grueso', label: 'Grueso', mul: 1.45 },
];

export const brushById = (id: BrushId) => BRUSHES.find((b) => b.id === id) ?? BRUSHES[0]!;
export const thicknessMul = (id: ThicknessId) => THICKNESS.find((t) => t.id === id)?.mul ?? 1;

/** Un trazo: puntos [x, y, presión] y si vino de un lápiz real (presión verdadera). */
export interface InkStroke { pts: [number, number, number][]; pen: boolean }

/** Contorno del trazo como Path2D, en coordenadas transformadas por (escala, desplazamiento). */
export function strokePath(s: InkStroke, brush: Brush, size: number, scale = 1, ox = 0, oy = 0): Path2D {
  const pts = s.pts.map(([x, y, p]) => [(x - ox) * scale, (y - oy) * scale, p] as [number, number, number]);
  const outline = getStroke(pts, {
    ...brush.options,
    size: size * brush.sizeMul * scale,
    simulatePressure: !s.pen,
    last: true,
    start: scaleTaper(brush.options.start, scale),
    end: scaleTaper(brush.options.end, scale),
  });
  return outlineToPath(outline);
}

function scaleTaper<T extends { taper?: number | boolean } | undefined>(o: T, scale: number): T {
  if (!o || typeof o.taper !== 'number') return o;
  return { ...o, taper: o.taper * scale } as T;
}

/** Convierte el polígono de contorno en un camino suave (curvas cuadráticas entre puntos medios). */
function outlineToPath(points: number[][]): Path2D {
  const path = new Path2D();
  const n = points.length;
  if (n < 2) return path;
  const [x0, y0] = points[0]!;
  path.moveTo(x0!, y0!);
  for (let i = 0; i < n; i++) {
    const [ax, ay] = points[i]!;
    const [bx, by] = points[(i + 1) % n]!;
    path.quadraticCurveTo(ax!, ay!, (ax! + bx!) / 2, (ay! + by!) / 2);
  }
  path.closePath();
  return path;
}

/** Camino SVG de muestra para previsualizar cada pincel en su botón. */
export function brushPreviewPath(brush: Brush, size: number): string {
  const pts: [number, number, number][] = [];
  for (let i = 0; i <= 40; i++) {
    const t = i / 40;
    pts.push([6 + t * 68, 16 + Math.sin(t * Math.PI * 2.2) * 8 * (1 - t * 0.3), 0.5]);
  }
  const outline = getStroke(pts, { ...brush.options, size: size * brush.sizeMul, simulatePressure: true, last: true });
  if (outline.length < 2) return '';
  const f = (n: number) => n.toFixed(1);
  let d = `M${f(outline[0]![0]!)} ${f(outline[0]![1]!)}`;
  for (let i = 0; i < outline.length; i++) {
    const [ax, ay] = outline[i]!;
    const [bx, by] = outline[(i + 1) % outline.length]!;
    d += ` Q${f(ax!)} ${f(ay!)} ${f((ax! + bx!) / 2)} ${f((ay! + by!) / 2)}`;
  }
  return d + 'Z';
}

// ---- Preferencias de tinta (solo en este dispositivo) ----
export interface InkPrefs { color: string; brush: BrushId; thickness: ThicknessId }
const PREFS_KEY = 'fg.ink.v1';
export const DEFAULT_INK: InkPrefs = { color: '#111827', brush: 'boligrafo', thickness: 'medio' };

export function loadInk(): InkPrefs {
  try {
    const v = JSON.parse(localStorage.getItem(PREFS_KEY) || 'null');
    if (v && /^#[0-9a-f]{6}$/i.test(v.color) && BRUSHES.some((b) => b.id === v.brush) && THICKNESS.some((t) => t.id === v.thickness)) return v;
  } catch {
    /* sin preferencias */
  }
  return { ...DEFAULT_INK };
}
export function saveInk(p: InkPrefs) {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(p));
  } catch {
    /* almacenamiento bloqueado */
  }
}
