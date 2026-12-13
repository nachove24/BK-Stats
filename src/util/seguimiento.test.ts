import { describe, expect, it } from 'vitest';
import { EQUIPO_PROPIO_ID, EQUIPO_RIVAL_ID, PARTIDO_PRUEBA } from '../datosPrueba.ts';
import { crearEvento } from '../dominio/eventos.ts';
import {
  crearReboteDeEquipo,
  crearReboteIndividual,
  obtenerEquiposDePregunta,
  obtenerJugadoresEnPista,
} from './seguimiento.ts';

const tiroPropioErrado = crearEvento({
  partidoId: PARTIDO_PRUEBA.id,
  periodo: 1,
  relojMs: 600_000,
  equipoId: EQUIPO_PROPIO_ID,
  jugadorId: 'p4',
  tipo: 'tiro2',
  datos: { resultado: 'errado' },
});

function idsJugadores(equipoIds: string[]): string[] {
  return equipoIds.flatMap((equipoId) => {
    const equipo = PARTIDO_PRUEBA.equipos.find((item) => item.id === equipoId);
    if (!equipo) return [];
    return obtenerJugadoresEnPista(
      PARTIDO_PRUEBA,
      [],
      tiroPropioErrado,
      equipo,
    ).map(({ jugador }) => jugador.id);
  });
}

describe('opciones de jugadores en seguimiento', () => {
  it('asistencia ofrece solo jugadores en pista del equipo que anotó', () => {
    const equipos = obtenerEquiposDePregunta(
      PARTIDO_PRUEBA,
      EQUIPO_PROPIO_ID,
      'mismo',
      false,
      EQUIPO_PROPIO_ID,
    );
    const ids = idsJugadores(equipos.map((equipo) => equipo.id));

    expect(ids).toContain('p5');
    expect(ids).not.toContain('r4');
  });

  it('rebote permite jugadores de ambos equipos y deduce ofensivo o defensivo', () => {
    const equipos = obtenerEquiposDePregunta(
      PARTIDO_PRUEBA,
      EQUIPO_PROPIO_ID,
      'ambos',
      false,
      EQUIPO_PROPIO_ID,
    );
    const opciones = equipos.flatMap((equipo) =>
      obtenerJugadoresEnPista(PARTIDO_PRUEBA, [], tiroPropioErrado, equipo),
    );

    expect(opciones.map(({ jugador }) => jugador.id)).toContain('p5');
    expect(opciones.map(({ jugador }) => jugador.id)).toContain('r4');
    expect(
      crearReboteIndividual(EQUIPO_PROPIO_ID, PARTIDO_PRUEBA.jugadores[1]),
    ).toMatchObject({
      tipo: 'ofensivo',
      equipoId: EQUIPO_PROPIO_ID,
    });
    expect(
      crearReboteIndividual(EQUIPO_PROPIO_ID, PARTIDO_PRUEBA.jugadores[7]),
    ).toMatchObject({
      tipo: 'defensivo',
      equipoId: EQUIPO_RIVAL_ID,
    });
    expect(crearReboteDeEquipo(EQUIPO_PROPIO_ID, EQUIPO_RIVAL_ID)).toMatchObject({
      tipo: 'defensivo',
      reboteDeEquipo: true,
    });
  });

  it('tapón, robo y receptor de falta ofrecen el equipo contrario', () => {
    const equipos = obtenerEquiposDePregunta(
      PARTIDO_PRUEBA,
      EQUIPO_PROPIO_ID,
      'contrario',
      false,
      EQUIPO_PROPIO_ID,
    );

    expect(equipos.map((equipo) => equipo.id)).toEqual([EQUIPO_RIVAL_ID]);
    expect(idsJugadores(equipos.map((equipo) => equipo.id))).toContain('r4');
  });

  it('en modo solo mi equipo deja disponibles solo jugadores locales', () => {
    const equipos = obtenerEquiposDePregunta(
      PARTIDO_PRUEBA,
      EQUIPO_PROPIO_ID,
      'ambos',
      true,
      EQUIPO_PROPIO_ID,
    );

    expect(equipos.map((equipo) => equipo.id)).toEqual([EQUIPO_PROPIO_ID]);
    expect(idsJugadores(equipos.map((equipo) => equipo.id))).not.toContain('r4');
  });
});
