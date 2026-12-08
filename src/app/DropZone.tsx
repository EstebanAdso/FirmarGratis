import { useEffect, useRef, useState } from 'preact/hooks';
import './app.css';
import { Icon } from './Icon';
import { ACCEPT, detectKind, FileError } from './lib/files';
import { stashFile } from './lib/io';

interface Props {
  /** Si no se pasa, el archivo se guarda localmente y se abre el editor en /firmar */
  onFile?: (f: File) => void;
  compact?: boolean;
  hint?: string;
}

export function DropZone({ onFile, compact = false, hint }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const take = async (f?: File | null) => {
    if (!f) return;
    setErr('');
    try {
      await detectKind(f);
    } catch (e) {
      setErr(e instanceof FileError ? e.message : 'No pudimos leer el archivo.');
      return;
    }
    if (onFile) return onFile(f);
    setBusy(true);
    const ok = await stashFile(f);
    if (ok) location.assign('/firmar');
    else {
      setBusy(false);
      setErr('Tu navegador no permitió abrir el archivo aquí. Abre el editor y elige el archivo de nuevo.');
    }
  };

  // Archivo elegido antes de la hidratación (red lenta): procesarlo al cargar.
  useEffect(() => {
    const f = input.current?.files?.[0];
    if (f) take(f);
  }, []);

  return (
    <div
      class={`dropzone ${over ? 'is-over' : ''} ${compact ? 'is-compact' : ''}`}
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        take(e.dataTransfer?.files?.[0]);
      }}
    >
      <input ref={input} type="file" accept={ACCEPT} class="sr-only" id="fg-file" onChange={(e) => take((e.target as HTMLInputElement).files?.[0])} />
      <p class="dz-note hand" aria-hidden="true">
        {hint ?? 'suelta tu documento aquí'}
      </p>
      <div class="dz-cta">
        <svg class="dz-arrow" viewBox="0 0 74 46" aria-hidden="true">
          <path d="M4 4c22 0 46 10 60 32" />
          <path d="M52 34l12 4 1-12" />
        </svg>
        <label for="fg-file" class="btn dz-btn" aria-busy={busy}>
          <Icon name="upload" /> {busy ? 'Abriendo…' : 'Elegir documento'}
        </label>
      </div>
      <p class="dz-formats">PDF · Word (.docx) · JPG · PNG</p>
      <p class="dz-privacy">
        <Icon name="lock" size={16} /> No se sube a ningún servidor
      </p>
      {err && (
        <p class="error" role="alert">
          {err}
        </p>
      )}
    </div>
  );
}

export default DropZone;
