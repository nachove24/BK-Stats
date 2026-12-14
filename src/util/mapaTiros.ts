import { ZONAS_CANCHA, type ZonaCancha } from '../dominio/zonas.ts';
import type { EstadisticaZonaTiros } from '../dominio/tiros.ts';

export interface FilaZonaTiros {
  id: string;
  etiqueta: string;
  zonaId: string;
  estadistica: EstadisticaZonaTiros;
}

const ZONA_VACIA: EstadisticaZonaTiros = {
  intentos: 0,
  convertidos: 0,
  porcentaje: 0,
  puntos: 0,
  puntosPorTiro: 0,
};

function canalHex(origen: string, destino: string, progreso: number): string {
  const desde = Number.parseInt(origen, 16);
  const hasta = Number.parseInt(destino, 16);
  return Math.round(desde + (hasta - desde) * progreso)
    .toString(16)
    .padStart(2, '0');
}

function mezclarColor(inicio: string, fin: string, progreso: number): string {
  return `#${canalHex(inicio.slice(1, 3), fin.slice(1, 3), progreso)}${canalHex(
    inicio.slice(3, 5),
    fin.slice(3, 5),
    progreso,
  )}${canalHex(inicio.slice(5, 7), fin.slice(5, 7), progreso)}`;
}

export function escalaColorPorcentaje(
  porcentaje: number,
  intentos: number,
): string {
  if (intentos <= 0) return '#e2e8f0';
  const valor = Math.min(100, Math.max(0, porcentaje));
  if (valor <= 50) return mezclarColor('#dc2626', '#f59e0b', valor / 50);
  return mezclarColor('#f59e0b', '#16a34a', (valor - 50) / 50);
}

export function obtenerZonasMapa(
  estadisticas: Record<string, EstadisticaZonaTiros>,
  normalizada: boolean,
): FilaZonaTiros[] {
  const zonas = normalizada
    ? ZONAS_CANCHA.filter((zona) => zona.mitad === 'izq')
    : ZONAS_CANCHA;
  return zonas.map((zona) => {
    const id = normalizada ? zona.zonaCanonica : zona.id;
    const estadistica = estadisticas[id] ?? ZONA_VACIA;
    return {
      id,
      etiqueta: normalizada
        ? zona.etiqueta.replace(/^(Izq|Der) - /, '')
        : zona.etiqueta,
      zonaId: zona.id,
      estadistica,
    };
  });
}

export function obtenerZonaGrafica(
  zonaId: string,
  normalizada: boolean,
): ZonaCancha | undefined {
  const zona = ZONAS_CANCHA.find((actual) => actual.id === zonaId);
  if (!zona || !normalizada) return zona;
  return ZONAS_CANCHA.find(
    (actual) =>
      actual.mitad === 'izq' && actual.zonaCanonica === zona.zonaCanonica,
  );
}
