import {
  CONFIG_RELOJ_POR_DEFECTO,
  duracionDePeriodoMs,
  obtenerRestanteMs,
  type ConfigReloj,
  type Reloj,
} from './reloj.ts';
import { esPuntosEquipoValido } from './configEventos.ts';
import type {
  ErrorConsistencia,
  Evento,
  EventoBase,
  Partido,
} from './tipos.ts';

export type InstanteReloj =
  | { reloj: Reloj; ahora: number }
  | { periodo: number; relojMs: number; configReloj?: Partial<ConfigReloj> };

export interface ResultadoQuinteto {
  quinteto: string[];
  errores: ErrorConsistencia[];
}

export interface ResultadoMinutos {
  minutos: Record<string, number>;
  errores: ErrorConsistencia[];
}

export interface ResultadoMasMenos {
  masMenos: Record<string, number>;
  errores: ErrorConsistencia[];
}

/**
 * Ordena los eventos cronológicamente según el tiempo de partido:
 * período ascendente, relojMs descendente, y ordenCreacion ascendente para empates.
 */
export function ordenarEventosCronologicamente(
  eventos: readonly Evento[],
): Evento[] {
  return [...eventos].sort((a, b) => {
    if (a.periodo !== b.periodo) return a.periodo - b.periodo;
    if (a.relojMs !== b.relojMs) return b.relojMs - a.relojMs;
    return a.ordenCreacion - b.ordenCreacion;
  });
}

function crearMapaEquipoDeJugador(partido: Partido): Map<string, string> {
  const mapa = new Map<string, string>();
  for (const jugador of partido.jugadores) {
    mapa.set(jugador.id, jugador.equipoId);
  }
  return mapa;
}

function inicializarEnPista(
  partido: Partido,
  equipoDeJugador: Map<string, string>,
  equiposAValidar: readonly string[],
): {
  enPista: Record<string, Set<string>>;
  errores: ErrorConsistencia[];
} {
  const enPista: Record<string, Set<string>> = {};
  const errores: ErrorConsistencia[] = [];

  for (const equipoId of equiposAValidar) {
    const inicial = partido.quintetosIniciales?.[equipoId];
    const conjunto = new Set<string>();

    if (!inicial || inicial.length !== 5) {
      errores.push({
        codigo: 'QUINTETO_INICIAL_INVALIDO',
        equipoId,
        mensaje: `El equipo ${equipoId} debe tener exactamente 5 jugadores en el quinteto inicial.`,
      });
    } else {
      let valido = true;
      for (const jugadorId of inicial) {
        if (equipoDeJugador.get(jugadorId) !== equipoId) {
          valido = false;
        } else {
          conjunto.add(jugadorId);
        }
      }
      if (!valido || conjunto.size !== 5) {
        errores.push({
          codigo: 'QUINTETO_INICIAL_INVALIDO',
          equipoId,
          mensaje: `El quinteto inicial del equipo ${equipoId} contiene jugadores repetidos o de otro equipo.`,
        });
      }
    }

    enPista[equipoId] = conjunto;
  }

  return { enPista, errores };
}

