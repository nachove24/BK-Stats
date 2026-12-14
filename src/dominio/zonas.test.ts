import { describe, expect, it } from 'vitest';
import { TRANSFORMACION_NORMALIZACION_ZONA, ZONAS_CANCHA } from './zonas.ts';

describe('metadatos de zonas', () => {
  it('refleja la mitad derecha alrededor del centro de la cancha', () => {
    const izquierda = ZONAS_CANCHA.find(
      (zona) => zona.id === 'izq-esquina-derecha-de-triple',
    )!;
    const derecha = ZONAS_CANCHA.find(
      (zona) => zona.id === 'der-esquina-derecha-de-triple',
    )!;

    expect(derecha.referencia).toEqual({
      x: 900 - izquierda.referencia.x,
      y: izquierda.referencia.y,
    });
    expect(derecha.dispersion).toEqual({
      ...izquierda.dispersion,
      x: 900 - izquierda.dispersion.x - izquierda.dispersion.ancho,
    });
    expect(TRANSFORMACION_NORMALIZACION_ZONA).toContain('900 - x');
  });
});
