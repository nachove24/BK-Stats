import { crearEvento, type EntradaCrearEvento } from '../src/dominio/eventos.ts';
import { crearReloj } from '../src/dominio/reloj.ts';
import { calcularResumenSegmento, type SegmentoResumen } from '../src/dominio/resumen.ts';
import type { Evento, TipoEvento } from '../src/dominio/tipos.ts';
import { EQUIPO_PROPIO_ID, EQUIPO_RIVAL_ID, PARTIDO_PRUEBA } from '../src/datosPrueba.ts';

const duracionPeriodoMs = 10 * 60 * 1000;
const reloj = crearReloj({ duracionPeriodoMs });
let ordenCreacion = 0;

function evento<T extends TipoEvento>(
  entrada: Omit<EntradaCrearEvento<T>, 'partidoId' | 'ordenCreacion'>,
): Evento {
  ordenCreacion += 1;
  return crearEvento<T>({
    ...entrada,
    partidoId: PARTIDO_PRUEBA.id,
    ordenCreacion,
  }) as Evento;
}

const eventos: Evento[] = [
  evento({
    periodo: 1,
    relojMs: 520_000,
    equipoId: EQUIPO_PROPIO_ID,
    jugadorId: 'p7',
    tipo: 'tiro2',
    datos: { resultado: 'convertido', asistenciaJugadorId: 'p4' },
  }),
  evento({
    periodo: 1,
    relojMs: 490_000,
    equipoId: EQUIPO_PROPIO_ID,
    jugadorId: 'p5',
    tipo: 'tiro3',
    datos: {
      resultado: 'errado',
      rebote: {
        tipo: 'ofensivo',
        equipoId: EQUIPO_PROPIO_ID,
        jugadorId: 'p5',
      },
    },
  }),
  evento({
    periodo: 1,
    relojMs: 300_000,
    equipoId: EQUIPO_PROPIO_ID,
    tipo: 'sustitucion',
    datos: { sale: 'p11', entra: 'p12' },
  }),
  evento({
    periodo: 1,
    relojMs: 250_000,
    equipoId: EQUIPO_PROPIO_ID,
    jugadorId: 'p12',
    tipo: 'tiro3',
    datos: { resultado: 'convertido', asistenciaJugadorId: 'p4' },
  }),
  evento({
    periodo: 1,
    relojMs: 181_000,
    equipoId: EQUIPO_PROPIO_ID,
    jugadorId: 'p5',
    tipo: 'falta',
    datos: { tipo: 'personal', sobreTiro: 'tiro2', tirosLibres: 2 },
  }),
  evento({
    periodo: 1,
    relojMs: 180_000,
    equipoId: EQUIPO_RIVAL_ID,
    jugadorId: 'r4',
    tipo: 'tiroLibre',
    datos: { resultado: 'convertido' },
  }),
  evento({
    periodo: 1,
    relojMs: 0,
    equipoId: EQUIPO_PROPIO_ID,
    tipo: 'sustitucion',
    datos: { sale: 'p4', entra: 'p15' },
  }),
  evento({
    periodo: 2,
    relojMs: 500_000,
    equipoId: EQUIPO_PROPIO_ID,
    jugadorId: 'p7',
    tipo: 'tiro2',
    datos: { resultado: 'convertido', sinAsistencia: true },
  }),
  evento({
    periodo: 2,
    relojMs: 450_000,
    equipoId: EQUIPO_PROPIO_ID,
    jugadorId: 'p5',
    tipo: 'rebote',
    datos: { tipo: 'defensivo' },
  }),
  evento({
    periodo: 2,
    relojMs: 400_000,
    equipoId: EQUIPO_PROPIO_ID,
    jugadorId: 'p12',
    tipo: 'tiro3',
    datos: {
      resultado: 'errado',
      rebote: {
        tipo: 'defensivo',
        equipoId: EQUIPO_RIVAL_ID,
        jugadorId: 'r6',
      },
    },
  }),
  evento({
    periodo: 2,
    relojMs: 300_000,
    equipoId: EQUIPO_PROPIO_ID,
    tipo: 'sustitucion',
    datos: { sale: 'p7', entra: 'p4' },
  }),
];

function formatearMinutos(ms: number): string {
  const segundos = Math.floor(ms / 1000);
  return `${Math.floor(segundos / 60)}:${String(segundos % 60).padStart(2, '0')}`;
}

function formatearTiros(
  tiro: { convertidos: number; intentos: number; porcentaje: number },
): string {
  return `${tiro.convertidos}/${tiro.intentos} (${tiro.porcentaje.toFixed(1)}%)`;
}

const segmentos: { titulo: string; segmento: SegmentoResumen }[] = [
  { titulo: 'Q1', segmento: { tipo: 'periodo', periodo: 1 } },
  { titulo: 'Q2', segmento: { tipo: 'periodo', periodo: 2 } },
  { titulo: 'Primera mitad', segmento: { tipo: 'mitad', mitad: 1 } },
  { titulo: 'Partido entero', segmento: { tipo: 'partido' } },
];

console.log('=== BK Stats | Demo de resumen por segmento ===');
for (const { titulo, segmento } of segmentos) {
  const resumen = calcularResumenSegmento(
    PARTIDO_PRUEBA,
    eventos,
    segmento,
    { ...reloj, periodo: 2, restanteBaseMs: 0 },
    0,
  );
  const filas = resumen.jugadores
    .filter((jugador) => jugador.equipoId === EQUIPO_PROPIO_ID)
    .map((jugador) => ({
      '#': jugador.numero,
      Jugador: jugador.nombre,
      PTS: jugador.puntos,
      '2P': formatearTiros(jugador.tiros2),
      '3P': formatearTiros(jugador.tiros3),
      TC: formatearTiros(jugador.tirosCampo),
      TL: formatearTiros(jugador.tirosLibres),
      REB: jugador.rebotes.total,
      AST: jugador.asistencias,
      ROB: jugador.robos,
      TAP: jugador.tapones,
      PER: jugador.perdidas,
      FAL: jugador.faltasCometidas,
      MIN: formatearMinutos(jugador.minutosMs),
      '+/-': jugador.masMenos,
    }));

  console.log(`\n--- ${titulo} | ${PARTIDO_PRUEBA.equipos[0].nombre} ---`);
  console.table(filas);
}
