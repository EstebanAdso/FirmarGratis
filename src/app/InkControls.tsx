import { useMemo } from 'preact/hooks';
import { INK_COLORS } from './lib/signature';
import { BRUSHES, THICKNESS, brushPreviewPath, type InkPrefs } from './lib/brushes';

interface Props {
  value: InkPrefs;
  onChange: (v: InkPrefs) => void;
  /** Mostrar pinceles y grosores (solo tiene sentido al dibujar) */
  showBrushes?: boolean;
}

/** Color de tinta, tipo de pincel y grosor. Compartido por el editor y «Crear mi firma». */
export function InkControls({ value, onChange, showBrushes = true }: Props) {
  const previews = useMemo(() => BRUSHES.map((b) => ({ id: b.id, d: brushPreviewPath(b, 3.4) })), []);
  const set = (patch: Partial<InkPrefs>) => onChange({ ...value, ...patch });
  return (
    <div class="ink-controls">
      <p class="ink-label" aria-hidden="true">Color</p>
      <div class="colors" role="radiogroup" aria-label="Color de tinta">
        {INK_COLORS.map((c) => (
          <button
            key={c.id}
            type="button"
            role="radio"
            aria-checked={value.color === c.value}
            aria-label={c.label}
            title={c.label}
            class="swatch"
            style={{ '--sw': c.value } as never}
            onClick={() => set({ color: c.value })}
          />
        ))}
      </div>
      {showBrushes && (
        <>
          <p class="ink-label" aria-hidden="true">Trazo</p>
          <div class="brushes" role="radiogroup" aria-label="Tipo de trazo">
            {BRUSHES.map((b) => (
              <button key={b.id} type="button" role="radio" aria-checked={value.brush === b.id} class="brush-opt" onClick={() => set({ brush: b.id })}>
                <svg viewBox="0 0 80 32" aria-hidden="true">
                  <path d={previews.find((p) => p.id === b.id)!.d} fill={value.color} />
                </svg>
                <span>{b.label}</span>
              </button>
            ))}
          </div>
          <p class="ink-label" aria-hidden="true">Grosor</p>
          <div class="seg seg--thick" role="radiogroup" aria-label="Grosor">
            {THICKNESS.map((t) => (
              <button key={t.id} type="button" role="radio" aria-checked={value.thickness === t.id} aria-pressed={value.thickness === t.id} onClick={() => set({ thickness: t.id })}>
                <i style={{ height: `${Math.round(2 + t.mul * 3)}px` }} aria-hidden="true" /> {t.label}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
