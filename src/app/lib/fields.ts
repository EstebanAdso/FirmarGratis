// Detección automática de campos para «Rellenar y firmar» (como en iPhone), 100 % en el dispositivo.
//  1. Formularios PDF reales (AcroForm): se leen sus widgets (texto, firma, casillas).
//  2. Documentos planos hechos en Word: se buscan rayas «_____» en el texto y, por el contexto
//     (lo que dice a la izquierda, a la derecha y debajo), se infiere para qué es cada una.
// Las coordenadas se devuelven normalizadas (0..1) respecto a la página tal como se ve.
import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist';

export type FieldType = 'text' | 'signature' | 'check';
export type FieldKind = 'nombre' | 'cedula' | 'fecha' | 'ciudad' | 'numero' | 'dia' | 'texto' | 'firma' | 'casilla';

export interface Field {
  id: string;
  page: number;
  x: number;
  y: number;
  w: number;
  h: number;
  type: FieldType;
  kind: FieldKind;
  /** Texto corto para mostrar: «Nombre completo», «Firma del propietario»… */
  label: string;
  source: 'form' | 'line';
}

const MAX_PAGES = 60;
const MIN_UNDERSCORES = 4;

const LABELS: Record<FieldKind, string> = {
  nombre: 'Nombre completo',
  cedula: 'Número de documento',
  fecha: 'Fecha',
  ciudad: 'Ciudad',
  numero: 'Número',
  dia: 'Día',
  texto: 'Escribe aquí',
  firma: 'Firma',
  casilla: 'Marcar',
};

