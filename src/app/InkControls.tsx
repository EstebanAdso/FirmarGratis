import { Icon } from './Icon';
import { INK_COLORS } from './lib/signature';
import { BRUSHES, THICKNESS, type InkPrefs, type BrushId } from './lib/brushes';
import type { IconName } from '../data/icons';

export type PadTool = 'pen' | 'eraser';

interface Props {
  value: InkPrefs;
  onChange: (v: InkPrefs) => void;
  /** Mostrar puntas, borrador y grosor (solo al dibujar) */
  showBrushes?: boolean;
  tool?: PadTool;
  onTool?: (t: PadTool) => void;
}

const TIP_ICON: Record<BrushId, IconName> = { boligrafo: 'tipBallpoint', pluma: 'tipFountain', marcador: 'tipMarker', pincel: 'tipBrush' };
const DOT: Record<string, number> = { fino: 6, medio: 10, grueso: 15 };

/** Bandeja de dibujo: puntas + borrador arriba; color y grosor en una fila compacta abajo. */
export function InkControls({ value, onChange, showBrushes = true, tool = 'pen', onTool }: Props) {
  const set = (patch: Partial<InkPrefs>) => {
    onChange({ ...value, ...patch });
    if (tool === 'eraser' && (patch.brush || patch.color)) onTool?.('pen');
  };
  return (
    <div class="ink-tray">
      {showBrushes && (
        <div class="tray-tools" role="radiogroup" aria-label="Herramienta de dibujo">
          {BRUSHES.map((b) => {
            const on = tool === 'pen' && value.brush === b.id;
            return (
              <button key={b.id} type="button" role="radio" aria-checked={on} class="tray-tool" title={b.label} onClick={() => set({ brush: b.id })}>
                <Icon name={TIP_ICON[b.id]} size={22} />
                <span>{b.label}</span>
              </button>
            );
          })}
          <span class="tray-divider" aria-hidden="true" />
          <button type="button" role="radio" aria-checked={tool === 'eraser'} class="tray-tool tray-tool--eraser" title="Borrador: pasa sobre un trazo para quitarlo" onClick={() => onTool?.(tool === 'eraser' ? 'pen' : 'eraser')}>
            <Icon name="eraser" size={22} />
            <span>Borrador</span>
          </button>
        </div>
      )}
      <div class="tray-row">
        <div class="tray-colors" role="radiogroup" aria-label="Color de tinta">
          {INK_COLORS.map((c) => (
            <button
              key={c.id}
              type="button"
              role="radio"
              aria-checked={value.color === c.value}
              aria-label={`Tinta ${c.label.toLowerCase()}`}
              title={c.label}
              class="tray-color"
              style={{ '--sw': c.value } as never}
              onClick={() => set({ color: c.value })}
            />
          ))}
        </div>
        {showBrushes && (
          <div class="tray-sizes" role="radiogroup" aria-label="Grosor del trazo">
            {THICKNESS.map((t) => (
              <button key={t.id} type="button" role="radio" aria-checked={value.thickness === t.id} aria-label={`Grosor ${t.label.toLowerCase()}`} title={t.label} class="tray-size" onClick={() => set({ thickness: t.id })}>
                <i style={{ width: `${DOT[t.id]}px`, height: `${DOT[t.id]}px`, background: value.color }} aria-hidden="true" />
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
