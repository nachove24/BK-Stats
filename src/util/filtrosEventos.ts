import { ordenarEventosCronologicamente } from '../dominio/pista.ts';
import type { ErrorConsistencia, Evento, TipoEvento } from '../dominio/tipos.ts';

export interface FiltrosEventos {
  periodo?: number;
  equipoId?: string;
  jugadorId?: string;
  tipo?: TipoEvento;
  soloPendientes?: boolean;
  soloErroresConsistencia?: boolean;
  erroresConsistencia?: readonly ErrorConsistencia[];
}

function eventoInvolucradoEnError(
  evento: Evento,
  errores: readonly ErrorConsistencia[],
): boolean {
  return errores.some(
    (error) =>
      error.eventoId === evento.id ||
      (error.eventoId === undefined &&
        error.equipoId !== undefined &&
        error.equipoId === evento.equipoId),
  );
}

export function filtrarEventos(
  eventos: readonly Evento[],
  filtros: FiltrosEventos = {},
): Evento[] {
  const filtrados = eventos.filter((evento) => {
    if (filtros.periodo !== undefined && evento.periodo !== filtros.periodo) {
      return false;
    }
    if (filtros.equipoId !== undefined && evento.equipoId !== filtros.equipoId) {
      return false;
    }
    if (
      filtros.jugadorId !== undefined &&
      evento.jugadorId !== filtros.jugadorId &&
      !Object.values(evento.datos as Record<string, unknown>).some(
        (valor) =>
          valor === filtros.jugadorId ||
          (typeof valor === 'object' &&
            valor !== null &&
            'jugadorId' in valor &&
            valor.jugadorId === filtros.jugadorId),
      )
    ) {
      return false;
    }
    if (filtros.tipo !== undefined && evento.tipo !== filtros.tipo) return false;
    if (filtros.soloPendientes && evento.estado !== 'pendiente') return false;
    if (
      filtros.soloErroresConsistencia &&
      !eventoInvolucradoEnError(evento, filtros.erroresConsistencia ?? [])
    ) {
      return false;
    }
    return true;
  });
  return ordenarEventosCronologicamente(filtrados);
}
