import { useEffect, useImperativeHandle, useRef, useState } from 'preact/hooks';
import { forwardRef } from 'preact/compat';
import { Icon } from './Icon';
import { trimCanvas } from './lib/signature';

interface Pt { x: number; y: number; w: number }
type Stroke = Pt[];

export interface PadHandle {
  clear(): void;
  undo(): void;
  isEmpty(): boolean;
  export(color: string): { url: string; ratio: number } | null;
}

interface Props { color: string; label?: string; onChange?: (empty: boolean) => void; guide?: string }

/**
 * Lienzo de firma con trazo suavizado y grosor variable según velocidad/presión.
 * Botón «Ampliar»: firma a pantalla completa; al exportar se recorta solo el área firmada.
 */
export const SignaturePad = forwardRef<PadHandle, Props>(function SignaturePad({ color, label = 'Área para dibujar tu firma', onChange, guide = 'Firma aquí' }, ref) {
  const boxRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const strokes = useRef<Stroke[]>([]);
  const current = useRef<Stroke | null>(null);
  const last = useRef<{ x: number; y: number; t: number } | null>(null);
  const size = useRef({ w: 0, h: 0 });
  const [empty, setEmpty] = useState(true);
  const [full, setFull] = useState(false);
  const [portrait, setPortrait] = useState(false);
  const colorRef = useRef(color);
  colorRef.current = color;

  const setEmptyState = (v: boolean) => {
    setEmpty(v);
    onChange?.(v);
  };

  const redraw = () => {
    const c = canvasRef.current;
    if (!c) return;
    const ctx = c.getContext('2d')!;
    ctx.clearRect(0, 0, c.width, c.height);
    ctx.fillStyle = colorRef.current;
    for (const s of strokes.current) drawStroke(ctx, s, 1, 0, 0);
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
        const b = bounds(strokes.current);
        const k = Math.min(1, (r.width * 0.9) / Math.max(1, b.maxX - b.minX), (r.height * 0.8) / Math.max(1, b.maxY - b.minY), Math.max(r.width / prev.w, r.height / prev.h));
        const ox = r.width / 2 - ((b.minX + b.maxX) / 2) * k;
        const oy = r.height / 2 - ((b.minY + b.maxY) / 2) * k;
        strokes.current = strokes.current.map((s) => s.map((p) => ({ x: p.x * k + ox, y: p.y * k + oy, w: Math.max(1.2, p.w * Math.sqrt(k)) })));
      }
      size.current = { w: r.width, h: r.height };
      setPortrait(r.height > r.width);
      redraw();
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(c);
    return () => ro.disconnect();
  }, []);

  useEffect(() => redraw(), [color]);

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

  const widthFor = (e: PointerEvent, v: number) => {
    const w = canvasRef.current!.getBoundingClientRect().width;
    const base = Math.max(2.2, Math.min(full ? 6 : 4.2, w / (full ? 220 : 150)));
    if (e.pointerType === 'pen' && e.pressure > 0) return base * (0.45 + e.pressure * 1.1);
    return Math.max(base * 0.45, base * (1.25 - Math.min(v, 3) * 0.28));
  };

  const down = (e: PointerEvent) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.preventDefault();
    canvasRef.current!.setPointerCapture(e.pointerId);
    const p = pos(e);
    current.current = [{ ...p, w: widthFor(e, 0) }];
    strokes.current.push(current.current);
    last.current = { ...p, t: performance.now() };
    redraw();
    if (empty) setEmptyState(false);
  };

  const move = (e: PointerEvent) => {
    if (!current.current) return;
    e.preventDefault();
    const evs = typeof e.getCoalescedEvents === 'function' ? e.getCoalescedEvents() : [e];
    for (const ev of evs.length ? evs : [e]) {
      const p = pos(ev);
      const now = performance.now();
      const l = last.current!;
      const dist = Math.hypot(p.x - l.x, p.y - l.y);
      if (dist < 0.8) continue;
      const v = dist / Math.max(1, now - l.t);
      const prevW = current.current[current.current.length - 1]!.w;
      current.current.push({ ...p, w: prevW * 0.6 + widthFor(ev, v) * 0.4 });
      last.current = { ...p, t: now };
    }
    redraw();
  };

  const up = () => {
    current.current = null;
  };

  const clear = () => {
    strokes.current = [];
    redraw();
    setEmptyState(true);
  };
  const undo = () => {
    strokes.current.pop();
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
      const b = bounds(strokes.current);
      const pad = 8;
      const longest = Math.max(b.maxX - b.minX, b.maxY - b.minY) + pad * 2;
      const scale = Math.min(4, Math.max(2, 1400 / longest));
      const out = document.createElement('canvas');
      out.width = Math.ceil((b.maxX - b.minX + pad * 2) * scale);
      out.height = Math.ceil((b.maxY - b.minY + pad * 2) * scale);
      const ctx = out.getContext('2d')!;
      ctx.fillStyle = ink;
      for (const s of strokes.current) drawStroke(ctx, s, scale, b.minX - pad, b.minY - pad);
      const res = trimCanvas(out, 12);
      out.width = out.height = 0;
      return res;
    },
  }));

  return (
    <div ref={boxRef} class={`pad ${full ? 'pad--full' : ''}`}>
      <canvas
        ref={canvasRef}
        class="pad-canvas"
        role="img"
        aria-label={label}
        onPointerDown={down as never}
        onPointerMove={move as never}
        onPointerUp={up}
        onPointerCancel={up}
        onPointerLeave={up}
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
          <button type="button" class="btn btn--ghost btn--sm" onClick={undo} disabled={empty}>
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

function bounds(strokes: Stroke[]) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const s of strokes)
    for (const p of s) {
      const r = p.w / 2;
      if (p.x - r < minX) minX = p.x - r;
      if (p.y - r < minY) minY = p.y - r;
      if (p.x + r > maxX) maxX = p.x + r;
      if (p.y + r > maxY) maxY = p.y + r;
    }
  return { minX, minY, maxX, maxY };
}

/** Dibuja el trazo con ancho variable (curvas cuadráticas por puntos medios). */
function drawStroke(ctx: CanvasRenderingContext2D, s: Stroke, scale: number, ox: number, oy: number) {
  if (!s.length) return;
  const X = (x: number) => (x - ox) * scale;
  const Y = (y: number) => (y - oy) * scale;
  if (s.length === 1) {
    const p = s[0]!;
    ctx.beginPath();
    ctx.arc(X(p.x), Y(p.y), (p.w * scale) / 2, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = ctx.fillStyle;
  for (let i = 1; i < s.length; i++) {
    const a = s[i - 1]!;
    const b = s[i]!;
    const c = s[i + 1];
    const mx1 = (a.x + b.x) / 2, my1 = (a.y + b.y) / 2;
    const mx2 = c ? (b.x + c.x) / 2 : b.x, my2 = c ? (b.y + c.y) / 2 : b.y;
    ctx.beginPath();
    ctx.lineWidth = ((a.w + b.w) / 2) * scale;
    if (i === 1) {
      ctx.moveTo(X(a.x), Y(a.y));
      ctx.lineTo(X(mx1), Y(my1));
    } else ctx.moveTo(X(mx1), Y(my1));
    ctx.quadraticCurveTo(X(b.x), Y(b.y), X(mx2), Y(my2));
    ctx.stroke();
  }
}
