// Carga perezosa de pdf.js con su worker servido desde nuestro dominio.
import type { PDFDocumentProxy } from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { FileError, MAX_PAGES } from './files';

let lib: typeof import('pdfjs-dist') | null = null;

export async function pdfjs() {
  if (!lib) {
    lib = await import('pdfjs-dist');
    lib.GlobalWorkerOptions.workerSrc = workerUrl;
  }
  return lib;
}

export async function openPdf(bytes: Uint8Array): Promise<PDFDocumentProxy> {
  const p = await pdfjs();
  // Copia: pdf.js transfiere (y vacía) el buffer al worker.
  const task = p.getDocument({
    data: bytes.slice(),
    enableXfa: false,
    cMapUrl: '/pdfjs/cmaps/',
    cMapPacked: true,
    standardFontDataUrl: '/pdfjs/standard_fonts/',
    wasmUrl: '/pdfjs/wasm/',
    iccUrl: '/pdfjs/iccs/',
  });
  try {
    const doc = await task.promise;
    if (doc.numPages > MAX_PAGES) {
      await doc.loadingTask.destroy();
      throw new FileError(`Este PDF tiene ${doc.numPages} páginas. El máximo es ${MAX_PAGES}.`);
    }
    return doc;
  } catch (e: unknown) {
    if (e instanceof FileError) throw e;
    const name = (e as { name?: string })?.name;
    if (name === 'PasswordException') throw new FileError('Este PDF tiene contraseña. Quítale la contraseña e inténtalo de nuevo.');
    throw new FileError('No pudimos abrir este PDF. Puede estar dañado.');
  }
}

export interface PageSize { w: number; h: number } // en puntos, ya rotada como se ve

export async function pageSizes(doc: PDFDocumentProxy): Promise<PageSize[]> {
  const out: PageSize[] = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const p = await doc.getPage(i);
    const v = p.getViewport({ scale: 1 });
    out.push({ w: v.width, h: v.height });
  }
  return out;
}

/** Dibuja una página en un canvas a un ancho CSS dado. Devuelve una función para cancelar. */
export function renderPage(doc: PDFDocumentProxy, index: number, canvas: HTMLCanvasElement, cssWidth: number, maxDpr = 2) {
  let cancelled = false;
  let task: { cancel(): void; promise: Promise<void> } | null = null;
  const done = (async () => {
    const page = await doc.getPage(index + 1);
    if (cancelled) return;
    const base = page.getViewport({ scale: 1 });
    const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
    // Limitar el tamaño del canvas para celulares con poca memoria (~16 MP)
    let scale = (cssWidth / base.width) * dpr;
    const maxPixels = 16_000_000;
    if (base.width * base.height * scale * scale > maxPixels) scale = Math.sqrt(maxPixels / (base.width * base.height));
    const vp = page.getViewport({ scale });
    const off = document.createElement('canvas');
    off.width = Math.floor(vp.width);
    off.height = Math.floor(vp.height);
    task = page.render({ canvas: off, canvasContext: off.getContext('2d')!, viewport: vp } as never);
    try {
      await task.promise;
    } catch {
      return;
    }
    if (cancelled) return;
    canvas.width = off.width;
    canvas.height = off.height;
    canvas.getContext('2d')!.drawImage(off, 0, 0);
    off.width = off.height = 0;
  })();
  return {
    done,
    cancel() {
      cancelled = true;
      task?.cancel();
    },
  };
}
