import { useEffect, useRef, useState } from 'preact/hooks';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { PDFDocument, degrees } from '@cantoo/pdf-lib';
import './app.css';
import { Icon } from './Icon';
import { detectKind, FileError, prettyBytes, baseName, MAX_PAGES } from './lib/files';
import { docxToPdf, imagesToPdf, type FitMode } from './lib/convert';
import { openPdf, pageSizes, renderPage, type PageSize } from './lib/pdfview';
import { CameraCapture, prefersInPageCamera } from './CameraCapture';
import { downloadBytes, shareBytes, canShareFiles, stashFile, saveBlob, isAppleMobile } from './lib/io';

export type ToolMode = 'merge' | 'images' | 'scan' | 'word' | 'organize';

export default function Tools({ mode }: { mode: ToolMode }) {
  if (mode === 'merge') return <Merge />;
  if (mode === 'images') return <ImagesToPdf scan={false} />;
  if (mode === 'scan') return <ImagesToPdf scan />;
  if (mode === 'word') return <WordToPdf />;
  return <Organize />;
}

// ---------- utilidades comunes ----------
function Result({ bytes, name, onReset }: { bytes: Uint8Array; name: string; onReset: () => void }) {
  const shareable = canShareFiles();
  const signIt = async () => {
    const f = new File([bytes as BlobPart], name, { type: 'application/pdf' });
    if (await stashFile(f)) location.assign('/firmar');
  };
  return (
    <div class="result-box" role="status">
      <p>
        <Icon name="check" /> Listo: {name} ({prettyBytes(bytes.length)})
      </p>
      <button type="button" class="btn btn-block" onClick={() => saveBlob(new Blob([bytes as BlobPart], { type: 'application/pdf' }), name)}>
        <Icon name={isAppleMobile() ? 'share' : 'download'} /> {isAppleMobile() ? 'Guardar o enviar PDF' : 'Descargar PDF'}
      </button>
      <button type="button" class="btn btn-block btn--hl" onClick={signIt}>
        <Icon name="sign" /> Firmar este PDF ahora
      </button>
      {shareable && (
        <button type="button" class="btn btn-block btn--ghost" onClick={() => shareBytes(bytes, name)}>
          <Icon name="share" /> Compartir
        </button>
      )}
      <button type="button" class="btn btn-block btn--ghost" onClick={onReset}>
        Empezar de nuevo
      </button>
    </div>
  );
}

function Picker({ accept, multiple, label, capture, onFiles, zone }: { accept: string; multiple?: boolean; label: string; capture?: boolean; onFiles: (f: File[]) => void; zone?: { hint: string; formats: string } }) {
  const id = useRef(`pk-${label.length}-${accept.length}-${multiple ? 1 : 0}-${capture ? 1 : 0}`).current;
  const ref = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  // Si la persona eligió un archivo antes de que cargara el JavaScript (celulares lentos), procesarlo ahora.
  useEffect(() => {
    const el = ref.current;
    if (el?.files?.length) {
      const fs = Array.from(el.files);
      el.value = '';
      onFiles(fs);
    }
  }, []);
  const input = (
    <input
      id={id}
      ref={ref}
      type="file"
      class="sr-only"
      accept={accept}
      multiple={multiple}
      {...(capture ? { capture: 'environment' } : {})}
      onChange={(e) => {
        const el = e.target as HTMLInputElement;
        const fs = Array.from(el.files ?? []);
        el.value = '';
        if (fs.length) onFiles(fs);
      }}
    />
  );
  if (zone)
    return (
      <label
        class={`picker-zone ${over ? 'is-over' : ''}`}
        for={id}
        onDragOver={(e) => (e.preventDefault(), setOver(true))}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          const fs = Array.from(e.dataTransfer?.files ?? []);
          if (fs.length) onFiles(multiple ? fs : fs.slice(0, 1));
        }}
      >
        <p class="hand" aria-hidden="true">{zone.hint}</p>
        <span class="btn pz-btn">
          <Icon name={capture ? 'camera' : 'upload'} /> {label}
        </span>
        <small>{zone.formats}</small>
        {input}
      </label>
    );
  return (
    <label class="btn btn--ghost" for={id}>
      <Icon name={capture ? 'camera' : 'upload'} /> {label}
      {input}
    </label>
  );
}

function move<T>(arr: T[], i: number, d: number): T[] {
  const j = i + d;
  if (j < 0 || j >= arr.length) return arr;
  const a = arr.slice();
  [a[i], a[j]] = [a[j]!, a[i]!];
  return a;
}

