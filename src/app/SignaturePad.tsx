import { useEffect, useImperativeHandle, useRef, useState } from 'preact/hooks';
import { forwardRef } from 'preact/compat';
import { Icon } from './Icon';
import { trimCanvas } from './lib/signature';
import { brushById, thicknessMul, strokePath, type BrushId, type ThicknessId, type InkStroke } from './lib/brushes';

type Stroke = InkStroke;

export interface PadHandle {
  clear(): void;
  undo(): void;
  isEmpty(): boolean;
  export(color: string): { url: string; ratio: number } | null;
}

interface Props {
  color: string;
  brush?: BrushId;
  thickness?: ThicknessId;
  /** 'eraser': borra trazos completos al pasar sobre ellos */
  tool?: 'pen' | 'eraser';
  label?: string;
  /** empty: no hay trazos · canUndo: hay algo que deshacer (incluido lo borrado) */
  onChange?: (empty: boolean, canUndo: boolean) => void;
  guide?: string;
}

/**
 * Lienzo de firma con pinceles de perfect-freehand (presión real del lápiz o simulada por velocidad).
 * Cambiar de pincel, grosor o color re-dibuja toda la firma, para probar estilos sobre lo ya firmado.
 * Botón «Ampliar»: firma a pantalla completa; al exportar se recorta solo el área firmada.
 */
