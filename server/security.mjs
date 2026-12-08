// Política de seguridad única, compartida por:
//  - el servidor Fastify (server/app.mjs), y
//  - el archivo dist/_headers que lee Cloudflare Pages (scripts/postbuild.mjs).
// Así ambos despliegues tienen exactamente las mismas protecciones.

/** Directivas CSP en el formato de @fastify/helmet. */
export function cspDirectives(hashes, { reportUri = null, upgrade = true } = {}) {
  const d = {
    defaultSrc: ["'self'"],
    // Sin 'unsafe-inline' ni 'unsafe-eval': solo archivos propios + hashes exactos de los scripts en línea.
    // 'wasm-unsafe-eval' lo necesita pdf.js para decodificar imágenes JPEG2000/JBIG2.
    // static.cloudflareinsights.com: Cloudflare Web Analytics (sin cookies), que Cloudflare inyecta en producción.
    scriptSrc: ["'self'", "'wasm-unsafe-eval'", 'https://static.cloudflareinsights.com', ...(hashes?.scripts ?? [])],
    // La conversión de Word inyecta <style>; el riesgo de CSS en línea es bajo y no ejecuta código.
    styleSrc: ["'self'", "'unsafe-inline'"],
    imgSrc: ["'self'", 'data:', 'blob:'],
    fontSrc: ["'self'", 'data:'],
    connectSrc: ["'self'", 'data:', 'blob:', 'https://cloudflareinsights.com'],
    workerSrc: ["'self'", 'blob:'],
    manifestSrc: ["'self'"],
    mediaSrc: ["'self'", 'blob:'],
    objectSrc: ["'none'"],
    baseUri: ["'none'"],
    formAction: ["'self'"],
    frameSrc: ["'none'"],
    frameAncestors: ["'none'"],
  };
  if (upgrade) d.upgradeInsecureRequests = [];
  if (reportUri) d.reportUri = [reportUri];
  return d;
}

/** Convierte las directivas a la cadena de la cabecera Content-Security-Policy. */
export function cspString(directives) {
  return Object.entries(directives)
    .map(([k, v]) => [k.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`), ...v].join(' '))
    .join('; ');
}

export const PERMISSIONS_POLICY =
  // Cámara solo para este sitio (escanear con la webcam); el navegador igual pide permiso a la persona
  'camera=(self), microphone=(), geolocation=(), payment=(), usb=(), serial=(), bluetooth=(), browsing-topics=()';

/** Cabeceras comunes a todas las respuestas (además de la CSP). */
export const BASE_HEADERS = {
  'Strict-Transport-Security': 'max-age=63072000; includeSubDomains; preload',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Resource-Policy': 'same-origin',
  'Origin-Agent-Cluster': '?1',
  'X-DNS-Prefetch-Control': 'off',
  'X-Permitted-Cross-Domain-Policies': 'none',
  'Permissions-Policy': PERMISSIONS_POLICY,
};
