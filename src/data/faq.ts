export interface QA { q: string; a: string }

export const HOME_FAQ: QA[] = [
  { q: '¿De verdad es gratis?', a: 'Sí. Firmar, crear tu firma y usar todas las herramientas es gratis, sin registro, sin límite de documentos y sin marca de agua.' },
  { q: '¿Mis documentos se suben a internet?', a: 'No. Tu documento se abre y se firma dentro de tu navegador, en tu propio celular o computador. No lo enviamos a ningún servidor; por eso, una vez cargada la página, puedes firmar incluso sin conexión.' },
  { q: '¿La firma tiene validez legal?', a: 'Es una firma electrónica simple. En Colombia (Ley 527 de 1999), México (Código de Comercio) y España y la Unión Europea (Reglamento eIDAS) no se le puede negar validez solo por ser electrónica, y sirve como prueba. Su aceptación depende del trámite y de quien recibe el documento: FirmarGratis no verifica identidades ni garantiza que un documento sea aceptado. Si te piden firma digital con certificado (por ejemplo, ante entidades públicas o notarías), esta herramienta no es suficiente.' },
  { q: '¿FirmarGratis es una firma digital certificada?', a: 'No. Es una herramienta para poner tu firma manuscrita en un documento. No somos entidad de certificación ni emitimos certificados digitales. Para firma digital necesitas un certificado de una entidad autorizada en tu país.' },
  { q: '¿Puedo firmar un Word?', a: 'Sí. Sube tu archivo .docx, lo convertimos a PDF en tu dispositivo, firmas y descargas el PDF firmado.' },
  { q: '¿Funciona en mi celular?', a: 'Sí, en Android y iPhone, desde el navegador. También puedes instalarla como aplicación para abrirla desde tu pantalla de inicio.' },
  { q: '¿Dónde quedan guardadas mis firmas?', a: 'Solo en tu dispositivo, si eliges guardarlas. Puedes borrarlas cuando quieras desde la ventana de firma.' },
];
