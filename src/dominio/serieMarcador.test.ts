import { describe, expect, it } from 'vitest';
import { crearEvento } from './eventos.ts';
import { calcularEstadisticas } from './estadisticas.ts';
import { serieMarcador } from './serieMarcador.ts';
import type { Evento, TipoEvento } from './tipos.ts';

const partido = {
  id: 'partido',
  periodos: 4,
  equipos: [
    { id: 'local', nombre: 'Local' },
    { id: 'rival', nombre: 'Rival' },
  ] as [{ id: string; nombre: string }, { id: string; nombre: string }],
  jugadores: [
    { id: 'j1', numero: 1, nombre: 'Uno', equipoId: 'local' },
    { id: 'r1', numero: 1, nombre: 'Rival', equipoId: 'rival' },
  ],
};

const config = {
  duracionPeriodoMs: 600_000,
  periodosRegulares: 4,
  duracionProrrogaMs: 300_000,
};
let orden = 0;
function evento<T extends TipoEvento>(
  tipo: T,
  periodo: number,
  relojMs: number,
  equipoId: string,
  jugadorId: string,
  datos: Parameters<typeof crearEvento<T>>[0]['datos'],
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
  }) as Evento;
}

function reloj(
  periodo: number,
  restanteBaseMs: number,
  ahora = 0,
  corriendo = false,
  instanteInicioMs: number | null = null,
) {
  return {
    config,
    periodo,
    restanteBaseMs,
    corriendo,
    instanteInicioMs,
    ahora,
  };
}

describe('serieMarcador', () => {
  // Q1 dura 10 minutos y Q5 dura 5: un punto a 9:00 precede a dos puntos en la prórroga.
  it('ordena puntos y usa la duración real de la prórroga', () => {
    const eventos = [
      evento('tiro2', 1, 540_000, 'local', 'j1', { resultado: 'convertido' }),
      evento('tiroLibre', 5, 120_000, 'rival', 'r1', { resultado: 'convertido' }),
      evento('tiro3', 5, 100_000, 'local', 'j1', { resultado: 'convertido' }),
    ];
    const serie = serieMarcador(
      partido,
      eventos,
      reloj(5, 90_000, 0),
    );

    expect(serie.puntos.map((punto) => punto.tiempoMs)).toEqual([
      0,
      60_000,
      2_580_000,
      2_600_000,
    ]);
    expect(serie.puntos.at(-1)).toMatchObject({
      puntosLocal: 5,
      puntosRival: 1,
      diferencia: 4,
    });
    expect(serie.puntos.at(-1)?.diferencia).toBe(
      serie.puntos.at(-1)!.puntosLocal - serie.puntos.at(-1)!.puntosRival,
    );
    expect(serie.limitesPeriodos[4]).toEqual({
      periodo: 5,
      inicioMs: 2_400_000,
      finMs: 2_700_000,
    });
    expect(serie.tiempoActualMs).toBe(2_610_000);
    expect(serie.puntos.map((punto) => punto.tiempoMs)).toEqual(
      [...serie.puntos.map((punto) => punto.tiempoMs)].sort((a, b) => a - b),
    );
    expect(serie.puntos.at(-1)?.puntosLocal).toBe(
      calcularEstadisticas(partido, eventos).marcador.local,
    );
    expect(serie.puntos.at(-1)?.puntosRival).toBe(
      calcularEstadisticas(partido, eventos).marcador.rival,
    );
  });

  // El período 2 lleva 2:01 transcurridos: 2:00 guardados y 1 s desde el inicio de marcha.
  it('calcula el transcurrido actual en forma pura usando el ahora recibido', () => {
    const serie = serieMarcador(
      partido,
      [],
      reloj(2, 480_000, 6_000, true, 5_000),
    );

    expect(serie.tiempoActualMs).toBe(721_000);
  });

  it('devuelve solo el marcador inicial si no hubo puntos', () => {
    const eventoSinPuntos = evento(
      'tiro2',
      1,
      500_000,
      'local',
      'j1',
      { resultado: 'errado' },
    );
    const serie = serieMarcador(
      partido,
      [eventoSinPuntos],
      reloj(1, config.duracionPeriodoMs),
    );

    expect(serie.puntos).toEqual([
      {
        tiempoMs: 0,
        periodo: 1,
        relojMs: config.duracionPeriodoMs,
        puntosLocal: 0,
        puntosRival: 0,
        diferencia: 0,
        eventoId: null,
      },
    ]);
  });
});
