import type { QA } from './faq';

export type Island = 'drop' | 'create' | 'merge' | 'images' | 'scan' | 'word' | 'organize';

export interface Landing {
  slug: string; // ruta sin barra inicial
  title: string; // <title>
  description: string; // meta description (≤155)
  h1: string; // usa *palabra* para resaltar
  lead: string;
  island: Island;
  hint?: string;
  steps: [string, string][];
  body: string[]; // párrafos de contenido (texto plano)
  faq: QA[];
  related: string[]; // rutas
}

export const LANDINGS: Landing[] = [
  {
    slug: 'firmar-pdf',
    title: 'Firmar PDF gratis online, sin registro',
    description: 'Firma un PDF gratis en segundos: dibuja o escribe tu firma, colócala y descarga. Sin registro, sin marca de agua y sin subir tu archivo.',
    h1: 'Firmar PDF *gratis*, sin subirlo a internet',
    lead: 'Abre tu PDF, pon tu firma donde va y descárgalo firmado. Funciona en celular y computador.',
    island: 'drop',
    hint: 'suelta tu PDF aquí',
    steps: [
      ['Elige tu PDF', 'Tócalo o arrástralo. Se abre en tu navegador, no en un servidor.'],
      ['Crea tu firma', 'Dibújala, escríbela o usa una foto de tu firma en papel.'],
      ['Colócala y descarga', 'Arrástrala a la línea de firma, ajusta el tamaño y descarga el PDF firmado.'],
    ],
    body: [
      'Firmar un PDF ya no requiere imprimirlo, firmarlo a mano y escanearlo. Con FirmarGratis pones tu firma directamente sobre el documento y obtienes un PDF nuevo con la firma integrada, listo para enviar.',
      'Puedes agregar tu firma en varias páginas, poner tus iniciales en todas las hojas con un toque, escribir la fecha y llenar campos de texto como tu nombre o número de documento.',
      'A diferencia de otros servicios, tu PDF no se sube a ningún servidor: todo el trabajo lo hace tu propio navegador. Por eso es rápido, privado y funciona incluso con conexiones lentas.',
    ],
    faq: [
      { q: '¿Cómo firmo un PDF sin imprimirlo?', a: 'Abre el PDF en FirmarGratis, toca «Firma», dibuja tu firma con el dedo o el mouse, colócala sobre la línea y toca «Descargar».' },
      { q: '¿Queda marca de agua en el PDF?', a: 'No. El PDF descargado solo tiene tu documento y lo que tú agregaste.' },
      { q: '¿Puedo firmar un PDF protegido con contraseña?', a: 'Si el PDF pide contraseña para abrirse, primero debes quitarla con el programa con el que lo creaste. Luego podrás firmarlo aquí.' },
    ],
    related: ['/firmar-word', '/firmar-imagen', '/crear-firma', '/herramientas/unir-pdf'],
  },
  {
    slug: 'firmar-word',
    title: 'Firmar documento Word gratis (.docx a PDF firmado)',
    description: 'Firma un documento de Word gratis: súbelo, agrega tu firma y descárgalo como PDF firmado. Sin Office, sin registro y sin subir tu archivo.',
    h1: 'Firma tu *Word* sin tener Office',
    lead: 'Abre tu archivo .docx, firma encima y descárgalo como PDF firmado, el formato que todos aceptan.',
    island: 'drop',
    hint: 'suelta tu Word aquí',
    steps: [
      ['Elige tu archivo .docx', 'Lo convertimos a PDF dentro de tu dispositivo.'],
      ['Pon tu firma', 'Dibujada, escrita o desde una foto. También fecha y texto.'],
      ['Descarga el PDF firmado', 'Un documento firmado no debe poder editarse: por eso lo entregamos en PDF.'],
    ],
    body: [
      'Muchos documentos llegan en Word: cartas laborales, autorizaciones, contratos de servicios. No necesitas instalar Microsoft Office para firmarlos.',
      'FirmarGratis lee tu archivo .docx, lo convierte a PDF en tu propio navegador y te deja firmarlo como cualquier PDF. El resultado es un PDF firmado, que conserva el aspecto del documento y no se puede modificar fácilmente.',
      'Si tu Word es del formato antiguo (.doc), ábrelo en Word o Google Docs y guárdalo como .docx o PDF antes de firmarlo.',
    ],
    faq: [
      { q: '¿Por qué descargo un PDF y no un Word?', a: 'Un documento firmado no debería poder editarse después. El PDF conserva el diseño y es el formato estándar para documentos firmados.' },
      { q: '¿Se ve igual que mi Word?', a: 'En la gran mayoría de documentos, sí. Diseños muy complejos (cuadros de texto superpuestos, fuentes poco comunes) pueden verse ligeramente distintos.' },
    ],
    related: ['/firmar-pdf', '/herramientas/word-a-pdf', '/crear-firma'],
  },
  {
    slug: 'firmar-imagen',
    title: 'Firmar una foto o imagen (JPG, PNG) gratis',
    description: 'Firma una foto o imagen JPG o PNG gratis desde tu celular. Agrega tu firma, fecha o texto y descárgala como PDF.',
    h1: 'Firma una *foto* de tu documento',
    lead: '¿Te mandaron el documento como foto? Ábrela, firma encima y descárgala como PDF.',
    island: 'drop',
    hint: 'suelta tu foto aquí',
    steps: [
      ['Elige la foto', 'JPG, PNG o WEBP, desde la galería o la cámara.'],
      ['Firma encima', 'Pon tu firma, la fecha o tu nombre donde corresponde.'],
      ['Descarga en PDF', 'Más profesional y fácil de imprimir que una foto.'],
    ],
    body: [
      'Es muy común recibir documentos como fotos por WhatsApp. Con FirmarGratis puedes firmar esa imagen directamente y devolverla como PDF.',
      'Si quieres que la foto se vea como un documento escaneado, usa primero la herramienta Escanear con el celular, que mejora el contraste y quita las sombras.',
    ],
    faq: [{ q: '¿Puedo firmar varias fotos a la vez?', a: 'Une primero tus fotos en un PDF con «Imagen a PDF» y luego fírmalo.' }],
    related: ['/herramientas/escanear-documento', '/herramientas/imagen-a-pdf', '/firmar-pdf'],
  },
  {
    slug: 'crear-firma',
    title: 'Crear firma digital online gratis (generador de firma)',
    description: 'Crea tu firma online gratis: dibújala o escríbela con letra manuscrita y descárgala en PNG con fondo transparente. Lista para tus documentos.',
    h1: 'Crea tu *firma* en un minuto',
    lead: 'Dibújala con el dedo o escribe tu nombre con letra manuscrita. Descárgala en PNG con fondo transparente.',
    island: 'create',
    steps: [
      ['Dibuja o escribe', 'Elige color de tinta azul o negro y el estilo de letra.'],
      ['Créala', 'La recortamos y quitamos el fondo automáticamente.'],
      ['Descárgala o úsala', 'Queda guardada en tu dispositivo para tus próximos documentos.'],
    ],
    body: [
      'Una firma en imagen PNG con fondo transparente te sirve para poner en documentos de Word, Google Docs, correos o presentaciones.',
      'Tu firma se crea y se guarda solo en tu dispositivo. Nunca la enviamos a ningún servidor.',
      'Importante: una imagen de tu firma no es lo mismo que una «firma digital certificada». Si un trámite te pide firma digital con certificado, debes obtenerlo con una entidad autorizada en tu país.',
    ],
    faq: [
      { q: '¿Cómo hago para que mi firma se vea real?', a: 'Dibújala despacio con el dedo o, mejor aún, firma en una hoja blanca, tómale una foto y súbela en el editor con la opción «Foto».' },
      { q: '¿Es una firma digital?', a: 'Es una imagen de tu firma para usar como firma electrónica simple. Una firma digital certificada requiere un certificado emitido por una entidad autorizada.' },
    ],
    related: ['/firmar-pdf', '/firma-electronica-vs-firma-digital'],
  },
  {
    slug: 'firmar-pdf-en-celular',
    title: 'Cómo firmar un PDF desde el celular (Android y iPhone)',
    description: 'Firma un PDF desde tu celular Android o iPhone sin instalar apps pesadas. Dibuja tu firma con el dedo y envíala por WhatsApp.',
    h1: 'Firma desde tu *celular*, con el dedo',
    lead: 'Sin descargar apps pesadas, sin crear cuenta. Abre el PDF que te llegó por WhatsApp y fírmalo aquí.',
    island: 'drop',
    hint: 'elige el PDF de tu celular',
    steps: [
      ['Guarda el PDF', 'Desde WhatsApp o el correo, descárgalo en tu celular.'],
      ['Ábrelo aquí y firma', 'Dibuja con el dedo. Pellizca la pantalla para hacer zoom.'],
      ['Compártelo', 'Toca «Enviar por WhatsApp, correo…» y elige a quién.'],
    ],
    body: [
      'FirmarGratis está hecho primero para celulares: botones grandes, herramientas al alcance del pulgar y un lienzo amplio para firmar con el dedo.',
      'Funciona en celulares sencillos y con poca señal, porque no sube tu documento a internet. Puedes instalarla como aplicación desde el navegador para abrirla en un toque.',
      'En Android, después de firmar, el botón «Enviar» abre WhatsApp, Gmail o cualquier app compatible para mandar el PDF firmado.',
    ],
    faq: [
      { q: '¿Tengo que instalar algo?', a: 'No. Funciona en el navegador (Chrome, Safari, Samsung Internet). Si quieres, puedes instalarla como app desde el menú del navegador.' },
      { q: '¿Cómo hago zoom?', a: 'Pellizca la pantalla con dos dedos sobre el documento, o usa el botón «Más» y luego los controles de zoom.' },
    ],
    related: ['/firmar-pdf', '/herramientas/escanear-documento', '/crear-firma'],
  },
  {
    slug: 'firma-electronica-gratis',
    title: 'Firma electrónica gratis: firma documentos online sin pagar',
    description: 'Firma electrónica simple gratis para PDF, Word e imágenes. Sin suscripciones, sin registro y sin subir tus documentos a internet.',
    h1: 'Firma electrónica *gratis*, de verdad',
    lead: 'Sin prueba gratuita que vence, sin suscripción y sin límite de documentos.',
    island: 'drop',
    steps: [
      ['Abre tu documento', 'PDF, Word o imagen.'],
      ['Firma', 'Dibuja, escribe o sube tu firma.'],
      ['Descarga', 'Tu PDF firmado, sin marca de agua.'],
    ],
    body: [
      'Muchas plataformas de firma cobran una suscripción mensual aunque solo necesites firmar un documento. FirmarGratis existe para esas personas: firmas cuando lo necesitas, sin pagar.',
      'FirmarGratis incorpora tu firma manuscrita al documento, lo que equivale a una firma electrónica simple. No somos entidad de certificación ni verificamos identidades. Suele aceptarse en acuerdos entre particulares y empresas (siempre confirma con quien recibe el documento), y puedes agregar una hoja de constancia con la fecha, la hora y la huella digital (SHA-256) del documento.',
      'Para trámites que exigen firma digital con certificado (por ejemplo, ciertos trámites públicos) necesitarás un certificado de una entidad autorizada.',
    ],
    faq: [
      { q: '¿Cómo pueden ser gratis?', a: 'Como todo ocurre en tu dispositivo, no pagamos servidores para procesar documentos. Eso nos permite mantener el servicio gratuito.' },
    ],
    related: ['/firma-electronica-vs-firma-digital', '/firmar-pdf', '/crear-firma'],
  },
];

