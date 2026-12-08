// Convierte cualquier entrada (PDF, Word, imagen) a bytes de PDF, todo en el navegador.
import { PDFDocument } from '@cantoo/pdf-lib';
import { detectKind, FileError, type Kind } from './files';

export type Progress = (msg: string) => void;

const A4 = { w: 595.28, h: 841.89 };

/** Decodifica una imagen y la re-codifica como JPEG/PNG limpia (elimina metadatos EXIF y aplica la orientación). */
export async function normalizeImage(file: Blob, maxSide = 2600): Promise<{ bytes: Uint8Array; type: 'jpg' | 'png'; w: number; h: number }> {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' } as ImageBitmapOptions).catch(() => {
    throw new FileError('No pudimos abrir esta imagen. Puede estar dañada.');
  });
  const scale = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
  const w = Math.round(bmp.width * scale);
  const h = Math.round(bmp.height * scale);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(bmp, 0, 0, w, h);
  bmp.close();
  const blob = await new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new FileError('No pudimos procesar la imagen.'))), 'image/jpeg', 0.88));
  c.width = c.height = 0;
  return { bytes: new Uint8Array(await blob.arrayBuffer()), type: 'jpg', w, h };
}

export type FitMode = 'a4' | 'original';

export async function imagesToPdf(files: Blob[], fit: FitMode = 'a4', onProgress?: Progress): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  for (let i = 0; i < files.length; i++) {
    onProgress?.(`Agregando imagen ${i + 1} de ${files.length}…`);
    const img = await normalizeImage(files[i]!);
    const emb = await pdf.embedJpg(img.bytes);
    if (fit === 'original') {
      const pw = img.w * 0.75;
      const ph = img.h * 0.75;
      const p = pdf.addPage([pw, ph]);
      p.drawImage(emb, { x: 0, y: 0, width: pw, height: ph });
    } else {
      const landscape = img.w > img.h;
      const pw = landscape ? A4.h : A4.w;
      const ph = landscape ? A4.w : A4.h;
      const margin = 24;
      const s = Math.min((pw - margin * 2) / img.w, (ph - margin * 2) / img.h);
      const w = img.w * s;
      const h = img.h * s;
      const p = pdf.addPage([pw, ph]);
      p.drawImage(emb, { x: (pw - w) / 2, y: (ph - h) / 2, width: w, height: h });
    }
  }
  pdf.setProducer('FirmarGratis');
  pdf.setCreator('firmargratis.com');
  return pdf.save();
}

/** Word (.docx) → PDF. Se dibuja el documento con docx-preview y cada página se rasteriza. */
export async function docxToPdf(file: Blob, onProgress?: Progress): Promise<Uint8Array> {
  onProgress?.('Leyendo tu documento de Word…');
  const [{ renderAsync }, { default: html2canvas }] = await Promise.all([import('docx-preview'), import('html2canvas-pro')]);
  const host = document.createElement('div');
  host.setAttribute('aria-hidden', 'true');
  Object.assign(host.style, { position: 'fixed', left: '-100000px', top: '0', width: '1200px', background: '#fff', zIndex: '-1' });
  const styles = document.createElement('div');
  host.appendChild(styles);
  const body = document.createElement('div');
  host.appendChild(body);
  document.body.appendChild(host);
  try {
    await renderAsync(file, body, styles, {
      inWrapper: false,
      breakPages: true,
      ignoreLastRenderedPageBreak: false,
      experimental: true,
      renderHeaders: true,
      renderFooters: true,
      renderFootnotes: true,
      renderEndnotes: true,
      renderComments: false,
      renderChanges: false,
      useBase64URL: true,
    });
    // Esperar fuentes e imágenes
    await document.fonts.ready;
    await Promise.all(
      Array.from(body.querySelectorAll('img')).map((im) => (im.complete ? null : new Promise((r) => { im.onload = im.onerror = r; }))),
    );
    const sections = Array.from(body.querySelectorAll<HTMLElement>('section.docx'));
    if (!sections.length) throw new FileError('El documento de Word parece estar vacío.');
    const pdf = await PDFDocument.create();
    for (let i = 0; i < sections.length; i++) {
      onProgress?.(`Convirtiendo página ${i + 1} de ${sections.length}…`);
      const s = sections[i]!;
      const rect = s.getBoundingClientRect();
      const canvas = await html2canvas(s, { scale: 2, backgroundColor: '#ffffff', logging: false, useCORS: false, width: rect.width, height: rect.height });
      const blob = await new Promise<Blob>((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error('toBlob'))), 'image/jpeg', 0.9));
      canvas.width = canvas.height = 0;
      const emb = await pdf.embedJpg(new Uint8Array(await blob.arrayBuffer()));
      const pw = rect.width * 0.75; // px → pt
      const ph = rect.height * 0.75;
      const page = pdf.addPage([pw, ph]);
      page.drawImage(emb, { x: 0, y: 0, width: pw, height: ph });
    }
    pdf.setProducer('FirmarGratis');
    return await pdf.save();
  } catch (e) {
    if (e instanceof FileError) throw e;
    console.error(e);
    throw new FileError('No pudimos convertir este Word. Prueba guardándolo como PDF desde Word o Google Docs.');
  } finally {
    host.remove();
  }
}

export interface Loaded {
  bytes: Uint8Array;
  sourceKind: Kind;
}

export async function anyToPdf(file: Blob, onProgress?: Progress): Promise<Loaded> {
  const kind = await detectKind(file);
  if (kind === 'pdf') return { bytes: new Uint8Array(await file.arrayBuffer()), sourceKind: kind };
  if (kind === 'docx') return { bytes: await docxToPdf(file, onProgress), sourceKind: kind };
  onProgress?.('Preparando tu imagen…');
  return { bytes: await imagesToPdf([file], 'original', onProgress), sourceKind: kind };
}
