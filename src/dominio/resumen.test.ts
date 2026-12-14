import { describe, expect, it } from 'vitest';
import { EQUIPO_PROPIO_ID, EQUIPO_RIVAL_ID, PARTIDO_PRUEBA } from '../datosPrueba.ts';
import type { Reloj } from './reloj.ts';
import { calcularResumenSegmento, listarSegmentosDisponibles } from './resumen.ts';
import type {
  DatosEventoPorTipo,
  EstadoEvento,
  EventoBase,
  TipoEvento,
} from './tipos.ts';

const DURACION_PERIODO = 60_000;
const CONFIG_RELOJ = {
  duracionPeriodoMs: DURACION_PERIODO,
  periodosRegulares: 4,
  duracionProrrogaMs: 30_000,
};
let siguienteEvento = 0;

function crearEvento<T extends TipoEvento>(
  tipo: T,
  periodo: number,
  relojMs: number,
  datos: DatosEventoPorTipo[T],
  opciones: {
    equipoId?: string;
    jugadorId?: string;
    estado?: EstadoEvento;
    faltan?: string[];
  } = {},
): EventoBase<T> {
  siguienteEvento += 1;
  return {
    id: `evento-${siguienteEvento}`,
    partidoId: PARTIDO_PRUEBA.id,
    periodo,
    relojMs,
    ordenCreacion: siguienteEvento,
    equipoId: opciones.equipoId,
    jugadorId: opciones.jugadorId,
    tipo,
    datos,
    estado: opciones.estado ?? 'completo',
    faltan: opciones.faltan ?? [],
  };
}

function crearReloj(
  periodo: number,
  restanteBaseMs: number,
  corriendo = false,
  instanteInicioMs: number | null = null,
): Reloj {
  return {
    config: CONFIG_RELOJ,
    periodo,
    restanteBaseMs,
    corriendo,
    instanteInicioMs,
  };
}

function statsJugador(
  resumen: ReturnType<typeof calcularResumenSegmento>,
  jugadorId: string,
) {
  return resumen.jugadores.find((actual) => actual.jugadorId === jugadorId)!;
}

function statsEquipo(
  resumen: ReturnType<typeof calcularResumenSegmento>,
  equipoId: string,
) {
  return resumen.equipos.find((actual) => actual.equipoId === equipoId)!;
}

function segmentoPeriodo(periodo: number) {
  return { tipo: 'periodo' as const, periodo };
}