export interface Article {
  slug: string;
  title: string;
  description: string;
  h1: string;
  intro: string;
  sections: { h: string; p: string[] }[];
  faq?: QA[];
  sources?: { label: string; url: string }[];
}

const DISCLAIMER = 'Esta página es informativa y no constituye asesoría legal. Verifica la norma vigente y consulta a un abogado para casos específicos.';

export const ARTICLES: Article[] = [
  {
    slug: 'firma-electronica-colombia',
    title: 'Firma electrónica en Colombia: validez y cómo firmar gratis',
    description: '¿Es válida la firma electrónica en Colombia? Qué dicen la Ley 527 de 1999 y el Decreto 2364 de 2012, y cuándo necesitas firma digital.',
    h1: 'Firma electrónica en *Colombia*',
    intro: 'En Colombia, la firma electrónica tiene reconocimiento legal desde la Ley 527 de 1999. Te explicamos, en palabras simples, qué puedes firmar con FirmarGratis y cuándo necesitas algo más.',
    sections: [
      { h: '¿Qué dice la ley?', p: ['La Ley 527 de 1999 establece que, cuando la ley exija una firma, ese requisito se cumple con un mensaje de datos si se usa un método que identifique a la persona y que sea confiable y apropiado para el propósito del documento.', 'El Decreto 2364 de 2012 (hoy compilado en el Decreto 1074 de 2015) reglamentó la firma electrónica: acepta cualquier tecnología y permite que las partes acuerden el método de firma.'] },
      { h: 'Firma electrónica vs. firma digital en Colombia', p: ['La firma digital es una clase especial de firma electrónica que usa un certificado emitido por una entidad de certificación acreditada ante ONAC. Tiene presunciones legales más fuertes.', 'FirmarGratis no es una entidad de certificación: solo coloca tu firma manuscrita en el documento (firma electrónica simple). Suele usarse en contratos entre particulares, cartas, autorizaciones y cotizaciones, pero su aceptación depende de quien recibe el documento.'] },
      { h: '¿Cuándo no es suficiente?', p: ['Cuando una entidad o norma exige expresamente firma digital certificada (por ejemplo, algunos trámites ante entidades públicas, facturación o actos que requieren notaría). En esos casos debes usar un certificado digital.'] },
      { h: 'Consejos para reforzar tu firma', p: ['Agrega la hoja de constancia con fecha, hora y huella SHA-256. Envía el documento firmado desde tu correo o WhatsApp personal: el mensaje también sirve como prueba de quién lo envió y cuándo.'] },
    ],
    sources: [{ label: 'Ley 527 de 1999 (Función Pública)', url: 'https://www.funcionpublica.gov.co/eva/gestornormativo/norma.php?i=4276' }, { label: 'Decreto 2364 de 2012 (Función Pública)', url: 'https://www.funcionpublica.gov.co/eva/gestornormativo/norma.php?i=50583' }],
  },
  {
    slug: 'firma-electronica-mexico',
    title: 'Firma electrónica en México: validez y cómo firmar gratis',
    description: 'Validez de la firma electrónica en México según el Código de Comercio, diferencia con la e.firma del SAT y cómo firmar documentos gratis.',
    h1: 'Firma electrónica en *México*',
    intro: 'En México, el Código de Comercio reconoce la firma electrónica en los actos de comercio. Te contamos qué puedes firmar con una firma electrónica simple y cuándo necesitas la e.firma.',
    sections: [
      { h: '¿Qué dice la ley?', p: ['El Código de Comercio (artículos 89, 89 bis y 97) reconoce la firma electrónica asociada a un mensaje de datos. El artículo 89 bis impide negarle efectos jurídicos solo porque la información está en forma electrónica.', 'La ley distingue una firma electrónica «avanzada o fiable», con requisitos adicionales de control e integridad.'] },
      { h: 'Firma electrónica simple vs. e.firma', p: ['La e.firma (antes FIEL) la emite el SAT con un certificado y se usa para trámites fiscales y gubernamentales. FirmarGratis no la sustituye.', 'Para contratos privados, cartas, cotizaciones y acuerdos entre particulares, una firma electrónica simple suele ser aceptada por las partes.'] },
      { h: 'Recomendaciones', p: ['Acuerda por escrito con la otra parte que aceptan firmas electrónicas, agrega la hoja de constancia y conserva el correo o mensaje con el que enviaste el documento.'] },
    ],
    sources: [{ label: 'Código de Comercio, arts. 89-114 (Justia México)', url: 'https://mexico.justia.com/federales/codigos/codigo-de-comercio/libro-segundo/titulo-segundo/capitulo-i/' }],
  },
  {
    slug: 'firma-electronica-espana',
    title: 'Firma electrónica en España: validez según eIDAS y cómo firmar gratis',
    description: 'Validez de la firma electrónica simple en España y la UE según el Reglamento eIDAS y la Ley 6/2020. Diferencias con la firma avanzada y cualificada.',
    h1: 'Firma electrónica en *España*',
    intro: 'En España se aplica el Reglamento europeo eIDAS junto con la Ley 6/2020. Aquí tienes lo esencial sobre la firma electrónica simple.',
    sections: [
      { h: '¿Qué dice la ley?', p: ['El artículo 25.1 del Reglamento eIDAS establece que no se denegarán efectos jurídicos ni admisibilidad como prueba a una firma electrónica por el mero hecho de ser electrónica.', 'Solo la firma electrónica cualificada equivale automáticamente a la firma manuscrita. La Ley 6/2020 complementa eIDAS en España.'] },
      { h: 'Tipos de firma', p: ['Simple: como la de FirmarGratis. Avanzada: vinculada de forma única al firmante y capaz de detectar cambios. Cualificada: avanzada + certificado cualificado + dispositivo cualificado (por ejemplo, DNIe o certificado FNMT).'] },
      { h: '¿Cuándo usar cada una?', p: ['Para acuerdos privados, presupuestos, autorizaciones y documentos internos, la firma simple suele bastar. Para trámites con la Administración pública normalmente necesitarás certificado digital o Cl@ve.'] },
    ],
    sources: [{ label: 'Ley 6/2020 (BOE)', url: 'https://www.boe.es/buscar/act.php?id=BOE-A-2020-14046' }, { label: 'Reglamento (UE) 910/2014 eIDAS (EUR-Lex)', url: 'https://eur-lex.europa.eu/legal-content/ES/TXT/?uri=CELEX:32014R0910' }],
  },
  {
    slug: 'firma-electronica-vs-firma-digital',
    title: 'Firma electrónica vs. firma digital: diferencias explicadas fácil',
    description: 'Diferencia entre firma electrónica simple, avanzada y firma digital certificada, con ejemplos. Qué puedes firmar gratis y cuándo necesitas certificado.',
    h1: 'Firma electrónica vs. firma *digital*',
    intro: 'Se usan como sinónimos, pero no son lo mismo. Esta es la diferencia, sin tecnicismos.',
    sections: [
      { h: 'Firma electrónica (simple)', p: ['Cualquier forma electrónica de manifestar que aceptas un documento: tu firma dibujada sobre un PDF, tu nombre escrito, un clic en «acepto». Es lo que ofrece FirmarGratis.', 'Es válida y sirve como prueba en la mayoría de países, pero su fuerza depende del contexto y de otras pruebas (correos, mensajes, testigos).'] },
      { h: 'Firma digital (con certificado)', p: ['Usa criptografía y un certificado emitido por una entidad autorizada que confirma tu identidad. Detecta si el documento cambió después de firmado.', 'Se exige en trámites públicos, tributarios y algunos actos formales.'] },
      { h: '¿Cuál necesito?', p: ['Si es un contrato de arriendo entre particulares, una carta, una autorización o una cotización: normalmente basta la firma electrónica simple.', 'Si una entidad te pide explícitamente «firma digital», «e.firma», «certificado digital» o «firma cualificada»: necesitas un certificado.'] },
    ],
  },
].map((a) => ({ ...a, sections: [...a.sections, { h: 'Aviso', p: [DISCLAIMER] }] }));
