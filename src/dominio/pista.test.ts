import { describe, expect, it } from 'vitest';
import { eventoDetieneReloj } from './configEventos.ts';
import { calcularEstadisticas } from './estadisticas.ts';
import { agregarEvento, crearEvento } from './eventos.ts';
import {
  calcularMasMenos,
  calcularMinutos,
  ordenarEventosCronologicamente,
  quintetoEnPista,
} from './pista.ts';
import { crearReloj, iniciar } from './reloj.ts';
import type { Evento, Partido } from './tipos.ts';

function crearPartido7v7(): Partido {
  return {
    id: 'p1',
    periodos: 4,
    equipos: [
      { id: 'eqA', nombre: 'Local' },
      { id: 'eqB', nombre: 'Visitante' },
    ],
    jugadores: [
      { id: 'A1', numero: 4, nombre: 'A1', equipoId: 'eqA' },
      { id: 'A2', numero: 5, nombre: 'A2', equipoId: 'eqA' },
      { id: 'A3', numero: 6, nombre: 'A3', equipoId: 'eqA' },
      { id: 'A4', numero: 7, nombre: 'A4', equipoId: 'eqA' },
      { id: 'A5', numero: 8, nombre: 'A5', equipoId: 'eqA' },
      { id: 'A6', numero: 9, nombre: 'A6', equipoId: 'eqA' },
      { id: 'A7', numero: 10, nombre: 'A7', equipoId: 'eqA' },
      { id: 'B1', numero: 11, nombre: 'B1', equipoId: 'eqB' },
      { id: 'B2', numero: 12, nombre: 'B2', equipoId: 'eqB' },
      { id: 'B3', numero: 13, nombre: 'B3', equipoId: 'eqB' },
      { id: 'B4', numero: 14, nombre: 'B4', equipoId: 'eqB' },
      { id: 'B5', numero: 15, nombre: 'B5', equipoId: 'eqB' },
      { id: 'B6', numero: 16, nombre: 'B6', equipoId: 'eqB' },
      { id: 'B7', numero: 17, nombre: 'B7', equipoId: 'eqB' },
    ],
    quintetosIniciales: {
      eqA: ['A1', 'A2', 'A3', 'A4', 'A5'],
      eqB: ['B1', 'B2', 'B3', 'B4', 'B5'],
    },
  };
}

