import type { IconName } from './icons';

export const SITE = {
  name: 'FirmarGratis',
  url: 'https://firmargratis.com',
  tagline: 'Firma tus documentos gratis, sin subir nada',
  description:
    'Firma PDF, Word e imágenes gratis desde tu celular o computador. Sin registro, sin marca de agua y sin subir tus documentos: todo pasa en tu dispositivo.',
  locale: 'es',
  themeColor: '#1D3FC4',
};

export interface Tool {
  slug: string;
  href: string;
  name: string;
  short: string;
  icon: IconName;
  group: 'firmar' | 'pdf';
}

export const TOOLS: Tool[] = [
  { slug: 'firmar-pdf', href: '/firmar-pdf', name: 'Firmar PDF', short: 'Pon tu firma en cualquier PDF', icon: 'sign', group: 'firmar' },
  { slug: 'firmar-word', href: '/firmar-word', name: 'Firmar Word', short: 'Firma un .docx y recíbelo en PDF', icon: 'word', group: 'firmar' },
  { slug: 'firmar-imagen', href: '/firmar-imagen', name: 'Firmar foto o imagen', short: 'Firma un JPG o PNG', icon: 'image', group: 'firmar' },
  { slug: 'crear-firma', href: '/crear-firma', name: 'Crear mi firma', short: 'Dibuja o escribe tu firma y descárgala', icon: 'pen', group: 'firmar' },
  { slug: 'unir-pdf', href: '/herramientas/unir-pdf', name: 'Unir PDF', short: 'Junta varios PDF en uno', icon: 'merge', group: 'pdf' },
  { slug: 'imagen-a-pdf', href: '/herramientas/imagen-a-pdf', name: 'Imagen a PDF', short: 'Convierte fotos en un PDF', icon: 'image', group: 'pdf' },
  { slug: 'escanear', href: '/herramientas/escanear-documento', name: 'Escanear con el celular', short: 'Toma fotos y crea un PDF limpio', icon: 'camera', group: 'pdf' },
  { slug: 'word-a-pdf', href: '/herramientas/word-a-pdf', name: 'Word a PDF', short: 'Convierte .docx a PDF', icon: 'file', group: 'pdf' },
  { slug: 'organizar', href: '/herramientas/organizar-pdf', name: 'Ordenar, rotar y quitar páginas', short: 'Organiza las hojas de tu PDF', icon: 'pages', group: 'pdf' },
];

export const LEGAL_PAGES = [
  { href: '/firma-electronica-colombia', name: 'Firma electrónica en Colombia' },
  { href: '/firma-electronica-mexico', name: 'Firma electrónica en México' },
  { href: '/firma-electronica-espana', name: 'Firma electrónica en España' },
  { href: '/firma-electronica-vs-firma-digital', name: 'Firma electrónica vs. digital' },
];
