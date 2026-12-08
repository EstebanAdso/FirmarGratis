// Servidor de FirmarGratis.
// Los documentos NUNCA llegan aquí: el servidor solo entrega archivos estáticos.
// Por eso la superficie de ataque es mínima; aun así lo blindamos contra abuso.
import Fastify from 'fastify';
import fastifyStatic from '@fastify/static';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import compress from '@fastify/compress';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));

export function loadCspHashes(file = join(ROOT, 'server', 'generated', 'csp.json')) {
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    return { scripts: [], styles: [] };
  }
}

function htmlRoutes(dist) {
  const out = new Set();
  const walk = (d) => {
    for (const f of readdirSync(d)) {
      const p = join(d, f);
      if (statSync(p).isDirectory()) walk(p);
      else if (f.endsWith('.html')) out.add('/' + relative(dist, p).split(sep).join('/').replace(/\.html$/, ''));
    }
  };
  if (existsSync(dist)) walk(dist);
  return out;
}

export function buildCsp(hashes) {
  return {
    useDefaults: false,
    directives: {
      defaultSrc: ["'self'"],
      // Sin 'unsafe-inline' ni 'unsafe-eval': solo archivos propios + hashes exactos de los scripts en línea.
      // 'wasm-unsafe-eval' lo necesita pdf.js para decodificar imágenes JPEG2000/JBIG2.
      scriptSrc: ["'self'", "'wasm-unsafe-eval'", ...hashes.scripts],
      // La conversión de Word inyecta <style>; el riesgo de CSS en línea es bajo y no ejecuta código.
      styleSrc: ["'self'", "'unsafe-inline'"],
      imgSrc: ["'self'", 'data:', 'blob:'],
      fontSrc: ["'self'", 'data:'],
      connectSrc: ["'self'", 'data:', 'blob:'],
      workerSrc: ["'self'", 'blob:'],
      manifestSrc: ["'self'"],
      mediaSrc: ["'self'", 'blob:'],
      objectSrc: ["'none'"],
      baseUri: ["'none'"],
      formAction: ["'self'"],
      frameSrc: ["'none'"],
      frameAncestors: ["'none'"],
      upgradeInsecureRequests: [],
      reportUri: ['/api/csp-report'],
    },
  };
}