// ---------- Unir PDF ----------
function Merge() {
  const [files, setFiles] = useState<{ id: string; file: File; pages?: number }[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [out, setOut] = useState<Uint8Array | null>(null);

  const add = async (fs: File[]) => {
    setErr('');
    const ok: typeof files = [];
    for (const f of fs) {
      try {
        const k = await detectKind(f);
        if (k !== 'pdf') throw new FileError(`"${f.name}" no es un PDF.`);
        ok.push({ id: Math.random().toString(36).slice(2), file: f });
      } catch (e) {
        setErr(e instanceof FileError ? e.message : 'Archivo no válido.');
      }
    }
    setFiles((p) => [...p, ...ok].slice(0, 30));
  };

  const run = async () => {
    setBusy(true);
    setErr('');
    try {
      const outDoc = await PDFDocument.create();
      let total = 0;
      for (const { file } of files) {
        const src = await PDFDocument.load(new Uint8Array(await file.arrayBuffer()), { ignoreEncryption: false });
        total += src.getPageCount();
        if (total > MAX_PAGES) throw new FileError(`El resultado supera ${MAX_PAGES} páginas.`);
        const pages = await outDoc.copyPages(src, src.getPageIndices());
        pages.forEach((p) => outDoc.addPage(p));
      }
      outDoc.setProducer('FirmarGratis');
      setOut(await outDoc.save({ useObjectStreams: true }));
    } catch (e) {
      setErr(e instanceof FileError ? e.message : 'No pudimos unir los archivos. ¿Alguno tiene contraseña?');
    } finally {
      setBusy(false);
    }
  };

  if (out) return <Result bytes={out} name="documentos-unidos.pdf" onReset={() => (setOut(null), setFiles([]))} />;

  return (
    <div class="tool-app">
      <ul class="file-list" aria-label="Archivos a unir, en orden">
        {files.map((f, i) => (
          <li class="file-row" key={f.id}>
            <Icon name="file" />
            <span class="meta">
              <strong>
                {i + 1}. {f.file.name}
              </strong>
              <small>{prettyBytes(f.file.size)}</small>
            </span>
            <span class="acts">
              <button type="button" class="btn btn--ghost btn--icon" aria-label={`Subir ${f.file.name}`} onClick={() => setFiles((a) => move(a, i, -1))} disabled={i === 0}>
                <Icon name="chevronUp" />
              </button>
              <button type="button" class="btn btn--ghost btn--icon" aria-label={`Bajar ${f.file.name}`} onClick={() => setFiles((a) => move(a, i, 1))} disabled={i === files.length - 1}>
                <Icon name="chevronDown" />
              </button>
              <button type="button" class="btn btn--ghost btn--icon danger" aria-label={`Quitar ${f.file.name}`} onClick={() => setFiles((a) => a.filter((x) => x.id !== f.id))}>
                <Icon name="trash" />
              </button>
            </span>
          </li>
        ))}
      </ul>
      <Picker
        accept=".pdf,application/pdf"
        multiple
        label={files.length ? 'Agregar más PDF' : 'Elegir archivos PDF'}
        onFiles={add}
        zone={files.length ? undefined : { hint: 'suelta tus PDF aquí', formats: 'Puedes elegir varios a la vez' }}
      />
      {err && (
        <p class="error" role="alert">
          {err}
        </p>
      )}
      {files.length > 0 && (
        <button type="button" class="btn btn-block" disabled={files.length < 2 || busy} onClick={run}>
          <Icon name="merge" /> {busy ? 'Uniendo…' : files.length < 2 ? 'Agrega otro PDF para unir' : `Unir ${files.length} PDF`}
        </button>
      )}
    </div>
  );
}

// ---------- Imágenes / escáner a PDF ----------
type Filter = 'color' | 'doc' | 'bw';

async function scanFilter(file: File, filter: Filter): Promise<Blob> {
  if (filter === 'color') return file;
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' } as ImageBitmapOptions);
  const max = 2400;
  const s = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * s);
  c.height = Math.round(bmp.height * s);
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close();
  const img = ctx.getImageData(0, 0, c.width, c.height);
  const d = img.data;
  // Niveles automáticos: percentiles 2% (tinta) y 60% (papel)
  const hist = new Uint32Array(256);
  for (let i = 0; i < d.length; i += 4) hist[(d[i]! * 0.299 + d[i + 1]! * 0.587 + d[i + 2]! * 0.114) | 0]!++;
  const n = d.length / 4;
  const pct = (p: number) => {
    let acc = 0;
    for (let v = 0; v < 256; v++) if ((acc += hist[v]!) >= n * p) return v;
    return 255;
  };
  const lo = pct(0.02);
  const hi = Math.max(lo + 30, pct(0.6));
  for (let i = 0; i < d.length; i += 4) {
    const l = d[i]! * 0.299 + d[i + 1]! * 0.587 + d[i + 2]! * 0.114;
    let v = ((l - lo) / (hi - lo)) * 255;
    v = Math.max(0, Math.min(255, v));
    if (filter === 'bw') v = v > 150 ? 255 : v < 90 ? 0 : (v - 90) * 4.25;
    else v = 255 * Math.pow(v / 255, 1.25); // más contraste en el texto
    d[i] = d[i + 1] = d[i + 2] = v;
  }
  ctx.putImageData(img, 0, 0);
  const blob = await new Promise<Blob>((r) => c.toBlob((b) => r(b!), 'image/jpeg', 0.85));
  c.width = c.height = 0;
  return blob;
}

