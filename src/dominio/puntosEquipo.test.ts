import { describe, expect, it } from 'vitest';
import { EQUIPO_PROPIO_ID, EQUIPO_RIVAL_ID, PARTIDO_PRUEBA } from '../datosPrueba.ts';
import { CONFIG_EVENTOS, esPuntosEquipoValido, eventoDetieneReloj } from './configEventos.ts';
import { crearEvento } from './eventos.ts';
import { calcularEstadisticas } from './estadisticas.ts';
import { calcularMasMenos } from './pista.ts';
import { crearReloj } from './reloj.ts';
import { calcularResumenSegmento } from './resumen.ts';
import { serieMarcador } from './serieMarcador.ts';
import type { Evento } from './tipos.ts';

function puntosEquipo(
  id: string,
  puntos: number,
  equipoId = EQUIPO_PROPIO_ID,
  periodo = 1,
  relojMs = 500_000,
): Evento {
  return crearEvento({
    id,
    partidoId: PARTIDO_PRUEBA.id,
    periodo,
    relojMs,
    ordenCreacion: Number(id.replace(/\D/g, '')) || 1,
    equipoId,
    tipo: 'puntosEquipo',
    datos: { puntos },
  });
}

function tiroDeDos() {
  return crearEvento({
    id: 'tiro-dos',
    partidoId: PARTIDO_PRUEBA.id,
    periodo: 1,
    relojMs: 480_000,
    ordenCreacion: 1,
    equipoId: EQUIPO_PROPIO_ID,
    jugadorId: 'p4',
    tipo: 'tiro2',
    datos: { resultado: 'convertido', sinAsistencia: true },
  });
}

function resumen(eventos: readonly Evento[], segmento: { tipo: 'partido' } | { tipo: 'mitad'; mitad: 1 | 2 } | { tipo: 'periodo'; periodo: number }) {
  const reloj = {
    ...crearReloj(),
    periodo: 4,
    restanteBaseMs: 0,
  };
  return calcularResumenSegmento(PARTIDO_PRUEBA, eventos, segmento, reloj, 0);
}

