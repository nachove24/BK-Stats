import { describe, expect, it } from 'vitest';
import { calcularEstadisticas } from './estadisticas';
import {
  agregarEvento,
  completarEvento,
  crearEvento,
  deshacerUltimoEvento,
  editarEvento,
  eliminarEvento,
} from './eventos';
import type { Evento, Partido } from './tipos';

function crearPartidoPrueba(): Partido {
  return {
    id: 'p1',
    periodos: 4,
    equipos: [
      { id: 'eqA', nombre: 'Local' },
      { id: 'eqB', nombre: 'Visitante' },
    ],
    jugadores: [
      { id: 'jA1', numero: 4, nombre: 'Base A', equipoId: 'eqA' },
      { id: 'jA2', numero: 9, nombre: 'Alero A', equipoId: 'eqA' },
      { id: 'jB1', numero: 7, nombre: 'Base B', equipoId: 'eqB' },
      { id: 'jB2', numero: 15, nombre: 'Pívot B', equipoId: 'eqB' },
    ],
  };
}

describe('calcularEstadisticas', () => {
  it('1. Tiro de 2 suma 2 pts, tiro de 3 suma 3 pts y tiro libre suma 1 pt', () => {
    const partido = crearPartidoPrueba();
    const eventos = [
      crearEvento({
        partidoId: 'p1',
        periodo: 1,
        relojMs: 550_000,
        equipoId: 'eqA',
        jugadorId: 'jA1',
        tipo: 'tiro2',
        datos: { resultado: 'convertido', sinAsistencia: true },
      }),
      crearEvento({
        partidoId: 'p1',
        periodo: 1,
        relojMs: 520_000,
        equipoId: 'eqA',
        jugadorId: 'jA2',
        tipo: 'tiro3',
        datos: { resultado: 'convertido', sinAsistencia: true },
      }),
      crearEvento({
        partidoId: 'p1',
        periodo: 1,
        relojMs: 500_000,
        equipoId: 'eqB',
        jugadorId: 'jB1',
        tipo: 'tiroLibre',
        datos: { resultado: 'convertido' },
      }),
    ];

    const stats = calcularEstadisticas(partido, eventos);

    expect(stats.marcador).toEqual({ eqA: 5, eqB: 1 });
    expect(stats.jugadores.jA1.pts).toBe(2);
    expect(stats.jugadores.jA1.tc).toEqual({
      intentos: 1,
      convertidos: 1,
      porcentaje: 100,
    });
    expect(stats.jugadores.jA2.pts).toBe(3);
    expect(stats.jugadores.jA2.triples).toEqual({
      intentos: 1,
      convertidos: 1,
      porcentaje: 100,
    });
    expect(stats.equipos.eqA.tc).toEqual({
      intentos: 2,
      convertidos: 2,
      porcentaje: 100,
    });
    expect(stats.equipos.eqA.triples).toEqual({
      intentos: 1,
      convertidos: 1,
      porcentaje: 100,
    });
    expect(stats.jugadores.jB1.pts).toBe(1);
    expect(stats.jugadores.jB1.tl).toEqual({
      intentos: 1,
      convertidos: 1,
      porcentaje: 100,
    });
  });

  it('2. Tiro convertido con asistencia suma 1 AST al asistente', () => {
    const partido = crearPartidoPrueba();
    const eventos = [
      crearEvento({
        partidoId: 'p1',
        periodo: 1,
        relojMs: 500_000,
        equipoId: 'eqA',
        jugadorId: 'jA2',
        tipo: 'tiro3',
        datos: { resultado: 'convertido', asistenciaJugadorId: 'jA1' },
      }),
    ];

    const stats = calcularEstadisticas(partido, eventos);

    expect(stats.jugadores.jA2.pts).toBe(3);
    expect(stats.jugadores.jA1.ast).toBe(1);
    expect(stats.equipos.eqA.ast).toBe(1);
    expect(stats.jugadores.jA2.ast).toBe(0);
  });

  it('3. Tiro errado + rebote ofensivo/defensivo se acredita bien, incluido rebote de equipo y tapón', () => {
    const partido = crearPartidoPrueba();
    const eventos = [
      // Tiro de 2 bloqueado por jB2 con rebote ofensivo de jA2
      crearEvento({
        partidoId: 'p1',
        periodo: 1,
        relojMs: 490_000,
        equipoId: 'eqA',
        jugadorId: 'jA1',
        tipo: 'tiro2',
        datos: {
          resultado: 'errado',
          bloqueado: true,
          taponJugadorId: 'jB2',
          rebote: { tipo: 'ofensivo', equipoId: 'eqA', jugadorId: 'jA2' },
        },
      }),
      // Tiro de 3 errado con rebote defensivo de equipo para eqB
      crearEvento({
        partidoId: 'p1',
        periodo: 1,
        relojMs: 470_000,
        equipoId: 'eqA',
        jugadorId: 'jA2',
        tipo: 'tiro3',
        datos: {
          resultado: 'errado',
          rebote: {
            tipo: 'defensivo',
            equipoId: 'eqB',
            reboteDeEquipo: true,
          },
        },
      }),
      // Tiro libre errado con rebote defensivo de jB1
      crearEvento({
        partidoId: 'p1',
        periodo: 1,
        relojMs: 450_000,
        equipoId: 'eqA',
        jugadorId: 'jA1',
        tipo: 'tiroLibre',
        datos: {
          resultado: 'errado',
          rebote: { tipo: 'defensivo', equipoId: 'eqB', jugadorId: 'jB1' },
        },
      }),
    ];

    const stats = calcularEstadisticas(partido, eventos);

    expect(stats.jugadores.jB2.tap).toBe(1);
    expect(stats.equipos.eqB.tap).toBe(1);

    expect(stats.jugadores.jA2.reb).toEqual({
      ofensivo: 1,
      defensivo: 0,
      total: 1,
    });
    expect(stats.equipos.eqA.reb).toEqual({
      ofensivo: 1,
      defensivo: 0,
      total: 1,
    });

    // eqB tiene 1 rebote de equipo (sin jugador) + 1 rebote de jB1 = 2 defensivos
    expect(stats.jugadores.jB1.reb).toEqual({
      ofensivo: 0,
      defensivo: 1,
      total: 1,
    });
    expect(stats.jugadores.jB2.reb.total).toBe(0);
    expect(stats.equipos.eqB.reb).toEqual({
      ofensivo: 0,
      defensivo: 2,
      total: 2,
    });
  });

  it('4 y 5. Evento pendiente (falta sin jugador) no rompe estadísticas, no acredita a ningún jugador hasta completarse y al completarse actualiza todo', () => {
    const partido = crearPartidoPrueba();

    const faltaSinEquipoNiJugador = crearEvento({
      id: 'f0',
      partidoId: 'p1',
      periodo: 1,
      relojMs: 400_000,
      tipo: 'falta',
      datos: { tipo: 'personal' },
    });

    const faltaConEquipoSinJugador = crearEvento({
      id: 'f1',
      partidoId: 'p1',
      periodo: 1,
      relojMs: 390_000,
      equipoId: 'eqB',
      tipo: 'falta',
      datos: { tipo: 'personal' },
    });

    let eventos: Evento[] = [faltaSinEquipoNiJugador, faltaConEquipoSinJugador];
    let stats = calcularEstadisticas(partido, eventos);

    // Ningún jugador recibe la falta mientras está pendiente
    expect(stats.jugadores.jA1.faltas).toBe(0);
    expect(stats.jugadores.jA2.faltas).toBe(0);
    expect(stats.jugadores.jB1.faltas).toBe(0);
    expect(stats.jugadores.jB2.faltas).toBe(0);
    // La falta sin equipo confirmado no suma a ningún equipo; la que tiene equipo confirmado sí suma al equipo
    expect(stats.equipos.eqA.faltas).toBe(0);
    expect(stats.equipos.eqB.faltas).toBe(1);

    // Completamos ambos eventos pendientes
    eventos = completarEvento(eventos, 'f0', {
      equipoId: 'eqA',
      jugadorId: 'jA1',
    });
    eventos = completarEvento(eventos, 'f1', {
      jugadorId: 'jB2',
    });

    stats = calcularEstadisticas(partido, eventos);
    expect(eventos[0]?.estado).toBe('completo');
    expect(eventos[1]?.estado).toBe('completo');
    expect(stats.jugadores.jA1.faltas).toBe(1);
    expect(stats.equipos.eqA.faltas).toBe(1);
    expect(stats.jugadores.jB2.faltas).toBe(1);
    expect(stats.equipos.eqB.faltas).toBe(1);
  });

  it('6. Editar, eliminar y deshacer eventos recalculan todas las estadísticas', () => {
    const partido = crearPartidoPrueba();
    let eventos = agregarEvento(
      [],
      crearEvento({
        id: 'e1',
        partidoId: 'p1',
        periodo: 1,
        relojMs: 400_000,
        equipoId: 'eqA',
        jugadorId: 'jA1',
        tipo: 'tiro2',
        datos: { resultado: 'convertido', asistenciaJugadorId: 'jA2' },
      }),
    );
    eventos = agregarEvento(
      eventos,
      crearEvento({
        id: 'e2',
        partidoId: 'p1',
        periodo: 1,
        relojMs: 380_000,
        equipoId: 'eqB',
        jugadorId: 'jB1',
        tipo: 'perdida',
        datos: { tipo: 'robo', roboJugadorId: 'jA1' },
      }),
    );

    let stats = calcularEstadisticas(partido, eventos);
    expect(stats.marcador.eqA).toBe(2);
    expect(stats.jugadores.jA1.rob).toBe(1);
    expect(stats.jugadores.jB1.per).toBe(1);

    // Editamos e1 de tiro2 convertido a tiro3 errado
    eventos = editarEvento(eventos, 'e1', {
      tipo: 'tiro3',
      datos: {
        resultado: 'errado',
        asistenciaJugadorId: undefined,
        rebote: { tipo: 'defensivo', equipoId: 'eqB', jugadorId: 'jB2' },
      },
    });
    stats = calcularEstadisticas(partido, eventos);
    expect(stats.marcador.eqA).toBe(0);
    expect(stats.jugadores.jA1.pts).toBe(0);
    expect(stats.jugadores.jA1.triples.intentos).toBe(1);
    expect(stats.jugadores.jA2.ast).toBe(0);
    expect(stats.jugadores.jB2.reb.defensivo).toBe(1);

    // Deshacer saca el último evento (e2: pérdida/robo)
    eventos = deshacerUltimoEvento(eventos);
    stats = calcularEstadisticas(partido, eventos);
    expect(stats.jugadores.jA1.rob).toBe(0);
    expect(stats.jugadores.jB1.per).toBe(0);

    // Eliminar e1 deja todo en cero
    eventos = eliminarEvento(eventos, 'e1');
    stats = calcularEstadisticas(partido, eventos);
    expect(stats.marcador).toEqual({ eqA: 0, eqB: 0 });
    expect(stats.jugadores.jA1.tc.intentos).toBe(0);
    expect(stats.jugadores.jB2.reb.total).toBe(0);
  });

  it('7. Los porcentajes con 0 intentos devuelven 0 y nunca NaN', () => {
    const partido = crearPartidoPrueba();
    const stats = calcularEstadisticas(partido, []);

    for (const eq of Object.values(stats.equipos)) {
      expect(eq.tc.porcentaje).toBe(0);
      expect(eq.triples.porcentaje).toBe(0);
      expect(eq.tl.porcentaje).toBe(0);
      expect(Number.isNaN(eq.tc.porcentaje)).toBe(false);
      expect(Number.isNaN(eq.triples.porcentaje)).toBe(false);
      expect(Number.isNaN(eq.tl.porcentaje)).toBe(false);
    }

    for (const jug of Object.values(stats.jugadores)) {
      expect(jug.tc.porcentaje).toBe(0);
      expect(jug.triples.porcentaje).toBe(0);
      expect(jug.tl.porcentaje).toBe(0);
      expect(Number.isNaN(jug.tc.porcentaje)).toBe(false);
      expect(Number.isNaN(jug.triples.porcentaje)).toBe(false);
      expect(Number.isNaN(jug.tl.porcentaje)).toBe(false);
    }
  });

  it('8. Eventos independientes (rebote, robo, tapón, tiempoMuerto) se acreditan correctamente', () => {
    const partido = crearPartidoPrueba();
    const eventos = [
      crearEvento({
        partidoId: 'p1',
        periodo: 2,
        relojMs: 300_000,
        equipoId: 'eqA',
        jugadorId: 'jA1',
        tipo: 'robo',
      }),
      crearEvento({
        partidoId: 'p1',
        periodo: 2,
        relojMs: 290_000,
        equipoId: 'eqB',
        jugadorId: 'jB2',
        tipo: 'tapon',
      }),
      crearEvento({
        partidoId: 'p1',
        periodo: 2,
        relojMs: 280_000,
        equipoId: 'eqA',
        tipo: 'rebote',
        datos: { tipo: 'ofensivo', reboteDeEquipo: true },
      }),
      crearEvento({
        partidoId: 'p1',
        periodo: 2,
        relojMs: 270_000,
        equipoId: 'eqB',
        tipo: 'tiempoMuerto',
      }),
    ];

    const stats = calcularEstadisticas(partido, eventos);

    expect(stats.jugadores.jA1.rob).toBe(1);
    expect(stats.equipos.eqA.rob).toBe(1);
    expect(stats.jugadores.jB2.tap).toBe(1);
    expect(stats.equipos.eqB.tap).toBe(1);
    expect(stats.equipos.eqA.reb).toEqual({
      ofensivo: 1,
      defensivo: 0,
      total: 1,
    });
    expect(stats.marcador).toEqual({ eqA: 0, eqB: 0 });
  });
});
