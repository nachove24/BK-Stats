import { describe, expect, it } from 'vitest';
import type { SerieMarcador } from '../dominio/serieMarcador.ts';
import {
  calcularCoordenadasSerie,
  calcularEscalaEje,
  extenderSerieHastaActualidad,
  rangoSegmentoEnSerie,
} from './graficosResumen.ts';
import {
  sanearNombreImagen,
  serializarSVGParaPNG,
} from './exportacionImagen.ts';
import {
  escalaColorPorcentaje,
  obtenerZonasMapa,
} from './mapaTiros.ts';

const serie: SerieMarcador = {
  puntos: [
    {
      tiempoMs: 0,
      periodo: 1,
      relojMs: 600_000,
      puntosLocal: 0,
      puntosRival: 0,
      diferencia: 0,
      eventoId: null,
    },
    {
      tiempoMs: 1_200_000,
      periodo: 3,
      relojMs: 600_000,
      puntosLocal: 10,
      puntosRival: 12,
      diferencia: -2,
      eventoId: 'e1',
    },
  ],
  limitesPeriodos: [
    { periodo: 1, inicioMs: 0, finMs: 600_000 },
    { periodo: 2, inicioMs: 600_000, finMs: 1_200_000 },
    { periodo: 3, inicioMs: 1_200_000, finMs: 1_800_000 },
    { periodo: 4, inicioMs: 1_800_000, finMs: 2_400_000 },
    { periodo: 5, inicioMs: 2_400_000, finMs: 2_700_000 },
  ],
  tiempoActualMs: 2_550_000,
};

describe('utilidades de mapa y gráficos del resumen', () => {
  // La escala recorre rojo-ámbar-verde, incluyendo límites exactos y el tono neutro sin intentos.
  it('mapea extremos, valores intermedios y zonas vacías a colores', () => {
    expect(escalaColorPorcentaje(0, 1)).toBe('#dc2626');
    expect(escalaColorPorcentaje(50, 2)).toBe('#f59e0b');
    expect(escalaColorPorcentaje(100, 1)).toBe('#16a34a');
    expect(escalaColorPorcentaje(25, 1)).not.toBe(escalaColorPorcentaje(75, 1));
    expect(escalaColorPorcentaje(100, 0)).toBe('#e2e8f0');
  });

  // El mapa completo separa las mitades; la cancha normalizada agrupa cada par bajo una zona canónica.
  it('arma filas por zona real o agrupada para media cancha', () => {
    const completa = obtenerZonasMapa({}, false);
    const media = obtenerZonasMapa({}, true);
    expect(completa).toHaveLength(24);
    expect(completa[0]?.etiqueta).toContain('Izq -');
    expect(completa[1]?.etiqueta).toContain('Der -');
    expect(media).toHaveLength(12);
    expect(media[0]?.etiqueta).not.toContain('Izq -');
  });

  // La escala incluye cero, conserva valores negativos y produce un intervalo legible para datos vacíos.
  it('calcula rangos y ticks para diferencias negativas, ceros y un único dato', () => {
    const negativa = calcularEscalaEje([-7, -2, 0]);
    const vacia = calcularEscalaEje([]);
    const unPunto = calcularEscalaEje([3]);

    expect(negativa.minimo).toBeLessThan(-7);
    expect(negativa.maximo).toBeGreaterThanOrEqual(0);
    expect(negativa.ticks).toContain(0);
    expect(vacia).toMatchObject({ minimo: 0, maximo: 1 });
    expect(unPunto.minimo).toBe(0);
    expect(unPunto.maximo).toBeGreaterThanOrEqual(3);
    expect(unPunto.ticks.length).toBeGreaterThan(1);
  });

  // Los límites de Q3 y de la prórroga se convierten en coordenadas; la región del período 5 usa su tramo real.
  it('posiciona la serie en los límites de período y en prórroga', () => {
    const coordenadas = calcularCoordenadasSerie(serie, 900, 330);
    const q3 = coordenadas.limites.find((limite) => limite.periodo === 3)!;
    const prorroga = coordenadas.limites.find((limite) => limite.periodo === 5)!;
    const rango = rangoSegmentoEnSerie(
      { tipo: 'periodo', periodo: 5 },
      serie,
    );

    expect(q3.xInicio).toBeCloseTo(44 + (1_200_000 / 2_700_000) * 842);
    expect(prorroga.xFin).toBeCloseTo(900 - 14);
    expect(rango).toEqual({ inicioMs: 2_400_000, finMs: 2_700_000 });
    expect(coordenadas.puntos[1]?.y).toBeGreaterThan(0);
  });

  // Un punto final sin anotación extiende el marcador más reciente hasta el reloj actual.
  it('extiende la serie hasta el instante actual sin alterar el marcador', () => {
    const extendida = extenderSerieHastaActualidad(serie);
    expect(extendida.puntos).toHaveLength(3);
    expect(extendida.puntos[2]).toMatchObject({
      tiempoMs: 2_550_000,
      puntosLocal: 10,
      puntosRival: 12,
      eventoId: null,
    });
  });

  // El SVG queda autocontenido para el canvas, con dimensiones de salida, estilos y nombre ASCII saneado.
  it('serializa SVG con estilo y dimensiones y sanea el nombre del archivo', () => {
    const svg = serializarSVGParaPNG(
      '<svg viewBox="0 0 300 150"><circle cx="2" cy="2" r="1"/></svg>',
      600,
      300,
      '.grafico { fill: red; }',
    );
    expect(svg).toContain('width="600" height="300"');
    expect(svg).toContain('<style><![CDATA[.grafico { fill: red; }]]></style>');
    expect(svg).toContain('xmlns="http://www.w3.org/2000/svg"');
    expect(sanearNombreImagen('Ñandú & Local')).toBe('nandu-local');
    expect(sanearNombreImagen('***')).toBe('grafico');
  });
});
