import { describe, expect, it } from 'vitest';
import { normalizarBase, rutaBase } from './basePath.ts';

describe('rutas con base de despliegue', () => {
  it('usa la raíz como base predeterminada y normaliza slashes', () => {
    expect(normalizarBase(undefined)).toBe('/');
    expect(normalizarBase('')).toBe('/');
    expect(normalizarBase('/BK-Stats')).toBe('/BK-Stats/');
    expect(normalizarBase('BK-Stats/')).toBe('/BK-Stats/');
  });

  it('construye rutas dentro de la base configurada', () => {
    expect(rutaBase('/BK-Stats/', '/favicon.svg')).toBe(
      '/BK-Stats/favicon.svg',
    );
    expect(rutaBase(undefined, 'assets/app.js')).toBe('/assets/app.js');
  });
});
