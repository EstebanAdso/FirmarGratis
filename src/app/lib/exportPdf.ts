import { PDFDocument, StandardFonts, rgb, degrees, type PDFFont } from '@cantoo/pdf-lib';
import { imageAnchor, displaySize, displayToPdf, type Item } from './placement';

export interface ExportOptions {
  fileName: string;
  certificate?: { signerName: string } | null;
  flattenForms?: boolean;
}

function hexToRgb(hex = '#14213d') {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  const n = m ? parseInt(m[1]!, 16) : 0x14213d;
  return rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
}

function dataUrlToBytes(url: string): Uint8Array {
  const [, b64 = ''] = url.split(',');
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const d = await crypto.subtle.digest('SHA-256', bytes as BufferSource);
  return Array.from(new Uint8Array(d), (b) => b.toString(16).padStart(2, '0')).join('');
}

/** Helvetica estándar sólo admite WinAnsi: reemplazamos lo que no se pueda codificar. */
export function safeText(font: PDFFont, text: string): string {
  let out = '';
  for (const ch of text.normalize('NFC')) {
    try {
      font.encodeText(ch);
      out += ch;
    } catch {
      out += ch.normalize('NFD').replace(/[̀-ͯ]/g, '') || '?';
    }
  }
  return out;
}

export async function applyItems(srcBytes: Uint8Array, items: Item[], opts: ExportOptions): Promise<Uint8Array> {
  const pdf = await PDFDocument.load(srcBytes, { ignoreEncryption: false, updateMetadata: false });
  if (opts.flattenForms) {
    try {
      pdf.getForm().flatten();
    } catch {
      /* sin formulario */
    }
  }
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const pages = pdf.getPages();
  const cache = new Map<string, Awaited<ReturnType<typeof pdf.embedPng>>>();

  for (const it of items) {
    const page = pages[it.page];
    if (!page) continue;
    const box = page.getCropBox();
    const rot = page.getRotation().angle;
    if (it.kind === 'image' && it.src) {
      let img = cache.get(it.src);
      if (!img) {
        img = await pdf.embedPng(dataUrlToBytes(it.src));
        cache.set(it.src, img);
      }
      const a = imageAnchor(it, box, rot);
      page.drawImage(img, { x: a.x, y: a.y, width: a.width, height: a.height, rotate: degrees(a.rotate) });
    } else if (it.kind === 'text' && it.text) {
      const d = displaySize(box, rot);
      const size = it.h * d.h * 0.78;
      const ascent = font.heightAtSize(size, { descender: false });
      const U = it.x * d.w;
      const V = it.y * d.h + (it.h * d.h - ascent) / 2 + ascent;
      const p = displayToPdf(U, V, box, rot);
      page.drawText(safeText(font, it.text), { x: p.x, y: p.y, size, font, color: hexToRgb(it.color), rotate: degrees(rot) });
    }
  }

  if (opts.certificate) {
    await addCertificate(pdf, srcBytes, items, opts);
  }

  pdf.setProducer('FirmarGratis (firmargratis.com)');
  pdf.setModificationDate(new Date());
  return pdf.save({ useObjectStreams: true });
}

async function addCertificate(pdf: PDFDocument, original: Uint8Array, items: Item[], opts: ExportOptions) {
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const hash = await sha256Hex(original);
  const now = new Date();
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  const when = new Intl.DateTimeFormat('es', { dateStyle: 'long', timeStyle: 'long', timeZone: tz }).format(now);
  const page = pdf.addPage([595.28, 841.89]);
  const ink = rgb(0.08, 0.13, 0.24);
  const blue = rgb(0.11, 0.25, 0.77);
  const soft = rgb(0.27, 0.32, 0.42);
  // cuadrícula sutil
  for (let x = 0; x <= 595; x += 24) page.drawLine({ start: { x, y: 0 }, end: { x, y: 842 }, thickness: 0.4, color: rgb(0.84, 0.89, 0.96) });
  for (let y = 0; y <= 842; y += 24) page.drawLine({ start: { x: 0, y }, end: { x: 595, y }, thickness: 0.4, color: rgb(0.84, 0.89, 0.96) });
  page.drawLine({ start: { x: 56, y: 0 }, end: { x: 56, y: 842 }, thickness: 1.2, color: rgb(0.88, 0.28, 0.3) });
  let y = 770;
  const line = (label: string, value: string) => {
    page.drawText(safeText(bold, label), { x: 80, y, size: 10, font: bold, color: soft });
    y -= 16;
    for (const chunk of wrap(safeText(font, value), 78)) {
      page.drawText(chunk, { x: 80, y, size: 11.5, font, color: ink });
      y -= 16;
    }
    y -= 10;
  };
  page.drawText('Constancia de firma electronica', { x: 80, y, size: 22, font: bold, color: blue });
  y -= 40;
  line('Documento', opts.fileName);
  if (opts.certificate?.signerName) line('Firmado por (declarado por quien firma)', opts.certificate.signerName);
  line('Fecha y hora (reloj de este dispositivo)', `${when} (${tz})`);
  line('Huella SHA-256 del documento original', hash);
  line('Elementos agregados', `${items.length} (firmas, iniciales, fechas o textos) en ${new Set(items.map((i) => i.page)).size} pagina(s)`);
  line('Herramienta', 'FirmarGratis - firmargratis.com. El documento se proceso en el dispositivo de quien firma; no se subio a ningun servidor.');
  y -= 8;
  const note =
    'Esta es una firma electronica simple. Su valor probatorio depende de la ley aplicable y del acuerdo entre las partes. No es una firma digital certificada ni una firma electronica avanzada o cualificada. FirmarGratis no verifico la identidad de quien firma; los datos de fecha, hora y nombre provienen del dispositivo de quien firma. FirmarGratis no es una entidad de certificacion.';
  for (const chunk of wrap(note, 88)) {
    page.drawText(chunk, { x: 80, y, size: 9.5, font, color: soft });
    y -= 13;
  }
}

function wrap(text: string, max: number): string[] {
  const out: string[] = [];
  // dividir palabras largas (como el hash)
  const words = text.split(/\s+/).flatMap((w) => (w.length > max ? w.match(new RegExp(`.{1,${max}}`, 'g')) ?? [w] : [w]));
  let cur = '';
  for (const w of words) {
    if ((cur + ' ' + w).trim().length > max) {
      out.push(cur);
      cur = w;
    } else cur = (cur + ' ' + w).trim();
  }
  if (cur) out.push(cur);
  return out;
}
