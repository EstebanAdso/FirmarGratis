import { describe, it, expect } from 'vitest';
import { classify } from '../../src/app/lib/fields';

// Frases reales de un poder para asamblea de copropietarios
describe('inferir para qué es cada raya', () => {
  it('nombre, cédula y ciudad de expedición', () => {
    expect(classify('Yo', 'identificado(a) con C.C. #', '', false, 30).kind).toBe('nombre');
    expect(classify('Yo identificado(a) con C.C. #', '', '', false, 20).kind).toBe('cedula');
    expect(classify('de', 'en mi calidad de', '', false, 15, 'cedula').kind).toBe('ciudad');
    expect(classify('confiero poder a', '', '', false, 30).kind).toBe('nombre');
    expect(classify('Cédula de ciudadanía No.', '', '', false, 20).kind).toBe('cedula');
  });
  it('números, días y fechas', () => {
    expect(classify('en mi calidad de Propietario(a) del LOCAL #', 'del CENTRO', '', false, 10).kind).toBe('numero');
    expect(classify('Para constancia se firma a los', 'días del mes de diciembre', '', false, 7).kind).toBe('dia');
    expect(classify('Fecha:', '', '', false, 12).kind).toBe('fecha');
    expect(classify('Teléfono', '', '', false, 12).kind).toBe('numero');
  });
  it('líneas de firma con el rol debajo', () => {
    const a = classify('', '', 'Propietario C.C. #', true, 30);
    expect(a.type).toBe('signature');
    expect(a.label).toMatch(/Propietario/);
    expect(classify('', '', 'Apoderado C.C.#', true, 26).type).toBe('signature');
    expect(classify('Firma:', '', '', false, 20).type).toBe('signature');
    expect(classify('', '', 'Firma del arrendatario', true, 25).type).toBe('signature');
  });
  it('una raya corta suelta sin rol debajo no es firma', () => {
    expect(classify('', '', '', true, 6).type).toBe('text');
  });
  it('texto genérico usa las últimas palabras como pista', () => {
    const c = classify('en su condición de', '', '', false, 20);
    expect(c.kind).toBe('texto');
    expect(c.label).toMatch(/condición de$/i);
  });
});
