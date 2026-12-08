# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

(Instalable como PWA en Android, iOS y escritorio; empaquetable con Capacitor para Play Store / App Store en una fase posterior. El lenguaje visual es web, no nativo por SO.)

## Users

Personas hispanohablantes (Latinoamérica y España) que necesitan firmar uno o pocos documentos — contratos de arriendo, cartas laborales, formularios de bancos, permisos escolares, cotizaciones — y que:

- no tienen impresora ni escáner, o tienen un celular/PC básico;
- no quieren pagar una suscripción por firmar un solo documento;
- no son técnicos y se pierden en herramientas complejas.

Trabajo a realizar: "Recibí un documento, debo devolverlo firmado hoy, desde mi celular, sin imprimir."

## Product Purpose

FirmarGratis (firmargratis.com) permite firmar PDF, Word e imágenes gratis, en el navegador, sin registrarse. Éxito = la persona sube su documento, pone su firma y descarga el PDF firmado en menos de un minuto, sin ayuda.

## Positioning

Los documentos nunca salen del dispositivo: todo el procesamiento ocurre en el navegador. No hay cuenta, ni subida, ni marca de agua, ni límite de documentos. Esa promesa de privacidad es verificable (funciona sin conexión) y un competidor basado en servidor no puede copiarla con honestidad.

## Operating Context

- Uso mayoritario en celular Android de gama media/baja, conexiones lentas o datos limitados.
- Documentos llegan por WhatsApp o correo como PDF, DOCX o foto.
- El resultado se devuelve por WhatsApp/correo (Web Share API) o se descarga.

## Capabilities and Constraints

- Confirmado: procesamiento 100 % local (decisión del usuario, 2026-12-08).
- Confirmado: Word (.docx) se convierte a PDF en el navegador y se descarga como PDF firmado.
- Funciones: dibujar/escribir/subir firma, firmas guardadas en el dispositivo, iniciales, fecha, texto, check, zoom, miniaturas, mover/redimensionar, varias páginas, compartir.
- Herramientas adicionales: unir PDF, imágenes a PDF, escanear con cámara, Word a PDF, rotar/eliminar páginas.
- Fase 2 (no decidido): solicitar firma a otras personas, firma digital con certificado.
- Restricción: es una firma electrónica simple; no se debe afirmar que equivale a firma digital certificada.

## Brand Commitments

- Nombre: FirmarGratis. Dominio: firmargratis.com.
- Sin marca previa: identidad creada en este proyecto.
- Voz: cercana, clara, en español neutro, tuteo; cero jerga técnica.

## Evidence on Hand

No hay testimonios, cifras de usuarios, clientes ni prensa. No se deben inventar. Las cifras de uso o reseñas quedan como placeholders marcados.

## Product Principles

1. Tres pasos o menos: subir, firmar, descargar.
2. Privado por diseño: nada sale del dispositivo.
3. Primero el celular barato: rápido con poca red y poca memoria.
4. Gratis de verdad: sin registro, sin marca de agua, sin trampa.
5. Honestidad legal: explicar qué es y qué no es una firma electrónica simple.

## Accessibility & Inclusion

WCAG 2.2 AA. Objetivos táctiles ≥ 44 px, texto grande legible, usable con una mano, alternativa de teclado para colocar firmas, lectores de pantalla en español.
