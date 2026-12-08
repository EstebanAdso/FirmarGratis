import { describe, it, expect } from 'vitest';
import { PDFDocument } from '@cantoo/pdf-lib';
import { readFileSync } from 'node:fs';
import { applyItems, sha256Hex } from '../../src/app/lib/exportPdf';
import type { Item } from '../../src/app/lib/placement';

const pdf = new Uint8Array(readFileSync(new URL('../fixtures/sample.pdf', import.meta.url)));
const png = `data:image/png;base64,${readFileSync(new URL('../fixtures/sample.png', import.meta.url)).toString('base64')}`;

const items: Item[] = [
  { id: 'a', page: 0, kind: 'image', src: png, x: 0.1, y: 0.8, w: 0.3, h: 0.08, role: 'signature' },
  { id: 'b', page: 1, kind: 'image', src: png, x: 0.1, y: 0.1, w: 0.2, h: 0.1, role: 'signature' }, // página rotada
  { id: 'c', page: 0, kind: 'text', text: 'José Peña — 08/12/2026 ✓', x: 0.5, y: 0.8, w: 0.3, h: 0.02, color: '#14213d', role: 'text' },
  { id: 'd', page: 9, kind: 'text', text: 'página inexistente', x: 0, y: 0, w: 0.1, h: 0.1 },
];

describe('exportación del PDF firmado', () => {
  it('incrusta firmas y texto sin perder páginas', async () => {
    const out = await applyItems(pdf, items, { fileName: 'x.pdf' });
    const doc = await PDFDocument.load(out, { updateMetadata: false });
    expect(doc.getPageCount()).toBe(2);
    expect(doc.getPage(1).getRotation().angle).toBe(90);
    expect(out.length).toBeGreaterThan(pdf.length);
    expect(doc.getProducer()).toMatch(/FirmarGratis/);
  });
  it('agrega hoja de constancia con la huella SHA-256 del original', async () => {
    const out = await applyItems(pdf, items.slice(0, 1), { fileName: 'x.pdf', certificate: { signerName: 'María Gómez' } });
    const doc = await PDFDocument.load(out);
    expect(doc.getPageCount()).toBe(3);
    expect(await sha256Hex(pdf)).toMatch(/^[a-f0-9]{64}$/);
  });
  it('rechaza un PDF dañado', async () => {
    const bad = new Uint8Array(readFileSync(new URL('../fixtures/truncated.pdf', import.meta.url)));
    await expect(applyItems(bad, items, { fileName: 'x.pdf' })).rejects.toThrow();
  });
});
