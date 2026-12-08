// Entrega de archivos y traspaso entre páginas (IndexedDB local, nada se sube).

export function downloadBytes(bytes: Uint8Array, name: string, type = 'application/pdf') {
  const blob = new Blob([bytes as BlobPart], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

export function canShareFiles(): boolean {
  try {
    const f = new File([new Uint8Array(1)], 'x.pdf', { type: 'application/pdf' });
    return typeof navigator !== 'undefined' && !!navigator.canShare?.({ files: [f] });
  } catch {
    return false;
  }
}

export async function shareBytes(bytes: Uint8Array, name: string): Promise<boolean> {
  const file = new File([bytes as BlobPart], name, { type: 'application/pdf' });
  if (!navigator.canShare?.({ files: [file] })) return false;
  try {
    await navigator.share({ files: [file], title: name });
    return true;
  } catch {
    return false;
  }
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
