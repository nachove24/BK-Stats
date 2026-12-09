import { calcularEstadisticas } from '../src/dominio/estadisticas.ts';
import { crearEvento } from '../src/dominio/eventos.ts';
import type { Evento, Partido } from '../src/dominio/tipos.ts';

function formatearMmSs(ms: number): string {
  const totalSeg = Math.floor(ms / 1000);
  const min = Math.floor(totalSeg / 60);
  const seg = totalSeg % 60;
  return `${String(min).padStart(2, '0')}:${String(seg).padStart(2, '0')}`;
}

function formatearMasMenos(valor: number): string {
  return valor > 0 ? `+${valor}` : String(valor);
}

const partido: Partido = {
  id: 'demo-1',
  periodos: 4,
  equipos: [
    { id: 'loc', nombre: 'Local' },
    { id: 'vis', nombre: 'Visitante' },
  ],
  jugadores: [
    { id: 'L4', numero: 4, nombre: 'Gómez', equipoId: 'loc' },
    { id: 'L5', numero: 5, nombre: 'Pérez', equipoId: 'loc' },
    { id: 'L7', numero: 7, nombre: 'Díaz', equipoId: 'loc' },
    { id: 'L9', numero: 9, nombre: 'Sosa', equipoId: 'loc' },
    { id: 'L11', numero: 11, nombre: 'Ruiz', equipoId: 'loc' },
    { id: 'L12', numero: 12, nombre: 'Vega', equipoId: 'loc' },
    { id: 'L15', numero: 15, nombre: 'Luna', equipoId: 'loc' },
    { id: 'V4', numero: 4, nombre: 'Silva', equipoId: 'vis' },
    { id: 'V6', numero: 6, nombre: 'Mora', equipoId: 'vis' },
    { id: 'V8', numero: 8, nombre: 'Ríos', equipoId: 'vis' },
    { id: 'V10', numero: 10, nombre: 'Paz', equipoId: 'vis' },
    { id: 'V13', numero: 13, nombre: 'Cruz', equipoId: 'vis' },
    { id: 'V14', numero: 14, nombre: 'Neri', equipoId: 'vis' },
    { id: 'V21', numero: 21, nombre: 'Vera', equipoId: 'vis' },
  ],
  quintetosIniciales: {
    loc: ['L4', 'L5', 'L7', 'L9', 'L11'],
    vis: ['V4', 'V6', 'V8', 'V10', 'V13'],
  },
};

const eventos: Evento[] = [
  // 08:30 -> L7 convierte tiro de 2 (Local 2 - Visitante 0)
  crearEvento({
    partidoId: 'demo-1',
    periodo: 1,
    relojMs: 510_000,
    equipoId: 'loc',
    jugadorId: 'L7',
    tipo: 'tiro2',
    datos: { resultado: 'convertido', asistenciaJugadorId: 'L4' },
  }),
  // 07:00 -> V8 convierte triple (Local 2 - Visitante 3)
  crearEvento({
    partidoId: 'demo-1',
    periodo: 1,
    relojMs: 420_000,
    equipoId: 'vis',
    jugadorId: 'V8',
    tipo: 'tiro3',
    datos: { resultado: 'convertido', sinAsistencia: true },
  }),
  // 05:00 -> Sustitución Local: sale L11, entra L12
  crearEvento({
    partidoId: 'demo-1',
    periodo: 1,
    relojMs: 300_000,
    equipoId: 'loc',
    tipo: 'sustitucion',
    datos: { sale: 'L11', entra: 'L12' },
  }),
  // 04:00 -> L12 convierte triple (Local 5 - Visitante 3)
  crearEvento({
    partidoId: 'demo-1',
    periodo: 1,
    relojMs: 240_000,
    equipoId: 'loc',
    jugadorId: 'L12',
    tipo: 'tiro3',
    datos: { resultado: 'convertido', asistenciaJugadorId: 'L4' },
  }),
  // 03:00 -> Sustitución Visitante: sale V13, entra V14
  crearEvento({
    partidoId: 'demo-1',
    periodo: 1,
    relojMs: 180_000,
    equipoId: 'vis',
    tipo: 'sustitucion',
    datos: { sale: 'V13', entra: 'V14' },
  }),
  // 01:30 -> V14 convierte 2 tiros libres (Local 5 - Visitante 5)
  crearEvento({
    partidoId: 'demo-1',
    periodo: 1,
    relojMs: 90_000,
    equipoId: 'vis',
    jugadorId: 'V14',
    tipo: 'tiroLibre',
    datos: { resultado: 'convertido' },
  }),
  crearEvento({
    partidoId: 'demo-1',
    periodo: 1,
    relojMs: 90_000,
    equipoId: 'vis',
    jugadorId: 'V14',
    tipo: 'tiroLibre',
    datos: { resultado: 'convertido' },
  }),
  // 00:30 -> L4 convierte tiro de 2 (Local 7 - Visitante 5)
  crearEvento({
    partidoId: 'demo-1',
    periodo: 1,
    relojMs: 30_000,
    equipoId: 'loc',
    jugadorId: 'L4',
    tipo: 'tiro2',
    datos: { resultado: 'convertido', sinAsistencia: true },
  }),
];

const resumen = calcularEstadisticas(partido, eventos, {
  periodo: 1,
  relojMs: 0,
});

console.log('=== BK-Stats | Demo Partido (Q1 completo: 10:00) ===');
console.log(
  `Marcador: Local ${resumen.marcador.loc} - ${resumen.marcador.vis} Visitante\n`,
);

for (const equipo of partido.equipos) {
  console.log(`--- ${equipo.nombre} ---`);
  console.log(' #  | Jugador  | MIN   | PTS |  +/-');
  console.log('----+----------+-------+-----+-----');

  const jugadoresEquipo = partido.jugadores.filter(
    (j) => j.equipoId === equipo.id,
  );
  for (const j of jugadoresEquipo) {
    const st = resumen.jugadores[j.id];
    const num = String(j.numero).padStart(2, ' ');
    const nom = j.nombre.padEnd(8, ' ');
    const min = formatearMmSs(st.minutos).padStart(5, ' ');
    const pts = String(st.pts).padStart(3, ' ');
    const mm = formatearMasMenos(st.masMenos).padStart(4, ' ');
    console.log(` ${num} | ${nom} | ${min} | ${pts} | ${mm}`);
  }
  console.log('');
}

if (resumen.errores.length > 0) {
  console.log('Errores de consistencia:', resumen.errores);
}
