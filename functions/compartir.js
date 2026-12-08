// Cloudflare Pages Function para el "Share Target" de la PWA.
// Normalmente el service worker intercepta POST /compartir y guarda el archivo en el dispositivo.
// Si llega aquí (primera visita, sin service worker), NO leemos el archivo: solo redirigimos al editor.
const toEditor = () => new Response(null, { status: 303, headers: { Location: '/firmar?source=share', 'Cache-Control': 'no-store' } });
export const onRequestPost = toEditor;
export const onRequestGet = toEditor;
