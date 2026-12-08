# Investigación — FirmarGratis

Fecha: 8 de diciembre de 2026.

## 1. Elección de tecnología

### Pregunta: ¿Rust, TypeScript, Go…?

La parte pesada de esta app es **leer, mostrar y modificar PDFs**. Las mejores librerías para eso en el navegador son de JavaScript:

| Necesidad | Librería | Por qué |
|---|---|---|
| Mostrar PDF | **pdf.js** (Mozilla, `pdfjs-dist` 6) | Es el visor de Firefox. Es la referencia del sector. |
| Modificar PDF (firmas, unir, rotar) | **@cantoo/pdf-lib** | Fork mantenido de pdf-lib. El original no publica versiones desde 2021. |
| Word → PDF | **docx-preview** + **html2canvas-pro** | Convierte en el navegador, sin LibreOffice en el servidor. |
| Sitio y SEO | **Astro 7** | Genera HTML estático. Solo carga JavaScript donde hace falta (islas). |
| Interfaz | **Preact** | Pesa 4 KB frente a unos 45 KB de React. Importa en celulares básicos. |
| Servidor | **Node + Fastify 5** | Es de los más rápidos en Node y tiene plugins oficiales de rate limit, helmet, compresión y archivos estáticos. |

**Decisión: TypeScript de punta a punta.**

- Rust no aporta aquí. Los documentos **se procesan en el dispositivo del usuario**, no en el servidor. El servidor solo entrega archivos estáticos.
- En la prueba de carga, Node + Fastify sostuvo **1.312 peticiones/s** en un solo proceso (ver `docs/perf-results.json`). Con un CDN delante, el servidor casi no recibe tráfico.
- Rust/WASM queda como opción futura si hace falta comprimir PDFs (por ejemplo, con `qpdf-wasm`).

### Arquitectura: el documento nunca sale del dispositivo

```
Celular/PC del usuario                               Servidor
┌───────────────────────────────────┐      ┌───────────────────────────┐
│ archivo → validación (magic bytes) │      │ Solo HTML/JS/CSS estático │
│ → Word/imagen → PDF                │      │ + /api/health             │
│ → pdf.js (worker) → canvas         │  ✗   │ + /api/csp-report         │
│ → firmas (PNG) → pdf-lib → PDF     │ ───► │ Nunca recibe documentos   │
│ → descargar / compartir            │      └───────────────────────────┘
└───────────────────────────────────┘
```

Beneficios:

- **Seguridad:** no hay documentos que robar ni subidas de archivos que atacar.
- **Costo:** casi cero.
- **Privacidad verificable:** la app funciona en modo avión.
- **Legal:** no tratamos datos personales de los documentos.

## 2. Funciones de las apps de pago (y cuáles implementamos)

Las apps revisadas fueron DocuSign, Adobe Acrobat Sign, Smallpdf, iLovePDF, Dropbox Sign, SignNow, DocHub y PDF24.

| Función | Tipo | Estado |
|---|---|---|
| Dibujar firma (trazo suave, grosor según velocidad y presión) | Básica | ✅ |
| Escribir la firma con letra manuscrita (5 estilos) | Básica | ✅ |
| Subir la firma desde una foto, quitando el fondo automáticamente | Diferenciadora | ✅ |
| Firmas guardadas (solo en el dispositivo) | Básica | ✅ |
| Iniciales, y aplicarlas «en todas las páginas» | Básica | ✅ |
| Fecha, texto libre, marcas ✓ y ✗ | Básica | ✅ |
| Mover, cambiar tamaño, duplicar, borrar | Básica | ✅ |
| Deshacer y rehacer (Ctrl+Z / Ctrl+Y) | Básica | ✅ |
| Zoom (botones, Ctrl+rueda, pellizco) | Básica | ✅ |
| Miniaturas y navegación por páginas | Básica | ✅ |
| Colores de tinta (azul bolígrafo, negro, rojo) | Básica | ✅ |
| Firmar Word e imágenes, no solo PDF | Diferenciadora | ✅ |
| Hoja de constancia (fecha, hora, huella SHA-256) | De pago en otras apps | ✅ |
| Compartir directo (WhatsApp, correo) con Web Share API | Diferenciadora | ✅ |
| Funciona sin conexión e instalable como app (PWA) | Diferenciadora | ✅ |
| «Compartir a FirmarGratis» desde otras apps (Share Target en Android) | Diferenciadora | ✅ |
| Accesibilidad por teclado (flechas mueven, Supr borra) | Poco común | ✅ |
| Unir PDF, imagen a PDF, Word a PDF | Atrae tráfico | ✅ |
| Escanear con la cámara (modos documento y blanco y negro) | Atrae tráfico | ✅ |
| Ordenar, rotar y quitar páginas | Atrae tráfico | ✅ |
| Pedir la firma a otra persona por enlace | De pago | ⏳ Fase 2 (requiere servidor) |
| Firma digital con certificado (PAdES) | De pago | ⏳ Fase 2 |
| Comprimir PDF | Atrae tráfico | ⏳ Fase 2 (WASM) |
| Llenar formularios PDF (AcroForm) | Común | ⏳ Fase 2 |

