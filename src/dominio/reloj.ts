import { eventoDetieneReloj } from './configEventos.ts';
import type { Evento } from './tipos.ts';

export interface ConfigReloj {
  duracionPeriodoMs: number;
  periodosRegulares: number;
  duracionProrrogaMs: number;
}

export interface Reloj {
  config: ConfigReloj;
  periodo: number;
  restanteBaseMs: number;
  corriendo: boolean;
  instanteInicioMs: number | null;
}

export const CONFIG_RELOJ_POR_DEFECTO: ConfigReloj = {
  duracionPeriodoMs: 10 * 60 * 1000,
  periodosRegulares: 4,
  duracionProrrogaMs: 5 * 60 * 1000,
};

function limitar(valor: number, minimo: number, maximo: number): number {
  return Math.min(maximo, Math.max(minimo, valor));
}

export function duracionDePeriodoMs(
  config: ConfigReloj,
  periodo: number,
): number {
  return periodo <= config.periodosRegulares
    ? config.duracionPeriodoMs
    : config.duracionProrrogaMs;
}

/** Crea el estado inicial del reloj en el período 1, pausado. */
export function crearReloj(config?: Partial<ConfigReloj>): Reloj {
  const configCompleta: ConfigReloj = {
    ...CONFIG_RELOJ_POR_DEFECTO,
    ...config,
  };

  return {
    config: configCompleta,
    periodo: 1,
    restanteBaseMs: configCompleta.duracionPeriodoMs,
    corriendo: false,
    instanteInicioMs: null,
  };
}

/** Calcula el tiempo restante actual (ms) acotado entre 0 y la duración del período. */
export function obtenerRestanteMs(reloj: Reloj, ahora: number): number {
  const duracionMax = duracionDePeriodoMs(reloj.config, reloj.periodo);
  if (!reloj.corriendo || reloj.instanteInicioMs === null) {
    return limitar(reloj.restanteBaseMs, 0, duracionMax);
  }

  const transcurrido = Math.max(0, ahora - reloj.instanteInicioMs);
  return limitar(reloj.restanteBaseMs - transcurrido, 0, duracionMax);
}

/** Indica si el período actual llegó a 0 en el instante `ahora`. */
export function periodoTerminado(reloj: Reloj, ahora: number): boolean {
  return obtenerRestanteMs(reloj, ahora) === 0;
}

/**
 * Consolida el tiempo transcurrido hasta `ahora`. Si llegó a 0, el reloj queda pausado.
 */
function sincronizarAlInstante(reloj: Reloj, ahora: number): Reloj {
  const restante = obtenerRestanteMs(reloj, ahora);
  if (restante === 0) {
    return {
      ...reloj,
      restanteBaseMs: 0,
      corriendo: false,
      instanteInicioMs: null,
    };
  }

  if (reloj.corriendo) {
    return {
      ...reloj,
      restanteBaseMs: restante,
      corriendo: true,
      instanteInicioMs: ahora,
    };
  }

  return {
    ...reloj,
    restanteBaseMs: restante,
    corriendo: false,
    instanteInicioMs: null,
  };
}

/** Inicia o reanuda el reloj desde `ahora`. Si el período terminó (0), permanece pausado. */
export function iniciar(reloj: Reloj, ahora: number): Reloj {
  const actual = sincronizarAlInstante(reloj, ahora);
  if (actual.restanteBaseMs === 0) {
    return actual;
  }
  if (reloj.corriendo && actual.corriendo) {
    return reloj;
  }
  return {
    ...actual,
    corriendo: true,
    instanteInicioMs: ahora,
  };
}

/** Pausa el reloj fijando el restante acumulado hasta `ahora`. */
export function pausar(reloj: Reloj, ahora: number): Reloj {
  const restante = obtenerRestanteMs(reloj, ahora);
  if (
    !reloj.corriendo &&
    reloj.restanteBaseMs === restante &&
    reloj.instanteInicioMs === null
  ) {
    return reloj;
  }
  return {
    ...reloj,
    restanteBaseMs: restante,
    corriendo: false,
    instanteInicioMs: null,
  };
}

/** Alterna entre correr y pausar (atajo de barra espaciadora). */
export function alternar(reloj: Reloj, ahora: number): Reloj {
  const actual = sincronizarAlInstante(reloj, ahora);
  return actual.corriendo ? pausar(actual, ahora) : iniciar(actual, ahora);
}

function aplicarNuevoRestante(
  actual: Reloj,
  nuevoRestanteMs: number,
  ahora: number,
): Reloj {
  const duracionMax = duracionDePeriodoMs(actual.config, actual.periodo);
  const acotado = limitar(nuevoRestanteMs, 0, duracionMax);
  const sigueCorriendo = actual.corriendo && acotado > 0;

  return {
    ...actual,
    restanteBaseMs: acotado,
    corriendo: sigueCorriendo,
    instanteInicioMs: sigueCorriendo ? ahora : null,
  };
}

/** Suma o resta `deltaMs` manteniendo si corre o está pausado y respetando [0, duración]. */
export function ajustar(reloj: Reloj, deltaMs: number, ahora: number): Reloj {
  const actual = sincronizarAlInstante(reloj, ahora);
  return aplicarNuevoRestante(actual, actual.restanteBaseMs + deltaMs, ahora);
}

/** Fija manualmente el restante en `ms` respetando [0, duración] y el estado actual (salvo 0). */
export function fijarRestante(
  reloj: Reloj,
  ms: number,
  ahora: number,
): Reloj {
  const actual = sincronizarAlInstante(reloj, ahora);
  return aplicarNuevoRestante(actual, ms, ahora);
}

/** Avanza al siguiente período (regular o prórroga) con el tiempo completo y pausado. */
export function siguientePeriodo(reloj: Reloj): Reloj {
  const proximo = reloj.periodo + 1;
  return {
    ...reloj,
    periodo: proximo,
    restanteBaseMs: duracionDePeriodoMs(reloj.config, proximo),
    corriendo: false,
    instanteInicioMs: null,
  };
}

/** Devuelve el tiempo restante del reloj en el instante del toque para guardar en el evento. */
export function relojMsParaEvento(reloj: Reloj, ahora: number): number {
  return obtenerRestanteMs(reloj, ahora);
}

/**
 * Aplica la regla declarativa del evento sobre el reloj.
 * Si la regla depende de campos aún faltantes (ej. pérdida sin tipo), no pausa todavía.
 */
export function aplicarReglaDeReloj(
  reloj: Reloj,
  evento: Pick<Evento, 'tipo' | 'datos'>,
  ahora: number,
): Reloj {
  if (eventoDetieneReloj(evento)) {
    return pausar(reloj, ahora);
  }
  return reloj;
}
