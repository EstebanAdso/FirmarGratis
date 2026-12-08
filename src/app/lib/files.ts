// Validación de archivos por "magic bytes" (no confiamos en la extensión ni en el MIME del navegador).
export type Kind = 'pdf' | 'docx' | 'jpeg' | 'png' | 'webp' | 'gif' | 'bmp';

export const MAX_FILE_BYTES = 60 * 1024 * 1024; // 60 MB
export const MAX_PAGES = 400;
export const ACCEPT =
  '.pdf,.docx,.jpg,.jpeg,.png,.webp,.gif,.bmp,application/pdf,image/*,application/vnd.openxmlformats-officedocument.wordprocessingml.document';

export class FileError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'FileError';
  }
}

export function sniff(head: Uint8Array): Kind | 'doc' | 'zip' | null {
  const b = head;
  const at = (i: number, ...bytes: number[]) => bytes.every((v, k) => b[i + k] === v);
  // %PDF puede aparecer en los primeros 1024 bytes según la especificación
  const limit = Math.min(b.length - 4, 1024);
  for (let i = 0; i <= limit; i++) if (at(i, 0x25, 0x50, 0x44, 0x46)) return 'pdf';
  if (at(0, 0xff, 0xd8, 0xff)) return 'jpeg';
  if (at(0, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return 'png';
  if (at(0, 0x52, 0x49, 0x46, 0x46) && at(8, 0x57, 0x45, 0x42, 0x50)) return 'webp';
  if (at(0, 0x47, 0x49, 0x46, 0x38)) return 'gif';
  if (at(0, 0x42, 0x4d)) return 'bmp';
  if (at(0, 0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1)) return 'doc'; // Word 97-2003 (OLE)
  if (at(0, 0x50, 0x4b, 0x03, 0x04)) return 'zip';
  return null;
}

/** Un .docx es un zip que contiene "word/document.xml". Revisamos el directorio central sin descomprimir. */
export function zipLooksLikeDocx(bytes: Uint8Array): boolean {
  const needle = new TextEncoder().encode('word/document.xml');
  const n = needle.length;
  outer: for (let i = 0; i <= bytes.length - n; i++) {
    for (let k = 0; k < n; k++) if (bytes[i + k] !== needle[k]) continue outer;
    return true;
  }
  return false;
}

export async function detectKind(file: Blob): Promise<Kind> {
  if (file.size === 0) throw new FileError('El archivo está vacío.');
  if (file.size > MAX_FILE_BYTES) throw new FileError('El archivo pesa más de 60 MB. Prueba con uno más liviano.');
  const head = new Uint8Array(await file.slice(0, 1100).arrayBuffer());
  const k = sniff(head);
  if (k === 'doc') throw new FileError('Este es un Word antiguo (.doc). Ábrelo en Word o Google Docs y guárdalo como .docx o PDF.');
  if (k === 'zip') {
    const all = new Uint8Array(await file.arrayBuffer());
    if (zipLooksLikeDocx(all)) return 'docx';
    throw new FileError('Este archivo comprimido no es un documento de Word (.docx).');
  }
  if (!k) throw new FileError('No reconocemos este tipo de archivo. Usa PDF, Word (.docx) o una imagen (JPG, PNG).');
  return k;
}

export function baseName(name: string): string {
  const clean = name.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '').trim();
  return (clean.replace(/\.[^.]+$/, '') || 'documento').slice(0, 80);
}

export function prettyBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}