export async function buildApp(opts = {}) {
  const dist = opts.dist ?? join(ROOT, 'dist');
  const isProd = (opts.env ?? process.env.NODE_ENV) === 'production';
  const hashes = opts.hashes ?? loadCspHashes();
  const routes = htmlRoutes(dist);

  const app = Fastify({
    logger: opts.logger ?? {
      level: process.env.LOG_LEVEL || (isProd ? 'info' : 'warn'),
      // No registramos querystrings ni cabeceras (privacidad)
      serializers: { req: (r) => ({ method: r.method, url: r.url.split('?')[0] }) },
    },
    // Detrás de Cloudflare/Caddy/Nginx: confiar SOLO en el número de saltos configurado
    trustProxy: process.env.TRUST_PROXY ? Number(process.env.TRUST_PROXY) || process.env.TRUST_PROXY : false,
    bodyLimit: 16 * 1024, // nadie debería enviarnos más de 16 KB
    connectionTimeout: 15_000, // anti-slowloris
    requestTimeout: 15_000,
    keepAliveTimeout: 5_000,
    return503OnClosing: true,
    routerOptions: { caseSensitive: true, ignoreTrailingSlash: true, maxParamLength: 120 },
    http: { headersTimeout: 10_000 },
  });

  // --- Filtros tempranos: URLs absurdas y métodos no permitidos ---
  app.addHook('onRequest', async (req, reply) => {
    if (req.url.length > 2048) return reply.code(414).send({ error: 'URI demasiado larga' });
    const allowed = req.url.startsWith('/api/csp-report') ? ['POST'] : req.url.startsWith('/compartir') ? ['POST', 'GET'] : ['GET', 'HEAD'];
    if (!allowed.includes(req.method)) {
      reply.header('Allow', allowed.join(', '));
      return reply.code(405).send({ error: 'Método no permitido' });
    }
  });

  // --- Límite de peticiones (por IP) ---
  await app.register(rateLimit, {
    global: true,
    max: opts.rateMax ?? Number(process.env.RATE_MAX || 300),
    timeWindow: '1 minute',
    ban: 3, // tras exceder 3 veces seguidas, responde 403 durante la ventana
    cache: 20_000,
    allowList: (req) => req.url === '/api/health' && (req.ip === '127.0.0.1' || req.ip === '::1'),
    addHeadersOnExceeding: { 'x-ratelimit-limit': true, 'x-ratelimit-remaining': true, 'x-ratelimit-reset': true },
    errorResponseBuilder: (_req, ctx) => ({ statusCode: ctx.statusCode, error: 'Demasiadas solicitudes', message: `Espera ${Math.ceil(ctx.ttl / 1000)} s e intenta de nuevo.` }),
  });

  // --- Cabeceras de seguridad ---
  await app.register(helmet, {
    contentSecurityPolicy: buildCsp(hashes),
    crossOriginEmbedderPolicy: false,
    crossOriginOpenerPolicy: { policy: 'same-origin' },
    crossOriginResourcePolicy: { policy: 'same-origin' },
    originAgentCluster: true,
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    strictTransportSecurity: isProd ? { maxAge: 63072000, includeSubDomains: true, preload: true } : false,
    xFrameOptions: { action: 'deny' },
    xContentTypeOptions: true,
    xDnsPrefetchControl: { allow: false },
    xPermittedCrossDomainPolicies: { permittedPolicies: 'none' },
    hidePoweredBy: true,
  });
  app.addHook('onSend', async (_req, reply) => {
    reply.header('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), serial=(), bluetooth=(), interest-cohort=(), browsing-topics=()');
  });

  await app.register(compress, { global: true, threshold: 1024, encodings: ['br', 'gzip'] });

  // --- API mínima ---
  app.get('/api/health', async () => ({ ok: true }));

  app.addContentTypeParser(['application/csp-report', 'application/reports+json'], { parseAs: 'string', bodyLimit: 8 * 1024 }, (_req, body, done) => {
    try {
      done(null, JSON.parse(body));
    } catch {
      done(null, {});
    }
  });
  app.post('/api/csp-report', { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } }, async (req, reply) => {
    const r = req.body?.['csp-report'] ?? req.body ?? {};
    req.log.warn({ csp: { directive: String(r['violated-directive'] ?? r.effectiveDirective ?? '').slice(0, 80), blocked: String(r['blocked-uri'] ?? r.blockedURL ?? '').slice(0, 200) } }, 'csp-violation');
    return reply.code(204).send();
  });

  // Share target sin service worker (primera visita): solo redirige, no lee el archivo
  app.post('/compartir', { bodyLimit: 1, config: { rateLimit: { max: 10, timeWindow: '1 minute' } } }, async (_req, reply) => reply.redirect('/firmar', 303));
  app.addContentTypeParser('multipart/form-data', { bodyLimit: 1 }, (_req, _payload, done) => done(null));
  app.get('/compartir', async (_req, reply) => reply.redirect('/firmar', 303));

  // --- Archivos estáticos ---
  await app.register(fastifyStatic, {
    root: dist,
    wildcard: false,
    index: ['index.html'],
    dotfiles: 'allow', // necesario para /.well-known/security.txt (dist no contiene otros dotfiles)
    etag: true,
    lastModified: true,
    // En @fastify/static >= 10 recibe un FastifyReply (o un ServerResponse en versiones anteriores)
    setHeaders(res, path) {
      const set = (k, v) => (typeof res.header === 'function' ? res.header(k, v) : res.setHeader(k, v));
      const p = path.split(sep).join('/');
      if (p.includes('/_astro/')) set('Cache-Control', 'public, max-age=31536000, immutable');
      else if (p.endsWith('.html') || p.endsWith('/sw.js') || p.endsWith('.webmanifest')) set('Cache-Control', 'no-cache');
      else if (p.includes('/pdfjs/')) set('Cache-Control', 'public, max-age=2592000');
      else set('Cache-Control', 'public, max-age=86400');
      if (p.endsWith('/sw.js')) set('Service-Worker-Allowed', '/');
    },
  });

  // Rutas "limpias": /firmar → firmar.html ; el resto 404 con nuestra página
  // También sirve archivos creados DESPUÉS de arrancar (p. ej. tras `npm run build` con el servidor encendido),
  // porque @fastify/static con wildcard:false solo registra los archivos que existían al iniciar.
  const distRoot = resolve(dist) + sep;
  const isFile = (p) => {
    try {
      return statSync(p).isFile();
    } catch {
      return false;
    }
  };
  app.get('/*', async (req, reply) => {
    let path;
    try {
      path = decodeURIComponent(req.url.split('?')[0]).replace(/\/+$/, '') || '/';
    } catch {
      return reply.callNotFound();
    }
    if (path === '/' || path.includes('\0')) return reply.callNotFound();
    // Página limpia: /firmar → firmar.html
    if (/^[a-z0-9\-/]+$/.test(path) && (routes.has(path) || isFile(join(dist, `${path.slice(1)}.html`)))) {
      reply.header('Cache-Control', 'no-cache');
      return reply.sendFile(`${path.slice(1)}.html`);
    }
    // Archivo estático nuevo: solo dentro de dist/, sin ocultos (salvo /.well-known) y sin "..".
    const segs = path.slice(1).split('/');
    const hidden = segs.some((s, i) => s.startsWith('.') && !(i === 0 && s === '.well-known'));
    const abs = resolve(dist, path.slice(1));
    if (!hidden && !segs.includes('..') && abs.startsWith(distRoot) && isFile(abs)) {
      return reply.sendFile(path.slice(1));
    }
    return reply.callNotFound();
  });

  app.setNotFoundHandler({ preHandler: app.rateLimit({ max: 60, timeWindow: '1 minute' }) }, (req, reply) => {
    if (req.method === 'GET' && existsSync(join(dist, '404.html')) && !req.url.startsWith('/api/')) {
      return reply.code(404).type('text/html; charset=utf-8').header('Cache-Control', 'no-cache').sendFile('404.html');
    }
    return reply.code(404).send({ error: 'No encontrado' });
  });

  app.setErrorHandler((err, req, reply) => {
    const code = err.statusCode && err.statusCode >= 400 ? err.statusCode : 500;
    if (code >= 500) req.log.error(err);
    // Nunca exponer trazas internas
    reply.code(code).send({ error: code >= 500 ? 'Error interno' : err.message });
  });

  return app;
}
