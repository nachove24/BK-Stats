import { describe, expect, it } from 'vitest';
import { calcularResumenSegmento } from '../dominio/resumen.ts';
import { crearEvento } from '../dominio/eventos.ts';
import { crearReloj } from '../dominio/reloj.ts';
import type { DatosEventoPorTipo, Partido, TipoEvento } from '../dominio/tipos.ts';
import {
  crearCSVEquipos,
  crearDestacadosEquipo,
  crearFilasComparativasEquipos,
} from './resumenEquipos.ts';

const partido: Partido = {
  id: 'p',
  periodos: 4,
  equipos: [
    { id: 'l', nombre: 'Local; Ñandú' },
    { id: 'r', nombre: 'Rival' },
  ],
  jugadores: [
    { id: 'l10', equipoId: 'l', numero: 10, nombre: 'Ana' },
    { id: 'l2', equipoId: 'l', numero: 2, nombre: 'Álvaro' },
    { id: 'r1', equipoId: 'r', numero: 1, nombre: 'Rita' },
  ],
};

function evento<T extends TipoEvento>(
  id: string,
  tipo: T,
  equipoId: string,
  jugadorId: string,
  periodo: number,
  datos: Partial<DatosEventoPorTipo[T]>,
) {
  return crearEvento({
    id,
    partidoId: partido.id,
    periodo,
    relojMs: 500_000,
    ordenCreacion: Number(id.replace(/\D/g, '')) || 1,
    equipoId,
    jugadorId,
    tipo,
    datos,
  });
}

function calcular(eventos = [
  evento('e1', 'tiro2', 'l', 'l10', 1, {
    resultado: 'convertido',
    asistenciaJugadorId: 'l2',
  }),
  evento('e2', 'tiro2', 'l', 'l2', 1, { resultado: 'convertido' }),
  evento('e3', 'tiro3', 'r', 'r1', 1, { resultado: 'errado' }),
  evento('e4', 'rebote', 'l', 'l2', 2, { tipo: 'ofensivo' }),
  evento('e5', 'perdida', 'l', 'l10', 2, { tipo: 'pasos' }),
  evento('e6', 'falta', 'l', 'l10', 2, {
    tipo: 'personal',
    sobreTiro: 'ninguno',
    tirosLibres: 0,
    jugadorRecibeId: 'r1',
  }),
  evento('e7', 'robo', 'l', 'l10', 2, { soloEquipo: true }),
]) {
  const reloj = {
    ...crearReloj({ duracionPeriodoMs: 600_000 }),
    periodo: 4,
    restanteBaseMs: 0,
  };
  return calcularResumenSegmento(
    partido,
    eventos,
    { tipo: 'partido' },
    reloj,
    0,
  );
}

describe('resumen comparativo de equipos', () => {
  // El resumen de ejemplo incluye tiros, faltas y pérdidas desiguales, además de un rebote de equipo/jugador.
  it('arma filas con valores, diferencias y criterio de mejor por fila', () => {
    const resumen = calcular();
    const filas = crearFilasComparativasEquipos(resumen);
    const puntos = filas.find((fila) => fila.id === 'puntos')!;
    const tiros = filas.find((fila) => fila.id === 'tiros-campo')!;
    const perdidas = filas.find((fila) => fila.id === 'perdidas')!;
    const faltas = filas.find((fila) => fila.id === 'faltas')!;
    const rebotes = filas.find((fila) => fila.id === 'rebotes-totales')!;

    expect(puntos).toMatchObject({
      local: '4',
      rival: '0',
      diferencia: '+4',
      mejor: 'local',
    });
    expect(tiros.local).toContain('2/2 · 100,0%');
    expect(tiros.rival).toContain('0/1 · 0,0%');
    expect(tiros.mejor).toBe('local');
    expect(perdidas.mejor).toBe('rival');
    expect(faltas.mejor).toBe('rival');
    expect(rebotes.local).toBe('1');
  });

  // Un encuentro sin acciones mantiene todas las tasas en cero y no produce NaN.
  it('devuelve ceros finitos para un segmento vacío', () => {
    const filas = crearFilasComparativasEquipos(calcular([]));
    expect(filas.length).toBeGreaterThan(10);
    expect(filas.some((fila) => /NaN/.test(JSON.stringify(fila)))).toBe(false);
    expect(filas.find((fila) => fila.id === 'puntos')?.mejor).toBe('empate');
  });

  // En igualdad se elige de manera estable el jugador de menor camiseta y los ceros no inventan líderes.
  it('destaca máximos con desempate estable y un segmento vacío', () => {
    const resumen = calcular();
    const destacados = crearDestacadosEquipo(resumen.jugadores, 'l');
    expect(
      Object.fromEntries(
        destacados.map((actual) => [actual.categoria, actual.jugador?.numero]),
      ),
    ).toEqual({ PTS: 2, REB: 2, AST: 2, ROB: 10 });
    expect(crearDestacadosEquipo(resumen.jugadores, 'r').find(
      (actual) => actual.categoria === 'PTS',
    )?.jugador).toBeNull();
    expect(crearDestacadosEquipo([], 'l').every((actual) => actual.jugador === null))
      .toBe(true);
  });

  // El CSV empieza con BOM, conserva acentos, escapa el separador del nombre y usa coma decimal.
  it('exporta las filas comparativas y totales en CSV UTF-8 separado por punto y coma', () => {
    const resumen = calcular();
    const csv = crearCSVEquipos(
      resumen,
      [{ etiqueta: 'Q1', marcador: { l: 4, r: 0 } }],
      resumen,
    );
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain('"Local; Ñandú"');
    expect(csv).toContain('Tiros de campo;2/2 · 100,0%');
    expect(csv).toContain('Q1;4;0');
    expect(csv).toContain('TOTAL;4;0');
  });
});
