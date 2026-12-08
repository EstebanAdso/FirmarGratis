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

// Poder con rayas «____» (como los documentos hechos en Word)
{
  const doc = await PDFDocument.create();
  const f = await doc.embedFont(StandardFonts.Helvetica);
  const b = await doc.embedFont(StandardFonts.HelveticaBold);
  const p = doc.addPage([612, 792]);
  const t = (s, x, y, font = f, size = 10.5) => p.drawText(s, { x, y, size, font, color: rgb(0, 0, 0) });
  t('PODER ASAMBLEA EXTRAORDINARIA DE COPROPIETARIOS 2026', 150, 700, b);
  t('Yo ______________________________ identificado(a) con C.C. # ________________', 90, 600);
  t('de ______________ en mi calidad de Propietario(a) del LOCAL # __________ del CENTRO', 90, 578);
  t('COMERCIAL, confiero poder a ______________________________', 90, 556);
  t('Para constancia se firma a los _______ dias del mes de diciembre de 2026.', 90, 500);
  t('_____________________________', 90, 400);
  t('_____________________________', 360, 400);
  t('Propietario', 90, 384);
  t('Apoderado', 360, 384);
  t('C.C. #', 90, 370);
  t('C.C.#', 360, 370);
  out('poder.pdf', await doc.save());
}
// Formulario PDF real (AcroForm) con campo de texto y de firma
{
  const doc = await PDFDocument.create();
  const p = doc.addPage([612, 792]);
  const form = doc.getForm();
  const name = form.createTextField('Nombre completo');
  name.addToPage(p, { x: 90, y: 650, width: 250, height: 22 });
  const id = form.createTextField('Cedula');
  id.addToPage(p, { x: 90, y: 610, width: 180, height: 22 });
  const ok = form.createCheckBox('Acepto');
  ok.addToPage(p, { x: 90, y: 570, width: 16, height: 16 });
  out('formulario.pdf', await doc.save());
}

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