function aplicarSustitucion(
  evento: EventoBase<'sustitucion'>,
  enPista: Record<string, Set<string>>,
  equipoDeJugador: Map<string, string>,
  errores: ErrorConsistencia[],
): boolean {
  const { equipoId, id: eventoId } = evento;
  const { sale, entra } = evento.datos;

  if (!equipoId || !sale || !entra || !enPista[equipoId]) {
    errores.push({
      codigo: 'SUSTITUCION_INCOMPLETA',
      eventoId,
      equipoId,
      mensaje: 'La sustitución requiere equipoId, jugador que sale y jugador que entra.',
    });
    return false;
  }

  if (sale === entra) {
    errores.push({
      codigo: 'SUSTITUCION_MISMO_JUGADOR',
      eventoId,
      equipoId,
      mensaje: `El jugador ${sale} no puede salir y entrar en la misma sustitución.`,
    });
    return false;
  }

  if (
    equipoDeJugador.get(sale) !== equipoId ||
    equipoDeJugador.get(entra) !== equipoId
  ) {
    errores.push({
      codigo: 'SUSTITUCION_EQUIPO_INVALIDO',
      eventoId,
      equipoId,
      mensaje: `Los jugadores ${sale} y ${entra} deben pertenecer al equipo ${equipoId}.`,
    });
    return false;
  }

  const pistaEquipo = enPista[equipoId];
  if (!pistaEquipo.has(sale)) {
    errores.push({
      codigo: 'SUSTITUCION_NO_EN_PISTA',
      eventoId,
      equipoId,
      mensaje: `El jugador ${sale} no está en pista y no puede salir.`,
    });
    return false;
  }

  if (pistaEquipo.has(entra)) {
    errores.push({
      codigo: 'SUSTITUCION_YA_EN_PISTA',
      eventoId,
      equipoId,
      mensaje: `El jugador ${entra} ya se encuentra en pista.`,
    });
    return false;
  }

  pistaEquipo.delete(sale);
  pistaEquipo.add(entra);
  return true;
}

function resolverInstanteReloj(
  partido: Partido,
  instante: InstanteReloj,
): { periodoActual: number; relojActualMs: number; configReloj: ConfigReloj } {
  if ('reloj' in instante) {
    return {
      periodoActual: instante.reloj.periodo,
      relojActualMs: obtenerRestanteMs(instante.reloj, instante.ahora),
      configReloj: instante.reloj.config,
    };
  }

  return {
    periodoActual: instante.periodo,
    relojActualMs: instante.relojMs,
    configReloj: {
      ...CONFIG_RELOJ_POR_DEFECTO,
      periodosRegulares: partido.periodos,
      ...instante.configReloj,
    },
  };
}

/**
 * Devuelve los jugadores en pista del `equipoId` en el instante `(periodo, relojMs)`,
 * incluyendo las sustituciones ocurridas hasta ese `relojMs` inclusive.
 */
export function quintetoEnPista(
  partido: Partido,
  eventos: readonly Evento[],
  periodo: number,
  relojMs: number,
  equipoId: string,
): ResultadoQuinteto {
  const equipoDeJugador = crearMapaEquipoDeJugador(partido);
  const { enPista, errores } = inicializarEnPista(partido, equipoDeJugador, [
    equipoId,
  ]);

  const ordenados = ordenarEventosCronologicamente(
    eventos.filter(
      (e) =>
        e.partidoId === partido.id &&
        e.tipo === 'sustitucion' &&
        e.equipoId === equipoId,
    ),
  );

  for (const ev of ordenados) {
    if (ev.periodo > periodo) break;
    if (ev.periodo === periodo && ev.relojMs < relojMs) break;
    if (ev.tipo === 'sustitucion') {
      aplicarSustitucion(ev, enPista, equipoDeJugador, errores);
    }
  }

  return {
    quinteto: [...(enPista[equipoId] ?? [])],
    errores,
  };
}

/**
 * Calcula los minutos jugados (en ms) por cada jugador hasta `instanteActual`.
 * Para períodos ya finalizados computa su duración completa; para el período actual usa su relojMs.
 */
