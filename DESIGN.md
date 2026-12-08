---
name: FirmarGratis
description: Firma tus documentos gratis, en tu celular, sin subir nada.
colors:
  paper: "#FFFFFF"
  paper-grid: "#D6E4F5"
  paper-grid-strong: "#B4CDEB"
  margin-red: "#E0474C"
  ink: "#14213D"
  ink-soft: "#45526B"
  pen-blue: "#1D3FC4"
  pen-blue-deep: "#142C8C"
  pen-blue-wash: "#E8EDFD"
  highlighter: "#FFE14D"
  highlighter-soft: "#FFF4B3"
  cover-cobalt: "#1D3FC4"
  cover-mint: "#16A085"
  success: "#127A4B"
  danger: "#C62F35"
  night: "#0E1630"
  night-grid: "#1E2A4D"
typography:
  display:
    fontFamily: "Bricolage Grotesque Variable, system-ui, sans-serif"
    fontSize: "clamp(2.5rem, 6.5vw, 5.25rem)"
    fontWeight: 760
    lineHeight: 0.98
    letterSpacing: "-0.035em"
  heading:
    fontFamily: "Bricolage Grotesque Variable, system-ui, sans-serif"
    fontSize: "clamp(1.6rem, 3.4vw, 2.5rem)"
    fontWeight: 700
    lineHeight: 1.08
    letterSpacing: "-0.02em"
  body:
    fontFamily: "Figtree Variable, system-ui, sans-serif"
    fontSize: "1.0625rem"
    fontWeight: 430
    lineHeight: 1.6
  ui:
    fontFamily: "Figtree Variable, system-ui, sans-serif"
    fontSize: "0.9375rem"
    fontWeight: 600
    lineHeight: 1.2
  hand:
    fontFamily: "Caveat Variable, cursive"
    fontSize: "1.5rem"
    fontWeight: 600
    lineHeight: 1.1
rounded:
  sm: "6px"
  md: "12px"
  lg: "20px"
  pill: "999px"
spacing:
  grid: "24px"
  xs: "6px"
  sm: "12px"
  md: "24px"
  lg: "48px"
  xl: "96px"
components:
  button-primary:
    backgroundColor: "{colors.pen-blue}"
    textColor: "{colors.paper}"
    rounded: "{rounded.md}"
    padding: "14px 22px"
    height: "52px"
  button-primary-hover:
    backgroundColor: "{colors.pen-blue-deep}"
  button-ghost:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    padding: "12px 18px"
  tool-chip:
    backgroundColor: "{colors.pen-blue-wash}"
    textColor: "{colors.pen-blue-deep}"
    rounded: "{rounded.pill}"
    padding: "8px 14px"
---

## Overview

**La hoja de cuaderno cuadriculado.** Todo hispanohablante aprendió a firmar en un cuaderno cuadriculado con un bolígrafo azul. FirmarGratis usa esa hoja como su superficie: una cuadrícula azul tenue de 24 px, una línea de margen roja, tinta de bolígrafo azul para todo lo que la persona hace (firmar, seleccionar, actuar) y resaltador amarillo para lo que debe notar. Los bloques de color sólido (azul cobalto, menta) son los forros de los cuadernos: cubren regiones completas, no se esparcen como acentos.

Rechaza: crema + serif editorial, azul SaaS genérico con tarjetas iguales, neón sobre negro.

## Colors

