import { CONFIG_EVENTOS } from '../dominio/configEventos.ts';
import type { Evento, Partido } from '../dominio/tipos.ts';

export const ETIQUETAS_OPCIONES: Record<string, string> = {
  convertido: 'Convertido',
  errado: 'Errado',
  ofensivo: 'Ofensivo',
  defensivo: 'Defensivo',
  personal: 'Personal',
  ofensiva: 'Ofensiva',
  tecnica: 'Técnica',
  antideportiva: 'Antideportiva',
  descalificante: 'Descalificante',
  ninguno: 'Ninguno',
  tiro2: 'Tiro de 2',
  tiro3: 'Tiro de 3',
  fueraDeLimites: 'Fuera de límites',
  robo: 'Robo',
  pasos: 'Pasos',
  cambioDireccion: 'Cambio de dirección',
  otra: 'Otra',
};

const ETIQUETAS_FALTANTES: Record<string, string> = {
  equipoId: '¿equipo?',
  jugadorId: '¿quién?',
  'datos.resultado': '¿convertido o errado?',
  'datos.asistencia': '¿asistencia?',
  'datos.taponJugadorId': '¿tapón?',
  'datos.rebote': '¿rebote?',
  'datos.tipo': '¿tipo?',
  'datos.roboJugadorId': '¿quién robó?',
  'datos.sale': '¿quién sale?',
  'datos.entra': '¿quién entra?',
};

export function formatearRelojMs(
  ms: number,
  conDecimasUltimoMinuto = true,
): string {
  const acotado = Math.max(0, ms);
  if (conDecimasUltimoMinuto && acotado < 60_000) {
    const decimasTotales = Math.floor(acotado / 100);
    const decimas = decimasTotales % 10;
    const segundos = Math.floor(decimasTotales / 10);
    return `00:${String(segundos).padStart(2, '0')}.${decimas}`;
  }

  const totalSeg = Math.floor(acotado / 1000);
  const minutos = Math.floor(totalSeg / 60);
  const segundos = totalSeg % 60;
  return `${String(minutos).padStart(2, '0')}:${String(segundos).padStart(2, '0')}`;
}

export function etiquetaPeriodo(
  periodo: number,
  periodosRegulares: number,
): string {
  if (periodo <= periodosRegulares) {
    return `Q${periodo}`;
  }
  return `PR${periodo - periodosRegulares}`;
}

export function describirPendiente(evento: Evento): string {
  const nombreEvento = CONFIG_EVENTOS[evento.tipo].etiqueta;
  if (evento.tipo === 'puntosEquipo') {
    return `${nombreEvento} +${evento.datos.puntos}`;
  }
  const primerFaltante = evento.faltan[0];
  if (!primerFaltante) return nombreEvento;
  const detalle = ETIQUETAS_FALTANTES[primerFaltante] ?? primerFaltante;
  return `${nombreEvento}: ${detalle}`;
}

export function nombreJugadorCorto(
  partido: Partido,
  jugadorId?: string,
  equipoId?: string,
): string {
  if (jugadorId) {
    const j = partido.jugadores.find((jug) => jug.id === jugadorId);
    if (j) return `#${j.numero} ${j.nombre.split(' ')[0]}`;
  }
  if (equipoId) {
    const eq = partido.equipos.find((e) => e.id === equipoId);
    if (eq) return eq.nombre;
  }
  return 'Sin asignar';
}

export function describirEventoHistorial(
  evento: Evento,
  partido: Partido,
): string {
  const base = CONFIG_EVENTOS[evento.tipo].etiqueta;

  switch (evento.tipo) {
    case 'tiro2':
    case 'tiro3':
    case 'tiroLibre': {
      const res = evento.datos.resultado
        ? ` (${ETIQUETAS_OPCIONES[evento.datos.resultado]})`
        : '';
      return `${base}${res}`;
    }
    case 'puntosEquipo':
      return `${base} +${evento.datos.puntos}`;
    case 'rebote': {
      const tipo = evento.datos.tipo
        ? ` (${ETIQUETAS_OPCIONES[evento.datos.tipo]})`
        : '';
      return `${base}${tipo}`;
    }
    case 'falta': {
      const tipo = evento.datos.tipo
        ? ` (${ETIQUETAS_OPCIONES[evento.datos.tipo]})`
        : '';
      return `${base}${tipo}`;
    }
    case 'perdida': {
      const tipo = evento.datos.tipo
        ? ` (${ETIQUETAS_OPCIONES[evento.datos.tipo]})`
        : '';
      return `${base}${tipo}`;
    }
    case 'sustitucion':
      return `Cambio: sale ${nombreJugadorCorto(
        partido,
        evento.datos.sale,
      )} / entra ${nombreJugadorCorto(partido, evento.datos.entra)}`;
    default: {
      void partido;
      return base;
    }
  }
}
