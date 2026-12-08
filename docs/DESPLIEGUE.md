# Despliegue en servidor propio (VPS/Docker) y seguridad

> **¿Quieres la opción gratis y sin servidor?** Usa Cloudflare Pages: ver [CLOUDFLARE.md](CLOUDFLARE.md). Este documento es para cuando necesites un VPS (por ejemplo, para la fase 2).

## Requisitos

- **Node.js 22.23.4 o superior** (recomendado: 24 LTS).
  - El proyecto compila con 22.12, pero las versiones de Astro con parches de seguridad (7.4.7 y posteriores) exigen 22.23.4 o superior.
  - Astro solo se usa para compilar: la salida es estática y los dos avisos de esa versión no afectan a este sitio.
  - Al actualizar Node, ejecuta `npm i -D astro@latest`.

## Opción A: Docker (recomendada)

```bash
docker compose up -d --build
```

El contenedor:

- corre como usuario sin privilegios, con sistema de archivos de solo lectura;
- no tiene *capabilities* y está limitado a 256 MB de RAM y 100 procesos;
- solo escucha en `127.0.0.1:4321`, así que debe ir detrás de un proxy.

## Opción B: Node directo

```bash
npm ci && npm run build
NODE_ENV=production TRUST_PROXY=1 PORT=4321 node server/index.mjs
```

> Después de cada `npm run build`, reinicia el servidor: los archivos estáticos se indexan al arrancar.

## Capas de defensa contra ataques

| Capa | Qué hace |
|---|---|
| **Cloudflare (plan gratuito)** delante del dominio | CDN, mitigación de DDoS de red, WAF administrado, «Bot Fight Mode» y caché de `/_astro/*` (inmutable). Activa «Always Use HTTPS» y TLS 1.3. |
| Proxy (Caddy/Nginx) o Cloudflare Tunnel | TLS, HTTP/2 y HTTP/3. Ocultar la IP de origen (con Tunnel no se expone ningún puerto). |
| **Rate limit en la app** | 300 peticiones/minuto por IP (variable `RATE_MAX`). Quien supera el límite 3 veces seguidas queda bloqueado (403) durante la ventana. Los 404 tienen un límite aparte de 60/minuto contra escáneres. El reporte CSP tiene 10/minuto. |
| Timeouts | Cabeceras en 10 s, petición en 15 s, keep-alive en 5 s (contra slowloris). |
| Límites de tamaño | Cuerpo: 16 KB (8 KB en el reporte CSP). URL: 2 KB (si se supera, responde 414). |
| Métodos | Solo GET/HEAD, salvo dos rutas POST: `/api/csp-report` y `/compartir`. Lo demás responde 405. |
| **CSP estricta** | Los scripts solo pueden venir del propio sitio o tener un hash exacto; nada de `unsafe-inline` ni `unsafe-eval`. También: `object-src 'none'`, `frame-ancestors 'none'` y `base-uri 'none'`. |
| Cabeceras | HSTS con preload, nosniff, X-Frame-Options DENY, COOP/CORP same-origin y una Permissions-Policy que desactiva cámara, micrófono, geolocalización, pagos, etc. |
| Archivos | Se validan por *magic bytes* en el cliente, con máximo de 60 MB y 400 páginas. Se eliminan los metadatos EXIF de las imágenes y se limpian los nombres de archivo. |
| Dependencias | `npm audit --omit=dev` da 0 vulnerabilidades. pdf.js ya está en la versión 6.5 (la 5.6 tenía una vulnerabilidad alta, GHSA-hq66-cqwq-w95j). |

**Configuración de Cloudflare sugerida:**

- **Rate limiting rule:** `http.request.uri.path ne "/api/health"`, con 600 peticiones por 10 segundos por IP y acción *Block*.
- **WAF:** activar el Managed Ruleset gratuito.
- **Bots:** activar Bot Fight Mode.

## Caddy (si no usas Cloudflare Tunnel)

```
firmargratis.com, www.firmargratis.com {
  encode zstd gzip
  reverse_proxy 127.0.0.1:4321
}
```

## Monitoreo

- Configura `/api/health` en un monitor de disponibilidad, por ejemplo UptimeRobot (gratis).
- Los logs no guardan querystrings ni cabeceras. Las violaciones de CSP se registran como `csp-violation`.

## App móvil

1. **Ya funciona como PWA instalable**, con modo sin conexión, accesos directos y *Share Target*: en Android, «Compartir → FirmarGratis» abre el PDF directamente.
2. **Play Store:** empaquetar como TWA con [Bubblewrap](https://github.com/GoogleChromeLabs/bubblewrap) (`npx @bubblewrap/cli init --manifest https://firmargratis.com/manifest.webmanifest`) y publicar `/.well-known/assetlinks.json`.
3. **App Store:** usar Capacitor con la misma web. Apple exige que la app aporte valor nativo; el Share Extension puede ser ese aporte.
