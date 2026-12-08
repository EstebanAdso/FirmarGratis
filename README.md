# FirmarGratis — firmargratis.com

Firma PDF, Word e imágenes **gratis**, desde el celular o el computador, **sin subir nada**: todo el proceso ocurre en el navegador.

## Publicar gratis

El sitio es estático: se publica gratis en **Cloudflare (Workers o Pages)**, que publica solo con cada push a `main`. Guía paso a paso en [docs/CLOUDFLARE.md](docs/CLOUDFLARE.md).

## Empezar

```bash
npm install
npm run dev          # desarrollo en http://localhost:4321
npm run build        # compila a dist/ (y genera la CSP y la caché sin conexión)
npm start            # servidor de producción (Fastify)
```

## Pruebas

```bash
npm test             # unitarias + seguridad (servidor y _headers) con Vitest: 31 pruebas
npm run test:e2e     # navegador real en celular, tablet y computador (Playwright): 87 pruebas
npm run test:perf    # Lighthouse móvil + prueba de carga (autocannon) → docs/perf-results.json
npm run test:all     # todo lo anterior, sin el de rendimiento
```

Requisito previo de las pruebas e2e: `npx playwright install chromium`.

### Últimos resultados (8 dic 2026)

**Pruebas automáticas**

- Unitarias y de seguridad: 31/31.
- E2E: 87/87 en 3 tamaños de pantalla, contra el servidor Fastify y contra el emulador de Cloudflare Pages.
- `astro check`: 0 errores.
- `npm audit --omit=dev`: 0 vulnerabilidades.

**Lighthouse móvil**

| Página | Rendimiento | Accesibilidad | Buenas prácticas | SEO | LCP | Peso |
|---|---|---|---|---|---|---|
| `/` | 97 | 100 | 100 | 100 | 2,3 s | 193 KB |
| `/firmar` | 96 | 100 | 100 | 100 | 2,4 s | 203 KB |

**Carga**

- Capacidad: 1.312 peticiones/s con un solo proceso.
- Ataque desde una IP: de 89.735 peticiones, solo 300 aceptadas, y el servidor siguió sano (p99 de 9 ms).

## Estructura

```
src/
  app/            Interfaz interactiva (Preact): editor, hoja de firma, pad, herramientas
    lib/          Lógica: validación, conversión, render pdf.js, exportación pdf-lib, firmas
  pages/          Páginas Astro (inicio, /firmar, páginas SEO, herramientas, legales)
  components/     Header (3 menús según pantalla), footer, FAQ, vistas de landing/artículo
  data/           Contenido SEO, FAQ, herramientas, íconos
  styles/         Tokens y estilos globales
server/           Fastify (VPS/Docker) + security.mjs: política de cabeceras compartida con _headers
worker/           Cloudflare Worker (wrangler.jsonc): /compartir; el resto son archivos estáticos
functions/        Equivalente para Cloudflare Pages
scripts/          postbuild (CSP, service worker), copiar pdf.js, íconos, capturas, rendimiento
tests/            unit/, security/, e2e/, fixtures/
docs/             INVESTIGACION.md, DESPLIEGUE.md, capturas, resultados de rendimiento
PRODUCT.md        Producto: usuarios, principios
DESIGN.md         Sistema visual
```

## Documentos

- [Investigación: stack, funciones, SEO, diseño y legal](docs/INVESTIGACION.md)
- [Publicar gratis en Cloudflare Pages](docs/CLOUDFLARE.md) (recomendado)
- [Despliegue en servidor propio / Docker y seguridad](docs/DESPLIEGUE.md)

## Pendientes antes del lanzamiento

- Revisión de un abogado de `/terminos`, `/privacidad` y las páginas legales por país.
- Correos `privacidad@` y `seguridad@firmargratis.com`.
- Google Search Console y validar los volúmenes de búsqueda por país.
- Fase 2: pedir la firma a otra persona por enlace, firma con certificado y comprimir PDF.