export function calcularMinutos(
  partido: Partido,
  eventos: readonly Evento[],
  instanteActual: InstanteReloj,
): ResultadoMinutos {
  const equipoDeJugador = crearMapaEquipoDeJugador(partido);
  const idsEquipos = partido.equipos.map((e) => e.id);
  const { enPista, errores } = inicializarEnPista(
    partido,
    equipoDeJugador,
    idsEquipos,
  );

  const minutos: Record<string, number> = {};
  for (const jugador of partido.jugadores) {
    minutos[jugador.id] = 0;
  }

  const { periodoActual, relojActualMs, configReloj } = resolverInstanteReloj(
    partido,
    instanteActual,
  );

  const sustitucionesPorPeriodo = new Map<number, EventoBase<'sustitucion'>[]>();
  const ordenados = ordenarEventosCronologicamente(
    eventos.filter(
      (e) => e.partidoId === partido.id && e.tipo === 'sustitucion',
    ),
  );
  for (const ev of ordenados) {
    if (ev.tipo !== 'sustitucion') continue;
    const lista = sustitucionesPorPeriodo.get(ev.periodo) ?? [];
    lista.push(ev);
    sustitucionesPorPeriodo.set(ev.periodo, lista);
  }

  const acreditarTramo = (deltaMs: number): void => {
    if (deltaMs <= 0) return;
    for (const equipoId of idsEquipos) {
      for (const jugadorId of enPista[equipoId] ?? []) {
        if (jugadorId in minutos) {
          minutos[jugadorId] += deltaMs;
        }
      }
    }
  };

  for (let p = 1; p <= periodoActual; p++) {
    const duracionP = duracionDePeriodoMs(configReloj, p);
    const finRelojMs =
      p < periodoActual
        ? 0
        : Math.min(duracionP, Math.max(0, relojActualMs));
    let cursorRelojMs = duracionP;

    const subs = sustitucionesPorPeriodo.get(p) ?? [];
    for (const sub of subs) {
      if (p === periodoActual && sub.relojMs < finRelojMs) {
        break;
      }

      const relojAcotado = Math.min(duracionP, Math.max(finRelojMs, sub.relojMs));
      acreditarTramo(cursorRelojMs - relojAcotado);
      cursorRelojMs = Math.min(cursorRelojMs, relojAcotado);

      aplicarSustitucion(sub, enPista, equipoDeJugador, errores);
    }

    acreditarTramo(cursorRelojMs - finRelojMs);
  }

  return { minutos, errores };
}

/**
 * Calcula el +/- de cada jugador recorriendo los eventos en orden cronológico.
 */
export function calcularMasMenos(
  partido: Partido,
  eventos: readonly Evento[],
): ResultadoMasMenos {
  const equipoDeJugador = crearMapaEquipoDeJugador(partido);
  const idsEquipos = partido.equipos.map((e) => e.id);
  const { enPista, errores } = inicializarEnPista(
    partido,
    equipoDeJugador,
    idsEquipos,
  );

  const masMenos: Record<string, number> = {};
  for (const jugador of partido.jugadores) {
    masMenos[jugador.id] = 0;
  }

  const ordenados = ordenarEventosCronologicamente(
    eventos.filter((e) => e.partidoId === partido.id),
  );

  for (const ev of ordenados) {
    if (ev.tipo === 'sustitucion') {
      aplicarSustitucion(ev, enPista, equipoDeJugador, errores);
      continue;
    }

    let puntos: number;
    if (ev.tipo === 'puntosEquipo') {
      if (!esPuntosEquipoValido(ev.datos.puntos)) continue;
      puntos = ev.datos.puntos;
    } else if (
      (ev.tipo === 'tiro2' ||
        ev.tipo === 'tiro3' ||
        ev.tipo === 'tiroLibre') &&
      ev.datos.resultado === 'convertido'
    ) {
      puntos = ev.tipo === 'tiro3' ? 3 : ev.tipo === 'tiro2' ? 2 : 1;
    } else {
      continue;
    }

    const equipoAnotadorId =
      ev.equipoId ??
      (ev.jugadorId ? equipoDeJugador.get(ev.jugadorId) : undefined);

    if (!equipoAnotadorId || !enPista[equipoAnotadorId]) continue;

    for (const equipoId of idsEquipos) {
      const signo = equipoId === equipoAnotadorId ? 1 : -1;
      for (const jugadorId of enPista[equipoId] ?? []) {
        if (jugadorId in masMenos) {
          masMenos[jugadorId] += signo * puntos;
        }
      }
    }
  }

  return { masMenos, errores };
}
