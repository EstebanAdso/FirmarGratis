import type { Landing } from './landings';

export const TOOL_PAGES: Landing[] = [
  {
    slug: 'herramientas/unir-pdf', title: 'Unir PDF gratis: juntar varios PDF en uno', island: 'merge',
    description: 'Une varios archivos PDF en uno solo, gratis y sin subirlos a internet. Ordena los archivos y descarga el PDF combinado.',
    h1: 'Unir *PDF* en un solo archivo', lead: 'Elige tus PDF, ordénalos y descárgalos como uno solo. Después puedes firmarlo.',
    steps: [['Elige los PDF', 'Puedes elegir varios a la vez.'], ['Ordénalos', 'Usa las flechas para cambiar el orden.'], ['Une y descarga', 'Obtienes un solo PDF.']],
    body: ['Ideal para juntar un contrato con sus anexos, o la cédula por ambos lados con un formulario. Todo ocurre en tu dispositivo.'],
    faq: [{ q: '¿Cuántos PDF puedo unir?', a: 'Hasta 30 archivos y 400 páginas en total.' }], related: ['/firmar-pdf', '/herramientas/organizar-pdf'],
  },
  {
    slug: 'herramientas/imagen-a-pdf', title: 'Imagen a PDF gratis: convertir JPG y PNG a PDF', island: 'images',
    description: 'Convierte fotos JPG, PNG o WEBP en un PDF gratis desde tu celular. Ordena las páginas y elige tamaño A4 u original.',
    h1: 'Convierte *fotos* en PDF', lead: 'Junta tus fotos en un PDF ordenado, en tamaño A4 o tamaño original.',
    steps: [['Elige las imágenes', 'JPG, PNG, WEBP.'], ['Ordena y ajusta', 'Elige tamaño y mejora de imagen.'], ['Crea el PDF', 'Y fírmalo si lo necesitas.']],
    body: ['Quitamos los metadatos de ubicación (EXIF) de tus fotos al convertirlas, para proteger tu privacidad.'],
    faq: [], related: ['/herramientas/escanear-documento', '/firmar-imagen'],
  },
  {
    slug: 'herramientas/escanear-documento', title: 'Escanear documentos con el celular gratis (a PDF)', island: 'scan',
    description: 'Usa la cámara de tu celular como escáner: toma fotos de tus documentos, mejora el contraste y crea un PDF limpio, gratis.',
    h1: 'Tu celular es tu *escáner*', lead: 'Toma fotos de tu documento y conviértelas en un PDF claro, como escaneado.',
    steps: [['Toma la foto', 'Sobre una mesa, con buena luz y sin sombras.'], ['Elige «Documento»', 'Mejoramos el contraste y blanqueamos el papel.'], ['Crea el PDF', 'Una página por foto.']],
    body: ['Consejo: pon la hoja sobre una superficie oscura y toma la foto desde arriba, con el celular paralelo a la hoja.', 'El modo «Blanco y negro» deja el texto bien nítido y el archivo pesa menos; ideal para enviar por WhatsApp.'],
    faq: [], related: ['/herramientas/imagen-a-pdf', '/firmar-pdf'],
  },
  {
    slug: 'herramientas/word-a-pdf', title: 'Word a PDF gratis: convertir DOCX a PDF online', island: 'word',
    description: 'Convierte documentos de Word (.docx) a PDF gratis, sin Office y sin subir tu archivo a internet.',
    h1: 'Convierte *Word* a PDF', lead: 'Sin Microsoft Office. Tu archivo se convierte en tu dispositivo.',
    steps: [['Elige tu .docx', 'Desde tu celular o computador.'], ['Espera unos segundos', 'Convertimos cada página.'], ['Descarga el PDF', 'O fírmalo directamente.']],
    body: ['La conversión se hace en tu navegador. Para documentos con diseños muy complejos, el resultado puede variar ligeramente respecto al original.'],
    faq: [], related: ['/firmar-word', '/firmar-pdf'],
  },
  {
    slug: 'herramientas/organizar-pdf', title: 'Ordenar, rotar y eliminar páginas de un PDF gratis', island: 'organize',
    description: 'Reordena, rota o quita páginas de un PDF gratis y sin subirlo. Fácil desde el celular o el computador.',
    h1: 'Ordena las *páginas* de tu PDF', lead: 'Rota las páginas que quedaron de lado, quita las que sobran y cambia el orden.',
    steps: [['Abre tu PDF', 'Verás todas las páginas.'], ['Organiza', 'Rota, mueve o quita páginas.'], ['Guarda', 'Descarga el PDF nuevo.']],
    body: ['Útil cuando un escaneo quedó al revés o cuando necesitas enviar solo algunas páginas de un documento.'],
    faq: [], related: ['/herramientas/unir-pdf', '/firmar-pdf'],
  },
];
