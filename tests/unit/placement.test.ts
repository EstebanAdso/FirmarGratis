import { describe, it, expect } from 'vitest';
import { displayToPdf, displaySize, imageAnchor, clampItem } from '../../src/app/lib/placement';

const box = { x: 0, y: 0, width: 600, height: 800 };

describe('conversión pantalla → PDF', () => {
  it('rotación 0: esquina superior izquierda = (0, alto)', () => {
    expect(displayToPdf(0, 0, box, 0)).toEqual({ x: 0, y: 800 });
    expect(displayToPdf(600, 800, box, 0)).toEqual({ x: 600, y: 0 });
  });
  it('rotación 90: la esquina superior izquierda visible es el origen PDF', () => {
    expect(displaySize(box, 90)).toEqual({ w: 800, h: 600 });
    expect(displayToPdf(0, 0, box, 90)).toEqual({ x: 0, y: 0 });
    expect(displayToPdf(800, 0, box, 90)).toEqual({ x: 0, y: 800 });
    expect(displayToPdf(0, 600, box, 90)).toEqual({ x: 600, y: 0 });
  });
  it('rotación 180 y 270', () => {
    expect(displayToPdf(0, 0, box, 180)).toEqual({ x: 600, y: 0 });
    expect(displayToPdf(0, 0, box, 270)).toEqual({ x: 600, y: 800 });
    expect(displayToPdf(0, 0, box, -90)).toEqual({ x: 600, y: 800 });
  });
  it('respeta CropBox desplazado', () => {
    expect(displayToPdf(0, 0, { x: 10, y: 20, width: 100, height: 200 }, 0)).toEqual({ x: 10, y: 220 });
  });
  it('ancla de imagen y tamaño en puntos', () => {
    const a = imageAnchor({ x: 0.5, y: 0.5, w: 0.25, h: 0.1 }, box, 0);
    expect(a).toEqual({ x: 300, y: 800 - 0.6 * 800, width: 150, height: 80, rotate: 0 });
    const r = imageAnchor({ x: 0, y: 0, w: 0.5, h: 0.5 }, box, 90);
    expect(r.width).toBe(400);
    expect(r.height).toBe(300);
    expect(r.rotate).toBe(90);
  });
  it('clampItem mantiene el elemento dentro de la página', () => {
    const c = clampItem({ x: 0.95, y: -0.3, w: 0.2, h: 0.1 });
    expect(c.x).toBeCloseTo(0.8);
    expect(c.y).toBe(0);
  });
});
