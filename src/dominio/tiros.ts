import type { SegmentoResumen } from './resumen.ts';
import { ordenarEventosCronologicamente } from './pista.ts';
import type { Evento, Partido } from './tipos.ts';
import { obtenerZona, type ZonaCancha } from './zonas.ts';

export interface FiltrosTiros {
  segmento?: SegmentoResumen;
  equipoId?: string;
  jugadorId?: string;
  tipo?: 'todos' | 'dos' | 'tres';
  resultado?: 'todos' | 'convertidos' | 'errados';
}

export interface TiroDeZona {
  eventoId: string;
  equipoId: string;
  jugadorId: string;
  periodo: number;
  relojMs: number;
  tipo: 'dos' | 'tres';
  convertido: boolean | null;
  zonaId: string | null;
  asistenteId: string | null;
  mitad: ZonaCancha['mitad'] | null;
}

export interface EstadisticaZonaTiros {
  intentos: number;
  convertidos: number;
  porcentaje: number;
  puntos: number;
  puntosPorTiro: number;
}

export interface ResultadoTirosPorZona {
  tiros: TiroDeZona[];
  porZona: Record<string, EstadisticaZonaTiros>;
  porZonaNormalizada: Record<string, EstadisticaZonaTiros>;
  sinZona: { intentos: number; convertidos: number };
  pendientes: number;
  inconsistencias: string[];
  totales: {
    intentos: number;
    convertidos: number;
    porcentaje: number;
    puntos: number;
  };
}

function coincideSegmento(
  periodo: number,
  segmento: SegmentoResumen | undefined,
): boolean {
  if (!segmento || segmento.tipo === 'partido') return true;
  if (segmento.tipo === 'periodo') return periodo === segmento.periodo;
  return segmento.mitad === 1
    ? periodo === 1 || periodo === 2
    : periodo === 3 || periodo === 4;
}

function crearEstadistica(): EstadisticaZonaTiros {
  return {
    intentos: 0,
    convertidos: 0,
    porcentaje: 0,
    puntos: 0,
    puntosPorTiro: 0,
  };
}

function acumular(
  estadistica: EstadisticaZonaTiros,
  tiro: TiroDeZona,
): void {
  estadistica.intentos += 1;
  if (tiro.convertido) {
    estadistica.convertidos += 1;
    estadistica.puntos += tiro.tipo === 'tres' ? 3 : 2;
  }
}

function finalizar(estadistica: EstadisticaZonaTiros): void {
  estadistica.porcentaje =
    estadistica.intentos === 0
      ? 0
      : (estadistica.convertidos / estadistica.intentos) * 100;
  estadistica.puntosPorTiro =
    estadistica.intentos === 0
      ? 0
      : estadistica.puntos / estadistica.intentos;
}

function convertirEvento(
  evento: Extract<Evento, { tipo: 'tiro2' | 'tiro3' }>,
  equipoId: string | undefined,
): TiroDeZona {
  const zona = evento.zona ? obtenerZona(evento.zona) : undefined;
  return {
    eventoId: evento.id,
    equipoId: equipoId ?? '',
    jugadorId: evento.jugadorId ?? '',
    periodo: evento.periodo,
    relojMs: evento.relojMs,
    tipo: evento.tipo === 'tiro2' ? 'dos' : 'tres',
    convertido:
      evento.datos.resultado === 'convertido'
        ? true
        : evento.datos.resultado === 'errado'
          ? false
          : null,
    zonaId: zona?.id ?? null,
    asistenteId: evento.datos.asistenciaJugadorId ?? null,
    mitad: zona?.mitad ?? null,
  };
}

