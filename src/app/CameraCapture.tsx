import { useEffect, useRef, useState } from 'preact/hooks';
import { Icon } from './Icon';

/** ¿Conviene la cámara dentro de la página? (computador con webcam). En celular se usa la cámara nativa. */
export function prefersInPageCamera(): boolean {
  if (typeof window === 'undefined') return false;
  const coarse = matchMedia('(pointer: coarse)').matches;
  return !coarse && !!navigator.mediaDevices?.getUserMedia;
}

// Proporción de la guía: hoja carta/A4 vertical
const SHEET = 0.75;

interface Props {
  open: boolean;
  onClose: () => void;
  onCapture: (file: File) => void;
}

/** Cámara dentro de la página: vista en vivo, recuadro guía, varias fotos seguidas. Nada sale del dispositivo. */
export function CameraCapture({ open, onClose, onCapture }: Props) {
  const dlg = useRef<HTMLDialogElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [deviceIdx, setDeviceIdx] = useState(0);
  const [state, setState] = useState<'starting' | 'live' | 'denied' | 'none' | 'error'>('starting');
  const [shots, setShots] = useState<string[]>([]);
  const [flash, setFlash] = useState(false);

  const stop = () => {
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
  };

  const start = async (deviceId?: string) => {
    stop();
    setState('starting');
    try {
      const s = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: deviceId ? { deviceId: { exact: deviceId }, width: { ideal: 1920 }, height: { ideal: 1080 } } : { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } },
      });
      stream.current = s;
      if (video.current) {
        video.current.srcObject = s;
        await video.current.play().catch(() => {});
      }
      setState('live');
      const all = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'videoinput');
      setDevices(all);
    } catch (e) {
      const n = (e as { name?: string })?.name;
      setState(n === 'NotAllowedError' || n === 'SecurityError' ? 'denied' : n === 'NotFoundError' || n === 'OverconstrainedError' ? 'none' : 'error');
    }
  };

  useEffect(() => {
    const d = dlg.current!;
    if (open && !d.open) {
      setShots([]);
      d.showModal();
      start();
    } else if (!open && d.open) {
      d.close();
      stop();
    }
    return () => {
      if (!open) stop();
    };
  }, [open]);
  useEffect(() => () => stop(), []);

  const switchCam = () => {
    if (devices.length < 2) return;
    const next = (deviceIdx + 1) % devices.length;
    setDeviceIdx(next);
    start(devices[next]!.deviceId);
  };

  // Toma la foto recortada al recuadro guía (lo que la persona ve dentro del marco)
  const shoot = () => {
    const v = video.current;
    if (!v || !v.videoWidth) return;
    const vw = v.videoWidth;
    const vh = v.videoHeight;
    let ch = vh * 0.92;
    let cw = ch * SHEET;
    if (cw > vw * 0.92) {
      cw = vw * 0.92;
      ch = cw / SHEET;
    }
    const c = document.createElement('canvas');
    c.width = Math.round(cw);
    c.height = Math.round(ch);
    c.getContext('2d')!.drawImage(v, (vw - cw) / 2, (vh - ch) / 2, cw, ch, 0, 0, c.width, c.height);
    setFlash(true);
    setTimeout(() => setFlash(false), 180);
    c.toBlob(
      (b) => {
        if (!b) return;
        const n = shots.length + 1;
        onCapture(new File([b], `pagina-${n}.jpg`, { type: 'image/jpeg' }));
        setShots((s) => [...s, URL.createObjectURL(b)]);
        c.width = c.height = 0;
      },
      'image/jpeg',
      0.92,
    );
  };

  const close = () => {
    stop();
    shots.forEach((u) => URL.revokeObjectURL(u));
    onClose();
  };

  return (
    <dialog ref={dlg} class="cam" aria-label="Cámara para escanear" onCancel={(e) => (e.preventDefault(), close())}>
      <div class="cam-inner">
        <header class="cam-head">
          <strong>Escanear con la cámara</strong>
          <button type="button" class="cam-x" onClick={close} aria-label="Cerrar cámara">
            <Icon name="close" />
          </button>
        </header>
        <div class={`cam-view ${flash ? 'is-flash' : ''}`}>
          <video ref={video} playsInline muted autoPlay aria-label="Vista de la cámara" />
          {state === 'live' && (
            <div class="cam-guide" aria-hidden="true">
              <span class="cam-frame" />
              <p class="hand">pon la hoja dentro del recuadro</p>
            </div>
          )}
          {state !== 'live' && (
            <div class="cam-msg" role="status">
              {state === 'starting' && <p>Encendiendo la cámara…</p>}
              {state === 'denied' && (
                <p>
                  <b>No tenemos permiso para usar la cámara.</b> Permítelo en el ícono de cámara de la barra de direcciones y vuelve a intentarlo.
                </p>
              )}
              {state === 'none' && (
                <p>
                  <b>No encontramos una cámara</b> en este equipo. Puedes elegir fotos desde tus archivos.
                </p>
              )}
              {state === 'error' && <p>No pudimos encender la cámara. Inténtalo de nuevo.</p>}
              {(state === 'denied' || state === 'error') && (
                <button type="button" class="btn btn--sm" onClick={() => start()}>
                  Reintentar
                </button>
              )}
            </div>
          )}
        </div>
        <footer class="cam-foot">
          <div class="cam-thumbs" aria-label={`${shots.length} foto${shots.length === 1 ? '' : 's'} tomadas`}>
            {shots.slice(-4).map((u) => (
              <img key={u} src={u} alt="" />
            ))}
            {shots.length > 0 && <span class="cam-count">{shots.length}</span>}
          </div>
          <button type="button" class="cam-shutter" onClick={shoot} disabled={state !== 'live'} aria-label="Tomar foto">
            <span />
          </button>
          <div class="cam-right">
            {devices.length > 1 && (
              <button type="button" class="cam-switch" onClick={switchCam} aria-label="Cambiar de cámara">
                <Icon name="rotate" />
              </button>
            )}
            <button type="button" class="btn btn--sm" onClick={close}>
              <Icon name="check" /> {shots.length ? 'Listo' : 'Cerrar'}
            </button>
          </div>
        </footer>
      </div>
    </dialog>
  );
}