function ImagesToPdf({ scan }: { scan: boolean }) {
  const [imgs, setImgs] = useState<{ id: string; file: File; url: string }[]>([]);
  const [fit, setFit] = useState<FitMode>('a4');
  const [filter, setFilter] = useState<Filter>(scan ? 'doc' : 'color');
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');
  const [out, setOut] = useState<Uint8Array | null>(null);
  const [inPageCam, setInPageCam] = useState(false);
  const [camOpen, setCamOpen] = useState(false);
  useEffect(() => setInPageCam(scan && prefersInPageCamera()), []);

  useEffect(() => () => imgs.forEach((i) => URL.revokeObjectURL(i.url)), []);

  const add = async (fs: File[]) => {
    setErr('');
    const ok: typeof imgs = [];
    for (const f of fs) {
      try {
        const k = await detectKind(f);
        if (k === 'pdf' || k === 'docx') throw new FileError(`"${f.name}" no es una imagen.`);
        ok.push({ id: Math.random().toString(36).slice(2), file: f, url: URL.createObjectURL(f) });
      } catch (e) {
        setErr(e instanceof FileError ? e.message : 'Imagen no válida.');
      }
    }
    setImgs((p) => [...p, ...ok].slice(0, 60));
  };

  const run = async () => {
    setErr('');
    try {
      const processed: Blob[] = [];
      for (let i = 0; i < imgs.length; i++) {
        setBusy(`Procesando ${i + 1} de ${imgs.length}…`);
        processed.push(await scanFilter(imgs[i]!.file, filter));
      }
      setOut(await imagesToPdf(processed, fit, setBusy));
    } catch (e) {
      setErr(e instanceof FileError ? e.message : 'No pudimos crear el PDF.');
    } finally {
      setBusy('');
    }
  };

  if (out) return <Result bytes={out} name={scan ? 'documento-escaneado.pdf' : 'imagenes.pdf'} onReset={() => (setOut(null), setImgs([]))} />;

  return (
    <div class="tool-app">
      {imgs.length > 0 && (
        <ul class="file-list" aria-label="Imágenes, en orden">
          {imgs.map((f, i) => (
            <li class="file-row" key={f.id}>
              <img src={f.url} alt="" />
              <span class="meta">
                <strong>Página {i + 1}</strong>
                <small>{prettyBytes(f.file.size)}</small>
              </span>
              <span class="acts">
                <button type="button" class="btn btn--ghost btn--icon" aria-label="Mover antes" onClick={() => setImgs((a) => move(a, i, -1))} disabled={i === 0}>
                  <Icon name="chevronUp" />
                </button>
                <button type="button" class="btn btn--ghost btn--icon" aria-label="Mover después" onClick={() => setImgs((a) => move(a, i, 1))} disabled={i === imgs.length - 1}>
                  <Icon name="chevronDown" />
                </button>
                <button type="button" class="btn btn--ghost btn--icon danger" aria-label="Quitar" onClick={() => setImgs((a) => a.filter((x) => x.id !== f.id))}>
                  <Icon name="trash" />
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}
      {imgs.length === 0 ? (
        <>
          {scan ? (
            <>
              {inPageCam ? (
                <button type="button" class="picker-zone" onClick={() => setCamOpen(true)}>
                  <p class="hand" aria-hidden="true">apunta la cámara a la hoja</p>
                  <span class="btn pz-btn">
                    <Icon name="camera" /> Tomar foto del documento
                  </span>
                  <small>Usa la cámara de tu computador · varias páginas seguidas</small>
                </button>
              ) : (
                <Picker accept="image/*" capture label="Tomar foto del documento" onFiles={add} zone={{ hint: 'apunta la cámara a la hoja', formats: 'Una foto por página · luz pareja, sin sombras' }} />
              )}
              <Picker accept="image/*" multiple label="O elegir fotos de la galería" onFiles={add} />
            </>
          ) : (
            <Picker accept="image/*" multiple label="Elegir imágenes" onFiles={add} zone={{ hint: 'suelta tus fotos aquí', formats: 'JPG · PNG · WEBP — varias a la vez' }} />
          )}
        </>
      ) : (
        <>
          <div class="options-row">
            {scan &&
              (inPageCam ? (
                <button type="button" class="btn btn--ghost" onClick={() => setCamOpen(true)}>
                  <Icon name="camera" /> Tomar más fotos
                </button>
              ) : (
                <Picker accept="image/*" capture label="Tomar otra foto" onFiles={add} />
              ))}
            <Picker accept="image/*" multiple label={scan ? 'Agregar de la galería' : 'Agregar más imágenes'} onFiles={add} />
          </div>
          <div class="options-row">
            <span class="muted">Tamaño de página</span>
            <div class="seg" role="group" aria-label="Tamaño de página">
              <button type="button" aria-pressed={fit === 'a4'} onClick={() => setFit('a4')}>
                Hoja A4
              </button>
              <button type="button" aria-pressed={fit === 'original'} onClick={() => setFit('original')}>
                Original
              </button>
            </div>
          </div>
          <div class="options-row">
            <span class="muted">Mejorar imagen</span>
            <div class="seg" role="group" aria-label="Filtro">
              <button type="button" aria-pressed={filter === 'color'} onClick={() => setFilter('color')}>
                Color
              </button>
              <button type="button" aria-pressed={filter === 'doc'} onClick={() => setFilter('doc')}>
                Documento
              </button>
              <button type="button" aria-pressed={filter === 'bw'} onClick={() => setFilter('bw')}>
                B/N
              </button>
            </div>
          </div>
        </>
      )}
      {err && (
        <p class="error" role="alert">
          {err}
        </p>
      )}
      {inPageCam && <CameraCapture open={camOpen} onClose={() => setCamOpen(false)} onCapture={(f) => add([f])} />}
      {imgs.length > 0 && (
        <button type="button" class="btn btn-block" disabled={!!busy} onClick={run}>
          <Icon name="file" /> {busy || `Crear PDF (${imgs.length} pág.)`}
        </button>
      )}
    </div>
  );
}

// ---------- Word a PDF ----------
function WordToPdf() {
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');
  const [out, setOut] = useState<{ bytes: Uint8Array; name: string } | null>(null);
  const go = async ([f]: File[]) => {
    if (!f) return;
    setErr('');
    try {
      const k = await detectKind(f);
      if (k !== 'docx') throw new FileError('Elige un archivo de Word (.docx).');
      const bytes = await docxToPdf(f, setBusy);
      setOut({ bytes, name: `${baseName(f.name)}.pdf` });
    } catch (e) {
      setErr(e instanceof FileError ? e.message : 'No pudimos convertir el archivo.');
    } finally {
      setBusy('');
    }
  };
  if (out) return <Result bytes={out.bytes} name={out.name} onReset={() => setOut(null)} />;
  return (
    <div class="tool-app">
      <Picker accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document" label="Elegir archivo Word" onFiles={go} zone={{ hint: 'suelta tu Word aquí', formats: 'Archivos .docx' }} />
      {busy && (
        <p role="status" class="muted">
          {busy}
        </p>
      )}
      {err && (
        <p class="error" role="alert">
          {err}
        </p>
      )}
    </div>
  );
}

// ---------- Ordenar / rotar / quitar páginas ----------
interface PgState { src: number; rot: number; removed: boolean }

function Organize() {
  const [file, setFile] = useState<{ name: string; bytes: Uint8Array } | null>(null);
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null);
  const [sizes, setSizes] = useState<PageSize[]>([]);
  const [pages, setPages] = useState<PgState[]>([]);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [out, setOut] = useState<Uint8Array | null>(null);

  const open = async ([f]: File[]) => {
    if (!f) return;
    setErr('');
    try {
      if ((await detectKind(f)) !== 'pdf') throw new FileError('Elige un archivo PDF.');
      const bytes = new Uint8Array(await f.arrayBuffer());
      const d = await openPdf(bytes);
      setSizes(await pageSizes(d));
      setDoc(d);
      setFile({ name: baseName(f.name), bytes });
      setPages(Array.from({ length: d.numPages }, (_, i) => ({ src: i, rot: 0, removed: false })));
    } catch (e) {
      setErr(e instanceof FileError ? e.message : 'No pudimos abrir el PDF.');
    }
  };

  const run = async () => {
    if (!file) return;
    setBusy(true);
    try {
      const src = await PDFDocument.load(file.bytes);
      const outDoc = await PDFDocument.create();
      const keep = pages.filter((p) => !p.removed);
      const copied = await outDoc.copyPages(src, keep.map((p) => p.src));
      copied.forEach((pg, i) => {
        const r = keep[i]!.rot;
        if (r) pg.setRotation(degrees((pg.getRotation().angle + r) % 360));
        outDoc.addPage(pg);
      });
      outDoc.setProducer('FirmarGratis');
      setOut(await outDoc.save({ useObjectStreams: true }));
    } catch {
      setErr('No pudimos guardar el PDF. ¿Tiene contraseña?');
    } finally {
      setBusy(false);
    }
  };

  if (out && file) return <Result bytes={out} name={`${file.name}-ordenado.pdf`} onReset={() => (setOut(null), setFile(null), doc?.loadingTask.destroy(), setDoc(null))} />;
  if (!doc)
    return (
      <div class="tool-app">
        <Picker accept=".pdf,application/pdf" label="Elegir PDF" onFiles={open} zone={{ hint: 'suelta tu PDF aquí', formats: 'Verás todas sus páginas' }} />
        {err && (
          <p class="error" role="alert">
            {err}
          </p>
        )}
      </div>
    );

  const kept = pages.filter((p) => !p.removed).length;
  return (
    <div class="tool-app">
      <div class="page-grid">
        {pages.map((p, i) => (
          <div class={`pg-card ${p.removed ? 'is-removed' : ''}`} key={p.src}>
            <span class="pg-box">
              <MiniPage doc={doc} index={p.src} size={sizes[p.src]!} rot={p.rot} />
            </span>
            <small class="muted">Pág. {i + 1}</small>
            <div class="pg-acts">
              <button type="button" class="btn btn--ghost btn--icon" aria-label={`Mover página ${i + 1} antes`} disabled={i === 0} onClick={() => setPages((a) => move(a, i, -1))}>
                <Icon name="chevronLeft" size={20} />
              </button>
              <button type="button" class="btn btn--ghost btn--icon" aria-label={`Rotar página ${i + 1}`} onClick={() => setPages((a) => a.map((x, k) => (k === i ? { ...x, rot: (x.rot + 90) % 360 } : x)))}>
                <Icon name="rotate" size={20} />
              </button>
              <button
                type="button"
                class="btn btn--ghost btn--icon danger"
                aria-pressed={p.removed}
                aria-label={p.removed ? `Recuperar página ${i + 1}` : `Quitar página ${i + 1}`}
                onClick={() => setPages((a) => a.map((x, k) => (k === i ? { ...x, removed: !x.removed } : x)))}
              >
                <Icon name={p.removed ? 'undo' : 'trash'} size={20} />
              </button>
              <button type="button" class="btn btn--ghost btn--icon" aria-label={`Mover página ${i + 1} después`} disabled={i === pages.length - 1} onClick={() => setPages((a) => move(a, i, 1))}>
                <Icon name="chevronRight" size={20} />
              </button>
            </div>
          </div>
        ))}
      </div>
      {err && (
        <p class="error" role="alert">
          {err}
        </p>
      )}
      <button type="button" class="btn btn-block" disabled={!kept || busy} onClick={run}>
        <Icon name="download" /> {busy ? 'Guardando…' : `Guardar PDF (${kept} pág.)`}
      </button>
    </div>
  );
}

function MiniPage({ doc, index, size, rot }: { doc: PDFDocumentProxy; index: number; size: PageSize; rot: number }) {
  const c = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const job = renderPage(doc, index, c.current!, 140, 1.5);
    return () => job.cancel();
  }, [doc, index]);
  return (
    <span
      class="thumb-paper"
      style={{
        aspectRatio: `${size.w} / ${size.h}`,
        // Cabe en la caja 3:4: las páginas verticales se ajustan por alto, las horizontales por ancho
        ...(size.w / size.h < 0.75 ? { height: '100%', width: 'auto' } : { width: '100%', height: 'auto' }),
        transform: `rotate(${rot}deg) scale(${rot % 180 ? 0.75 : 1})`,
        transition: 'transform .25s',
      }}
    >
      <canvas ref={c} />
    </span>
  );
}
