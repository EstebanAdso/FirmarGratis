import { useCallback, useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import './app.css';
import { Icon } from './Icon';
import { SignatureSheet, type SigResult } from './SignatureSheet';
import { DropZone } from './DropZone';
import { openPdf, pageSizes, renderPage, type PageSize } from './lib/pdfview';
import { FileError, baseName } from './lib/files';
import { clampItem, uid, type Item } from './lib/placement';
import { markPng } from './lib/signature';
import { detectFields, fieldOrder, autofillSuggestions, rememberValue, TODAY_FOR, type Field } from './lib/fields';
import { downloadBytes, shareBytes, canShareFiles, takeStashedFile, isAppleMobile, saveBlob } from './lib/io';

type Phase = 'empty' | 'loading' | 'ready';
type Pending = Omit<Item, 'id' | 'page' | 'x' | 'y' | 'w' | 'h'> & { ratio: number; widthFrac: number };

const ZOOMS = [0.5, 0.75, 1, 1.25, 1.5, 2, 2.5, 3];
const TEXT_FONT = 'Helvetica, Arial, sans-serif';

function measureTextRatio(text: string): number {
  const c = document.createElement('canvas').getContext('2d')!;
  c.font = `100px ${TEXT_FONT}`;
  return (c.measureText(text).width / 100) * 0.78 + 0.08;
}

const today = () => new Intl.DateTimeFormat('es', { day: '2-digit', month: '2-digit', year: 'numeric' }).format(new Date());

export default function Editor() {
  const [phase, setPhase] = useState<Phase>('empty');
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const [name, setName] = useState('documento');
  const [bytes, setBytes] = useState<Uint8Array | null>(null);
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null);
  const [sizes, setSizes] = useState<PageSize[]>([]);
  const [items, setItems] = useState<Item[]>([]);
  const past = useRef<Item[][]>([]);
  const future = useRef<Item[][]>([]);
  const [, force] = useState(0);
  const [sel, setSel] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [fitW, setFitW] = useState(800);
  const [curPage, setCurPage] = useState(0);
  const [sheet, setSheet] = useState<{ open: boolean; kind: 'signature' | 'initials' }>({ open: false, kind: 'signature' });
  const [pending, setPending] = useState<Pending | null>(null);
  const [textDlg, setTextDlg] = useState(false);
  const [pagesOpen, setPagesOpen] = useState(false);
  const [finishOpen, setFinishOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const stageRef = useRef<HTMLDivElement>(null);
  const live = useRef<HTMLParagraphElement>(null);
  // «Rellenar y firmar»: campos detectados en el documento
  const [fields, setFields] = useState<Field[]>([]);
  const [showFields, setShowFields] = useState(true);
  const [editingField, setEditingField] = useState<string | null>(null);
  const sigField = useRef<Field | null>(null);
  const docToken = useRef(0);

  const announce = (t: string) => {
    if (live.current) live.current.textContent = t;
  };

  // ---------- historial ----------
  const commit = useCallback((next: Item[] | ((prev: Item[]) => Item[])) => {
    setItems((prev) => {
      const n = typeof next === 'function' ? next(prev) : next;
      past.current.push(prev);
      if (past.current.length > 100) past.current.shift();
      future.current = [];
      return n;
    });
  }, []);
  const undo = () => {
    const p = past.current.pop();
    if (!p) return;
    future.current.push(items);
    setItems(p);
    force((x) => x + 1);
  };
  const redo = () => {
    const f = future.current.pop();
    if (!f) return;
    past.current.push(items);
    setItems(f);
    force((x) => x + 1);
  };

  // ---------- carga ----------
  const load = async (file: File) => {
    setError('');
    setPhase('loading');
    setMsg('Abriendo tu documento…');
    try {
      const { anyToPdf } = await import('./lib/convert');
      const { bytes: pdfBytes } = await anyToPdf(file, setMsg);
      setMsg('Preparando las páginas…');
      const d = await openPdf(pdfBytes);
      const s = await pageSizes(d);
      doc?.loadingTask.destroy();
      setDoc(d);
      // Detectar campos en segundo plano (no bloquea la apertura del documento)
      const token = ++docToken.current;
      setFields([]);
      setEditingField(null);
      setShowFields(true);
      detectFields(d).then((f) => {
        if (token !== docToken.current) return;
        setFields(f);
        if (f.length) announce(`Encontramos ${f.length} campo${f.length === 1 ? '' : 's'} para rellenar. Toca uno para escribir o firmar.`);
      });
      setSizes(s);
      setBytes(pdfBytes);
      setName(baseName(file.name));
      setItems([]);
      past.current = [];
      future.current = [];
      setSel(null);
      setZoom(1);
      setPhase('ready');
      announce(`Documento abierto, ${s.length} página${s.length === 1 ? '' : 's'}.`);
    } catch (e) {
      console.error(e);
      setError(e instanceof FileError ? e.message : 'Algo salió mal al abrir el archivo. Intenta de nuevo.');
      setPhase('empty');
    }
  };

  useEffect(() => {
    takeStashedFile().then((f) => f && load(f));
  }, []);

  // Con documento abierto, el editor usa toda la pantalla y su propia barra de herramientas
  useEffect(() => {
    document.body.classList.toggle('has-doc', phase === 'ready');
    return () => document.body.classList.remove('has-doc');
  }, [phase]);

  // advertir antes de salir con cambios sin descargar
  useEffect(() => {
    const h = (e: BeforeUnloadEvent) => {
      if (items.length) {
        e.preventDefault();
        // returnValue está obsoleto; preventDefault basta en navegadores actuales
      }
    };
    window.addEventListener('beforeunload', h);
    return () => window.removeEventListener('beforeunload', h);
  }, [items.length]);

  // ---------- ancho de ajuste ----------
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      const pad = window.innerWidth < 640 ? 16 : 48;
      setFitW(Math.max(240, Math.min(el.clientWidth - pad, 820)));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [phase]);

  const pageW = Math.round(fitW * zoom);

  // ---------- zoom: ctrl+rueda y pellizco ----------
  useEffect(() => {
    const el = stageRef.current;
    if (!el || phase !== 'ready') return;
    const wheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      setZoom((z) => clampZoom(z * (e.deltaY < 0 ? 1.1 : 0.9)));
    };
    let startDist = 0;
    let startZoom = 1;
    const ts = (e: TouchEvent) => {
      if (e.touches.length === 2) {
        startDist = dist(e.touches);
        startZoom = zoomRef.current;
      }
    };
    const tm = (e: TouchEvent) => {
      if (e.touches.length === 2 && startDist) {
        e.preventDefault();
        setZoom(clampZoom((startZoom * dist(e.touches)) / startDist));
      }
    };
    const te = () => (startDist = 0);
    el.addEventListener('wheel', wheel, { passive: false });
    el.addEventListener('touchstart', ts, { passive: true });
    el.addEventListener('touchmove', tm, { passive: false });
    el.addEventListener('touchend', te);
    return () => {
      el.removeEventListener('wheel', wheel);
      el.removeEventListener('touchstart', ts);
      el.removeEventListener('touchmove', tm);
      el.removeEventListener('touchend', te);
    };
  }, [phase]);
  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;

  const stepZoom = (dir: 1 | -1) => {
    const i = ZOOMS.findIndex((z) => z >= zoom - 0.001);
    const idx = Math.max(0, Math.min(ZOOMS.length - 1, (i < 0 ? ZOOMS.length - 1 : i) + dir));
    setZoom(ZOOMS[idx]!);
  };

  // ---------- página actual por scroll ----------
  useEffect(() => {
    const el = stageRef.current;
    if (!el || phase !== 'ready') return;
    const io = new IntersectionObserver(
      (entries) => {
        let best: { i: number; r: number } | null = null;
        for (const en of entries) {
          const i = Number((en.target as HTMLElement).dataset.page);
          if (en.isIntersecting && (!best || en.intersectionRatio > best.r)) best = { i, r: en.intersectionRatio };
        }
        if (best) setCurPage(best.i);
      },
      { root: el, threshold: [0.25, 0.5, 0.75] },
    );
    el.querySelectorAll('[data-page]').forEach((n) => io.observe(n));
    return () => io.disconnect();
  }, [phase, sizes.length, pageW]);

  const goTo = (i: number) => {
    stageRef.current?.querySelector(`[data-page="${i}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    setPagesOpen(false);
  };

  // ---------- creación de elementos ----------
  const startPending = (p: Pending) => {
    setPending(p);
    setSel(null);
    announce('Toca la página donde quieres colocarlo.');
  };

  const onSig = (r: SigResult) => {
    const kind = sheet.kind;
    setSheet({ open: false, kind });
    const f = sigField.current;
    sigField.current = null;
    if (f) return fitIntoField(f, r, kind);
    startPending({ kind: 'image', src: r.url, ratio: r.ratio, role: kind, widthFrac: kind === 'initials' ? 0.12 : 0.3 });
  };

  // ---------- Rellenar campos detectados ----------
  const filled = useMemo(() => new Set(items.map((i) => i.fieldId).filter(Boolean) as string[]), [items]);
  const openFields = useMemo(() => fields.filter((f) => !filled.has(f.id)).sort(fieldOrder), [fields, filled]);

  /** Coloca la firma sobre la línea: ancho de la raya, alto proporcional, apoyada en la línea */
  const fitIntoField = (f: Field, r: SigResult, role: 'signature' | 'initials') => {
    const s = sizes[f.page]!;
    const lineW = f.w * s.w;
    const maxW = Math.max(lineW * 0.95, 90);
    const maxH = Math.max(f.h * s.h * 3.4, 34);
    let hPts = Math.min(maxH, maxW / r.ratio);
    const wPts = hPts * r.ratio;
    const w = wPts / s.w;
    const h = hPts / s.h;
    const x = f.x + (f.w - w) / 2;
    const y = f.y + f.h * 0.9 - h;
    const it = clampItem({ id: uid(), page: f.page, kind: 'image', src: r.url, role, fieldId: f.id, x, y, w, h } as Item);
    commit((prev) => [...prev, it]);
    setSel(it.id);
    announce('Firma colocada en su lugar.');
  };

  const fillText = (f: Field, raw: string, goNext: boolean) => {
    const text = raw.trim().slice(0, 200);
    setEditingField(null);
    if (!text) return;
    rememberValue(f.kind, text);
    const s = sizes[f.page]!;
    let hPts = f.h * s.h; // alto ≈ tamaño de letra del documento
    const fit = f.w * s.w * 1.08;
    const natural = measureTextRatio(text) * hPts;
    if (natural > fit && f.w > 0.06) hPts = Math.max(hPts * 0.6, (hPts * fit) / natural);
    const it = clampItem({
      id: uid(), page: f.page, kind: 'text', text, color: '#111827', role: 'text', fieldId: f.id,
      x: f.x + 0.004, y: f.y + f.h - hPts / s.h, w: (measureTextRatio(text) * hPts) / s.w, h: hPts / s.h,
    } as Item);
    commit((prev) => [...prev, it]);
    if (goNext) {
      const next = openFields.find((o) => o.id !== f.id && o.type === 'text' && fieldOrder(o, f) > 0);
      if (next) {
        setEditingField(next.id);
        stageRef.current?.querySelector(`[data-field="${next.id}"]`)?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      }
    }
  };

  const onFieldClick = (f: Field) => {
    setSel(null);
    if (f.type === 'text') setEditingField(f.id);
    else if (f.type === 'signature') {
      sigField.current = f;
      setSheet({ open: true, kind: 'signature' });
    } else {
      const m = markPng('check', '#111827');
      const s = sizes[f.page]!;
      const side = Math.min(f.w * s.w, f.h * s.h) * 0.9;
      commit((prev) => [...prev, clampItem({ id: uid(), page: f.page, kind: 'image', src: m.url, role: 'check', fieldId: f.id, x: f.x + (f.w - side / s.w) / 2, y: f.y + (f.h - side / s.h) / 2, w: side / s.w, h: side / s.h } as Item)]);
    }
  };

  const placeAt = (page: number, nx: number, ny: number) => {
    if (!pending) return;
    const size = sizes[page]!;
    const w = pending.widthFrac;
    const h = (w * size.w) / pending.ratio / size.h;
    const { ratio, widthFrac, ...rest } = pending;
    void ratio;
    void widthFrac;
    const it = clampItem({ ...rest, id: uid(), page, w, h, x: nx - w / 2, y: ny - h / 2 } as Item);
    commit((prev) => [...prev, it]);
    setSel(it.id);
    setPending(null);
    announce('Elemento colocado. Arrástralo para moverlo.');
  };

  // Coloca en el centro de lo que la persona está viendo (no fuera de pantalla)
  const placeCenter = () => {
    const stage = stageRef.current;
    const el = stage?.querySelector<HTMLElement>(`[data-page="${curPage}"]`);
    if (!stage || !el) return placeAt(curPage, 0.5, 0.5);
    const s = stage.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    const cx = (s.left + s.width / 2 - r.left) / r.width;
    const cy = (s.top + s.height / 2 - r.top) / r.height;
    placeAt(curPage, Math.min(0.9, Math.max(0.1, cx)), Math.min(0.92, Math.max(0.08, cy)));
  };

  // Texto de ~13 pt en una página carta/A4
  const textWidth = (t: string) => {
    const s = sizes[curPage] ?? { w: 595, h: 842 };
    return Math.min(0.95, (measureTextRatio(t) * 16) / s.w);
  };
  const addText = (text: string) => {
    const t = text.trim().slice(0, 200);
    if (!t) return;
    startPending({ kind: 'text', text: t, color: '#14213d', role: 'text', ratio: measureTextRatio(t), widthFrac: textWidth(t) });
  };
  const addDate = () => {
    const t = today();
    startPending({ kind: 'text', text: t, color: '#14213d', role: 'date', ratio: measureTextRatio(t), widthFrac: textWidth(t) });
  };
  const addMark = (k: 'check' | 'x') => {
    const m = markPng(k, '#14213d');
    startPending({ kind: 'image', src: m.url, ratio: 1, role: 'check', widthFrac: 0.035 });
    setMoreOpen(false);
  };

  const update = (id: string, patch: Partial<Item>, record = false) => {
    const fn = (prev: Item[]) => prev.map((i) => (i.id === id ? clampItem({ ...i, ...patch }) : i));
    if (record) commit(fn);
    else setItems(fn);
  };
  const remove = (id: string) => {
    commit((prev) => prev.filter((i) => i.id !== id));
    setSel(null);
    announce('Elemento eliminado.');
  };
  const duplicate = (id: string) => {
    const it = items.find((i) => i.id === id);
    if (!it) return;
    const copy = clampItem({ ...it, id: uid(), x: it.x + 0.03, y: it.y + 0.03 });
    commit((prev) => [...prev, copy]);
    setSel(copy.id);
  };
  const toAllPages = (id: string) => {
    const it = items.find((i) => i.id === id);
    if (!it) return;
    const copies = sizes.map((_, p) => p).filter((p) => p !== it.page).map((p) => ({ ...it, id: uid(), page: p }));
    commit((prev) => [...prev, ...copies]);
    announce(`Copiado en ${copies.length} páginas.`);
  };

  // teclado global
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        e.shiftKey ? redo() : undo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        redo();
      } else if (e.key === 'Escape') {
        setPending(null);
        setSel(null);
      } else if (sel && (e.key === 'Delete' || e.key === 'Backspace')) {
        e.preventDefault();
        remove(sel);
      } else if (sel && e.key.startsWith('Arrow')) {
        e.preventDefault();
        const it = items.find((i) => i.id === sel);
        if (!it) return;
        const s = e.shiftKey ? 0.02 : 0.004;
        const dx = e.key === 'ArrowLeft' ? -s : e.key === 'ArrowRight' ? s : 0;
        const dy = e.key === 'ArrowUp' ? -s : e.key === 'ArrowDown' ? s : 0;
        update(sel, { x: it.x + dx, y: it.y + dy }, true);
      }
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  });

  const closeDoc = () => {
    doc?.loadingTask.destroy();
    setDoc(null);
    setBytes(null);
    setItems([]);
    setPhase('empty');
  };
  const reset = () => {
    if (items.length && !confirm('¿Cerrar este documento? Perderás lo que no hayas descargado.')) return;
    closeDoc();
  };

  // ---------- render ----------
  if (phase !== 'ready') {
    return (
      <div class="editor-empty grid-paper margin-line">
        <div class="wrap empty-inner">
          {phase === 'loading' ? (
            <div class="loading" role="status" aria-live="polite">
              <svg class="loading-sig" viewBox="0 0 220 80" aria-hidden="true">
                <path d="M10 60c20-6 26-46 44-46 14 0 2 40 16 40 10 0 12-18 22-18 8 0 8 12 18 12 12 0 16-26 30-26 9 0 6 20 16 20 8 0 12-8 20-10 8-2 14 2 24 0" />
              </svg>
              <p>{msg}</p>
              <p class="muted small">Todo ocurre en tu dispositivo. Tu archivo no se sube a internet.</p>
            </div>
          ) : (
            <>
              <h1 class="editor-title">
                ¿Qué documento vas a <span class="hl">firmar</span>?
              </h1>
              <DropZone onFile={load} />
              <ol class="empty-steps hand" aria-label="Cómo funciona">
                <li><b>1</b> abre tu documento</li>
                <li><b>2</b> pon tu firma</li>
                <li><b>3</b> descárgalo</li>
              </ol>
              {error && (
                <p class="error" role="alert">
                  {error}
                </p>
              )}
            </>
          )}
        </div>
      </div>
    );
  }

  const selected = items.find((i) => i.id === sel) ?? null;

  const tools = (
    <>
      <button type="button" class="tool tool--main" onClick={() => setSheet({ open: true, kind: 'signature' })}>
        <Icon name="sign" /> <span>Firma</span>
      </button>
      <button type="button" class="tool" onClick={() => setSheet({ open: true, kind: 'initials' })}>
        <Icon name="initials" /> <span>Iniciales</span>
      </button>
      <button type="button" class="tool" onClick={() => setTextDlg(true)}>
        <Icon name="text" /> <span>Texto</span>
      </button>
      <button type="button" class="tool" onClick={addDate}>
        <Icon name="calendar" /> <span>Fecha</span>
      </button>
      <button type="button" class="tool" onClick={() => addMark('check')}>
        <Icon name="check" /> <span>Marca ✓</span>
      </button>
      <button type="button" class="tool" onClick={() => addMark('x')}>
        <Icon name="close" /> <span>Marca ✗</span>
      </button>
    </>
  );

  return (
    <div class={`editor ${pending ? 'is-placing' : ''}`}>
      <p class="sr-only" aria-live="polite" ref={live} />

      {/* Barra superior */}
      <div class="ed-top">
        <button type="button" class="btn btn--ghost btn--icon" onClick={reset} aria-label="Cerrar documento">
          <Icon name="chevronLeft" />
        </button>
        <div class="ed-name" title={name}>
          <strong>{name}</strong>
          <small>
            {sizes.length} pág. · {items.length} elemento{items.length === 1 ? '' : 's'}
          </small>
        </div>
        <div class="ed-actions">
          <button type="button" class="btn btn--ghost btn--icon" onClick={undo} disabled={!past.current.length} aria-label="Deshacer">
            <Icon name="undo" />
          </button>
          <button type="button" class="btn btn--ghost btn--icon hide-sm" onClick={redo} disabled={!future.current.length} aria-label="Rehacer">
            <Icon name="redo" />
          </button>
          <div class="zoom hide-sm" role="group" aria-label="Zoom">
            <button type="button" class="btn btn--ghost btn--icon" onClick={() => stepZoom(-1)} aria-label="Alejar">
              <Icon name="zoomOut" />
            </button>
            <button type="button" class="zoom-val" onClick={() => setZoom(1)} title="Ajustar al ancho">
              {Math.round(zoom * 100)}%
            </button>
            <button type="button" class="btn btn--ghost btn--icon" onClick={() => stepZoom(1)} aria-label="Acercar">
              <Icon name="zoomIn" />
            </button>
          </div>
          <button type="button" class="btn ed-download" onClick={() => setFinishOpen(true)} disabled={!items.length} title={items.length ? '' : 'Agrega tu firma primero'}>
            <Icon name="download" /> <span>Descargar</span>
          </button>
        </div>
      </div>

      {/* Miniaturas (computador) */}
      <aside class="ed-thumbs" aria-label="Páginas">
        {doc &&
          sizes.map((s, i) => (
            <Thumb key={i} doc={doc} index={i} size={s} active={i === curPage} count={items.filter((it) => it.page === i).length} onClick={() => goTo(i)} />
          ))}
      </aside>

      {/* Hoja */}
      <div class="ed-stage" ref={stageRef} onPointerDown={(e) => e.target === stageRef.current && setSel(null)}>
        {!pending && fields.length > 0 && (
          <div class={`fields-hint ${showFields ? '' : 'is-off'}`} role="status">
            {showFields ? (
              <>
                <Icon name="sparkles" size={18} />
                <span>
                  {openFields.length ? (
                    <>
                      <b>{openFields.length}</b> campo{openFields.length === 1 ? '' : 's'} por rellenar · toca uno para escribir o firmar
                    </>
                  ) : (
                    <>¡Todos los campos están listos!</>
                  )}
                </span>
                <button type="button" onClick={() => (setShowFields(false), setEditingField(null))}>
                  Ocultar
                </button>
              </>
            ) : (
              <button type="button" onClick={() => setShowFields(true)}>
                <Icon name="sparkles" size={16} /> Mostrar campos detectados
              </button>
            )}
          </div>
        )}
        {pending && (
          <div class="place-hint" role="status">
            <span class="hand">
              <span class="verb-tap">Toca</span><span class="verb-click">Haz clic</span> donde quieres ponerlo ↓
            </span>
            <button type="button" class="btn btn--sm btn--ghost" onClick={() => setPending(null)}>
              Cancelar
            </button>
            <button type="button" class="btn btn--sm btn--ink" onClick={placeCenter}>
              <Icon name="check" /> Ponerlo aquí
            </button>
          </div>
        )}
        {doc &&
          sizes.map((s, i) => (
            <PageView
              key={i}
              doc={doc}
              index={i}
              size={s}
              width={pageW}
              items={items.filter((it) => it.page === i)}
              sel={sel}
              placing={!!pending}
              onPlace={(nx, ny) => placeAt(i, nx, ny)}
              onSelect={setSel}
              onChange={update}
              onBegin={() => (past.current.push(items), (future.current = []))}
              onRemove={remove}
              fields={showFields && !pending ? openFields.filter((f) => f.page === i) : []}
              editingField={editingField}
              onFieldClick={onFieldClick}
              onFieldCommit={fillText}
              onFieldCancel={() => setEditingField(null)}
            />
          ))}
        <div class="stage-end">
          <span class="hand">Fin del documento</span>
        </div>
      </div>

      {/* Panel lateral (computador) */}
      <aside class="ed-side" aria-label="Herramientas">
        <h2 class="side-title">Agregar</h2>
        <div class="tools-grid">{tools}</div>
        {selected && (
          <SelectedPanel item={selected} onDelete={() => remove(selected.id)} onDuplicate={() => duplicate(selected.id)} onAll={() => toAllPages(selected.id)} onColor={(c) => update(selected.id, { color: c }, true)} onText={(t) => update(selected.id, { text: t }, true)} />
        )}
        <div class="side-foot">
          <p class="privacy-note">
            <Icon name="lock" size={18} /> Tu documento no sale de este dispositivo.
          </p>
        </div>
      </aside>

      {/* Barra inferior (celular y tablet) */}
      <nav class="ed-bottom" aria-label="Herramientas">
        <button type="button" class="tool tool--main" onClick={() => setSheet({ open: true, kind: 'signature' })}>
          <Icon name="sign" /> <span>Firma</span>
        </button>
        <button type="button" class="tool" onClick={() => setTextDlg(true)}>
          <Icon name="text" /> <span>Texto</span>
        </button>
        <button type="button" class="tool" onClick={addDate}>
          <Icon name="calendar" /> <span>Fecha</span>
        </button>
        <button type="button" class="tool" onClick={() => setMoreOpen(true)}>
          <Icon name="plus" /> <span>Más</span>
        </button>
        <button type="button" class="tool" onClick={() => setPagesOpen(true)}>
          <Icon name="pages" /> <span>
            {curPage + 1}/{sizes.length}
          </span>
        </button>
      </nav>

      {/* Barra flotante del elemento seleccionado (celular/tablet) */}
      {selected && (
        <div class="sel-bar" role="toolbar" aria-label="Elemento seleccionado">
          <button type="button" onClick={() => duplicate(selected.id)}>
            <Icon name="plus" size={20} /> Duplicar
          </button>
          {sizes.length > 1 && (
            <button type="button" onClick={() => toAllPages(selected.id)}>
              <Icon name="pages" size={20} /> Todas las págs.
            </button>
          )}
          <button type="button" class="danger" onClick={() => remove(selected.id)}>
            <Icon name="trash" size={20} /> Quitar
          </button>
        </div>
      )}

      <SignatureSheet open={sheet.open} kind={sheet.kind} onClose={() => ((sigField.current = null), setSheet((s) => ({ ...s, open: false })))} onDone={onSig} />
      <TextDialog open={textDlg} onClose={() => setTextDlg(false)} onDone={(t) => (setTextDlg(false), addText(t))} />
      <SimpleSheet open={moreOpen} title="Agregar" onClose={() => setMoreOpen(false)}>
        <div class="tools-grid">
          <button type="button" class="tool" onClick={() => (setMoreOpen(false), setSheet({ open: true, kind: 'initials' }))}>
            <Icon name="initials" /> <span>Iniciales</span>
          </button>
          <button type="button" class="tool" onClick={() => addMark('check')}>
            <Icon name="check" /> <span>Marca ✓</span>
          </button>
          <button type="button" class="tool" onClick={() => addMark('x')}>
            <Icon name="close" /> <span>Marca ✗</span>
          </button>
          <button type="button" class="tool" onClick={() => (setMoreOpen(false), setTextDlg(true))}>
            <Icon name="text" /> <span>Texto</span>
          </button>
        </div>
        <div class="zoom-row">
          <span>Zoom</span>
          <button type="button" class="btn btn--ghost btn--icon" onClick={() => stepZoom(-1)} aria-label="Alejar">
            <Icon name="zoomOut" />
          </button>
          <strong>{Math.round(zoom * 100)}%</strong>
          <button type="button" class="btn btn--ghost btn--icon" onClick={() => stepZoom(1)} aria-label="Acercar">
            <Icon name="zoomIn" />
          </button>
          <button type="button" class="btn btn--ghost btn--sm" onClick={() => setZoom(1)}>
            <Icon name="fit" /> Ajustar
          </button>
        </div>
      </SimpleSheet>
      <SimpleSheet open={pagesOpen} title={`Páginas (${sizes.length})`} onClose={() => setPagesOpen(false)}>
        <div class="thumb-grid">
          {doc &&
            pagesOpen &&
            sizes.map((s, i) => <Thumb key={i} doc={doc} index={i} size={s} active={i === curPage} count={items.filter((it) => it.page === i).length} onClick={() => goTo(i)} />)}
        </div>
      </SimpleSheet>
      {bytes && <FinishSheet open={finishOpen} onClose={() => setFinishOpen(false)} bytes={bytes} items={items} name={name} onNew={closeDoc} />}
    </div>
  );
}

function clampZoom(z: number) {
  return Math.min(3, Math.max(0.4, Math.round(z * 100) / 100));
}
function dist(t: TouchList) {
  return Math.hypot(t[0]!.clientX - t[1]!.clientX, t[0]!.clientY - t[1]!.clientY);
}

// ================= Página =================
interface PageProps {
  doc: PDFDocumentProxy;
  index: number;
  size: PageSize;
  width: number;
  items: Item[];
  sel: string | null;
  placing: boolean;
  onPlace: (nx: number, ny: number) => void;
  onSelect: (id: string | null) => void;
  onChange: (id: string, patch: Partial<Item>, record?: boolean) => void;
  onBegin: () => void;
  onRemove: (id: string) => void;
  fields: Field[];
  editingField: string | null;
  onFieldClick: (f: Field) => void;
  onFieldCommit: (f: Field, value: string, goNext: boolean) => void;
  onFieldCancel: () => void;
}

function PageView({ doc, index, size, width, items, sel, placing, onPlace, onSelect, onChange, onBegin, onRemove, fields, editingField, onFieldClick, onFieldCommit, onFieldCancel }: PageProps) {
  const ref = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [visible, setVisible] = useState(false);
  const height = Math.round((width * size.h) / size.w);

  useEffect(() => {
    const io = new IntersectionObserver(([e]) => setVisible(!!e?.isIntersecting), { rootMargin: '600px 0px' });
    io.observe(ref.current!);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (!visible || !canvas.current) return;
    const t = setTimeout(() => {
      job = renderPage(doc, index, canvas.current!, width);
    }, 120);
    let job: ReturnType<typeof renderPage> | null = null;
    return () => {
      clearTimeout(t);
      job?.cancel();
    };
  }, [visible, width, doc]);

  // liberar memoria cuando la página sale de vista
  useEffect(() => {
    if (!visible && canvas.current) {
      canvas.current.width = 0;
      canvas.current.height = 0;
    }
  }, [visible]);

  const click = (e: MouseEvent) => {
    if (!placing) {
      if (e.target === ref.current || (e.target as HTMLElement).tagName === 'CANVAS') onSelect(null);
      return;
    }
    const r = ref.current!.getBoundingClientRect();
    onPlace((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
  };

  return (
    <div class="page" data-page={index} ref={ref} style={{ width: `${width}px`, height: `${height}px`, '--pw': `${width}px` } as never} onClick={click as never} aria-label={`Página ${index + 1}`} role="group">
      <canvas ref={canvas} class="page-canvas" aria-hidden="true" />
      {!visible && <span class="page-num-ph">{index + 1}</span>}
      {fields.map((f) =>
        f.id === editingField && f.type === 'text' ? (
          <FieldInput key={f.id} field={f} pageH={height} onCommit={onFieldCommit} onCancel={onFieldCancel} />
        ) : (
          <button
            key={f.id}
            type="button"
            data-field={f.id}
            class={`fld fld--${f.type}`}
            style={{ left: `${f.x * 100}%`, top: `${f.y * 100}%`, width: `${f.w * 100}%`, height: `${f.h * 100}%` }}
            aria-label={f.type === 'signature' ? `${f.label}: toca para firmar` : f.type === 'check' ? 'Casilla: toca para marcar' : `${f.label}: toca para escribir`}
            title={f.label}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => (e.stopPropagation(), onFieldClick(f))}
          >
            {f.type === 'signature' ? (
              <span class="fld-tag hand">✍ {f.label === 'Firma' ? 'firma aquí' : f.label.replace('Firma · ', 'firma del ').toLowerCase()}</span>
            ) : f.type === 'text' && f.h * height >= 9 ? (
              <span class="fld-hint" style={{ fontSize: `${Math.max(7, Math.min(11, f.h * height * 0.58))}px` }}>
                {f.label}
              </span>
            ) : null}
          </button>
        ),
      )}
      {items.map((it) => (
        <PlacedItem key={it.id} item={it} pageW={width} pageH={height} selected={sel === it.id} onSelect={onSelect} onChange={onChange} onBegin={onBegin} onRemove={onRemove} />
      ))}
      <span class="page-label">Pág. {index + 1}</span>
    </div>
  );
}

// ================= Escribir en un campo detectado =================
function FieldInput({ field, pageH, onCommit, onCancel }: { field: Field; pageH: number; onCommit: (f: Field, v: string, next: boolean) => void; onCancel: () => void }) {
  const ref = useRef<HTMLInputElement>(null);
  const done = useRef(false);
  const suggestions = useMemo(() => autofillSuggestions(field.kind), [field.kind]);
  const initial = TODAY_FOR[field.kind]?.() ?? '';
  useEffect(() => {
    const el = ref.current!;
    el.focus({ preventScroll: true });
    el.select();
    el.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, []);
  const finish = (next: boolean) => {
    if (done.current) return;
    done.current = true;
    onCommit(field, ref.current?.value ?? '', next);
  };
  const numeric = field.kind === 'cedula' || field.kind === 'numero' || field.kind === 'dia';
  const fontPx = Math.max(16, field.h * pageH * 0.7); // ≥16px evita que iPhone haga zoom
  return (
    <div
      class="fld-edit"
      style={{
        // Cerca del borde derecho se ancla a la derecha para no salirse de la página
        ...(field.x + Math.max(field.w, 0.3) > 0.97 ? { right: `${Math.max(1, (1 - field.x - field.w) * 100)}%` } : { left: `${field.x * 100}%` }),
        top: `${(field.y + field.h) * 100}%`,
        minWidth: `${Math.max(field.w * 100, 30)}%`,
      }} onPointerDown={(e) => e.stopPropagation()} onClick={(e) => e.stopPropagation()}>
      <input
        ref={ref}
        type="text"
        defaultValue={initial}
        placeholder={field.label}
        aria-label={field.label}
        inputMode={numeric ? 'numeric' : 'text'}
        autoComplete={field.kind === 'nombre' ? 'name' : 'off'}
        enterKeyHint="next"
        maxLength={200}
        style={{ fontSize: `${fontPx}px` }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === 'Tab') {
            e.preventDefault();
            finish(true);
          } else if (e.key === 'Escape') {
            e.preventDefault();
            done.current = true;
            onCancel();
          }
        }}
        onBlur={() => finish(false)}
      />
      {suggestions.length > 0 && (
        <div class="fld-suggest" role="list" aria-label="Sugerencias">
          {suggestions.map((v) => (
            <button
              key={v}
              type="button"
              role="listitem"
              onPointerDown={(e) => e.preventDefault()}
              onClick={() => {
                if (ref.current) ref.current.value = v;
                finish(true);
              }}
            >
              {v}
            </button>
          ))}
        </div>
      )}
      <span class="fld-edit-hint">Enter: siguiente campo</span>
    </div>
  );
}

// ================= Elemento colocado =================
interface PlacedProps {
  item: Item;
  onRemove: (id: string) => void;
  pageW: number;
  pageH: number;
  selected: boolean;
  onSelect: (id: string) => void;
  onChange: (id: string, patch: Partial<Item>, record?: boolean) => void;
  onBegin: () => void;
}

function PlacedItem({ item, pageW, pageH, selected, onSelect, onChange, onBegin, onRemove }: PlacedProps) {
  const drag = useRef<{ mode: 'move' | 'resize'; sx: number; sy: number; ox: number; oy: number; ow: number; oh: number; moved: boolean } | null>(null);

  const start = (mode: 'move' | 'resize') => (e: PointerEvent) => {
    e.stopPropagation();
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    onSelect(item.id);
    drag.current = { mode, sx: e.clientX, sy: e.clientY, ox: item.x, oy: item.y, ow: item.w, oh: item.h, moved: false };
  };
  const move = (e: PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const dx = (e.clientX - d.sx) / pageW;
    const dy = (e.clientY - d.sy) / pageH;
    if (!d.moved && Math.abs(dx * pageW) + Math.abs(dy * pageH) < 3) return;
    if (!d.moved) {
      onBegin();
      d.moved = true;
    }
    if (d.mode === 'move') onChange(item.id, { x: d.ox + dx, y: d.oy + dy });
    else {
      const nw = Math.max(0.03, d.ow + dx);
      onChange(item.id, { w: nw, h: d.oh * (nw / d.ow) });
    }
  };
  const end = () => {
    drag.current = null;
  };

  const style = {
    left: `${item.x * 100}%`,
    top: `${item.y * 100}%`,
    width: `${item.w * 100}%`,
    height: `${item.h * 100}%`,
  };
  const label = item.role === 'signature' ? 'Firma' : item.role === 'initials' ? 'Iniciales' : item.role === 'date' ? `Fecha ${item.text}` : item.role === 'check' ? 'Marca' : `Texto ${item.text}`;

  return (
    <div
      class={`placed ${selected ? 'is-sel' : ''}`}
      style={style}
      tabIndex={0}
      role="button"
      aria-label={`${label}. Usa las flechas para mover y Suprimir para quitar.`}
      aria-pressed={selected}
      onPointerDown={start('move') as never}
      onPointerMove={move as never}
      onPointerUp={end}
      onPointerCancel={end}
      onFocus={() => onSelect(item.id)}
      onClick={(e) => e.stopPropagation()}
    >
      {item.kind === 'image' ? (
        <img src={item.src} alt="" draggable={false} />
      ) : (
        <span class="placed-text" style={{ fontSize: `${item.h * pageH * 0.78}px`, lineHeight: `${item.h * pageH}px`, color: item.color, fontFamily: TEXT_FONT }}>
          {item.text}
        </span>
      )}
      {selected && (
        <>
          <button
            type="button"
            class="placed-del"
            aria-label="Quitar este elemento"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              onRemove(item.id);
            }}
          >
            <Icon name="close" />
          </button>
          <span class="handle" aria-hidden="true" onPointerDown={start('resize') as never} onPointerMove={move as never} onPointerUp={end} onPointerCancel={end}>
            <Icon name="resize" />
          </span>
        </>
      )}
    </div>
  );
}

// ================= Panel del elemento seleccionado (computador) =================
function SelectedPanel({ item, onDelete, onDuplicate, onAll, onColor, onText }: { item: Item; onDelete: () => void; onDuplicate: () => void; onAll: () => void; onColor: (c: string) => void; onText: (t: string) => void }) {
  return (
    <div class="sel-panel">
      <h2 class="side-title">Seleccionado</h2>
      {item.kind === 'text' && (
        <>
          <label class="field">
            <span>Texto</span>
            <input type="text" value={item.text} maxLength={200} onChange={(e) => onText((e.target as HTMLInputElement).value)} />
          </label>
          <div class="colors" role="radiogroup" aria-label="Color del texto">
            {['#14213d', '#1d3fc4', '#111827', '#b91c1c'].map((c) => (
              <button key={c} type="button" role="radio" aria-checked={item.color === c} class="swatch" style={{ '--sw': c } as never} aria-label={`Color ${c}`} onClick={() => onColor(c)} />
            ))}
          </div>
        </>
      )}
      <div class="sel-actions">
        <button type="button" class="btn btn--ghost btn--sm" onClick={onDuplicate}>
          <Icon name="plus" /> Duplicar
        </button>
        <button type="button" class="btn btn--ghost btn--sm" onClick={onAll}>
          <Icon name="pages" /> En todas las páginas
        </button>
        <button type="button" class="btn btn--ghost btn--sm danger" onClick={onDelete}>
          <Icon name="trash" /> Quitar
        </button>
      </div>
      <p class="muted small">Arrastra para mover · esquina azul para cambiar tamaño · flechas del teclado para ajustar.</p>
    </div>
  );
}

// ================= Miniatura =================
function Thumb({ doc, index, size, active, count, onClick }: { doc: PDFDocumentProxy; index: number; size: PageSize; active: boolean; count: number; onClick: () => void }) {
  const c = useRef<HTMLCanvasElement>(null);
  const b = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    let job: ReturnType<typeof renderPage> | null = null;
    const io = new IntersectionObserver(([e]) => {
      if (e?.isIntersecting && !job) job = renderPage(doc, index, c.current!, 120, 1.5);
    });
    io.observe(b.current!);
    return () => {
      io.disconnect();
      job?.cancel();
    };
  }, [doc]);
  return (
    <button type="button" ref={b} class={`thumb ${active ? 'is-active' : ''}`} onClick={onClick} aria-label={`Ir a la página ${index + 1}`} aria-current={active ? 'page' : undefined}>
      <span class="thumb-paper" style={{ aspectRatio: `${size.w} / ${size.h}` }}>
        <canvas ref={c} />
      </span>
      <span class="thumb-n">
        {index + 1}
        {count > 0 && <em aria-label={`${count} elementos`}>{count}</em>}
      </span>
    </button>
  );
}

// ================= Hojas / diálogos =================
export function SimpleSheet({ open, title, onClose, children }: { open: boolean; title: string; onClose: () => void; children: preact.ComponentChildren }) {
  const d = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (open && !d.current!.open) d.current!.showModal();
    else if (!open && d.current!.open) d.current!.close();
  }, [open]);
  return (
    <dialog ref={d} class="sheet sheet--small" onClose={onClose} onCancel={onClose} onClick={(e) => e.target === d.current && onClose()} aria-label={title}>
      <div class="sheet-inner">
        <div class="sheet-grip" aria-hidden="true" />
        <header class="sheet-head">
          <h2>{title}</h2>
          <button class="btn btn--ghost btn--icon" type="button" onClick={onClose} aria-label="Cerrar">
            <Icon name="close" />
          </button>
        </header>
        <div class="sheet-body">{children}</div>
      </div>
    </dialog>
  );
}

function TextDialog({ open, onClose, onDone }: { open: boolean; onClose: () => void; onDone: (t: string) => void }) {
  const [t, setT] = useState('');
  return (
    <SimpleSheet open={open} title="Agregar texto" onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onDone(t);
          setT('');
        }}
      >
        <label class="field">
          <span>Escribe el texto (nombre, cédula, cargo…)</span>
          <input type="text" value={t} maxLength={200} autoFocus onInput={(e) => setT((e.target as HTMLInputElement).value)} placeholder="Ej: C.C. 1.234.567" />
        </label>
        <div class="row-end">
          <button type="submit" class="btn" disabled={!t.trim()}>
            <Icon name="check" /> Agregar
          </button>
        </div>
      </form>
    </SimpleSheet>
  );
}

function FinishSheet({ open, onClose, bytes, items, name, onNew }: { open: boolean; onClose: () => void; bytes: Uint8Array; items: Item[]; name: string; onNew: () => void }) {
  const [cert, setCert] = useState(false);
  const [signer, setSigner] = useState('');
  const [fileName, setFileName] = useState(`${name}-firmado`);
  const [busy, setBusy] = useState(false);
  const [out, setOut] = useState<Uint8Array | null>(null);
  const [err, setErr] = useState('');
  const shareable = useMemo(() => canShareFiles(), []);
  const apple = useMemo(() => isAppleMobile(), []);
  useEffect(() => {
    if (open) {
      setOut(null);
      setErr('');
    }
  }, [open]);

  const finalName = `${baseName(fileName) || 'documento-firmado'}.pdf`;
  const build = async () => {
    setBusy(true);
    setErr('');
    try {
      const { applyItems } = await import('./lib/exportPdf');
      const res = await applyItems(bytes, items, { fileName: `${name}.pdf`, certificate: cert ? { signerName: signer.trim().slice(0, 120) } : null });
      setOut(res);
      // En iPhone el menú de compartir necesita un toque directo: se ofrece en la pantalla siguiente
      if (!isAppleMobile()) downloadBytes(res, finalName);
    } catch (e) {
      console.error(e);
      setErr('No pudimos crear el PDF. Si el documento está protegido, quítale la protección e intenta de nuevo.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <SimpleSheet open={open} title={out ? '¡Documento firmado!' : 'Descargar documento firmado'} onClose={onClose}>
      {!out ? (
        <div class="finish">
          <label class="field">
            <span>Nombre del archivo</span>
            <input type="text" value={fileName} maxLength={80} onInput={(e) => setFileName((e.target as HTMLInputElement).value)} />
          </label>
          <label class="check">
            <input type="checkbox" checked={cert} onChange={(e) => setCert((e.target as HTMLInputElement).checked)} />
            <span>
              Agregar hoja de constancia <small class="muted">(fecha, hora y huella digital SHA-256 del documento)</small>
            </span>
          </label>
          {cert && (
            <label class="field">
              <span>Tu nombre (aparecerá en la constancia)</span>
              <input type="text" value={signer} maxLength={120} autoComplete="name" onInput={(e) => setSigner((e.target as HTMLInputElement).value)} />
            </label>
          )}
          {err && (
            <p class="error" role="alert">
              {err}
            </p>
          )}
          <button type="button" class="btn btn-block" onClick={build} disabled={busy}>
            <Icon name="download" /> {busy ? 'Creando PDF…' : 'Descargar PDF firmado'}
          </button>
          <p class="legal-note">
            Al descargar declaras que la firma es tuya o que tienes autorización para usarla. FirmarGratis no verifica identidades ni garantiza la validez legal del documento.{' '}
            <a href="/terminos" target="_blank" rel="noopener">Términos</a>
          </p>
        </div>
      ) : (
        <div class="finish finish--done">
          <svg class="done-sig" viewBox="0 0 220 80" aria-hidden="true">
            <path d="M10 60c20-6 26-46 44-46 14 0 2 40 16 40 10 0 12-18 22-18 8 0 8 12 18 12 12 0 16-26 30-26 9 0 6 20 16 20 8 0 12-8 20-10 8-2 14 2 24 0" />
          </svg>
          {apple ? (
            <>
              <p>
                <strong>{finalName}</strong> está listo. Guárdalo en Archivos o envíalo por WhatsApp o correo.
              </p>
              <button type="button" class="btn btn-block" onClick={() => saveBlob(new Blob([out as BlobPart], { type: 'application/pdf' }), finalName)}>
                <Icon name="share" /> Guardar o enviar PDF
              </button>
              <button type="button" class="btn btn-block btn--ghost" onClick={() => downloadBytes(out, finalName)}>
                <Icon name="download" /> Abrir en Safari
              </button>
            </>
          ) : (
            <>
              <p>
                Se descargó <strong>{finalName}</strong>. Revisa tu carpeta de descargas.
              </p>
              {shareable && (
                <button type="button" class="btn btn-block btn--hl" onClick={() => shareBytes(out, finalName)}>
                  <Icon name="share" /> Enviar por WhatsApp, correo…
                </button>
              )}
              <button type="button" class="btn btn-block btn--ghost" onClick={() => downloadBytes(out, finalName)}>
                <Icon name="download" /> Descargar otra vez
              </button>
            </>
          )}
          <button type="button" class="btn btn-block btn--ghost" onClick={() => (onClose(), onNew())}>
            <Icon name="file" /> Firmar otro documento
          </button>
        </div>
      )}
    </SimpleSheet>
  );
}
