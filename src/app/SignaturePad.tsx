import { useEffect, useImperativeHandle, useRef, useState } from 'preact/hooks';
import { forwardRef } from 'preact/compat';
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

/** Lienzo de firma con trazo suavizado y grosor variable según velocidad/presión. */
export const SignaturePad = forwardRef<PadHandle, Props>(function SignaturePad({ color, label = 'Área para dibujar tu firma', onChange, guide = 'Firma aquí' }, ref) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const strokes = useRef<Stroke[]>([]);
  const current = useRef<Stroke | null>(null);
  const last = useRef<{ x: number; y: number; t: number } | null>(null);
  const [empty, setEmpty] = useState(true);

  const setEmptyState = (v: boolean) => {
    setEmpty(v);
    onChange?.(v);
  };

  const redraw = (target = canvasRef.current, scale = 1, ink = color) => {
    if (!target) return;
    const ctx = target.getContext('2d')!;
    ctx.clearRect(0, 0, target.width, target.height);
    ctx.fillStyle = ink;
    for (const s of strokes.current) drawStroke(ctx, s, scale);
  };

  // Ajustar tamaño del canvas al contenedor (nítido en pantallas de alta densidad)
  useEffect(() => {
    const c = canvasRef.current!;
    const resize = () => {
      const r = c.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 3);
      const prevW = c.width / dpr || r.width;
      c.width = Math.round(r.width * dpr);
      c.height = Math.round(r.height * dpr);
      const ctx = c.getContext('2d')!;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      // reescalar trazos si cambió el ancho
      const k = prevW ? r.width / prevW : 1;
      if (k !== 1) strokes.current = strokes.current.map((s) => s.map((p) => ({ x: p.x * k, y: p.y * k, w: p.w * k })));
      redraw();
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(c);
    return () => ro.disconnect();
  }, []);

  useEffect(() => redraw(), [color]);

  const pos = (e: PointerEvent) => {
    const r = canvasRef.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  const widthFor = (e: PointerEvent, v: number) => {
    const base = Math.max(2.2, Math.min(4.2, canvasRef.current!.getBoundingClientRect().width / 150));
    if (e.pointerType === 'pen' && e.pressure > 0) return base * (0.45 + e.pressure * 1.1);
    return Math.max(base * 0.45, base * (1.25 - Math.min(v, 3) * 0.28));
  };

  const down = (e: PointerEvent) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.preventDefault();
    canvasRef.current!.setPointerCapture(e.pointerId);
    const p = pos(e);
    const w = widthFor(e, 0);
    current.current = [{ ...p, w }];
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
      const w = prevW * 0.6 + widthFor(ev, v) * 0.4; // suavizado del grosor
      current.current.push({ ...p, w });
      last.current = { ...p, t: now };
    }
    redraw();
  };

  const up = () => {
    current.current = null;
  };

  useImperativeHandle(ref, () => ({
    clear() {
      strokes.current = [];
      redraw();
      setEmptyState(true);
    },
    undo() {
      strokes.current.pop();
      redraw();
      setEmptyState(strokes.current.length === 0);
    },
    isEmpty: () => strokes.current.length === 0,
    export(ink: string) {
      const c = canvasRef.current!;
      const r = c.getBoundingClientRect();
      const scale = 3;
      const out = document.createElement('canvas');
      out.width = Math.round(r.width * scale);
      out.height = Math.round(r.height * scale);
      const ctx = out.getContext('2d')!;
      ctx.fillStyle = ink;
      for (const s of strokes.current) drawStroke(ctx, s, scale);
      const res = trimCanvas(out, 12);
      out.width = out.height = 0;
      return res;
    },
  }));

  return (
    <div class="pad">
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
      {empty && <p class="pad-guide hand" aria-hidden="true">{guide}</p>}
    </div>
  );
});

/** Rellena el trazo como polígono de ancho variable (curvas cuadráticas por puntos medios). */
function drawStroke(ctx: CanvasRenderingContext2D, s: Stroke, scale: number) {
  if (!s.length) return;
  if (s.length === 1) {
    const p = s[0]!;
    ctx.beginPath();
    ctx.arc(p.x * scale, p.y * scale, (p.w * scale) / 2, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  for (let i = 1; i < s.length; i++) {
    const a = s[i - 1]!;
    const b = s[i]!;
    const c = s[i + 1];
    const mx1 = (a.x + b.x) / 2, my1 = (a.y + b.y) / 2;
    const mx2 = c ? (b.x + c.x) / 2 : b.x, my2 = c ? (b.y + c.y) / 2 : b.y;
    ctx.beginPath();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = ctx.fillStyle;
    ctx.lineWidth = ((a.w + b.w) / 2) * scale;
    ctx.moveTo(mx1 * scale, my1 * scale);
    ctx.quadraticCurveTo(b.x * scale, b.y * scale, mx2 * scale, my2 * scale);
    if (i === 1) {
      ctx.moveTo(a.x * scale, a.y * scale);
      ctx.lineTo(mx1 * scale, my1 * scale);
    }
    ctx.stroke();
  }
}