export const SignaturePad = forwardRef<PadHandle, Props>(function SignaturePad({ color, brush = 'boligrafo', thickness = 'medio', tool = 'pen', label = 'Área para dibujar tu firma', onChange, guide = 'Firma aquí' }, ref) {
  const boxRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const strokes = useRef<Stroke[]>([]);
  const current = useRef<Stroke | null>(null);
  const size = useRef({ w: 0, h: 0 });
  // Grosor base en px CSS: se fija con el primer tamaño del lienzo y se escala junto con la firma
  const unit = useRef(0);
  const [empty, setEmpty] = useState(true);
  const [full, setFull] = useState(false);
  const [portrait, setPortrait] = useState(false);
  const colorRef = useRef(color);
  colorRef.current = color;
  const styleRef = useRef({ brush, thickness, tool });
  styleRef.current = { brush, thickness, tool };
  // Historial para «Deshacer»: trazos agregados y trazos borrados
  type Action = { type: 'add'; stroke: Stroke } | { type: 'erase'; removed: { stroke: Stroke; index: number }[] };
  const history = useRef<Action[]>([]);
  const erasing = useRef<{ removed: { stroke: Stroke; index: number }[] } | null>(null);
  const eraserAt = useRef<{ x: number; y: number } | null>(null);
  const eraserR = () => Math.max(12, penSize() * 2.2);
  const penSize = () => unit.current * thicknessMul(styleRef.current.thickness);

  const [canUndo, setCanUndo] = useState(false);
  const setEmptyState = (v: boolean) => {
    setEmpty(v);
    const u = history.current.length > 0;
    setCanUndo(u);
    onChange?.(v, u);
  };

  const redraw = () => {
    const c = canvasRef.current;
    if (!c) return;
    const ctx = c.getContext('2d')!;
    ctx.clearRect(0, 0, c.width, c.height);
    ctx.fillStyle = colorRef.current;
    const b = brushById(styleRef.current.brush);
    const sz = penSize();
    for (const s of strokes.current) ctx.fill(strokePath(s, b, sz));
    // Indicador del borrador
    const e = eraserAt.current;
    if (e && styleRef.current.tool === 'eraser') {
      ctx.save();
      ctx.beginPath();
      ctx.arc(e.x, e.y, eraserR(), 0, Math.PI * 2);
      ctx.fillStyle = 'rgb(198 47 53 / 0.08)';
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = 'rgb(198 47 53 / 0.7)';
      ctx.setLineDash([4, 4]);
      ctx.stroke();
      ctx.restore();
    }
  };

  // Ajustar el canvas al contenedor; al cambiar de tamaño (p. ej. pantalla completa ↔ normal)
  // la firma se escala proporcionalmente y se mantiene centrada.
  useEffect(() => {
    const c = canvasRef.current!;
    const resize = () => {
      const r = c.getBoundingClientRect();
      if (!r.width || !r.height) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 3);
      const prev = size.current;
      c.width = Math.round(r.width * dpr);
      c.height = Math.round(r.height * dpr);
      c.getContext('2d')!.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (prev.w && prev.h && strokes.current.length && (prev.w !== r.width || prev.h !== r.height)) {
        const b = bounds(strokes.current, penSize());
        const k = Math.min(1, (r.width * 0.9) / Math.max(1, b.maxX - b.minX), (r.height * 0.8) / Math.max(1, b.maxY - b.minY), Math.max(r.width / prev.w, r.height / prev.h));
        const ox = r.width / 2 - ((b.minX + b.maxX) / 2) * k;
        const oy = r.height / 2 - ((b.minY + b.maxY) / 2) * k;
        strokes.current = strokes.current.map((s) => ({ ...s, pts: s.pts.map(([x, y, pr]) => [x * k + ox, y * k + oy, pr] as [number, number, number]) }));
        unit.current *= k;
      }
      if (!unit.current) unit.current = Math.min(6.5, Math.max(2.8, r.width / 95));
      size.current = { w: r.width, h: r.height };
      setPortrait(r.height > r.width);
      redraw();
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(c);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    eraserAt.current = null;
    redraw();
  }, [color, brush, thickness, tool]);

  // Pantalla completa: API nativa cuando existe (oculta la barra del navegador en celular),
  // con respaldo CSS. Intentamos girar a horizontal en celulares que lo permiten.
  const enterFull = async () => {
    setFull(true);
    const el = boxRef.current;
    try {
      if (el?.requestFullscreen && !document.fullscreenElement) await el.requestFullscreen({ navigationUI: 'hide' });
      await (screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> })?.lock?.('landscape');
    } catch {
      /* el respaldo CSS basta */
    }
  };
  const exitFull = async () => {
    setFull(false);
    try {
      (screen.orientation as ScreenOrientation & { unlock?: () => void })?.unlock?.();
      if (document.fullscreenElement) await document.exitFullscreen();
    } catch {
      /* ignorar */
    }
  };
  useEffect(() => {
    const onFs = () => {
      if (!document.fullscreenElement) setFull(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && full) {
        e.stopPropagation();
        e.preventDefault();
        exitFull();
      }
    };
    document.addEventListener('fullscreenchange', onFs);
    window.addEventListener('keydown', onKey, true);
    document.documentElement.classList.toggle('pad-full-open', full);
    return () => {
      document.removeEventListener('fullscreenchange', onFs);
      window.removeEventListener('keydown', onKey, true);
      document.documentElement.classList.remove('pad-full-open');
    };
  }, [full]);

  const pos = (e: PointerEvent) => {
    const r = canvasRef.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  // Presión real solo para lápiz; con dedo o mouse la simula perfect-freehand según la velocidad
  const point = (e: PointerEvent): [number, number, number] => {
    const p = pos(e);
    return [p.x, p.y, e.pointerType === 'pen' && e.pressure > 0 ? e.pressure : 0.5];
  };

  // Borra los trazos que pasan cerca del punto (distancia al segmento ≤ radio)
  const eraseAt = (x: number, y: number) => {
    const r = eraserR();
    const hit = (st: Stroke) => {
      const p = st.pts;
      if (p.length === 1) return Math.hypot(p[0]![0] - x, p[0]![1] - y) <= r;
      for (let i = 1; i < p.length; i++) {
        const [ax, ay] = p[i - 1]!;
        const [bx, by] = p[i]!;
        const dx = bx - ax, dy = by - ay;
        const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
        if (Math.hypot(ax + t * dx - x, ay + t * dy - y) <= r) return true;
      }
      return false;
    };
    for (let i = strokes.current.length - 1; i >= 0; i--) {
      const st = strokes.current[i]!;
      if (hit(st)) {
        erasing.current?.removed.push({ stroke: st, index: i });
        strokes.current.splice(i, 1);
      }
    }
  };

  const down = (e: PointerEvent) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.preventDefault();
    canvasRef.current!.setPointerCapture(e.pointerId);
    if (styleRef.current.tool === 'eraser') {
      erasing.current = { removed: [] };
      const p = pos(e);
      eraserAt.current = p;
      eraseAt(p.x, p.y);
      redraw();
      return;
    }
    current.current = { pts: [point(e)], pen: e.pointerType === 'pen' };
    strokes.current.push(current.current);
    history.current.push({ type: 'add', stroke: current.current });
    redraw();
    setEmptyState(false);
  };

  const move = (e: PointerEvent) => {
    if (styleRef.current.tool === 'eraser') {
      const evs = typeof e.getCoalescedEvents === 'function' && erasing.current ? e.getCoalescedEvents() : [e];
      for (const ev of evs.length ? evs : [e]) {
        const p = pos(ev);
        eraserAt.current = p;
        if (erasing.current) eraseAt(p.x, p.y);
      }
      redraw();
      return;
    }
    if (!current.current) return;
    e.preventDefault();
    const evs = typeof e.getCoalescedEvents === 'function' ? e.getCoalescedEvents() : [e];
    const pts = current.current.pts;
    for (const ev of evs.length ? evs : [e]) {
      const p = point(ev);
      const l = pts[pts.length - 1]!;
      if (Math.hypot(p[0] - l[0], p[1] - l[1]) < 0.6) continue;
      pts.push(p);
    }
    redraw();
  };

  const up = () => {
    current.current = null;
    if (erasing.current) {
      if (erasing.current.removed.length) history.current.push({ type: 'erase', removed: erasing.current.removed });
      erasing.current = null;
      setEmptyState(strokes.current.length === 0);
    }
  };
  const leave = () => {
    up();
    eraserAt.current = null;
    redraw();
  };

  const clear = () => {
    strokes.current = [];
    history.current = [];
    redraw();
    setEmptyState(true);
  };
  const undo = () => {
    const last = history.current.pop();
    if (!last) return;
    if (last.type === 'add') strokes.current = strokes.current.filter((st) => st !== last.stroke);
    else for (const { stroke, index } of [...last.removed].reverse()) strokes.current.splice(Math.min(index, strokes.current.length), 0, stroke);
    redraw();
    setEmptyState(strokes.current.length === 0);
  };

  useImperativeHandle(ref, () => ({
    clear,
    undo,
    isEmpty: () => strokes.current.length === 0,
    // Exporta solo el área firmada, a alta resolución, sin importar el tamaño del lienzo
    export(ink: string) {
      if (!strokes.current.length) return null;
      const sz = penSize();
      const b = bounds(strokes.current, sz);
      const pad = 8;
      const longest = Math.max(b.maxX - b.minX, b.maxY - b.minY) + pad * 2;
      const scale = Math.min(4, Math.max(2, 1400 / longest));
      const out = document.createElement('canvas');
      out.width = Math.ceil((b.maxX - b.minX + pad * 2) * scale);
      out.height = Math.ceil((b.maxY - b.minY + pad * 2) * scale);
      const ctx = out.getContext('2d')!;
      ctx.fillStyle = ink;
      const br = brushById(styleRef.current.brush);
      for (const s of strokes.current) ctx.fill(strokePath(s, br, sz, scale, b.minX - pad, b.minY - pad));
      const res = trimCanvas(out, 12);
      out.width = out.height = 0;
      return res;
    },
  }));

  return (
    <div ref={boxRef} class={`pad ${full ? 'pad--full' : ''} ${tool === 'eraser' ? 'pad--erase' : ''}`}>
      <canvas
        ref={canvasRef}
        class="pad-canvas"
        role="img"
        aria-label={label}
        onPointerDown={down as never}
        onPointerMove={move as never}
        onPointerUp={up}
        onPointerCancel={up}
        onPointerLeave={leave}
      />
      <div class="pad-line" aria-hidden="true">
        <span>✕</span>
      </div>
      {empty && (
        <p class="pad-guide hand" aria-hidden="true">
          {full && portrait ? 'Gira el celular para tener más espacio ↻' : guide}
        </p>
      )}
      {!full ? (
        <button type="button" class="pad-expand" onClick={enterFull} aria-label="Ampliar el área de firma a pantalla completa">
          <Icon name="fit" size={18} /> <span>Ampliar</span>
        </button>
      ) : (
        <div class="pad-full-bar" role="toolbar" aria-label="Firma en pantalla completa">
          <button type="button" class="btn btn--ghost btn--sm" onClick={undo} disabled={!canUndo}>
            <Icon name="undo" /> Deshacer
          </button>
          <button type="button" class="btn btn--ghost btn--sm" onClick={clear} disabled={empty}>
            <Icon name="eraser" /> Borrar
          </button>
          <button type="button" class="btn btn--sm" onClick={exitFull}>
            <Icon name="check" /> Listo
          </button>
        </div>
      )}
    </div>
  );
});

function bounds(strokes: Stroke[], size: number) {
  // Margen generoso: el pincel más grueso puede ensanchar el trazo ~2 veces el tamaño base
  const r = size * 1.4;
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const s of strokes)
    for (const [x, y] of s.pts) {
      if (x - r < minX) minX = x - r;
      if (y - r < minY) minY = y - r;
      if (x + r > maxX) maxX = x + r;
      if (y + r > maxY) maxY = y + r;
    }
  return { minX, minY, maxX, maxY };
}