describe('calcularResumenSegmento', () => {
  // Q1 a Q4 incluyen tiros, rebotes, asistencia, pérdida y sustituciones; sus sumas deben cerrar.
  it('mantiene aditividad de conteos, minutos y +/- entre períodos, mitades y partido', () => {
    const eventos = [
      crearEvento('tiro2', 1, 50_000, { resultado: 'convertido' }, {
        equipoId: EQUIPO_PROPIO_ID,
        jugadorId: 'p4',
      }),
      crearEvento('rebote', 1, 40_000, { tipo: 'defensivo' }, {
        equipoId: EQUIPO_PROPIO_ID,
        jugadorId: 'p5',
      }),
      crearEvento('sustitucion', 1, 0, { sale: 'p4', entra: 'p12' }, {
        equipoId: EQUIPO_PROPIO_ID,
      }),
      crearEvento('tiro3', 2, 55_000, {
        resultado: 'convertido',
        asistenciaJugadorId: 'p7',
      }, {
        equipoId: EQUIPO_PROPIO_ID,
        jugadorId: 'p12',
      }),
      crearEvento('sustitucion', 2, 30_000, { sale: 'p5', entra: 'p4' }, {
        equipoId: EQUIPO_PROPIO_ID,
      }),
      crearEvento('tiro2', 3, 40_000, { resultado: 'convertido' }, {
        equipoId: EQUIPO_RIVAL_ID,
        jugadorId: 'r4',
      }),
      crearEvento('perdida', 3, 20_000, { tipo: 'pasos' }, {
        equipoId: EQUIPO_PROPIO_ID,
        jugadorId: 'p12',
      }),
      crearEvento('tiroLibre', 4, 10_000, { resultado: 'convertido' }, {
        equipoId: EQUIPO_PROPIO_ID,
        jugadorId: 'p4',
      }),
    ];
    const reloj = crearReloj(4, 0);
    const porPeriodo = [1, 2, 3, 4].map((periodo) =>
      calcularResumenSegmento(
        PARTIDO_PRUEBA,
        eventos,
        segmentoPeriodo(periodo),
        reloj,
        0,
      ),
    );
    const mitad1 = calcularResumenSegmento(
      PARTIDO_PRUEBA,
      eventos,
      { tipo: 'mitad', mitad: 1 },
      reloj,
      0,
    );
    const mitad2 = calcularResumenSegmento(
      PARTIDO_PRUEBA,
      eventos,
      { tipo: 'mitad', mitad: 2 },
      reloj,
      0,
    );
    const partido = calcularResumenSegmento(
      PARTIDO_PRUEBA,
      eventos,
      { tipo: 'partido' },
      reloj,
      0,
    );
    const camposConteo: (keyof ReturnType<typeof statsJugador>)[] = [
      'puntos',
      'asistencias',
      'robos',
      'tapones',
      'perdidas',
      'faltasCometidas',
      'minutosMs',
      'masMenos',
    ];
    const camposTiro = ['tiros2', 'tiros3', 'tirosCampo', 'tirosLibres'] as const;
    const jugadoresIds = partido.jugadores.map((actual) => actual.jugadorId);

    for (const id of jugadoresIds) {
      const total = statsJugador(partido, id);
      const primero = statsJugador(mitad1, id);
      const segundo = statsJugador(mitad2, id);
      for (const campo of camposConteo) {
        expect(primero[campo]).toBe(
          statsJugador(porPeriodo[0]!, id)[campo] as number +
            (statsJugador(porPeriodo[1]!, id)[campo] as number),
        );
        expect(segundo[campo]).toBe(
          statsJugador(porPeriodo[2]!, id)[campo] as number +
            (statsJugador(porPeriodo[3]!, id)[campo] as number),
        );
        expect(total[campo]).toBe(
          porPeriodo.reduce(
            (suma, resumen) =>
              suma + (statsJugador(resumen, id)[campo] as number),
            0,
          ),
        );
      }
      for (const campo of camposTiro) {
        for (const propiedad of ['intentos', 'convertidos'] as const) {
          expect(primero[campo][propiedad]).toBe(
            statsJugador(porPeriodo[0]!, id)[campo][propiedad] +
              statsJugador(porPeriodo[1]!, id)[campo][propiedad],
          );
          expect(segundo[campo][propiedad]).toBe(
            statsJugador(porPeriodo[2]!, id)[campo][propiedad] +
              statsJugador(porPeriodo[3]!, id)[campo][propiedad],
          );
          expect(total[campo][propiedad]).toBe(
            porPeriodo.reduce(
              (suma, resumen) => suma + statsJugador(resumen, id)[campo][propiedad],
              0,
            ),
          );
        }
      }
      for (const tipo of ['ofensivos', 'defensivos', 'total'] as const) {
        expect(total.rebotes[tipo]).toBe(
          porPeriodo.reduce(
            (suma, resumen) => suma + statsJugador(resumen, id).rebotes[tipo],
            0,
          ),
        );
      }
    }

    for (const equipoId of [EQUIPO_PROPIO_ID, EQUIPO_RIVAL_ID]) {
      expect(statsEquipo(partido, equipoId).puntos).toBe(
        porPeriodo.reduce(
          (suma, resumen) => suma + statsEquipo(resumen, equipoId).puntos,
          0,
        ),
      );
      expect(statsEquipo(mitad1, equipoId).puntos).toBe(
        statsEquipo(porPeriodo[0]!, equipoId).puntos +
          statsEquipo(porPeriodo[1]!, equipoId).puntos,
      );
      expect(statsEquipo(mitad2, equipoId).puntos).toBe(
        statsEquipo(porPeriodo[2]!, equipoId).puntos +
          statsEquipo(porPeriodo[3]!, equipoId).puntos,
      );
    }
  });

  // La sustitución de Q1 a reloj 0 afecta Q2, nunca los minutos ya jugados en Q1.
  it('aplica una sustitución al límite entre períodos desde el comienzo de Q2', () => {
    const sustitucion = crearEvento(
      'sustitucion',
      1,
      0,
      { sale: 'p4', entra: 'p12' },
      { equipoId: EQUIPO_PROPIO_ID },
    );
    const reloj = crearReloj(2, 0);
    const q1 = calcularResumenSegmento(
      PARTIDO_PRUEBA,
      [sustitucion],
      segmentoPeriodo(1),
      reloj,
      0,
    );
    const q2 = calcularResumenSegmento(
      PARTIDO_PRUEBA,
      [sustitucion],
      segmentoPeriodo(2),
      reloj,
      0,
    );

    expect(statsJugador(q1, 'p4').minutosMs).toBe(DURACION_PERIODO);
    expect(statsJugador(q1, 'p12').minutosMs).toBe(0);
    expect(statsJugador(q2, 'p4').minutosMs).toBe(0);
    expect(statsJugador(q2, 'p12').minutosMs).toBe(DURACION_PERIODO);
  });

  // Q1 termina completo; p5 sale exactamente al inicio de Q2 y no acumula tiempo allí.
  it('da cero minutos en Q2 al jugador que sale antes de ese período', () => {
    const sustitucion = crearEvento(
      'sustitucion',
      2,
      DURACION_PERIODO,
      { sale: 'p5', entra: 'p12' },
      { equipoId: EQUIPO_PROPIO_ID },
    );
    const reloj = crearReloj(2, 0);
    const q1 = calcularResumenSegmento(
      PARTIDO_PRUEBA,
      [sustitucion],
      segmentoPeriodo(1),
      reloj,
      0,
    );
    const q2 = calcularResumenSegmento(
      PARTIDO_PRUEBA,
      [sustitucion],
      segmentoPeriodo(2),
      reloj,
      0,
    );

    expect(statsJugador(q1, 'p5').minutosMs).toBe(DURACION_PERIODO);
    expect(statsJugador(q2, 'p5').minutosMs).toBe(0);
    expect(statsJugador(q2, 'p12').minutosMs).toBe(DURACION_PERIODO);
  });

  // p4 participa en una canasta antes de salir; las canastas posteriores no alteran su +/-.
  it('limita el +/- del jugador a los puntos anotados mientras estuvo en pista', () => {
    const eventos = [
      crearEvento('tiro2', 1, 50_000, { resultado: 'convertido' }, {
        equipoId: EQUIPO_PROPIO_ID,
        jugadorId: 'p4',
      }),
      crearEvento('sustitucion', 1, 40_000, { sale: 'p4', entra: 'p12' }, {
        equipoId: EQUIPO_PROPIO_ID,
      }),
      crearEvento('tiro3', 1, 30_000, { resultado: 'convertido' }, {
        equipoId: EQUIPO_PROPIO_ID,
        jugadorId: 'p12',
      }),
      crearEvento('tiro2', 1, 20_000, { resultado: 'convertido' }, {
        equipoId: EQUIPO_RIVAL_ID,
        jugadorId: 'r4',
      }),
    ];
    const q1 = calcularResumenSegmento(
      PARTIDO_PRUEBA,
      eventos,
      segmentoPeriodo(1),
      crearReloj(1, 0),
      0,
    );

    expect(statsJugador(q1, 'p4').masMenos).toBe(2);
    expect(statsJugador(q1, 'p12').masMenos).toBe(1);
  });

  // Reloj en marcha: 40 s restantes menos 10 s transcurridos desde la marca inicial.
  it('usa el tiempo restante real del período en curso', () => {
    const reloj = crearReloj(2, 40_000, true, 1_000);
    const partido = calcularResumenSegmento(
      PARTIDO_PRUEBA,
      [],
      { tipo: 'partido' },
      reloj,
      11_000,
    );

    expect(statsJugador(partido, 'p4').minutosMs).toBe(
      DURACION_PERIODO + 30_000,
    );
    expect(statsJugador(partido, 'p12').minutosMs).toBe(0);
  });

  // Un partido recién iniciado no tiene acciones: se devuelven jugadores y ceros, sin NaN.
  it('incluye a todos los jugadores con estadísticas en cero en un segmento vacío', () => {
    const resumen = calcularResumenSegmento(
      PARTIDO_PRUEBA,
      [],
      segmentoPeriodo(1),
      crearReloj(1, DURACION_PERIODO),
      0,
    );

    expect(resumen.jugadores).toHaveLength(PARTIDO_PRUEBA.jugadores.length);
    expect(resumen.jugadores.every((actual) => actual.puntos === 0)).toBe(true);
    expect(resumen.jugadores.every((actual) => actual.minutosMs === 0)).toBe(true);
    expect(resumen.equipos.every((actual) => actual.eficienciaOfensiva === 0)).toBe(
      true,
    );
  });

  // 2PM=1, 3PM=1/2, FGM=2/3 y TL=1/2: eFG=(2+0,5)/3; TS=6/(2×(3+0,44×2)).
  it('calcula porcentajes de tiro, eFG% y TS% y evita NaN con cero intentos', () => {
    const eventos = [
      crearEvento('tiro2', 1, 50_000, { resultado: 'convertido' }, {
        equipoId: EQUIPO_PROPIO_ID,
        jugadorId: 'p4',
      }),
      crearEvento('tiro3', 1, 40_000, { resultado: 'convertido' }, {
        equipoId: EQUIPO_PROPIO_ID,
        jugadorId: 'p4',
      }),
      crearEvento('tiro3', 1, 30_000, {
        resultado: 'errado',
        rebote: {
          tipo: 'defensivo',
          equipoId: EQUIPO_RIVAL_ID,
          jugadorId: 'r4',
        },
      }, {
        equipoId: EQUIPO_PROPIO_ID,
        jugadorId: 'p4',
      }),
      crearEvento('tiroLibre', 1, 20_000, { resultado: 'convertido' }, {
        equipoId: EQUIPO_PROPIO_ID,
        jugadorId: 'p4',
      }),
      crearEvento('tiroLibre', 1, 10_000, {
        resultado: 'errado',
        sinRebote: true,
      }, {
        equipoId: EQUIPO_PROPIO_ID,
        jugadorId: 'p4',
      }),
    ];
    const resumen = calcularResumenSegmento(
      PARTIDO_PRUEBA,
      eventos,
      segmentoPeriodo(1),
      crearReloj(1, 0),
      0,
    );
    const anotador = statsJugador(resumen, 'p4');
    const sinTiros = statsJugador(resumen, 'p5');

    expect(anotador.tiros2).toEqual({
      intentos: 1,
      convertidos: 1,
      porcentaje: 100,
    });
    expect(anotador.tiros3.porcentaje).toBe(50);
    expect(anotador.tirosCampo.porcentaje).toBeCloseTo((2 / 3) * 100);
    expect(anotador.tirosLibres.porcentaje).toBe(50);
    expect(anotador.efgPorcentaje).toBeCloseTo((2.5 / 3) * 100);
    expect(anotador.tsPorcentaje).toBeCloseTo((6 / (2 * (3 + 0.44 * 2))) * 100);
    expect(sinTiros.tirosCampo.porcentaje).toBe(0);
    expect(sinTiros.efgPorcentaje).toBe(0);
    expect(sinTiros.tsPorcentaje).toBe(0);
  });

  // Own: 2 FGA + 0,44 TL - 1 ORB + 1 pérdida = 2,44; rival: 1 FGA + 0,88 TL + 1 pérdida = 2,88.
  it('estima posesiones y eficiencias ofensiva y defensiva', () => {
    const eventos = [
      crearEvento('tiro2', 1, 55_000, { resultado: 'convertido' }, {
        equipoId: EQUIPO_PROPIO_ID,
        jugadorId: 'p4',
      }),
      crearEvento('tiro3', 1, 50_000, {
        resultado: 'errado',
      }, {
        equipoId: EQUIPO_PROPIO_ID,
        jugadorId: 'p5',
      }),
      crearEvento('rebote', 1, 49_000, {
        tipo: 'ofensivo',
        reboteDeEquipo: true,
      }, {
        equipoId: EQUIPO_PROPIO_ID,
      }),
      crearEvento('tiroLibre', 1, 45_000, { resultado: 'convertido' }, {
        equipoId: EQUIPO_PROPIO_ID,
        jugadorId: 'p4',
      }),
      crearEvento('perdida', 1, 40_000, { tipo: 'pasos' }, {
        equipoId: EQUIPO_PROPIO_ID,
        jugadorId: 'p5',
      }),
      crearEvento('tiro2', 1, 35_000, { resultado: 'convertido' }, {
        equipoId: EQUIPO_RIVAL_ID,
        jugadorId: 'r4',
      }),
      crearEvento('tiroLibre', 1, 30_000, { resultado: 'convertido' }, {
        equipoId: EQUIPO_RIVAL_ID,
        jugadorId: 'r4',
      }),
      crearEvento('tiroLibre', 1, 25_000, {
        resultado: 'errado',
        sinRebote: true,
      }, {
        equipoId: EQUIPO_RIVAL_ID,
        jugadorId: 'r4',
      }),
      crearEvento('perdida', 1, 20_000, { tipo: 'pasos' }, {
        equipoId: EQUIPO_RIVAL_ID,
        jugadorId: 'r5',
      }),
    ];
    const resumen = calcularResumenSegmento(
      PARTIDO_PRUEBA,
      eventos,
      segmentoPeriodo(1),
      crearReloj(1, 0),
      0,
    );
    const local = statsEquipo(resumen, EQUIPO_PROPIO_ID);

    expect(local.posesionesEstimadas).toBeCloseTo(2.44);
    expect(local.rebotesEquipo).toEqual({
      ofensivos: 1,
      defensivos: 0,
      total: 1,
    });
    expect(local.rebotes.ofensivos).toBe(1);
    expect(local.eficienciaOfensiva).toBeCloseTo((3 / 2.44) * 100);
    expect(local.eficienciaDefensiva).toBeCloseTo((3 / 2.88) * 100);
  });

  // El evento pendiente confirma el resultado del tiro y el equipo de la falta; los campos faltantes no se imputan.
  it('cuenta los datos confirmados de eventos pendientes y reporta su cantidad', () => {
    const eventos = [
      crearEvento('tiro2', 1, 50_000, { resultado: 'convertido' }, {
        equipoId: EQUIPO_PROPIO_ID,
        jugadorId: 'p4',
        estado: 'pendiente',
        faltan: ['datos.asistencia'],
      }),
      crearEvento('tiro3', 1, 40_000, {}, {
        equipoId: EQUIPO_PROPIO_ID,
        jugadorId: 'p5',
        estado: 'pendiente',
        faltan: ['datos.resultado'],
      }),
      crearEvento('falta', 1, 30_000, {}, {
        equipoId: EQUIPO_PROPIO_ID,
        estado: 'pendiente',
        faltan: ['jugadorId', 'datos.tipo'],
      }),
    ];
    const resumen = calcularResumenSegmento(
      PARTIDO_PRUEBA,
      eventos,
      segmentoPeriodo(1),
      crearReloj(1, 0),
      0,
    );
    const local = statsEquipo(resumen, EQUIPO_PROPIO_ID);

    expect(resumen.eventosPendientes).toBe(3);
    expect(statsJugador(resumen, 'p4').puntos).toBe(2);
    expect(statsJugador(resumen, 'p4').tiros2.intentos).toBe(1);
    expect(statsJugador(resumen, 'p5').tiros3.intentos).toBe(0);
    expect(local.faltasCometidas).toBe(1);
    expect(statsJugador(resumen, 'p4').faltasCometidas).toBe(0);
  });

  // Un evento de Q1 añadido tarde, pero con reloj anterior al tiro, desplaza la rotación y el +/-.
  it('recalcula minutos y +/- con una sustitución insertada tardíamente', () => {
    const tiro = crearEvento('tiro2', 1, 20_000, { resultado: 'convertido' }, {
      equipoId: EQUIPO_PROPIO_ID,
      jugadorId: 'p12',
    });
    const reloj = crearReloj(1, 0);
    const antes = calcularResumenSegmento(
      PARTIDO_PRUEBA,
      [tiro],
      segmentoPeriodo(1),
      reloj,
      0,
    );
    const sustitucion = crearEvento(
      'sustitucion',
      1,
      30_000,
      { sale: 'p4', entra: 'p12' },
      { equipoId: EQUIPO_PROPIO_ID },
    );
    const corregido = calcularResumenSegmento(
      PARTIDO_PRUEBA,
      [tiro, sustitucion],
      segmentoPeriodo(1),
      reloj,
      0,
    );

    expect(statsJugador(antes, 'p4').minutosMs).toBe(DURACION_PERIODO);
    expect(statsJugador(antes, 'p4').masMenos).toBe(2);
    expect(statsJugador(corregido, 'p4').minutosMs).toBe(30_000);
    expect(statsJugador(corregido, 'p12').minutosMs).toBe(30_000);
    expect(statsJugador(corregido, 'p4').masMenos).toBe(0);
    expect(statsJugador(corregido, 'p12').masMenos).toBe(2);
  });

  // Q3 pertenece a la segunda mitad; la prórroga Q5 solo pertenece al partido y a Q5.
  it('excluye prórrogas de las mitades y las incluye en el período y partido', () => {
    const eventos = [
      crearEvento('tiro2', 3, 20_000, { resultado: 'convertido' }, {
        equipoId: EQUIPO_PROPIO_ID,
        jugadorId: 'p4',
      }),
      crearEvento('tiro3', 5, 10_000, { resultado: 'convertido' }, {
        equipoId: EQUIPO_PROPIO_ID,
        jugadorId: 'p4',
      }),
    ];
    const reloj = crearReloj(5, 0);
    const mitad1 = calcularResumenSegmento(
      PARTIDO_PRUEBA,
      eventos,
      { tipo: 'mitad', mitad: 1 },
      reloj,
      0,
    );
    const mitad2 = calcularResumenSegmento(
      PARTIDO_PRUEBA,
      eventos,
      { tipo: 'mitad', mitad: 2 },
      reloj,
      0,
    );
    const overtime = calcularResumenSegmento(
      PARTIDO_PRUEBA,
      eventos,
      segmentoPeriodo(5),
      reloj,
      0,
    );
    const partido = calcularResumenSegmento(
      PARTIDO_PRUEBA,
      eventos,
      { tipo: 'partido' },
      reloj,
      0,
    );

    expect(statsJugador(mitad1, 'p4').puntos).toBe(0);
    expect(statsJugador(mitad2, 'p4').puntos).toBe(2);
    expect(statsJugador(overtime, 'p4').puntos).toBe(3);
    expect(statsJugador(partido, 'p4').puntos).toBe(5);
  });

  // Se ofrece Q1 por actividad, Q2 por ser actual y Q3 por actividad; Q4 sin actividad no aparece.
  it('lista solo períodos con eventos o el período actual', () => {
    const eventos = [
      crearEvento('tiempoMuerto', 1, 30_000, {}, {
        equipoId: EQUIPO_PROPIO_ID,
      }),
      crearEvento('tiempoMuerto', 3, 30_000, {}, {
        equipoId: EQUIPO_RIVAL_ID,
      }),
    ];

    expect(listarSegmentosDisponibles(PARTIDO_PRUEBA, eventos, crearReloj(2, 20_000)))
      .toEqual([
        { tipo: 'partido' },
        { tipo: 'periodo', periodo: 1 },
        { tipo: 'periodo', periodo: 2 },
        { tipo: 'periodo', periodo: 3 },
        { tipo: 'mitad', mitad: 1 },
        { tipo: 'mitad', mitad: 2 },
      ]);
  });

  it('devuelve los errores de consistencia de las sustituciones', () => {
    const sustitucionInvalida = crearEvento(
      'sustitucion',
      1,
      30_000,
      { sale: 'p12', entra: 'p4' },
      { equipoId: EQUIPO_PROPIO_ID },
    );
    const resumen = calcularResumenSegmento(
      PARTIDO_PRUEBA,
      [sustitucionInvalida],
      segmentoPeriodo(1),
      crearReloj(1, 0),
      0,
    );

    expect(resumen.errores.some((error) => error.codigo === 'SUSTITUCION_NO_EN_PISTA'))
      .toBe(true);
  });
});
