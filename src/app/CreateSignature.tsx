import { useEffect, useRef, useState } from 'preact/hooks';
import './app.css';
import { Icon } from './Icon';
import { SignaturePad, type PadHandle } from './SignaturePad';
import { SIGN_FONTS, typedSignature, saveSig } from './lib/signature';
import { InkControls, type PadTool } from './InkControls';
import { DEFAULT_INK, loadInk, saveInk, type InkPrefs } from './lib/brushes';
import { saveBlob, dataUrlToBlob, isAppleMobile } from './lib/io';

/** Generador de firma: dibuja o escribe, descarga PNG transparente y guárdala en el dispositivo. */
export default function CreateSignature() {
  const pad = useRef<PadHandle>(null);
  const [mode, setMode] = useState<'draw' | 'type'>('draw');
  const [ink, setInkState] = useState<InkPrefs>(DEFAULT_INK);
  useEffect(() => setInkState(loadInk()), []);
  const color = ink.color;
  const setInk = (v: InkPrefs) => {
    setInkState(v);
    saveInk(v);
  };
  const [text, setText] = useState('');
  const [font, setFont] = useState(0);
  const [empty, setEmpty] = useState(true);
  const [canUndo, setCanUndo] = useState(false);
  const [tool, setTool] = useState<PadTool>('pen');
  const [result, setResult] = useState<string | null>(null);
  const [msg, setMsg] = useState('');

  const make = async () => {
    setMsg('');
    const r =
      mode === 'draw' ? pad.current?.export(color) ?? null : await typedSignature(text, SIGN_FONTS[font]!.family, SIGN_FONTS[font]!.weight, color);
    if (!r) {
      setMsg(mode === 'draw' ? 'Dibuja tu firma primero.' : 'Escribe tu nombre primero.');
      return;
    }
    setResult(r.url);
    saveSig({ url: r.url, ratio: r.ratio, kind: 'signature' });
  };

  const [apple, setApple] = useState(false);
  useEffect(() => setApple(isAppleMobile()), []);
  // En iPhone abre «Guardar imagen» (Fotos) / «Guardar en Archivos»; en el resto, descarga normal
  const download = () => {
    if (!result) return;
    saveBlob(dataUrlToBlob(result), 'mi-firma.png');
  };

  return (
    <div class="tool-app create-sig">
      <div class="seg" role="group" aria-label="Cómo crear la firma">
        <button type="button" aria-pressed={mode === 'draw'} onClick={() => setMode('draw')}>
          Dibujar
        </button>
        <button type="button" aria-pressed={mode === 'type'} onClick={() => setMode('type')}>
          Escribir
        </button>
      </div>
      <InkControls value={ink} onChange={setInk} showBrushes={mode === 'draw'} tool={tool} onTool={setTool} />
      {mode === 'draw' ? (
        <>
          <SignaturePad ref={pad} color={color} brush={ink.brush} thickness={ink.thickness} tool={tool} onChange={(e, u) => (setEmpty(e), setCanUndo(u))} guide="Firma aquí con tu dedo o mouse" />
          <div class="row-end" style={{ marginTop: 0 }}>
            <button type="button" class="btn btn--ghost btn--sm" disabled={!canUndo} onClick={() => pad.current?.undo()}>
              <Icon name="undo" /> Deshacer
            </button>
            <button type="button" class="btn btn--ghost btn--sm" disabled={empty} onClick={() => (pad.current?.clear(), setResult(null))}>
              <Icon name="eraser" /> Borrar
            </button>
          </div>
        </>
      ) : (
        <>
          <label class="field">
            <span>Tu nombre</span>
            <input type="text" value={text} maxLength={60} autoComplete="name" placeholder="Ej: María González" onInput={(e) => setText((e.target as HTMLInputElement).value)} />
          </label>
          <div class="font-list" role="radiogroup" aria-label="Estilo">
            {SIGN_FONTS.map((f, i) => (
              <button key={f.family} type="button" role="radio" aria-checked={font === i} class="font-opt" style={{ fontFamily: `"${f.family}", cursive`, fontWeight: f.weight, color }} onClick={() => setFont(i)}>
                <span>{text.trim() || 'María González'}</span>
                <small>{f.label}</small>
              </button>
            ))}
          </div>
        </>
      )}
      {msg && (
        <p class="error" role="alert">
          {msg}
        </p>
      )}
      <button type="button" class="btn btn-block" onClick={make}>
        <Icon name="sparkles" /> Crear mi firma
      </button>
      {result && (
        <div class="result-box" role="status">
          <div class="upload-preview grid-paper">
            <img src={result} alt="Tu firma" />
          </div>
          <p>Tu firma quedó guardada en este dispositivo para usarla al firmar.</p>
          {apple && <p class="small muted">En iPhone elige «Guardar imagen» para llevarla a Fotos. También puedes mantener presionada la imagen de arriba.</p>}
          <button type="button" class="btn btn-block" onClick={download}>
            <Icon name={apple ? 'share' : 'download'} /> {apple ? 'Guardar imagen (PNG)' : 'Descargar PNG (fondo transparente)'}
          </button>
          <a class="btn btn-block btn--hl" href="/firmar">
            <Icon name="sign" /> Usarla para firmar un documento
          </a>
        </div>
      )}
    </div>
  );
}
