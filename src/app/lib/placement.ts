// Modelo de elementos colocados sobre el documento y conversión a coordenadas PDF.
// Las posiciones se guardan normalizadas (0..1) respecto a la página TAL COMO SE VE (ya rotada),
// con origen arriba-izquierda. Así el zoom no afecta los datos.

export type ItemKind = 'image' | 'text';

export interface Item {
  id: string;
  page: number; // índice base 0
  kind: ItemKind;
  x: number;
  y: number;
  w: number;
  h: number;
  /** PNG transparente (dataURL) para firmas, iniciales, sellos y checks */
  src?: string;
  /** texto para fechas y campos de texto */
  text?: string;
  color?: string; // #rrggbb
  role?: 'signature' | 'initials' | 'date' | 'text' | 'check';
  /** Campo detectado que este elemento rellena (para ocultar el campo y volver a mostrarlo si se borra) */
  fieldId?: string;
}

export interface Box { x: number; y: number; width: number; height: number }

/**
 * Convierte un punto en coordenadas de pantalla (U a la derecha, V hacia abajo, en puntos,
 * relativo a la página rotada) a coordenadas de usuario PDF (origen abajo-izquierda del CropBox).
 */
export function displayToPdf(U: number, V: number, box: Box, rotation: number): { x: number; y: number } {
  const r = ((rotation % 360) + 360) % 360;
  const { x: bx, y: by, width: bw, height: bh } = box;
  switch (r) {
    case 90:
      return { x: bx + V, y: by + U };
    case 180:
      return { x: bx + bw - U, y: by + V };
    case 270:
      return { x: bx + bw - V, y: by + bh - U };
    default:
      return { x: bx + U, y: by + bh - V };
  }
}

/** Tamaño de la página tal como se ve (intercambia ancho/alto en 90/270). */
export function displaySize(box: Box, rotation: number) {
  const r = ((rotation % 360) + 360) % 360;
  return r === 90 || r === 270 ? { w: box.height, h: box.width } : { w: box.width, h: box.height };
}

/**
 * Para dibujar una imagen "derecha" en una página rotada: el ancla de pdf-lib es la esquina
 * inferior-izquierda de la imagen en su propio marco, que en pantalla es (x, y + h).
 */
export function imageAnchor(item: Pick<Item, 'x' | 'y' | 'w' | 'h'>, box: Box, rotation: number) {
  const d = displaySize(box, rotation);
  const U = item.x * d.w;
  const V = (item.y + item.h) * d.h;
  const p = displayToPdf(U, V, box, rotation);
  return { x: p.x, y: p.y, width: item.w * d.w, height: item.h * d.h, rotate: ((rotation % 360) + 360) % 360 };
}

export function clampItem<T extends Pick<Item, 'x' | 'y' | 'w' | 'h'>>(it: T): T {
  const w = Math.min(Math.max(it.w, 0.01), 1);
  const h = Math.min(Math.max(it.h, 0.005), 1);
  return { ...it, w, h, x: Math.min(Math.max(it.x, 0), 1 - w), y: Math.min(Math.max(it.y, 0), 1 - h) };
}

export const uid = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : Math.random().toString(36).slice(2);
