import { describe, it, expect } from 'vitest';
import { sniff, zipLooksLikeDocx, baseName, detectKind, FileError } from '../../src/app/lib/files';
import { readFileSync } from 'node:fs';

const fx = (n: string) => new Uint8Array(readFileSync(new URL(`../fixtures/${n}`, import.meta.url)));

describe('detección por magic bytes', () => {
  it('reconoce PDF, PNG, JPEG, WEBP, DOC y ZIP', () => {
    expect(sniff(fx('sample.pdf'))).toBe('pdf');
    expect(sniff(fx('sample.png'))).toBe('png');
    expect(sniff(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe('jpeg');
    expect(sniff(new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]))).toBe('webp');
    expect(sniff(fx('old.doc'))).toBe('doc');
    expect(sniff(fx('sample.docx'))).toBe('zip');
  });
  it('rechaza un HTML disfrazado de PDF', () => {
    expect(sniff(fx('fake.pdf'))).toBeNull();
  });
  it('distingue un .docx real de otro zip', () => {
    expect(zipLooksLikeDocx(fx('sample.docx'))).toBe(true);
    expect(zipLooksLikeDocx(new Uint8Array([0x50, 0x4b, 3, 4, 1, 2, 3]))).toBe(false);
  });
  it('detectKind lanza errores claros en español', async () => {
    await expect(detectKind(new Blob([fx('fake.pdf')]))).rejects.toBeInstanceOf(FileError);
    await expect(detectKind(new Blob([]))).rejects.toThrow(/vacío/);
    await expect(detectKind(new Blob([fx('old.doc')]))).rejects.toThrow(/\.doc/);
    await expect(detectKind(new Blob([fx('sample.docx')]))).resolves.toBe('docx');
  });
  it('limpia nombres de archivo peligrosos', () => {
    expect(baseName('../../etc/passwd.pdf')).toBe('....etcpasswd');
    expect(baseName('con<script>.pdf')).toBe('conscript');
    expect(baseName('.pdf')).toBe('documento');
    expect(baseName('a'.repeat(200) + '.pdf').length).toBe(80);
  });
});