describe('puntosEquipo', () => {
  it('está completo con 1–99, tiene equipo obligatorio y no detiene el reloj', () => {
    const evento = puntosEquipo('puntos-1', 99);
    expect(evento.estado).toBe('completo');
    expect(evento.jugadorId).toBeUndefined();
    expect(evento.zona).toBeUndefined();
    expect(CONFIG_EVENTOS.puntosEquipo.detieneReloj).toBe(false);
    expect(eventoDetieneReloj(evento)).toBe(false);
    expect(CONFIG_EVENTOS.puntosEquipo.preguntas.map((pregunta) => pregunta.campo)).toEqual([
      'equipoId',
      'datos.puntos',
      'datos.nota',
    ]);

    expect(esPuntosEquipoValido(0)).toBe(false);
    expect(esPuntosEquipoValido(100)).toBe(false);
    expect(esPuntosEquipoValido(1.5)).toBe(false);
    expect(esPuntosEquipoValido('2')).toBe(false);

    const invalido = puntosEquipo('puntos-invalidos', 100);
    expect(invalido.estado).toBe('pendiente');
    expect(calcularEstadisticas(PARTIDO_PRUEBA, [invalido]).marcador[
      EQUIPO_PROPIO_ID
    ]).toBe(0);
    expect(resumen([invalido], { tipo: 'partido' }).marcador[
      EQUIPO_PROPIO_ID
    ]).toBe(0);
  });

  it('suma al marcador y PTS del equipo sin alterar jugadores ni estadísticas de tiro', () => {
    const tiro = tiroDeDos();
    const asignados = calcularEstadisticas(PARTIDO_PRUEBA, [tiro]);
    const estadisticas = calcularEstadisticas(PARTIDO_PRUEBA, [
      tiro,
      puntosEquipo('puntos-2', 6),
    ]);
    const resumenConTiro = resumen([tiro], { tipo: 'partido' });
    const resumenConPuntosEquipo = resumen(
      [tiro, puntosEquipo('puntos-2', 6)],
      { tipo: 'partido' },
    );
    const equipo = resumenConPuntosEquipo.equipos.find(
      (actual) => actual.equipoId === EQUIPO_PROPIO_ID,
    )!;
    const baseEquipo = resumenConTiro.equipos.find(
      (actual) => actual.equipoId === EQUIPO_PROPIO_ID,
    )!;

    expect(estadisticas.marcador[EQUIPO_PROPIO_ID]).toBe(8);
    expect(estadisticas.equipos[EQUIPO_PROPIO_ID]?.pts).toBe(8);
    expect(estadisticas.jugadores.p4?.pts).toBe(2);
    expect(estadisticas.errores).toEqual([]);
    expect(estadisticas.equipos[EQUIPO_PROPIO_ID]?.tc).toEqual(
      asignados.equipos[EQUIPO_PROPIO_ID]?.tc,
    );
    expect(estadisticas.equipos[EQUIPO_PROPIO_ID]?.tl.intentos).toBe(0);
    expect(equipo.puntos).toBe(8);
    expect(equipo.puntosSinAsignar).toBe(6);
    expect(equipo.tirosCampo).toEqual(baseEquipo.tirosCampo);
    expect(equipo.tiros3).toEqual(baseEquipo.tiros3);
    expect(equipo.tirosLibres).toEqual(baseEquipo.tirosLibres);
    expect(equipo.efgPorcentaje).toBe(baseEquipo.efgPorcentaje);
    expect(equipo.tsPorcentaje).toBe(baseEquipo.tsPorcentaje);
    expect(equipo.posesionesEstimadas).toBe(baseEquipo.posesionesEstimadas);
    expect(equipo.eficienciaOfensiva).toBeGreaterThan(
      baseEquipo.eficienciaOfensiva,
    );
    expect(
      resumenConPuntosEquipo.jugadores.find((jugador) => jugador.jugadorId === 'p4')
        ?.puntos,
    ).toBe(2);
  });

  it('conserva PTS sin asignar entre períodos, mitades y partido', () => {
    const eventos = [
      puntosEquipo('puntos-1', 2, EQUIPO_PROPIO_ID, 1),
      puntosEquipo('puntos-2', 3, EQUIPO_PROPIO_ID, 2),
      puntosEquipo('puntos-3', 1, EQUIPO_RIVAL_ID, 3),
      puntosEquipo('puntos-4', 4, EQUIPO_PROPIO_ID, 4),
    ];
    const partido = resumen(eventos, { tipo: 'partido' });
    const mitad1 = resumen(eventos, { tipo: 'mitad', mitad: 1 });
    const mitad2 = resumen(eventos, { tipo: 'mitad', mitad: 2 });
    const q1 = resumen(eventos, { tipo: 'periodo', periodo: 1 });
    const q2 = resumen(eventos, { tipo: 'periodo', periodo: 2 });
    const q3 = resumen(eventos, { tipo: 'periodo', periodo: 3 });
    const q4 = resumen(eventos, { tipo: 'periodo', periodo: 4 });
    const local = partido.equipos.find(
      (equipo) => equipo.equipoId === EQUIPO_PROPIO_ID,
    )!;

    expect(local.puntos).toBe(9);
    expect(local.puntosSinAsignar).toBe(9);
    expect(partido.marcador[EQUIPO_RIVAL_ID]).toBe(1);
    expect(mitad1.equipos[0]?.puntosSinAsignar).toBe(5);
    expect(mitad2.equipos[0]?.puntosSinAsignar).toBe(4);
    expect([q1, q2, q3, q4].map((actual) =>
      actual.equipos.find((equipo) => equipo.equipoId === EQUIPO_PROPIO_ID)
        ?.puntosSinAsignar,
    )).toEqual([2, 3, 0, 4]);
    expect(partido.jugadores.every((jugador) => jugador.puntos === 0)).toBe(true);
    expect(partido.jugadores.reduce((total, jugador) => total + jugador.puntos, 0) +
      local.puntosSinAsignar).toBe(local.puntos);
  });

  it('acredita el +/- a quienes están en pista y aparece en la serie del marcador', () => {
    const evento = puntosEquipo('puntos-5', 5);
    const masMenos = calcularMasMenos(PARTIDO_PRUEBA, [evento]);
    const serie = serieMarcador(PARTIDO_PRUEBA, [evento], {
      ...crearReloj(),
      periodo: 1,
      ahora: 0,
    });

    expect(masMenos.errores).toEqual([]);
    for (const jugadorId of PARTIDO_PRUEBA.quintetosIniciales![EQUIPO_PROPIO_ID]!) {
      expect(masMenos.masMenos[jugadorId]).toBe(5);
    }
    for (const jugadorId of PARTIDO_PRUEBA.quintetosIniciales![EQUIPO_RIVAL_ID]!) {
      expect(masMenos.masMenos[jugadorId]).toBe(-5);
    }
    expect(serie.puntos.at(-1)).toMatchObject({
      puntosLocal: 5,
      puntosRival: 0,
      eventoId: evento.id,
    });
  });
});