describe('pista, quintetos, minutos y +/-', () => {
  it('1. Jugador del quinteto inicial que juega todo un período: minutos = duración del período', () => {
    const partido = crearPartido7v7();
    const res = calcularMinutos(partido, [], {
      periodo: 1,
      relojMs: 0,
    });

    expect(res.errores).toEqual([]);
    expect(res.minutos.A1).toBe(600_000);
    expect(res.minutos.B5).toBe(600_000);
    expect(res.minutos.A6).toBe(0);
    expect(res.minutos.B7).toBe(0);
  });

  it('2 y 3. Sustitución a mitad de período reparte minutos y actualiza quinteto manteniendo siempre 5', () => {
    const partido = crearPartido7v7();
    const sub = crearEvento({
      partidoId: 'p1',
      periodo: 1,
      relojMs: 300_000,
      equipoId: 'eqA',
      tipo: 'sustitucion',
      datos: { sale: 'A5', entra: 'A6' },
    });

    expect(sub.estado).toBe('completo');
    expect(eventoDetieneReloj(sub)).toBe(false);

    // Antes de la sustitución (relojMs = 301_000)
    const antes = quintetoEnPista(partido, [sub], 1, 301_000, 'eqA');
    expect(antes.errores).toEqual([]);
    expect(antes.quinteto).toHaveLength(5);
    expect(antes.quinteto).toEqual(['A1', 'A2', 'A3', 'A4', 'A5']);

    // En el instante exacto y después de la sustitución
    const enInstante = quintetoEnPista(partido, [sub], 1, 300_000, 'eqA');
    const despues = quintetoEnPista(partido, [sub], 1, 299_000, 'eqA');
    expect(enInstante.quinteto).toHaveLength(5);
    expect(enInstante.quinteto).toEqual(['A1', 'A2', 'A3', 'A4', 'A6']);
    expect(despues.quinteto).toEqual(['A1', 'A2', 'A3', 'A4', 'A6']);

    // Minutos al terminar el período 1
    const res = calcularMinutos(partido, [sub], { periodo: 1, relojMs: 0 });
    expect(res.minutos.A1).toBe(600_000);
    expect(res.minutos.A5).toBe(300_000);
    expect(res.minutos.A6).toBe(300_000);
    expect(res.minutos.A7).toBe(0);
  });

  it('4. Sustitución inválida se reporta como error de consistencia sin romper la pista', () => {
    const partido = crearPartido7v7();
    const saleFuera = crearEvento({
      id: 'subBad1',
      partidoId: 'p1',
      periodo: 1,
      relojMs: 400_000,
      equipoId: 'eqA',
      tipo: 'sustitucion',
      datos: { sale: 'A6', entra: 'A7' },
    });
    const entraEnPista = crearEvento({
      id: 'subBad2',
      partidoId: 'p1',
      periodo: 1,
      relojMs: 350_000,
      equipoId: 'eqA',
      tipo: 'sustitucion',
      datos: { sale: 'A1', entra: 'A2' },
    });
    const distintoEquipo = crearEvento({
      id: 'subBad3',
      partidoId: 'p1',
      periodo: 1,
      relojMs: 300_000,
      equipoId: 'eqA',
      tipo: 'sustitucion',
      datos: { sale: 'A1', entra: 'B6' },
    });

    const res = calcularMinutos(
      partido,
      [saleFuera, entraEnPista, distintoEquipo],
      { periodo: 1, relojMs: 0 },
    );

    expect(res.errores.map((e) => e.codigo)).toEqual([
      'SUSTITUCION_NO_EN_PISTA',
      'SUSTITUCION_YA_EN_PISTA',
      'SUSTITUCION_EQUIPO_INVALIDO',
    ]);
    // Al ignorar las inválidas, los 5 iniciales conservaron el período completo
    expect(res.minutos.A1).toBe(600_000);
    expect(res.minutos.A6).toBe(0);
  });

  it('5. Insertar una sustitución olvidada DESPUÉS con relojMs anterior recalcula minutos y +/- cronológicamente', () => {
    const partido = crearPartido7v7();
    // Primero se carga un triple a los 04:00 restantes (240_000 ms)
    const triple = crearEvento({
      id: 't1',
      partidoId: 'p1',
      periodo: 1,
      relojMs: 240_000,
      equipoId: 'eqA',
      jugadorId: 'A1',
      tipo: 'tiro3',
      datos: { resultado: 'convertido', sinAsistencia: true },
    });
    // Después se recuerda que A6 había entrado por A5 a los 07:00 restantes (420_000 ms)
    const subOlvidada = crearEvento({
      id: 'subOld',
      partidoId: 'p1',
      periodo: 1,
      relojMs: 420_000,
      equipoId: 'eqA',
      tipo: 'sustitucion',
      datos: { sale: 'A5', entra: 'A6' },
    });

    const eventosCargados = agregarEvento(agregarEvento([], triple), subOlvidada);
    const ordenados = ordenarEventosCronologicamente(eventosCargados);
    expect(ordenados.map((e) => e.id)).toEqual(['subOld', 't1']);

    const stats = calcularEstadisticas(partido, eventosCargados, {
      periodo: 1,
      relojMs: 0,
    });

    expect(stats.jugadores.A5.minutos).toBe(180_000); // jugó de 10:00 a 07:00 = 3 min
    expect(stats.jugadores.A6.minutos).toBe(420_000); // jugó de 07:00 a 00:00 = 7 min
    // El triple fue a los 04:00 (después de la sustitución), así que cuenta para A6 y no para A5
    expect(stats.jugadores.A6.masMenos).toBe(3);
    expect(stats.jugadores.A5.masMenos).toBe(0);
  });

  it('6. +/- con puntos de ambos equipos y varias sustituciones coincide con el cálculo manual', () => {
    const partido = crearPartido7v7();
    /**
     * Escenario manual (Q1 = 10:00):
     * Inicio: eqA = [A1,A2,A3,A4,A5], eqB = [B1,B2,B3,B4,B5]
     * 1) 08:00 (480_000): eqA convierte tiro2 (+2 A -> +2 A1..A5, -2 B1..B5)
     * 2) 06:00 (360_000): Sub eqA: sale A5, entra A6 -> eqA = [A1,A2,A3,A4,A6]
     * 3) 05:00 (300_000): eqB convierte tiro3 (+3 B -> -3 A1..A4,A6; +3 B1..B5)
     * 4) 03:00 (180_000): Sub eqB: sale B1, entra B6 -> eqB = [B2,B3,B4,B5,B6]
     * 5) 01:00 ( 60_000): eqA convierte tiroLibre (+1 A -> +1 A1..A4,A6; -1 B2..B6)
     *
     * Resultado esperado hecho a mano:
     * A1..A4: +2 -3 +1 = 0
     * A5:     +2       = +2
     * A6:     -3 +1    = -2
     * B1:     -2 +3    = +1
     * B2..B5: -2 +3 -1 = 0
     * B6:     -1       = -1
     */
    const eventos: Evento[] = [
      crearEvento({
        partidoId: 'p1',
        periodo: 1,
        relojMs: 480_000,
        equipoId: 'eqA',
        jugadorId: 'A1',
        tipo: 'tiro2',
        datos: { resultado: 'convertido', sinAsistencia: true },
      }),
      crearEvento({
        partidoId: 'p1',
        periodo: 1,
        relojMs: 360_000,
        equipoId: 'eqA',
        tipo: 'sustitucion',
        datos: { sale: 'A5', entra: 'A6' },
      }),
      crearEvento({
        partidoId: 'p1',
        periodo: 1,
        relojMs: 300_000,
        equipoId: 'eqB',
        jugadorId: 'B2',
        tipo: 'tiro3',
        datos: { resultado: 'convertido', sinAsistencia: true },
      }),
      crearEvento({
        partidoId: 'p1',
        periodo: 1,
        relojMs: 180_000,
        equipoId: 'eqB',
        tipo: 'sustitucion',
        datos: { sale: 'B1', entra: 'B6' },
      }),
      crearEvento({
        partidoId: 'p1',
        periodo: 1,
        relojMs: 60_000,
        equipoId: 'eqA',
        jugadorId: 'A6',
        tipo: 'tiroLibre',
        datos: { resultado: 'convertido' },
      }),
    ];

    const { masMenos, errores } = calcularMasMenos(partido, eventos);
    expect(errores).toEqual([]);
    expect(masMenos.A1).toBe(0);
    expect(masMenos.A4).toBe(0);
    expect(masMenos.A5).toBe(2);
    expect(masMenos.A6).toBe(-2);
    expect(masMenos.B1).toBe(1);
    expect(masMenos.B2).toBe(0);
    expect(masMenos.B5).toBe(0);
    expect(masMenos.B6).toBe(-1);
    expect(masMenos.A7).toBe(0);
  });

  it('7. Desempate: eventos con mismo relojMs respetan el orden de creación', () => {
    const partido = crearPartido7v7();

    // Tiro libre de A1 y luego sustitución sale A1 / entra A6 en el mismo relojMs
    const tl = crearEvento({
      partidoId: 'p1',
      periodo: 1,
      relojMs: 300_000,
      equipoId: 'eqA',
      jugadorId: 'A1',
      tipo: 'tiroLibre',
      datos: { resultado: 'convertido' },
    });
    const sub = crearEvento({
      partidoId: 'p1',
      periodo: 1,
      relojMs: 300_000,
      equipoId: 'eqA',
      tipo: 'sustitucion',
      datos: { sale: 'A1', entra: 'A6' },
    });

    const { masMenos } = calcularMasMenos(partido, [sub, tl]);
    // Aunque en el array venía primero sub, su ordenCreacion es posterior al tl:
    // el punto cuenta para A1 (que salía) y NO para A6 (que entraba)
    expect(masMenos.A1).toBe(1);
    expect(masMenos.A6).toBe(0);
  });

  it('8. Minutos y +/- continúan correctos al cruzar de un período a otro', () => {
    const partido = crearPartido7v7();
    const eventos: Evento[] = [
      // En Q1 (5:00) sale A5 entra A6 -> A6 cierra Q1 en pista y arranca Q2 en pista
      crearEvento({
        partidoId: 'p1',
        periodo: 1,
        relojMs: 300_000,
        equipoId: 'eqA',
        tipo: 'sustitucion',
        datos: { sale: 'A5', entra: 'A6' },
      }),
      // En Q2 (8:00) eqA convierte tiro2: debe contar para A6, no para A5
      crearEvento({
        partidoId: 'p1',
        periodo: 2,
        relojMs: 480_000,
        equipoId: 'eqA',
        jugadorId: 'A6',
        tipo: 'tiro2',
        datos: { resultado: 'convertido', sinAsistencia: true },
      }),
      // En Q2 (4:00) vuelve A5 por A1
      crearEvento({
        partidoId: 'p1',
        periodo: 2,
        relojMs: 240_000,
        equipoId: 'eqA',
        tipo: 'sustitucion',
        datos: { sale: 'A1', entra: 'A5' },
      }),
    ];

    const stats = calcularEstadisticas(partido, eventos, {
      periodo: 2,
      relojMs: 0,
    });

    // A6 jugó 5m en Q1 + 10m en Q2 = 15m (900_000 ms)
    expect(stats.jugadores.A6.minutos).toBe(900_000);
    // A5 jugó 5m en Q1 + 4m en Q2 = 9m (540_000 ms)
    expect(stats.jugadores.A5.minutos).toBe(540_000);
    // A1 jugó 10m en Q1 + 6m en Q2 = 16m (960_000 ms)
    expect(stats.jugadores.A1.minutos).toBe(960_000);
    expect(stats.jugadores.A6.masMenos).toBe(2);
    expect(stats.jugadores.A5.masMenos).toBe(0);
    expect(stats.jugadores.A1.masMenos).toBe(2);
  });

  it('9. Período en curso: los minutos usan el relojMs actual (incluyendo Reloj + ahora)', () => {
    const partido = crearPartido7v7();
    const t0 = 10_000;
    const reloj = iniciar(crearReloj(), t0); // Q1 10:00 corriendo

    const sub = crearEvento({
      partidoId: 'p1',
      periodo: 1,
      relojMs: 540_000, // al minuto 1 de juego (09:00 restante)
      equipoId: 'eqA',
      tipo: 'sustitucion',
      datos: { sale: 'A5', entra: 'A6' },
    });

    // A los 150s reales (t0 + 150_000), quedan 450_000 ms (2.5 minutos jugados)
    const res = calcularMinutos(partido, [sub], {
      reloj,
      ahora: t0 + 150_000,
    });

    expect(res.minutos.A1).toBe(150_000);
    expect(res.minutos.A5).toBe(60_000);
    expect(res.minutos.A6).toBe(90_000);
  });
});