## 3. SEO

No hay cifras públicas de volumen de búsqueda. **Hay que validarlas con Google Keyword Planner o Semrush, por país.**

| Intención | Palabras clave | Página |
|---|---|---|
| Transaccional, volumen muy alto | firmar pdf, firmar pdf gratis, firmar pdf online | `/firmar-pdf` |
| Transaccional, volumen alto | firmar documento online / gratis | `/` y `/firmar` |
| Herramienta | crear firma, generador de firma, hacer mi firma | `/crear-firma` |
| Long tail, competencia baja | firmar word, firmar documento word | `/firmar-word` |
| Long tail | firmar imagen, firmar foto, firmar jpg | `/firmar-imagen` |
| Long tail | firmar pdf en celular / iphone / android | `/firmar-pdf-en-celular` |
| Comercial | firma electrónica gratis | `/firma-electronica-gratis` |
| Informativa | validez de la firma electrónica en Colombia, México o España | `/firma-electronica-{pais}` |
| Informativa | firma electrónica vs. digital | `/firma-electronica-vs-firma-digital` |
| Tráfico secundario | unir pdf, imagen a pdf, word a pdf, escanear documento | `/herramientas/*` |

**Ya implementado:**

- Cada página tiene su propio H1, `<title>` y meta description, y URL canónica.
- Etiquetas Open Graph e imagen `og.png`.
- Datos estructurados JSON-LD: `WebApplication`, `FAQPage`, `HowTo`, `BreadcrumbList`, `Article` y `Organization`.
- `sitemap-index.xml`, `robots.txt` y HTML estático, rápido de rastrear.
- La herramienta funciona dentro de cada página SEO, así el visitante no tiene que ir a otra página.
- Puntaje SEO de Lighthouse: 100 en todas las páginas medidas.

**Siguientes pasos para conseguir usuarios:**

1. Dar de alta el sitio en Google Search Console y Bing Webmaster Tools, y enviar el sitemap.
2. Crear versiones por país con `hreflang` (es-CO, es-MX, es-ES) cuando haya tráfico.
3. Escribir artículos de blog de cola larga: «cómo firmar un contrato de arriendo», «cómo firmar un PDF en WhatsApp» y «carta laboral firmada».
4. Conseguir enlaces desde foros, grupos de Facebook de trámites, Reddit r/Colombia o r/mexico, y en Product Hunt en español.
5. Hacer videos cortos en TikTok o Reels: «firma un PDF en 20 segundos desde tu celular».
6. Publicar en Play Store como TWA (Trusted Web Activity) cuando el dominio esté en producción.

## 4. Diseño: colores y tipografía

**Lo que dice la investigación:** en fintech y legal-tech la confianza se construye con claridad y mensajes de seguridad más que con la paleta. Se recomienda una base neutra con un solo acento. El azul está muy usado en el sector.

**Decisión: «La hoja de cuaderno cuadriculado».**

Todo hispanohablante aprendió a firmar en un cuaderno cuadriculado con bolígrafo azul. Ese objeto familiar transmite «esto es fácil» y se distingue del azul corporativo de DocuSign o Adobe.

- **Tinta de bolígrafo `#1D3FC4`:** acciones y firmas. Sobre blanco tiene un contraste de 8,2:1 (AA y AAA).
- **Resaltador `#FFE14D`:** marca lo importante, siempre detrás de texto oscuro.
- **Margen rojo `#E0474C`:** una sola línea decorativa.
- **Forros cobalto y menta:** cubren secciones completas, no se usan como acentos sueltos.
- **Tipografía:**
  - Bricolage Grotesque para títulos, con carácter.
  - Figtree para el texto, muy legible en pantallas de baja resolución.
  - Caveat para las notas al margen.
- Todas las fuentes se alojan en nuestro propio servidor (sin Google Fonts) por privacidad y velocidad.

El detalle completo está en `DESIGN.md`.

## 5. Contexto legal (resumen)

- **Colombia:** Ley 527 de 1999 y Decreto 2364 de 2012 (compilado en el Decreto 1074 de 2015). La firma electrónica es válida si es «confiable y apropiada».
- **México:** Código de Comercio, artículos 89, 89 bis y 97.
- **España y UE:** Reglamento eIDAS, artículo 25.1, y Ley 6/2020.

**Lo que podemos afirmar:** «firma electrónica simple», admisible como prueba.

**Lo que nunca debemos afirmar:** que es «firma digital certificada», «avanzada» o «cualificada».

**Pendiente:** un abogado debe revisar los textos legales y los términos antes del lanzamiento.
