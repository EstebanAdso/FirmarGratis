// Cloudflare Worker de FirmarGratis.
// Los archivos estáticos (dist/) los sirve Cloudflare directamente, sin pasar por aquí
// (gratis e ilimitado). Este código solo atiende /compartir: el "Share Target" de la PWA.
// Normalmente el service worker intercepta POST /compartir y guarda el archivo en el dispositivo;
// si llega aquí (primera visita), NO leemos el archivo: solo redirigimos al editor.
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/compartir') {
      return new Response(null, { status: 303, headers: { Location: '/firmar?source=share', 'Cache-Control': 'no-store' } });
    }
    return env.ASSETS.fetch(request);
  },
};
