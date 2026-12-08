// Genera archivos de prueba: PDF (2 páginas, la 2.ª rotada 90°), PNG, DOCX y archivos maliciosos/falsos.
import { PDFDocument, StandardFonts, rgb, degrees } from '@cantoo/pdf-lib';
import JSZip from 'jszip';
import { writeFileSync, mkdirSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

const dir = new URL('./', import.meta.url);
mkdirSync(dir, { recursive: true });
const out = (n, b) => writeFileSync(new URL(n, dir), b);

const pdf = await PDFDocument.create();
const font = await pdf.embedFont(StandardFonts.Helvetica);
for (let i = 0; i < 2; i++) {
  const p = pdf.addPage([595.28, 841.89]);
  p.drawText(`Contrato de prueba - pagina ${i + 1}`, { x: 60, y: 780, size: 20, font, color: rgb(0.1, 0.1, 0.2) });
  p.drawLine({ start: { x: 60, y: 150 }, end: { x: 300, y: 150 }, thickness: 1 });
  p.drawText('Firma', { x: 60, y: 135, size: 10, font });
  if (i === 1) p.setRotation(degrees(90));
}
out('sample.pdf', await pdf.save());

// PNG 64x48 gris claro (sin dependencias)
function png(w, h) {
  const crc = (buf) => { let c, t = []; for (let n = 0; n < 256; n++) { c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } let r = 0xffffffff; for (const b of buf) r = t[(r ^ b) & 255] ^ (r >>> 8); return (r ^ 0xffffffff) >>> 0; };
  const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  const raw = Buffer.alloc((w * 3 + 1) * h, 0xee); for (let y = 0; y < h; y++) raw[y * (w * 3 + 1)] = 0;
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
out('sample.png', png(640, 480));

// DOCX mínimo válido
const zip = new JSZip();
zip.file('[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>');
zip.file('_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
zip.file('word/document.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Carta de autorización — prueba con tildes y ñ.</w:t></w:r></w:p><w:p><w:r><w:t>Firma: ____________________</w:t></w:r></w:p><w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/></w:sectPr></w:body></w:document>');
out('sample.docx', await zip.generateAsync({ type: 'nodebuffer' }));

// Archivos hostiles / inválidos
out('fake.pdf', Buffer.from('<html><script>alert(1)</script></html>'));
out('empty.pdf', Buffer.alloc(0));
out('old.doc', Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, 0, 0, 0, 0]));
out('truncated.pdf', Buffer.from('%PDF-1.7\n1 0 obj << /Type /Catalog >>'));
console.log('fixtures listos');