- **paper / paper-grid**: fondo de trabajo. La cuadrícula se dibuja con `background-image` lineal, 24 px, color `paper-grid`; cada 5 cuadros una línea `paper-grid-strong` opcional sólo en héroe.
- **margin-red**: una sola línea vertical de margen (2 px) en superficies tipo hoja. Nunca como texto ni como borde de tarjeta.
- **pen-blue**: acción primaria, firma por defecto, foco, selección. Es la tinta.
- **highlighter**: marca palabras clave con un trazo inclinado detrás del texto (no fondo plano rectangular). Máximo una marca por bloque.
  - En modo oscuro: **amarillo sólido detrás de la palabra completa, con letra oscura** (#14213d). Preferencia explícita del dueño; no cambiar a versiones translúcidas.
- **cover-cobalt / cover-mint**: forros; secciones completas a sangre. Texto encima blanco.
- **ink / ink-soft**: texto. Nunca gris neutro sobre colores; sobre forros usar blanco con opacidad ≥ 0.86.
- Modo oscuro (`night`): "pizarra de noche", cuadrícula `night-grid`, tinta azul aclarada.

## Typography

- **Bricolage Grotesque** (display/encabezados): grotesca con carácter de cartel escolar, peso alto, interlineado apretado.
- **Figtree** (cuerpo/UI): humanista legible en pantallas pequeñas y baja resolución.
- **Caveat** (mano): notas al margen, anotaciones con flecha, etiquetas "aquí firmas". Nunca para párrafos.
- Firmas escritas: Caveat, Dancing Script, Great Vibes, Homemade Apple, Satisfy.

## Layout

- Todo se alinea a la cuadrícula de 24 px; espaciados múltiplos de 6/12/24.
- Medida de lectura 65ch.
- Escritorio (≥ 1024): barra superior completa con herramientas visibles. Tablet (640–1023): barra compacta + menú de herramientas desplegable. Celular (< 640): barra mínima (logo + botón Firmar) y barra inferior fija con 4 destinos al alcance del pulgar.
- Editor: escritorio = miniaturas a la izquierda, hoja al centro, panel de firmas a la derecha. Celular = hoja a pantalla completa, barra de herramientas inferior, hojas deslizables (bottom sheets) para firmas y páginas.

### Sistema de alineación (obligatorio)

- `--margin-x`: distancia del borde del contenedor (`.wrap`) a la línea roja del margen.
- `--inset`: dónde empieza TODO el texto (justo a la derecha de la línea). Héroes, cuerpos, FAQ, artículos, 404 y header/footer (≥1024px) usan `padding-left: var(--inset)`.
- `.margin-line::before` se posiciona relativo al contenedor, nunca al borde de la pantalla.

## Elevation & Depth

- La hoja del documento se eleva con sombra de papel: `0 1px 2px rgb(20 33 61 / .08), 0 12px 32px -12px rgb(20 33 61 / .22)`.
- Elementos colocados (firmas) sin sombra; seleccionados con contorno discontinuo `pen-blue` (como recortar con tijera).
- Bottom sheets y menús: `0 -8px 40px -12px rgb(20 33 61 / .35)`.

## Shapes

- Radios medios (12 px) en botones y entradas; hojas de documento con esquinas rectas (son papel).
- Clips de papel y cinta adhesiva como ornamento sólo en el héroe y estados vacíos.

## Components

- **Botón primario**: tinta azul, texto blanco, 52 px de alto mínimo en móvil.
- **Chip de herramienta**: lavado azul, píldora.
- **Zona de soltar**: hoja cuadriculada con borde discontinuo y la anotación manuscrita "suelta tu documento aquí ↓".
- **Firma colocada**: imagen PNG transparente; asa de tamaño (abajo-derecha) y botón quitar (arriba-izquierda) de 30 px con área táctil de 48 px.
- **Tinta**: negro por defecto; azul bolígrafo y rojo como alternativas. Pinceles (perfect-freehand): Bolígrafo, Pluma, Marcador, Pincel; grosores Fino/Medio/Grueso. La vista previa del trazo siempre sobre papel blanco.
- **Barras oscuras fijas** (barra de selección del editor) y **papel amarillo fijo** (aviso de colocación) no cambian con el tema: deben ser legibles en claro y oscuro.
- **Lectura** (artículos y legales): plantilla `DocLayout` con hoja de cuaderno continua, índice lateral y notas `.note` para avisos.
- **Nota al margen**: texto Caveat en `pen-blue` con flecha SVG dibujada a mano.

## Do's and Don'ts

- Do: mostrar la firma escribiéndose (trazo SVG animado) como momento principal.
- Do: decir "tu documento no sale de tu dispositivo" cerca de cada acción de subir.
- Don't: tarjetas iguales de ícono + título + texto como estructura.
- Don't: degradados en texto, glassmorphism decorativo, eyebrows en mayúsculas sobre cada sección.
- Don't: inventar testimonios, cifras de usuarios ni logos de clientes.
