import { useEffect, useRef, useState } from 'preact/hooks';
import '@fontsource/dancing-script/600.css';
import '@fontsource/great-vibes/400.css';
import '@fontsource/homemade-apple/400.css';
import '@fontsource/satisfy/400.css';
import { Icon } from './Icon';
import { SignaturePad, type PadHandle } from './SignaturePad';
import { INK_COLORS, SIGN_FONTS, cleanSignaturePhoto, typedSignature, loadSaved, saveSig, deleteSig, type SavedSig } from './lib/signature';

export interface SigResult { url: string; ratio: number }

interface Props {
  open: boolean;
  kind: 'signature' | 'initials';
  onClose: () => void;
  onDone: (r: SigResult) => void;
}

type Tab = 'draw' | 'type' | 'upload' | 'saved';

export function SignatureSheet({ open, kind, onClose, onDone }: Props) {
  const dlg = useRef<HTMLDialogElement>(null);
  const pad = useRef<PadHandle>(null);
  const [saved, setSaved] = useState<SavedSig[]>([]);
  const [tab, setTab] = useState<Tab>('draw');
  const [color, setColor] = useState<string>(INK_COLORS[0].value);
  const [padEmpty, setPadEmpty] = useState(true);
  const [typed, setTyped] = useState('');
  const [font, setFont] = useState(0);
  const [upload, setUpload] = useState<SigResult | null>(null);
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [keepColor, setKeepColor] = useState(false);
  const [remember, setRemember] = useState(true);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const title = kind === 'initials' ? 'Tus iniciales' : 'Tu firma';

  useEffect(() => {
    const d = dlg.current!;
    if (open && !d.open) {
      const s = loadSaved().filter((x) => x.kind === kind);
      setSaved(s);
      setTab(s.length ? 'saved' : 'draw');
      setErr('');
      d.showModal();
    } else if (!open && d.open) d.close();
  }, [open]);

  // Re-procesar foto subida al cambiar color
  useEffect(() => {
    if (!uploadFile) return;
    let alive = true;
    cleanSignaturePhoto(uploadFile, { color: keepColor ? null : color }).then((r) => {
      if (!alive) return;
      if (!r) setErr('No encontramos una firma en la foto. Usa una hoja blanca y buena luz.');
      setUpload(r);
    });
    return () => {
      alive = false;
    };
  }, [uploadFile, color, keepColor]);

  const finish = async () => {
    setErr('');
    setBusy(true);
    try {
      let res: SigResult | null = null;
      if (tab === 'draw') res = pad.current?.export(color) ?? null;
      else if (tab === 'type') {
        const f = SIGN_FONTS[font]!;
        res = await typedSignature(typed, f.family, f.weight, color);
      } else if (tab === 'upload') res = upload;
      if (!res) {
        setErr(tab === 'draw' ? 'Dibuja tu firma primero.' : tab === 'type' ? 'Escribe tu nombre primero.' : 'Elige una foto de tu firma.');
        return;
      }
      if (remember) setSaved(saveSig({ url: res.url, ratio: res.ratio, kind }));
      onDone(res);
      pad.current?.clear();
      setUpload(null);
      setUploadFile(null);
    } finally {
      setBusy(false);
    }
  };

  const tabs: { id: Tab; label: string; icon: Parameters<typeof Icon>[0]['name'] }[] = [
    { id: 'draw', label: 'Dibujar', icon: 'pen' },
    { id: 'type', label: 'Escribir', icon: 'type' },
    { id: 'upload', label: 'Foto', icon: 'camera' },
    ...(saved.length ? [{ id: 'saved' as Tab, label: 'Guardadas', icon: 'star' as const }] : []),
  ];

  return (
    <dialog ref={dlg} class="sheet" aria-labelledby="sig-title" onClose={onClose} onCancel={onClose} onClick={(e) => e.target === dlg.current && onClose()}>
      <div class="sheet-inner">
        <div class="sheet-grip" aria-hidden="true" />
        <header class="sheet-head">
          <h2 id="sig-title">{title}</h2>
          <button class="btn btn--ghost btn--icon" type="button" onClick={onClose} aria-label="Cerrar">
            <Icon name="close" />
          </button>
        </header>

        <div class="tabs" role="tablist" aria-label="Forma de crear la firma">
          {tabs.map((t) => (
            <button key={t.id} role="tab" type="button" class="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)}>
              <Icon name={t.icon} size={18} /> {t.label}
            </button>
          ))}
        </div>

        <div class="sheet-body">
          {tab !== 'saved' && (
            <div class="colors" role="radiogroup" aria-label="Color de tinta">
              {INK_COLORS.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  role="radio"
                  aria-checked={color === c.value}
                  aria-label={c.label}
                  title={c.label}
                  class="swatch"
                  style={{ '--sw': c.value } as never}
                  onClick={() => setColor(c.value)}
                />
              ))}
            </div>
          )}

          {tab === 'draw' && (
            <div class="draw-area">
              <SignaturePad ref={pad} color={color} onChange={setPadEmpty} guide={kind === 'initials' ? 'Tus iniciales aquí' : 'Firma aquí con tu dedo o mouse'} />
              <div class="row-end">
                <button type="button" class="btn btn--ghost btn--sm" onClick={() => pad.current?.undo()} disabled={padEmpty}>
                  <Icon name="undo" /> Deshacer trazo
                </button>
                <button type="button" class="btn btn--ghost btn--sm" onClick={() => pad.current?.clear()} disabled={padEmpty}>
                  <Icon name="eraser" /> Borrar
                </button>
              </div>
            </div>
          )}

          {tab === 'type' && (
            <div class="type-area">
              <label class="field">
                <span>{kind === 'initials' ? 'Tus iniciales' : 'Tu nombre completo'}</span>
                <input
                  type="text"
                  value={typed}
                  maxLength={60}
                  autoComplete="name"
                  placeholder={kind === 'initials' ? 'Ej: M.G.' : 'Ej: María González'}
                  onInput={(e) => setTyped((e.target as HTMLInputElement).value)}
                />
              </label>
              <div class="font-list" role="radiogroup" aria-label="Estilo de letra">
                {SIGN_FONTS.map((f, i) => (
                  <button
                    key={f.family}
                    type="button"
                    role="radio"
                    aria-checked={font === i}
                    class="font-opt"
                    onClick={() => setFont(i)}
                    style={{ fontFamily: `"${f.family}", cursive`, fontWeight: f.weight, color }}
                  >
                    <span>{typed.trim() || (kind === 'initials' ? 'M.G.' : 'María González')}</span>
                    <small>{f.label}</small>
                  </button>
                ))}
              </div>
            </div>
          )}

          {tab === 'upload' && (
            <div class="upload-area">
              <p class="muted">
                Firma en una hoja blanca, tómale una foto con buena luz y súbela. Quitamos el fondo automáticamente.
              </p>
              <label class="btn btn--ghost" style={{ width: '100%' }}>
                <Icon name="camera" /> {uploadFile ? 'Cambiar foto' : 'Tomar o elegir foto'}
                <input
                  type="file"
                  accept="image/*"
                  class="sr-only"
                  onChange={(e) => {
                    const f = (e.target as HTMLInputElement).files?.[0];
                    if (f) {
                      setErr('');
                      setUploadFile(f);
                    }
                  }}
                />
              </label>
              {upload && (
                <div class="upload-preview grid-paper">
                  <img src={upload.url} alt="Vista previa de tu firma sin fondo" />
                </div>
              )}
              {uploadFile && (
                <label class="check">
                  <input type="checkbox" checked={keepColor} onChange={(e) => setKeepColor((e.target as HTMLInputElement).checked)} />
                  Mantener el color original de la tinta
                </label>
              )}
            </div>
          )}

          {tab === 'saved' && (
            <div class="saved-list">
              {saved.map((s) => (
                <div class="saved-item" key={s.id}>
                  <button type="button" class="saved-use" onClick={() => onDone({ url: s.url, ratio: s.ratio })} aria-label="Usar esta firma">
                    <img src={s.url} alt="" />
                  </button>
                  <button type="button" class="saved-del" aria-label="Eliminar firma guardada" onClick={() => setSaved(deleteSig(s.id).filter((x) => x.kind === kind))}>
                    <Icon name="trash" size={18} />
                  </button>
                </div>
              ))}
              <button type="button" class="btn btn--ghost" onClick={() => setTab('draw')}>
                <Icon name="plus" /> Crear una nueva
              </button>
            </div>
          )}

          {err && (
            <p class="error" role="alert">
              {err}
            </p>
          )}
        </div>

        {tab !== 'saved' && (
          <footer class="sheet-foot">
            <label class="check">
              <input type="checkbox" checked={remember} onChange={(e) => setRemember((e.target as HTMLInputElement).checked)} />
              Guardar en este dispositivo
            </label>
            <button type="button" class="btn" onClick={finish} disabled={busy}>
              <Icon name="check" /> Usar {kind === 'initials' ? 'iniciales' : 'firma'}
            </button>
          </footer>
        )}
      </div>
    </dialog>
  );
}
