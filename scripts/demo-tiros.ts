import { crearEvento, type EntradaCrearEvento } from '../src/dominio/eventos.ts';
import { crearReloj } from '../src/dominio/reloj.ts';
import { serieMarcador } from '../src/dominio/serieMarcador.ts';
import { tirosPorZona } from '../src/dominio/tiros.ts';
import type { Evento, TipoEvento } from '../src/dominio/tipos.ts';
import {
  EQUIPO_PROPIO_ID,
  EQUIPO_RIVAL_ID,
  PARTIDO_PRUEBA,
} from '../src/datosPrueba.ts';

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
    id: 'demo-1',
    periodo: 1,
    relojMs: 520_000,
    equipoId: EQUIPO_PROPIO_ID,
    jugadorId: 'p7',
    zona: 'izq-pintura',
    tipo: 'tiro2',
    datos: { resultado: 'convertido', asistenciaJugadorId: 'p4' },
  }),
  evento({
    id: 'demo-2',
    periodo: 1,
    relojMs: 490_000,
    equipoId: EQUIPO_PROPIO_ID,
    jugadorId: 'p5',
    zona: 'izq-esquina-izquierda-de-triple',
    tipo: 'tiro3',
    datos: { resultado: 'errado' },
  }),
  evento({
    id: 'demo-3',
    periodo: 1,
    relojMs: 410_000,
    equipoId: EQUIPO_RIVAL_ID,
    jugadorId: 'r4',
    zona: 'der-ala-derecha-de-triple',
    tipo: 'tiro3',
    datos: { resultado: 'convertido' },
  }),
  evento({
    id: 'demo-4',
    periodo: 2,
    relojMs: 500_000,
    equipoId: EQUIPO_PROPIO_ID,
    jugadorId: 'p7',
    zona: 'izq-media-distancia-central',
    tipo: 'tiro2',
    datos: { resultado: 'convertido' },
  }),
  evento({
    id: 'demo-5',
    periodo: 2,
    relojMs: 450_000,
    equipoId: EQUIPO_PROPIO_ID,
    jugadorId: 'p5',
    zona: 'izq-ala-izquierda-de-triple',
    tipo: 'tiro2',
    datos: { resultado: 'errado' },
  }),
  evento({
    id: 'demo-6',
    periodo: 2,
    relojMs: 400_000,
    equipoId: EQUIPO_RIVAL_ID,
    jugadorId: 'r5',
    zona: 'der-pintura',
    tipo: 'tiro3',
    datos: { resultado: 'convertido' },
  }),
  evento({
    id: 'demo-7',
    periodo: 2,
    relojMs: 300_000,
    equipoId: EQUIPO_PROPIO_ID,
    jugadorId: 'p7',
    zona: 'izq-esquina-derecha-de-triple',
    tipo: 'tiroLibre',
    datos: { resultado: 'convertido' },
  }),
  evento({
    id: 'demo-8',
    periodo: 2,
    relojMs: 200_000,
    equipoId: EQUIPO_PROPIO_ID,
    jugadorId: 'p7',
    zona: 'izq-ala-izquierda-de-triple',
    tipo: 'tiro3',
    datos: {},
  }),
  evento({
    id: 'demo-9',
    periodo: 3,
    relojMs: 300_000,
    equipoId: EQUIPO_PROPIO_ID,
    jugadorId: 'p5',
    tipo: 'tiro2',
    datos: { resultado: 'errado' },
  }),
];

const resumenLocal = tirosPorZona(PARTIDO_PRUEBA, eventos, {
  equipoId: EQUIPO_PROPIO_ID,
});
const resumenJugador = tirosPorZona(PARTIDO_PRUEBA, eventos, {
  equipoId: EQUIPO_PROPIO_ID,
  jugadorId: 'p7',
});

console.log('=== BK Stats | Demo de tiros por zona ===');
console.log('\n--- Zonas del equipo local | partido completo ---');
console.table(resumenLocal.porZona);
console.log('\n--- Zonas del jugador p7 | partido completo ---');
console.table(resumenJugador.porZona);
console.log('\n--- Totales del equipo local ---');
console.table(resumenLocal.totales);
console.log('\n--- Tiros sin zona ---');
console.table(resumenLocal.sinZona);
console.log('\n--- Tiros pendientes ---');
console.table(resumenLocal.tiros.filter((tiro) => tiro.convertido === null));
console.log('\n--- Inconsistencias zona/tipo ---');
console.table(resumenLocal.inconsistencias);
console.log('\n--- Primeros puntos de la serie ---');
const reloj = crearReloj({ duracionPeriodoMs: 600_000 });
const serie = serieMarcador(PARTIDO_PRUEBA, eventos, {
  ...reloj,
  periodo: 2,
  restanteBaseMs: 0,
  ahora: 0,
});
console.table(serie.puntos.slice(0, 5));
