// Utilidades de firma: recorte, eliminación de fondo, firmas escritas y almacenamiento local.

export const INK_COLORS = [
  { id: 'azul', label: 'Azul bolígrafo', value: '#1d3fc4' },
  { id: 'negro', label: 'Negro', value: '#111827' },
  { id: 'azul-oscuro', label: 'Azul oscuro', value: '#14213d' },
  { id: 'rojo', label: 'Rojo', value: '#b91c1c' },
] as const;

export const SIGN_FONTS = [
  { family: 'Caveat Variable', label: 'Manuscrita', weight: 600 },
  { family: 'Dancing Script', label: 'Elegante', weight: 600 },
  { family: 'Great Vibes', label: 'Caligrafía', weight: 400 },
  { family: 'Homemade Apple', label: 'A pulso', weight: 400 },
  { family: 'Satisfy', label: 'Fluida', weight: 400 },
] as const;

/** Recorta los bordes transparentes de un canvas y devuelve un PNG dataURL con su proporción. */
export function trimCanvas(src: HTMLCanvasElement, pad = 6): { url: string; ratio: number } | null {
  const ctx = src.getContext('2d', { willReadFrequently: true })!;
  const { width: W, height: H } = src;
  const data = ctx.getImageData(0, 0, W, H).data;
  let x0 = W, y0 = H, x1 = -1, y1 = -1;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (data[(y * W + x) * 4 + 3]! > 8) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  if (x1 < 0) return null;
  x0 = Math.max(0, x0 - pad);
  y0 = Math.max(0, y0 - pad);
  x1 = Math.min(W - 1, x1 + pad);
  y1 = Math.min(H - 1, y1 + pad);
  const w = x1 - x0 + 1;
  const h = y1 - y0 + 1;
  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  out.getContext('2d')!.drawImage(src, x0, y0, w, h, 0, 0, w, h);
  const url = out.toDataURL('image/png');
  out.width = out.height = 0;
  return { url, ratio: w / h };
}

/**
 * Convierte la foto de una firma en papel en un PNG transparente:
 * escala de grises → umbral adaptativo por luminancia → tinta recoloreada.
 */
export async function cleanSignaturePhoto(file: Blob, opts: { color?: string | null; threshold?: number } = {}): Promise<{ url: string; ratio: number } | null> {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' } as ImageBitmapOptions);
  const max = 1400;
  const s = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * s);
  c.height = Math.round(bmp.height * s);
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close();
  const img = ctx.getImageData(0, 0, c.width, c.height);
  const d = img.data;
  // Fondo estimado: percentil alto de luminancia
  const hist = new Uint32Array(256);
  for (let i = 0; i < d.length; i += 4) hist[(d[i]! * 0.299 + d[i + 1]! * 0.587 + d[i + 2]! * 0.114) | 0]!++;
  const total = d.length / 4;
  let acc = 0, paper = 255;
  for (let v = 255; v >= 0; v--) {
    acc += hist[v]!;
    if (acc > total * 0.5) { paper = v; break; }
  }
  const thr = opts.threshold ?? Math.max(40, paper - 55);
  const soft = 30;
  const tint = opts.color ? hexToRgb(opts.color) : null;
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i]!, g = d[i + 1]!, b = d[i + 2]!;
    const alphaIn = d[i + 3]! / 255;
    const lum = r * 0.299 + g * 0.587 + b * 0.114;
    let a = lum >= thr ? 0 : lum <= thr - soft ? 1 : (thr - lum) / soft;
    a *= alphaIn;
    if (tint) {
      d[i] = tint[0]; d[i + 1] = tint[1]; d[i + 2] = tint[2];
    }
    d[i + 3] = Math.round(a * 255);
  }
  ctx.putImageData(img, 0, 0);
  const res = trimCanvas(c, 4);
  c.width = c.height = 0;
  return res;
}

export function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Dibuja texto con una fuente manuscrita y devuelve un PNG recortado. */
export async function typedSignature(text: string, family: string, weight: number, color: string): Promise<{ url: string; ratio: number } | null> {
  const t = text.trim().slice(0, 60);
  if (!t) return null;
  const size = 160;
  try {
    await document.fonts.load(`${weight} ${size}px "${family}"`, t);
  } catch {
    /* usa la de respaldo */
  }
  const c = document.createElement('canvas');
  const ctx = c.getContext('2d')!;
  ctx.font = `${weight} ${size}px "${family}", cursive`;
  const m = ctx.measureText(t);
  c.width = Math.ceil(m.width + size);
  c.height = Math.ceil(size * 1.9);
  ctx.font = `${weight} ${size}px "${family}", cursive`;
  ctx.fillStyle = color;
  ctx.textBaseline = 'middle';
  ctx.fillText(t, size / 2, c.height / 2);
  const res = trimCanvas(c, 10);
  c.width = c.height = 0;
  return res;
}

/** Marca de verificación (✓) o equis (✗) como PNG. */
export function markPng(kind: 'check' | 'x', color: string): { url: string; ratio: number } {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.strokeStyle = color;
  ctx.lineWidth = 16;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  if (kind === 'check') {
    ctx.moveTo(18, 68); ctx.lineTo(50, 100); ctx.lineTo(110, 28);
  } else {
    ctx.moveTo(24, 24); ctx.lineTo(104, 104); ctx.moveTo(104, 24); ctx.lineTo(24, 104);
  }
  ctx.stroke();
  return { url: c.toDataURL('image/png'), ratio: 1 };
}

// ---------- Firmas guardadas (sólo en este dispositivo) ----------
export interface SavedSig { id: string; url: string; ratio: number; kind: 'signature' | 'initials'; created: number }
const KEY = 'fg.signatures.v1';
const MAX_SAVED = 12;

export function loadSaved(): SavedSig[] {
  try {
    const raw = localStorage.getItem(KEY);
    const arr = raw ? (JSON.parse(raw) as SavedSig[]) : [];
    return Array.isArray(arr) ? arr.filter((s) => typeof s?.url === 'string' && s.url.startsWith('data:image/png;base64,')) : [];
  } catch {
    return [];
  }
}

export function saveSig(sig: Omit<SavedSig, 'id' | 'created'>): SavedSig[] {
  const list = loadSaved();
  if (list.some((s) => s.url === sig.url)) return list;
  const next = [{ ...sig, id: Math.random().toString(36).slice(2), created: Date.now() }, ...list].slice(0, MAX_SAVED);
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* almacenamiento lleno o bloqueado */
  }
  return next;
}

export function deleteSig(id: string): SavedSig[] {
  const next = loadSaved().filter((s) => s.id !== id);
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* ignore */
  }
  return next;
}