// ---------- Clasificación por contexto (exportada para pruebas) ----------
const RX = {
  cedula: /(c\.?\s?c\.?|c[ée]dula|nit|documento|identificaci[oó]n|dni|nie|ine|curp|rfc|pasaporte)\s*(de\s+ciudadan[ií]a)?\s*(n[°ºo]\.?|#|no\.?|n[uú]mero)?\s*[:.]?\s*$/i,
  nombre: /(\byo|nombre(s)?( completo)?|señor(a|es)?|sr\.?|sra\.?|poder\s+a|a favor de|autorizo\s+a|apoderado\(?a?\)?|el suscrito|la suscrita|suscrito\(a\))\s*[:.,]?\s*$/i,
  fecha: /(fecha|el d[ií]a)\s*[:.]?\s*$/i,
  ciudad: /(ciudad|municipio|expedida en|expedido en|domiciliad[oa] en|residente en|vecin[oa] de)\s*[:.]?\s*$/i,
  numero: /(#|n[uú]mero|n[°º]|no\.|local|apto\.?|apartamento|casa|oficina|tel[eé]fono|celular|m[oó]vil|matr[ií]cula|placa|cuenta|valor|\$)\s*[:.]?\s*$/i,
  firmaCerca: /firma|firmado|firmante/i,
  rolDebajo: /^(firma|propietari|apoderad|arrendatari|arrendador|deudor|codeudor|representante|testigo|cliente|emplead|trabajador|contratante|contratista|comprador|vendedor|padre|madre|acudiente|tutor|estudiante|solicitante|beneficiari|otorgante|aceptante|el\s|la\s|nombre|c\.?\s?c|c[ée]dula)/i,
};

export function classify(left: string, right: string, below: string, aloneOnLine: boolean, length: number, prevKind?: FieldKind): { type: FieldType; kind: FieldKind; label: string } {
  const l = left.replace(/\s+/g, ' ').trim();
  const r = right.replace(/\s+/g, ' ').trim();
  const b = below.replace(/\s+/g, ' ').trim();
  // Firma: la raya está sola en su renglón y debajo dice quién firma, o el texto pide una firma
  if ((aloneOnLine && length >= 12 && (RX.rolDebajo.test(b) || RX.firmaCerca.test(b))) || /firma\s*[:.]?\s*$/i.test(l)) {
    const who = b.split(/\s{2,}|\n/)[0]?.replace(/[:.]+$/, '').trim();
    const nice = who && !/^firma$/i.test(who) && who.length <= 30 ? `Firma · ${who}` : 'Firma';
    return { type: 'signature', kind: 'firma', label: nice };
  }
  let kind: FieldKind = 'texto';
  if (/^d[ií]as?\b/i.test(r)) kind = 'dia';
  else if (RX.cedula.test(l)) kind = 'cedula';
  else if (RX.fecha.test(l)) kind = 'fecha';
  else if (RX.ciudad.test(l)) kind = 'ciudad';
  else if (prevKind === 'cedula' && /\bde\s*$/i.test(l) && l.length < 8) kind = 'ciudad'; // «C.C. # ___ de ___» → ciudad de expedición
  else if (RX.nombre.test(l)) kind = 'nombre';
  else if (RX.numero.test(l)) kind = 'numero';
  let label = LABELS[kind];
  if (kind === 'texto') {
    // Usa las últimas palabras antes de la raya como pista («en calidad de …»)
    const hint = l.split(' ').slice(-3).join(' ').replace(/[:.,]+$/, '');
    if (hint && hint.length <= 28 && /[a-záéíóúñ]/i.test(hint)) label = hint.charAt(0).toUpperCase() + hint.slice(1);
  }
  return { type: 'text', kind, label };
}

// ---------- Medición del ancho de una parte del texto dentro de un ítem ----------
let measureCtx: CanvasRenderingContext2D | null = null;
function measure(s: string): number {
  if (!measureCtx) {
    measureCtx = document.createElement('canvas').getContext('2d')!;
    measureCtx.font = '100px Helvetica, Arial, sans-serif';
  }
  return measureCtx.measureText(s).width;
}

interface Run { x0: number; x1: number; y: number; size: number; left: string; right: string; underscores: number }
interface Piece { x0: number; x1: number; y: number; size: number; str: string }

async function linesFromPage(page: PDFPageProxy) {
  const vp = page.getViewport({ scale: 1 });
  const tc = await page.getTextContent();
  const pieces: Piece[] = [];
  for (const it of tc.items as Array<{ str?: string; transform: number[]; width: number }>) {
    if (!it.str || !it.str.trim()) continue;
    const t = it.transform;
    const size = Math.hypot(t[2]!, t[3]!) || Math.hypot(t[0]!, t[1]!) || 10;
    const norm = Math.hypot(t[0]!, t[1]!) || 1;
    const [ax, ay] = vp.convertToViewportPoint(t[4]!, t[5]!) as [number, number];
    const [bx, by] = vp.convertToViewportPoint(t[4]! + (it.width * t[0]!) / norm, t[5]! + (it.width * t[1]!) / norm) as [number, number];
    if (Math.abs(by - ay) > size * 0.3) continue; // texto vertical o girado: se omite
    pieces.push({ x0: Math.min(ax, bx), x1: Math.max(ax, bx), y: (ay + by) / 2, size, str: it.str });
  }
  return { vp, pieces };
}

function runsIn(p: Piece): Run[] {
  const out: Run[] = [];
  const re = /_{4,}/g;
  const total = measure(p.str) || 1;
  let m: RegExpExecArray | null;
  while ((m = re.exec(p.str))) {
    const a = measure(p.str.slice(0, m.index)) / total;
    const b = measure(p.str.slice(0, m.index + m[0].length)) / total;
    const w = p.x1 - p.x0;
    out.push({
      x0: p.x0 + a * w,
      x1: p.x0 + b * w,
      y: p.y,
      size: p.size,
      left: p.str.slice(0, m.index),
      right: p.str.slice(m.index + m[0].length),
      underscores: m[0].length,
    });
  }
  return out;
}

async function lineFields(page: PDFPageProxy, index: number): Promise<Field[]> {
  const { vp, pieces } = await linesFromPage(page);
  const W = vp.width;
  const H = vp.height;
  // Rayas encontradas en cada pedazo de texto
  let runs: Run[] = pieces.flatMap((p) => runsIn(p).map((r) => ({ ...r, piece: p })));
  // Unir rayas contiguas en el mismo renglón (Word a veces las parte en varios pedazos)
  runs.sort((a, b) => a.y - b.y || a.x0 - b.x0);
  const merged: Run[] = [];
  for (const r of runs) {
    const last = merged[merged.length - 1];
    if (last && Math.abs(last.y - r.y) < r.size * 0.4 && r.x0 - last.x1 < r.size * 0.6 && !r.left.trim() && !last.right.trim()) {
      last.x1 = r.x1;
      last.underscores += r.underscores;
      last.right = r.right;
    } else merged.push({ ...r });
  }
  runs = merged;

  const sameLine = (y: number, size: number) => pieces.filter((p) => Math.abs(p.y - y) < size * 0.5).sort((a, b) => a.x0 - b.x0);
  const out: Field[] = [];
  let prevKind: FieldKind | undefined;
  let prevLineY = -1;
  for (const r of runs) {
    // El contexto se mantiene en renglones seguidos («C.C. # ___» al final de uno y «de ___» al inicio del otro)
    if (prevLineY >= 0 && r.y - prevLineY > r.size * 3) prevKind = undefined;
    prevLineY = r.y;
    const line = sameLine(r.y, r.size);
    // Texto a la izquierda/derecha en el renglón (fuera del pedazo propio)
    const leftText = line.filter((p) => p.x1 <= r.x0 + 1 && !/^_+$/.test(p.str.trim())).map((p) => p.str).join(' ');
    const rightText = line.filter((p) => p.x0 >= r.x1 - 1 && !/^_+$/.test(p.str.trim())).map((p) => p.str).join(' ');
    const left = `${leftText} ${r.left}`.trim();
    const right = `${r.right} ${rightText}`.trim();
    // Lo que hay justo debajo, alineado con la raya (p. ej. «Propietario», «Apoderado»)
    const below = pieces
      .filter((p) => p.y > r.y + r.size * 0.4 && p.y < r.y + r.size * 2.8 && p.x1 > r.x0 - r.size && p.x0 < r.x1)
      .sort((a, b) => a.y - b.y || a.x0 - b.x0)
      .map((p) => p.str)
      .join(' ');
    // «Sola en su renglón»: no hay palabras pegadas a la izquierda en la misma columna
    // Cualquier texto (que no sean rayas) a la izquierda en el mismo renglón cuenta: «C.C. # ___» no está sola
    const nearLeft = /[^\s_]/.test(r.left) || line.some((p) => p.x1 <= r.x0 + 1 && p.x1 > r.x0 - r.size * 4 && /[^\s_]/.test(p.str));
    const alone = !nearLeft && !/^[\s,.;:]*[a-záéíóúñ]/i.test(r.right);
    const c = classify(alone ? '' : left, right, below, alone, r.underscores, prevKind);
    prevKind = c.kind;
    const h = r.size * 1.3;
    out.push({
      id: `l${index}-${out.length}`,
      page: index,
      x: r.x0 / W,
      y: (r.y - r.size * 1.05) / H,
      w: (r.x1 - r.x0) / W,
      h: h / H,
      type: c.type,
      kind: c.kind,
      label: c.label,
      source: 'line',
    });
  }
  return out;
}

async function formFields(page: PDFPageProxy, index: number): Promise<Field[]> {
  const vp = page.getViewport({ scale: 1 });
  const annots = await page.getAnnotations().catch(() => []);
  const out: Field[] = [];
  for (const a of annots as Array<Record<string, unknown>>) {
    if (a.subtype !== 'Widget' || !Array.isArray(a.rect) || a.readOnly || a.hidden) continue;
    const rc = a.rect as number[];
    const [x1, y1] = vp.convertToViewportPoint(rc[0]!, rc[1]!) as number[];
    const [x2, y2] = vp.convertToViewportPoint(rc[2]!, rc[3]!) as number[];
    const x = Math.min(x1!, x2!), y = Math.min(y1!, y2!), w = Math.abs(x2! - x1!), h = Math.abs(y2! - y1!);
    if (w < 4 || h < 4) continue;
    const name = String(a.alternativeText || a.fieldName || '').trim();
    let type: FieldType | null = null;
    let kind: FieldKind = 'texto';
    if (a.fieldType === 'Sig') (type = 'signature'), (kind = 'firma');
    else if (a.fieldType === 'Tx') {
      type = 'text';
      kind = classify(name, '', '', false, 0).kind;
    } else if (a.fieldType === 'Btn' && a.checkBox) (type = 'check'), (kind = 'casilla');
    if (!type) continue;
    out.push({
      id: `f${index}-${out.length}`,
      page: index,
      x: x / vp.width,
      y: y / vp.height,
      w: w / vp.width,
      h: h / vp.height,
      type,
      kind,
      label: name && name.length <= 32 && !/^(text|field|campo)\s*\d*$/i.test(name) ? name : LABELS[kind],
      source: 'form',
    });
  }
  return out;
}

/** Detecta los campos de todo el documento (máx. 60 páginas). Nunca lanza: ante un error devuelve lo encontrado. */
export async function detectFields(doc: PDFDocumentProxy): Promise<Field[]> {
  const all: Field[] = [];
  const pages = Math.min(doc.numPages, MAX_PAGES);
  for (let i = 0; i < pages; i++) {
    try {
      const page = await doc.getPage(i + 1);
      const form = await formFields(page, i);
      const lines = await lineFields(page, i);
      // Si el PDF ya trae un campo de formulario encima de una raya, gana el del formulario
      const overlaps = (a: Field, b: Field) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
      all.push(...form, ...lines.filter((l) => !form.some((f) => overlaps(f, l))));
    } catch {
      /* página ilegible: seguir con las demás */
    }
  }
  return all;
}

export const fieldOrder = (a: Field, b: Field) => a.page - b.page || a.y - b.y || a.x - b.x;

// ---------- Autocompletar (solo en este dispositivo) ----------
const AF_KEY = 'fg.autofill.v1';
const REMEMBER: FieldKind[] = ['nombre', 'cedula', 'ciudad'];

export function autofillSuggestions(kind: FieldKind): string[] {
  if (!REMEMBER.includes(kind)) return [];
  try {
    const all = JSON.parse(localStorage.getItem(AF_KEY) || '{}') as Record<string, string[]>;
    return Array.isArray(all[kind]) ? all[kind]!.slice(0, 3) : [];
  } catch {
    return [];
  }
}

export function rememberValue(kind: FieldKind, value: string) {
  const v = value.trim().slice(0, 80);
  if (!v || !REMEMBER.includes(kind)) return;
  try {
    const all = JSON.parse(localStorage.getItem(AF_KEY) || '{}') as Record<string, string[]>;
    all[kind] = [v, ...(all[kind] ?? []).filter((x) => x !== v)].slice(0, 3);
    localStorage.setItem(AF_KEY, JSON.stringify(all));
  } catch {
    /* almacenamiento bloqueado */
  }
}

export const TODAY_FOR: Partial<Record<FieldKind, () => string>> = {
  fecha: () => new Intl.DateTimeFormat('es', { day: '2-digit', month: '2-digit', year: 'numeric' }).format(new Date()),
  dia: () => String(new Date().getDate()),
};
