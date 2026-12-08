// Entrega de archivos y traspaso entre páginas (IndexedDB local, nada se sube).

/** iPhone, iPad (incluido el iPad que se presenta como Mac) y iPod. */
export function isAppleMobile(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

/** Descarga clásica con enlace temporal (agregado al documento: algunos navegadores ignoran enlaces sueltos). */
export function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.rel = 'noopener';
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export function downloadBytes(bytes: Uint8Array, name: string, type = 'application/pdf') {
  downloadBlob(new Blob([bytes as BlobPart], { type }), name);
}

export function canShareFiles(type = 'application/pdf'): boolean {
  try {
    const f = new File([new Uint8Array(1)], type === 'image/png' ? 'x.png' : 'x.pdf', { type });
    return typeof navigator !== 'undefined' && !!navigator.canShare?.({ files: [f] });
  } catch {
    return false;
  }
}

/**
 * Abre el menú de compartir del sistema con el archivo. En iPhone es la forma de
 * «Guardar imagen» (Fotos) o «Guardar en Archivos». Debe llamarse directo desde un toque.
 * Devuelve 'ok' | 'cancelado' | 'no-disponible'.
 */
export async function shareBlob(blob: Blob, name: string): Promise<'ok' | 'cancelado' | 'no-disponible'> {
  const file = new File([blob], name, { type: blob.type });
  if (!navigator.canShare?.({ files: [file] })) return 'no-disponible';
  try {
    await navigator.share({ files: [file] });
    return 'ok';
  } catch (e) {
    return (e as { name?: string })?.name === 'AbortError' ? 'cancelado' : 'no-disponible';
  }
}

export async function shareBytes(bytes: Uint8Array, name: string, type = 'application/pdf'): Promise<boolean> {
  return (await shareBlob(new Blob([bytes as BlobPart], { type }), name)) === 'ok';
}

/**
 * Guardar un archivo de la forma más natural para cada dispositivo:
 * iPhone/iPad → menú de compartir (Guardar imagen / Guardar en Archivos); resto → descarga.
 * Si el menú no está disponible o falla, se hace la descarga clásica.
 */
export async function saveBlob(blob: Blob, name: string): Promise<void> {
  if (isAppleMobile()) {
    const r = await shareBlob(blob, name);
    if (r !== 'no-disponible') return;
  }
  downloadBlob(blob, name);
}

/** dataURL → Blob de forma síncrona (no pierde el «toque» que exige el menú de compartir). */
export function dataUrlToBlob(url: string): Blob {
  const [meta = '', b64 = ''] = url.split(',');
  const type = /data:([^;]+)/.exec(meta)?.[1] ?? 'application/octet-stream';
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return new Blob([out], { type });
}

// ---- Traspaso de archivo de una página a otra (landing → editor) ----
const DB = 'firmargratis';
const STORE = 'handoff';

function openDb(): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}

export async function stashFile(file: File): Promise<boolean> {
  try {
    const db = await openDb();
    await new Promise<void>((res, rej) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put({ file, at: Date.now() }, 'pending');
      tx.oncomplete = () => res();
      tx.onerror = () => rej(tx.error);
    });
    db.close();
    return true;
  } catch {
    return false;
  }
}

export async function takeStashedFile(): Promise<File | null> {
  try {
    const db = await openDb();
    const val = await new Promise<{ file: File; at: number } | undefined>((res, rej) => {
      const tx = db.transaction(STORE, 'readwrite');
      const st = tx.objectStore(STORE);
      const g = st.get('pending');
      g.onsuccess = () => {
        st.delete('pending');
        res(g.result);
      };
      tx.onerror = () => rej(tx.error);
    });
    db.close();
    // Sólo aceptamos traspasos recientes (10 min)
    if (!val || Date.now() - val.at > 10 * 60_000) return null;
    return val.file;
  } catch {
    return null;
  }
}
