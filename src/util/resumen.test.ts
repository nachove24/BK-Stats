import { describe, expect, it } from 'vitest';
import { EQUIPO_PROPIO_ID, PARTIDO_PRUEBA } from '../datosPrueba.ts';
import { crearEvento } from '../dominio/eventos.ts';
import { crearReloj } from '../dominio/reloj.ts';
import { calcularResumenSegmento } from '../dominio/resumen.ts';
import type { Evento } from '../dominio/tipos.ts';
import {
  crearCSVCompleto,
  crearCSVResumen,
  crearTextoResumen,
  formatearMinutosResumen,
  formatearPorcentajeResumen,
  nombreArchivoResumen,
  nombreArchivoResumenCompleto,
  ordenarJugadoresResumen,
} from './resumen.ts';

const RELOJ = crearReloj();

function crearTiro(
  jugadorId: string,
  periodo: number,
  relojMs: number,
  resultado: 'convertido' | 'errado',
  asistenciaJugadorId?: string,
): Evento {
  return crearEvento({
    partidoId: PARTIDO_PRUEBA.id,
    periodo,
    relojMs,
    equipoId: EQUIPO_PROPIO_ID,
    jugadorId,
    tipo: 'tiro2',
    datos: {
      resultado,
      ...(asistenciaJugadorId ? { asistenciaJugadorId } : {}),
    },
  });
}

function crearRebote(
  jugadorId: string,
  relojMs: number,
  tipo: 'ofensivo' | 'defensivo',
): Evento {
  return crearEvento({
    partidoId: PARTIDO_PRUEBA.id,
    periodo: 1,
    relojMs,
    equipoId: EQUIPO_PROPIO_ID,
    jugadorId,
    tipo: 'rebote',
    datos: { tipo },
  });
}

function crearResumen(
  eventos: readonly Evento[] = [],
  partido = PARTIDO_PRUEBA,
) {
  return calcularResumenSegmento(
    partido,
    eventos,
    { tipo: 'periodo', periodo: 1 },
    { ...RELOJ, restanteBaseMs: 0 },
    0,
  );
}

describe('utilidades de resumen', () => {
  it('exporta CSV UTF-8 con BOM, separador ;, decimales y escape de nombres', () => {
    const partido = {
      ...PARTIDO_PRUEBA,
      jugadores: PARTIDO_PRUEBA.jugadores.map((jugador, indice) =>
        indice === 0
          ? { ...jugador, nombre: 'Ána; "Pérez"\nBase' }
          : jugador,
      ),
    };
    const resumen = crearResumen(
      [
        crearTiro('p4', 1, 50_000, 'convertido'),
        crearTiro('p4', 1, 40_000, 'errado'),
      ],
      partido,
    );
    const csv = crearCSVResumen(resumen);

    expect(csv.startsWith('\uFEFFEquipo;Tipo;#;Jugador;MIN;PTS')).toBe(true);
    expect(csv).toContain('"Ána; ""Pérez""\nBase"');
    expect(csv).toContain(';50,0;');
    expect(csv).toContain(';Total;;TOTAL;');
    expect(csv).toContain('\r\n');
  });

  it('exporta todos los segmentos en un CSV con columna Segmento y filas por equipo', () => {
    const resumen = crearResumen([crearTiro('p4', 1, 50_000, 'convertido')]);
    const csv = crearCSVCompleto([
      { etiqueta: 'Q1', resumen },
      { etiqueta: 'Q2', resumen },
    ]);

    expect(csv.startsWith('\uFEFFSegmento;Equipo;Tipo;')).toBe(true);
    expect(csv.match(/Segmento;Equipo;Tipo;/g)).toHaveLength(1);
    expect(csv.match(/Q1;/g)).toHaveLength(PARTIDO_PRUEBA.jugadores.length + 2);
    expect(csv.match(/Q2;/g)).toHaveLength(PARTIDO_PRUEBA.jugadores.length + 2);
    expect(csv).toContain('Club Local;Total;;TOTAL;');
    expect(csv).toContain('Rival;Total;;TOTAL;');
  });

  it('crea texto con marcador, parciales y máximos, resolviendo empates por camiseta', () => {
    const resumen = crearResumen([
      crearTiro('p4', 1, 50_000, 'convertido', 'p5'),
      crearTiro('p5', 1, 40_000, 'convertido', 'p4'),
      crearRebote('p4', 30_000, 'ofensivo'),
      crearRebote('p5', 20_000, 'defensivo'),
    ]);
    const texto = crearTextoResumen(
      resumen,
      [{ etiqueta: 'Q1', marcador: resumen.marcador }],
      'Q1',
    );

    expect(texto).toContain('Club Local 4 - 0 Rival');
    expect(texto).toContain('Parciales: Q1 4-0');
    expect(texto).toContain('PTS: #4 Martín Gómez (2), #5 Lucas Pérez (2)');
    expect(texto).toContain('REB: #4 Martín Gómez (1), #5 Lucas Pérez (1)');
    expect(texto).toContain('AST: #4 Martín Gómez (1), #5 Lucas Pérez (1)');
    expect(crearTextoResumen(crearResumen(), [], 'Q1')).toContain(
      'Parciales: sin períodos',
    );
  });

  it('sanea el nombre de archivo y forma minutos y porcentajes', () => {
    expect(
      nombreArchivoResumen(
        'Águilas & Dúos!',
        'Rival Ñandú',
        { tipo: 'partido' },
        new Date(2026, 2, 4),
      ),
    ).toBe(
      'resumen-aguilas-duos-vs-rival-nandu-partido-2026-03-04.csv',
    );
    expect(
      nombreArchivoResumenCompleto(
        'Partido',
        'Rival',
        new Date(2026, 2, 4),
      ),
    ).toBe('resumen-partido-vs-rival-completo-2026-03-04.csv');
    expect(formatearMinutosResumen(125_999)).toBe('02:05');
    expect(formatearMinutosResumen(-1)).toBe('00:00');
    expect(formatearPorcentajeResumen(45.54)).toBe('45,5');
  });

  it('ordena ascendente, descendente, desempata por número y deja sin minutos al final', () => {
    const jugadores = crearResumen().jugadores.map((jugador) => ({
      ...jugador,
      puntos:
        jugador.jugadorId === 'p4'
          ? 10
          : jugador.jugadorId === 'p5' || jugador.jugadorId === 'p7'
            ? 5
            : 0,
      minutosMs: jugador.jugadorId === 'p9' ? 0 : 1,
    }));

    const ascendente = ordenarJugadoresResumen(jugadores, 'puntos', 'asc');
    const descendente = ordenarJugadoresResumen(jugadores, 'puntos', 'desc');

    expect(descendente[0]?.jugadorId).toBe('p4');
    expect(
      ascendente.findIndex((jugador) => jugador.jugadorId === 'p5'),
    ).toBeLessThan(
      ascendente.findIndex((jugador) => jugador.jugadorId === 'p7'),
    );
    expect(ascendente.at(-1)?.jugadorId).toBe('p9');
    const porNumero = ordenarJugadoresResumen(jugadores, 'numero', 'asc');
    const conMinutos = jugadores
      .filter((jugador) => jugador.minutosMs > 0)
      .map((jugador) => jugador.numero)
      .sort((a, b) => a - b);
    expect(porNumero.slice(0, conMinutos.length).map((jugador) => jugador.numero))
      .toEqual(conMinutos);
    expect(porNumero.slice(conMinutos.length).map((jugador) => jugador.jugadorId))
      .toEqual(['p9']);
  });
});
