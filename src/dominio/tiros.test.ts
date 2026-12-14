import { describe, expect, it } from 'vitest';
import { crearEvento } from './eventos.ts';
import type { Evento, TipoEvento } from './tipos.ts';
import { posicionMarcador, tirosPorZona } from './tiros.ts';
import { ZONAS_CANCHA } from './zonas.ts';

const partido = {
  id: 'partido',
  periodos: 4,
  equipos: [
    { id: 'local', nombre: 'Local' },
    { id: 'rival', nombre: 'Rival' },
  ] as [{ id: string; nombre: string }, { id: string; nombre: string }],
  jugadores: [
    { id: 'j1', numero: 1, nombre: 'Uno', equipoId: 'local' },
    { id: 'j2', numero: 2, nombre: 'Dos', equipoId: 'local' },
    { id: 'r1', numero: 1, nombre: 'Rival', equipoId: 'rival' },
  ],
};

let orden = 0;
function evento<T extends TipoEvento>(
  tipo: T,
  periodo: number,
  relojMs: number,
  equipoId: string,
  jugadorId: string,
  datos: Parameters<typeof crearEvento<T>>[0]['datos'],
  zona?: string,
): Evento {
  orden += 1;
  return crearEvento({
    id: `evento-${orden}`,
    partidoId: partido.id,
    periodo,
    relojMs,
    ordenCreacion: orden,
    equipoId,
    jugadorId,
    tipo,
    datos,
    zona,
  }) as Evento;
}

const tiros = [
  evento('tiro2', 1, 50_000, 'local', 'j1', { resultado: 'convertido' }, 'izq-pintura'),
  evento('tiro3', 1, 40_000, 'local', 'j1', { resultado: 'errado' }, 'izq-esquina-derecha-de-triple'),
  evento('tiro3', 2, 50_000, 'rival', 'r1', { resultado: 'convertido' }, 'der-esquina-derecha-de-triple'),
  evento('tiro2', 2, 40_000, 'local', 'j2', {}, 'izq-media-distancia-central'),
  evento('tiro2', 3, 30_000, 'local', 'j1', { resultado: 'convertido' }),
  evento('tiro2', 3, 20_000, 'local', 'j2', { resultado: 'errado' }, 'izq-ala-izquierda-de-triple'),
  evento('tiroLibre', 1, 10_000, 'local', 'j1', { resultado: 'convertido' }),
];