export function tirosPorZona(
  partido: Partido,
  eventos: readonly Evento[],
  filtros: FiltrosTiros = {},
): ResultadoTirosPorZona {
  const equipoDeJugador = new Map(
    partido.jugadores.map((jugador) => [jugador.id, jugador.equipoId]),
  );
  const tiros = ordenarEventosCronologicamente(eventos)
    .filter(
      (evento): evento is Extract<Evento, { tipo: 'tiro2' | 'tiro3' }> =>
        evento.partidoId === partido.id &&
        (evento.tipo === 'tiro2' || evento.tipo === 'tiro3') &&
        coincideSegmento(evento.periodo, filtros.segmento),
    )
    .map((evento) =>
      convertirEvento(
        evento,
        evento.equipoId ??
          (evento.jugadorId
            ? equipoDeJugador.get(evento.jugadorId)
            : undefined),
      ),
    )
    .filter((tiro) => {
      if (filtros.equipoId && tiro.equipoId !== filtros.equipoId) return false;
      if (filtros.jugadorId && tiro.jugadorId !== filtros.jugadorId) return false;
      if (filtros.tipo && filtros.tipo !== 'todos' && tiro.tipo !== filtros.tipo) {
        return false;
      }
      if (filtros.resultado === 'convertidos' && tiro.convertido !== true) {
        return false;
      }
      if (filtros.resultado === 'errados' && tiro.convertido !== false) {
        return false;
      }
      return true;
    });

  const porZona: Record<string, EstadisticaZonaTiros> = {};
  const porZonaNormalizada: Record<string, EstadisticaZonaTiros> = {};
  const sinZona = { intentos: 0, convertidos: 0 };
  const totales = { intentos: 0, convertidos: 0, porcentaje: 0, puntos: 0 };
  const inconsistencias: string[] = [];
  let pendientes = 0;

  for (const tiro of tiros) {
    totales.intentos += 1;
    if (tiro.convertido === null) {
      pendientes += 1;
    } else if (tiro.convertido) {
      totales.convertidos += 1;
      totales.puntos += tiro.tipo === 'tres' ? 3 : 2;
    }

    if (!tiro.zonaId) {
      sinZona.intentos += 1;
      if (tiro.convertido) sinZona.convertidos += 1;
      continue;
    }

    const zona = obtenerZona(tiro.zonaId)!;
    (porZona[tiro.zonaId] ??= crearEstadistica());
    (porZonaNormalizada[zona.zonaCanonica] ??= crearEstadistica());
    acumular(porZona[tiro.zonaId]!, tiro);
    acumular(porZonaNormalizada[zona.zonaCanonica]!, tiro);
    if (
      (tiro.tipo === 'dos' && zona.categoria === 'tres') ||
      (tiro.tipo === 'tres' && zona.categoria === 'dos')
    ) {
      inconsistencias.push(tiro.eventoId);
    }
  }

  for (const estadistica of Object.values(porZona)) finalizar(estadistica);
  for (const estadistica of Object.values(porZonaNormalizada)) {
    finalizar(estadistica);
  }
  totales.porcentaje =
    totales.intentos === 0
      ? 0
      : (totales.convertidos / totales.intentos) * 100;

  return {
    tiros,
    porZona,
    porZonaNormalizada,
    sinZona,
    pendientes,
    inconsistencias,
    totales,
  };
}

function hashDeterminista(texto: string): number {
  let hash = 2166136261;
  for (let indice = 0; indice < texto.length; indice += 1) {
    hash ^= texto.charCodeAt(indice);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function radicalInversa(valor: number, base: number): number {
  let resto = valor;
  let fraccion = 0;
  let divisor = 1;
  while (resto > 0) {
    divisor *= base;
    fraccion += (resto % base) / divisor;
    resto = Math.floor(resto / base);
  }
  return fraccion;
}

export function posicionMarcador(
  eventoId: string,
  zonaId: string,
): { x: number; y: number } {
  const zona = obtenerZona(zonaId);
  if (!zona) {
    throw new RangeError(`No existe la zona "${zonaId}".`);
  }

  const indice = hashDeterminista(eventoId) + 1;
  const caja = zona.dispersion;
  const margen = 0.04;
  const x = margen + radicalInversa(indice, 2) * (1 - 2 * margen);
  const y = margen + radicalInversa(indice, 3) * (1 - 2 * margen);
  return {
    x: caja.x + x * caja.ancho,
    y: caja.y + y * caja.alto,
  };
}
