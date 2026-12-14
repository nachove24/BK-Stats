import { describe, expect, it } from 'vitest';
import { EQUIPO_PROPIO_ID, EQUIPO_RIVAL_ID, PARTIDO_PRUEBA } from '../datosPrueba.ts';
import { crearEvento } from '../dominio/eventos.ts';
import type { ErrorConsistencia, Evento } from '../dominio/tipos.ts';
import { filtrarEventos } from './filtrosEventos.ts';

const eventos: Evento[] = [
  crearEvento({
    id: 'tiro-local',
    partidoId: PARTIDO_PRUEBA.id,
    periodo: 1,
    relojMs: 500_000,
    ordenCreacion: 1,
    equipoId: EQUIPO_PROPIO_ID,
    jugadorId: 'p4',
    tipo: 'tiro2',
    datos: { resultado: 'convertido', asistenciaJugadorId: 'p5' },
  }),
  crearEvento({
    id: 'rebote-rival',
    partidoId: PARTIDO_PRUEBA.id,
    periodo: 2,
    relojMs: 400_000,
    ordenCreacion: 2,
    equipoId: EQUIPO_RIVAL_ID,
    jugadorId: 'r4',
    tipo: 'rebote',
    datos: { tipo: 'defensivo' },
  }),
  crearEvento({
    id: 'falta-pendiente',
    partidoId: PARTIDO_PRUEBA.id,
    periodo: 2,
    relojMs: 450_000,
    ordenCreacion: 3,
    equipoId: EQUIPO_PROPIO_ID,
    tipo: 'falta',
  }),
] as Evento[];

describe('filtrarEventos', () => {
  it('aplica período, equipo, jugador y tipo individualmente', () => {
    expect(filtrarEventos(eventos, { periodo: 2 }).map((e) => e.id)).toEqual([
      'falta-pendiente',
      'rebote-rival',
    ]);
    expect(
      filtrarEventos(eventos, { equipoId: EQUIPO_RIVAL_ID }).map((e) => e.id),
    ).toEqual(['rebote-rival']);
    expect(filtrarEventos(eventos, { jugadorId: 'p5' }).map((e) => e.id)).toEqual([
      'tiro-local',
    ]);
    expect(filtrarEventos(eventos, { tipo: 'tiro2' }).map((e) => e.id)).toEqual([
      'tiro-local',
    ]);
  });

  it('combina filtros y selecciona pendientes y eventos involucrados en errores', () => {
    const errores: ErrorConsistencia[] = [
      {
        codigo: 'SUSTITUCION_NO_EN_PISTA',
        mensaje: 'No está en pista.',
        eventoId: 'rebote-rival',
        equipoId: EQUIPO_RIVAL_ID,
      },
    ];

    expect(
      filtrarEventos(eventos, {
        periodo: 2,
        equipoId: EQUIPO_PROPIO_ID,
      }).map((e) => e.id),
    ).toEqual(['falta-pendiente']);
    expect(
      filtrarEventos(eventos, { soloPendientes: true }).map((e) => e.id),
    ).toEqual(['falta-pendiente']);
    expect(
      filtrarEventos(eventos, {
        soloErroresConsistencia: true,
        erroresConsistencia: errores,
      }).map((e) => e.id),
    ).toEqual(['rebote-rival']);
  });
});
