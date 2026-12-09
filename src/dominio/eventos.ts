import { calcularCamposFaltantes } from './configEventos.ts';
import type {
  DatosEventoPorTipo,
  Evento,
  EventoBase,
  TipoEvento,
} from './tipos.ts';

export interface EntradaCrearEvento<T extends TipoEvento = TipoEvento> {
  id?: string;
  partidoId: string;
  periodo: number;
  relojMs: number;
  ordenCreacion?: number;
  zona?: string;
  equipoId?: string;
  jugadorId?: string;
  tipo: T;
  datos?: Partial<DatosEventoPorTipo[T]>;
}

export interface ActualizacionEvento {
  periodo?: number;
  relojMs?: number;
  zona?: string;
  equipoId?: string;
  jugadorId?: string;
  tipo?: TipoEvento;
  datos?: Record<string, unknown>;
}

let secuenciaCreacion = 0;

function generarIdEvento(): string {
  const cryptoApi = (
    globalThis as { crypto?: { randomUUID?: () => string } }
  ).crypto;
  if (typeof cryptoApi?.randomUUID === 'function') {
    return cryptoApi.randomUUID();
  }
  return `ev_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

function recalcularEstado<T extends TipoEvento>(
  tipo: T,
  campos: {
    id: string;
    partidoId: string;
    periodo: number;
    relojMs: number;
    ordenCreacion: number;
    zona?: string;
    equipoId?: string;
    jugadorId?: string;
    datos: DatosEventoPorTipo[T];
  },
): EventoBase<T> {
  const faltan = calcularCamposFaltantes(tipo, {
    equipoId: campos.equipoId,
    jugadorId: campos.jugadorId,
    datos: campos.datos as Record<string, unknown>,
  });

  return {
    ...campos,
    tipo,
    estado: faltan.length === 0 ? 'completo' : 'pendiente',
    faltan,
  };
}

/** Crea un nuevo evento inmutable calculando `estado` y `faltan` desde la config. */
export function crearEvento<T extends TipoEvento>(
  entrada: EntradaCrearEvento<T>,
): EventoBase<T> {
  const datos = { ...(entrada.datos ?? {}) } as DatosEventoPorTipo[T];

  return recalcularEstado(entrada.tipo, {
    id: entrada.id ?? generarIdEvento(),
    partidoId: entrada.partidoId,
    periodo: entrada.periodo,
    relojMs: entrada.relojMs,
    ordenCreacion: entrada.ordenCreacion ?? ++secuenciaCreacion,
    zona: entrada.zona,
    equipoId: entrada.equipoId,
    jugadorId: entrada.jugadorId,
    datos,
  });
}

/** Agrega un evento al final de la lista sin mutar la lista original. */
export function agregarEvento(
  eventos: readonly Evento[],
  evento: Evento,
): Evento[] {
  return [...eventos, evento];
}

/** Inserta un evento en la posición indicada (o al final si se omite). */
export function insertarEvento(
  eventos: readonly Evento[],
  evento: Evento,
  indice?: number,
): Evento[] {
  if (indice === undefined || indice < 0 || indice >= eventos.length) {
    return [...eventos, evento];
  }
  return [...eventos.slice(0, indice), evento, ...eventos.slice(indice)];
}

function actualizarEventoEnLista(
  eventos: readonly Evento[],
  eventoId: string,
  cambios: ActualizacionEvento,
): Evento[] {
  return eventos.map((evento) => {
    if (evento.id !== eventoId) return evento;

    const tipo = cambios.tipo ?? evento.tipo;
    const datosCombinados = {
      ...(evento.datos as Record<string, unknown>),
      ...(cambios.datos ?? {}),
    };

    const actualizado = recalcularEstado(tipo, {
      id: evento.id,
      partidoId: evento.partidoId,
      periodo: 'periodo' in cambios && cambios.periodo !== undefined ? cambios.periodo : evento.periodo,
      relojMs: 'relojMs' in cambios && cambios.relojMs !== undefined ? cambios.relojMs : evento.relojMs,
      ordenCreacion: evento.ordenCreacion,
      zona: 'zona' in cambios ? cambios.zona : evento.zona,
      equipoId: 'equipoId' in cambios ? cambios.equipoId : evento.equipoId,
      jugadorId: 'jugadorId' in cambios ? cambios.jugadorId : evento.jugadorId,
      datos: datosCombinados as DatosEventoPorTipo[typeof tipo],
    });

    return actualizado as Evento;
  });
}

/** Completa campos faltantes de un evento existente y recalcula su estado. */
export function completarEvento(
  eventos: readonly Evento[],
  eventoId: string,
  cambios: ActualizacionEvento,
): Evento[] {
  return actualizarEventoEnLista(eventos, eventoId, cambios);
}

/** Edita cualquier campo de un evento existente de forma inmutable. */
export function editarEvento(
  eventos: readonly Evento[],
  eventoId: string,
  cambios: ActualizacionEvento,
): Evento[] {
  return actualizarEventoEnLista(eventos, eventoId, cambios);
}

/** Elimina el evento con el `eventoId` indicado sin mutar la lista original. */
export function eliminarEvento(
  eventos: readonly Evento[],
  eventoId: string,
): Evento[] {
  return eventos.filter((evento) => evento.id !== eventoId);
}

/** Deshace (quita) el último evento de la lista de forma inmutable. */
export function deshacerUltimoEvento(eventos: readonly Evento[]): Evento[] {
  if (eventos.length === 0) return [];
  return eventos.slice(0, -1);
}