describe('tirosPorZona', () => {
  // En la pintura: 1/1 por 2 puntos; el triple fallado y la canasta rival se agrupan bajo la misma zona canónica.
  it('agrega intentos, aciertos, porcentaje y puntos por tiro', () => {
    const resumen = tirosPorZona(partido, tiros);

    expect(resumen.porZona['izq-pintura']).toEqual({
      intentos: 1,
      convertidos: 1,
      porcentaje: 100,
      puntos: 2,
      puntosPorTiro: 2,
    });
    expect(resumen.totales).toEqual({
      intentos: 6,
      convertidos: 3,
      porcentaje: 50,
      puntos: 7,
    });
    expect(resumen.tiros.map((tiro) => tiro.eventoId)).toEqual([
      'evento-1',
      'evento-2',
      'evento-3',
      'evento-4',
      'evento-5',
      'evento-6',
    ]);
  });

  // Los eventos de ejemplo permiten aislar equipo, jugador, clase, resultado, período y una combinación.
  it('aplica filtros individuales y combinados', () => {
    const porEquipo = tirosPorZona(partido, tiros, { equipoId: 'rival' });
    const porJugador = tirosPorZona(partido, tiros, { jugadorId: 'j1' });
    const porTipo = tirosPorZona(partido, tiros, { tipo: 'tres' });
    const porResultado = tirosPorZona(partido, tiros, { resultado: 'convertidos' });
    const errados = tirosPorZona(partido, tiros, { resultado: 'errados' });
    const partidoCompleto = tirosPorZona(partido, tiros, {
      segmento: { tipo: 'partido' },
    });
    const porPeriodo = tirosPorZona(partido, tiros, {
      segmento: { tipo: 'periodo', periodo: 2 },
    });
    const porMitad = tirosPorZona(partido, tiros, {
      segmento: { tipo: 'mitad', mitad: 1 },
    });
    const combinado = tirosPorZona(partido, tiros, {
      segmento: { tipo: 'periodo', periodo: 1 },
      equipoId: 'local',
      jugadorId: 'j1',
      tipo: 'dos',
      resultado: 'convertidos',
    });

    expect(porEquipo.totales.intentos).toBe(1);
    expect(porJugador.totales.intentos).toBe(3);
    expect(porTipo.totales.intentos).toBe(2);
    expect(porResultado.totales.convertidos).toBe(3);
    expect(porResultado.pendientes).toBe(0);
    expect(errados.totales.intentos).toBe(2);
    expect(partidoCompleto.totales.intentos).toBe(6);
    expect(porPeriodo.totales.intentos).toBe(2);
    expect(porMitad.totales.intentos).toBe(4);
    expect(combinado.totales).toEqual({
      intentos: 1,
      convertidos: 1,
      porcentaje: 100,
      puntos: 2,
    });
  });

  // Las mitades se suman sin prórroga, mientras partido incluye todas las zonas y también los tiros sin zona.
  it('suma períodos al total del partido y deja los tiros libres fuera del mapa', () => {
    const partidoCompleto = tirosPorZona(partido, tiros);
    const porPeriodo = [1, 2, 3, 4].map((periodo) =>
      tirosPorZona(partido, tiros, {
        segmento: { tipo: 'periodo', periodo },
      }),
    );

    expect(porPeriodo.reduce((suma, actual) => suma + actual.totales.intentos, 0))
      .toBe(partidoCompleto.totales.intentos);
    expect(partidoCompleto.tiros).toHaveLength(6);
    expect(partidoCompleto.sinZona).toEqual({ intentos: 1, convertidos: 1 });
    expect(partidoCompleto.pendientes).toBe(1);
    expect(partidoCompleto.tiros.find((tiro) => tiro.eventoId === 'evento-5')?.zonaId)
      .toBeNull();
    expect(Object.keys(partidoCompleto.porZona)).not.toContain('');
    expect(partidoCompleto.porZona['izq-media-distancia-central']?.intentos)
      .toBe(1);
  });

  // Un tiro de dos en triple es una inconsistencia, pero sigue formando parte del conteo de la zona.
  it('detecta inconsistencias e incluye esos tiros en las estadísticas', () => {
    const resumen = tirosPorZona(partido, tiros);
    const inconsistente = resumen.tiros.find((tiro) => tiro.eventoId === 'evento-6')!;

    expect(resumen.inconsistencias).toEqual(['evento-6']);
    expect(resumen.porZona[inconsistente.zonaId!]?.intentos).toBe(1);
    expect(resumen.porZona[inconsistente.zonaId!]?.convertidos).toBe(0);
  });

  // Las dos esquinas-derechas son el mismo lugar canónico al reflejar la mitad derecha sobre la izquierda.
  it('normaliza mitades opuestas bajo la misma zona canónica', () => {
    const resumen = tirosPorZona(partido, tiros);

    expect(
      resumen.porZonaNormalizada['esquina-derecha-de-triple'],
    ).toEqual({
      intentos: 2,
      convertidos: 1,
      porcentaje: 50,
      puntos: 3,
      puntosPorTiro: 1.5,
    });
  });

  it('posiciona marcadores de forma determinista, dentro de la caja y sin repeticiones en 50 ids', () => {
    const zona = ZONAS_CANCHA[0]!;
    const posiciones = Array.from({ length: 50 }, (_, indice) =>
      posicionMarcador(`evento-${indice}`, zona.id),
    );
    const claves = posiciones.map(({ x, y }) => `${x},${y}`);

    expect(posicionMarcador('evento-7', zona.id)).toEqual(
      posicionMarcador('evento-7', zona.id),
    );
    expect(new Set(claves).size).toBe(50);
    for (const posicion of posiciones) {
      expect(posicion.x).toBeGreaterThanOrEqual(zona.dispersion.x);
      expect(posicion.x).toBeLessThanOrEqual(
        zona.dispersion.x + zona.dispersion.ancho,
      );
      expect(posicion.y).toBeGreaterThanOrEqual(zona.dispersion.y);
      expect(posicion.y).toBeLessThanOrEqual(
        zona.dispersion.y + zona.dispersion.alto,
      );
    }
  });

  it('rechaza una zona desconocida al pedir una posición', () => {
    expect(() => posicionMarcador('evento-1', 'zona-inexistente')).toThrow(
      RangeError,
    );
  });
});

describe('sincronización de zonas de cancha', () => {
  // Estos ids corresponden a los 12 paths de cancha, duplicados por cada mitad.
  it('mantiene exactamente los ids históricos usados por CanchaZonas', () => {
    const nombres = [
      'zona-restringida',
      'pintura',
      'tiro-libre-codo',
      'media-distancia-izquierda',
      'media-distancia-central',
      'media-distancia-derecha',
      'esquina-izquierda-de-triple',
      'esquina-derecha-de-triple',
      'ala-izquierda-de-triple',
      'tope-del-arco-de-triple',
      'ala-derecha-de-triple',
      'fuera-de-cancha-lateral',
    ];
    const idsEsperados = nombres.flatMap((nombre) => [
      `izq-${nombre}`,
      `der-${nombre}`,
    ]);

    expect(ZONAS_CANCHA.map((zona) => zona.id)).toEqual(idsEsperados);
  });
});
