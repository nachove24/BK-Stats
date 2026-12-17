import type { Evento, ReboteEnTiro, TipoEvento } from './tipos';

export interface ContextoEventoParcial {
  equipoId?: string;
  jugadorId?: string;
  datos: Record<string, unknown>;
}

export type TipoCampoPregunta =
  | 'equipo'
  | 'jugador'
  | 'opcion'
  | 'texto'
  | 'asistencia'
  | 'rebote'
  | 'booleano'
  | 'numero';

export interface PreguntaSeguimiento {
  campo: string;
  etiqueta: string;
  tipoCampo: TipoCampoPregunta;
  obligatorio: boolean;
  alcanceEquipo?: 'mismo' | 'contrario' | 'ambos';
  opciones?: readonly string[];
  /** Determina si la pregunta aplica según los datos ya cargados. */
  cuando?: (ctx: ContextoEventoParcial) => boolean;
  /** Validación personalizada para considerar el campo completo. */
  estaCompleto?: (ctx: ContextoEventoParcial) => boolean;
}

export interface ConfigTipoEvento {
  tipo: TipoEvento;
  etiqueta: string;
  /** True si detiene el reloj al registrarse, o función evaluada sobre datos. */
  detieneReloj: boolean | ((datos: Record<string, unknown>) => boolean);
  /** Preguntas en orden para capturar o completar el evento. */
  preguntas: readonly PreguntaSeguimiento[];
}

function esReboteValido(valor: unknown): boolean {
  if (!valor || typeof valor !== 'object') return false;
  const rebote = valor as Partial<ReboteEnTiro>;
  return Boolean(
    (rebote.tipo === 'ofensivo' || rebote.tipo === 'defensivo') &&
      typeof rebote.equipoId === 'string' &&
      rebote.equipoId.length > 0,
  );
}

export function esPuntosEquipoValido(valor: unknown): valor is number {
  return (
    typeof valor === 'number' &&
    Number.isInteger(valor) &&
    valor >= 1 &&
    valor <= 99
  );
}

function estaJugadorOEquipoCompleto(ctx: ContextoEventoParcial): boolean {
  return (
    (typeof ctx.jugadorId === 'string' && ctx.jugadorId.length > 0) ||
    ctx.datos.soloEquipo === true
  );
}

const PREGUNTAS_TIRO_CAMPO: readonly PreguntaSeguimiento[] = [
  {
    campo: 'equipoId',
    etiqueta: 'Equipo',
    tipoCampo: 'equipo',
    obligatorio: true,
  },
  {
    campo: 'jugadorId',
    etiqueta: 'Jugador que lanza',
    tipoCampo: 'jugador',
    obligatorio: true,
    alcanceEquipo: 'mismo',
    estaCompleto: estaJugadorOEquipoCompleto,
  },
  {
    campo: 'datos.resultado',
    etiqueta: 'Resultado',
    tipoCampo: 'opcion',
    opciones: ['convertido', 'errado'],
    obligatorio: true,
  },
  {
    campo: 'datos.asistencia',
    etiqueta: 'Asistencia',
    tipoCampo: 'asistencia',
    obligatorio: true,
    alcanceEquipo: 'mismo',
    cuando: (ctx) => ctx.datos.resultado === 'convertido',
    estaCompleto: (ctx) =>
      (typeof ctx.datos.asistenciaJugadorId === 'string' &&
        ctx.datos.asistenciaJugadorId.length > 0) ||
      ctx.datos.sinAsistencia === true,
  },
  {
    campo: 'datos.bloqueado',
    etiqueta: '¿Fue bloqueado?',
    tipoCampo: 'booleano',
    obligatorio: false,
    cuando: (ctx) => ctx.datos.resultado === 'errado',
  },
  {
    campo: 'datos.taponJugadorId',
    etiqueta: 'Jugador que tapona',
    tipoCampo: 'jugador',
    obligatorio: true,
    alcanceEquipo: 'contrario',
    cuando: (ctx) =>
      ctx.datos.resultado === 'errado' && ctx.datos.bloqueado === true,
    estaCompleto: (ctx) =>
      (typeof ctx.datos.taponJugadorId === 'string' &&
        ctx.datos.taponJugadorId.length > 0) ||
      (typeof ctx.datos.taponEquipoId === 'string' &&
        ctx.datos.taponEquipoId.length > 0),
  },
  {
    campo: 'datos.rebote',
    etiqueta: 'Rebote',
    tipoCampo: 'rebote',
    obligatorio: true,
    alcanceEquipo: 'ambos',
    cuando: (ctx) => ctx.datos.resultado === 'errado',
    estaCompleto: (ctx) => esReboteValido(ctx.datos.rebote),
  },
];

/**
 * Configuración declarativa única de todos los tipos de evento.
 * Agregar un nuevo tipo consiste en añadir su entrada aquí y su tipo en `tipos.ts`.
 */
export const CONFIG_EVENTOS: Record<TipoEvento, ConfigTipoEvento> = {
  tiro2: {
    tipo: 'tiro2',
    etiqueta: 'Tiro de 2',
    detieneReloj: false,
    preguntas: PREGUNTAS_TIRO_CAMPO,
  },
  tiro3: {
    tipo: 'tiro3',
    etiqueta: 'Tiro de 3',
    detieneReloj: false,
    preguntas: PREGUNTAS_TIRO_CAMPO,
  },
  tiroLibre: {
    tipo: 'tiroLibre',
    etiqueta: 'Tiro libre',
    detieneReloj: false,
    preguntas: [
      {
        campo: 'equipoId',
        etiqueta: 'Equipo',
        tipoCampo: 'equipo',
        obligatorio: true,
      },
      {
        campo: 'jugadorId',
        etiqueta: 'Jugador que lanza',
        tipoCampo: 'jugador',
        obligatorio: true,
        alcanceEquipo: 'mismo',
        estaCompleto: estaJugadorOEquipoCompleto,
      },
      {
        campo: 'datos.resultado',
        etiqueta: 'Resultado',
        tipoCampo: 'opcion',
        opciones: ['convertido', 'errado'],
        obligatorio: true,
      },
      {
        campo: 'datos.rebote',
        etiqueta: 'Rebote',
        tipoCampo: 'rebote',
        obligatorio: true,
        alcanceEquipo: 'ambos',
        cuando: (ctx) => ctx.datos.resultado === 'errado',
        estaCompleto: (ctx) =>
          ctx.datos.sinRebote === true || esReboteValido(ctx.datos.rebote),
      },
    ],
  },
  puntosEquipo: {
    tipo: 'puntosEquipo',
    etiqueta: 'Puntos de equipo',
    detieneReloj: false,
    preguntas: [
      {
        campo: 'equipoId',
        etiqueta: 'Equipo',
        tipoCampo: 'equipo',
        obligatorio: true,
      },
      {
        campo: 'datos.puntos',
        etiqueta: 'Puntos',
        tipoCampo: 'numero',
        obligatorio: true,
        estaCompleto: (ctx) => esPuntosEquipoValido(ctx.datos.puntos),
      },
      {
        campo: 'datos.nota',
        etiqueta: 'Nota',
        tipoCampo: 'texto',
        obligatorio: false,
      },
    ],
  },
  rebote: {
    tipo: 'rebote',
    etiqueta: 'Rebote',
    detieneReloj: false,
    preguntas: [
      {
        campo: 'equipoId',
        etiqueta: 'Equipo',
        tipoCampo: 'equipo',
        obligatorio: true,
      },
      {
        campo: 'jugadorId',
        etiqueta: 'Jugador (o rebote de equipo)',
        tipoCampo: 'jugador',
        obligatorio: true,
        alcanceEquipo: 'mismo',
        estaCompleto: (ctx) =>
          estaJugadorOEquipoCompleto(ctx) || ctx.datos.reboteDeEquipo === true,
      },
      {
        campo: 'datos.tipo',
        etiqueta: 'Tipo de rebote',
        tipoCampo: 'opcion',
        opciones: ['ofensivo', 'defensivo'],
        obligatorio: true,
      },
    ],
  },
  falta: {
    tipo: 'falta',
    etiqueta: 'Falta',
    detieneReloj: true,
    preguntas: [
      {
        campo: 'equipoId',
        etiqueta: 'Equipo que comete la falta',
        tipoCampo: 'equipo',
        obligatorio: true,
      },
      {
        campo: 'jugadorId',
        etiqueta: 'Jugador que comete la falta',
        tipoCampo: 'jugador',
        obligatorio: true,
        alcanceEquipo: 'mismo',
        estaCompleto: estaJugadorOEquipoCompleto,
      },
      {
        campo: 'datos.tipo',
        etiqueta: 'Tipo de falta',
        tipoCampo: 'opcion',
        opciones: [
          'personal',
          'ofensiva',
          'tecnica',
          'antideportiva',
          'descalificante',
        ],
        obligatorio: true,
      },
      {
        campo: 'datos.jugadorRecibeId',
        etiqueta: 'Jugador que recibe la falta',
        tipoCampo: 'jugador',
        obligatorio: false,
        alcanceEquipo: 'contrario',
      },
      {
        campo: 'datos.sobreTiro',
        etiqueta: 'Sobre tiro',
        tipoCampo: 'opcion',
        opciones: ['ninguno', 'tiro2', 'tiro3'],
        obligatorio: false,
      },
      {
        campo: 'datos.tirosLibres',
        etiqueta: 'Cantidad de tiros libres',
        tipoCampo: 'numero',
        obligatorio: false,
        cuando: (ctx) =>
          ctx.datos.sobreTiro !== undefined ||
          ctx.datos.tipo === 'tecnica' ||
          ctx.datos.tipo === 'antideportiva' ||
          ctx.datos.tipo === 'descalificante',
      },
    ],
  },
  perdida: {
    tipo: 'perdida',
    etiqueta: 'Pérdida',
    // Si aún no se eligió el tipo de pérdida, no detiene el reloj hasta completarse.
    detieneReloj: (datos) =>
      typeof datos.tipo === 'string' && datos.tipo !== 'robo',
    preguntas: [
      {
        campo: 'equipoId',
        etiqueta: 'Equipo que pierde el balón',
        tipoCampo: 'equipo',
        obligatorio: true,
      },
      {
        campo: 'jugadorId',
        etiqueta: 'Jugador que comete la pérdida',
        tipoCampo: 'jugador',
        obligatorio: true,
        alcanceEquipo: 'mismo',
        estaCompleto: estaJugadorOEquipoCompleto,
      },
      {
        campo: 'datos.tipo',
        etiqueta: 'Tipo de pérdida',
        tipoCampo: 'opcion',
        opciones: [
          'fueraDeLimites',
          'robo',
          'pasos',
          'cambioDireccion',
          'otra',
        ],
        obligatorio: true,
      },
      {
        campo: 'datos.roboJugadorId',
        etiqueta: 'Jugador que robó',
        tipoCampo: 'jugador',
        obligatorio: true,
        alcanceEquipo: 'contrario',
        cuando: (ctx) => ctx.datos.tipo === 'robo',
        estaCompleto: (ctx) =>
          (typeof ctx.datos.roboJugadorId === 'string' &&
            ctx.datos.roboJugadorId.length > 0) ||
          (typeof ctx.datos.roboEquipoId === 'string' &&
            ctx.datos.roboEquipoId.length > 0),
      },
    ],
  },
  robo: {
    tipo: 'robo',
    etiqueta: 'Robo',
    detieneReloj: false,
    preguntas: [
      {
        campo: 'equipoId',
        etiqueta: 'Equipo',
        tipoCampo: 'equipo',
        obligatorio: true,
      },
      {
        campo: 'jugadorId',
        etiqueta: 'Jugador que robó',
        tipoCampo: 'jugador',
        obligatorio: true,
        alcanceEquipo: 'mismo',
        estaCompleto: estaJugadorOEquipoCompleto,
      },
    ],
  },
  tapon: {
    tipo: 'tapon',
    etiqueta: 'Tapón',
    detieneReloj: false,
    preguntas: [
      {
        campo: 'equipoId',
        etiqueta: 'Equipo',
        tipoCampo: 'equipo',
        obligatorio: true,
      },
      {
        campo: 'jugadorId',
        etiqueta: 'Jugador que taponó',
        tipoCampo: 'jugador',
        obligatorio: true,
        alcanceEquipo: 'mismo',
        estaCompleto: estaJugadorOEquipoCompleto,
      },
    ],
  },
  tiempoMuerto: {
    tipo: 'tiempoMuerto',
    etiqueta: 'Tiempo muerto',
    detieneReloj: true,
    preguntas: [
      {
        campo: 'equipoId',
        etiqueta: 'Equipo que solicita tiempo muerto',
        tipoCampo: 'equipo',
        obligatorio: true,
      },
    ],
  },
  sustitucion: {
    tipo: 'sustitucion',
    etiqueta: 'Sustitución',
    detieneReloj: false,
    preguntas: [
      {
        campo: 'equipoId',
        etiqueta: 'Equipo',
        tipoCampo: 'equipo',
        obligatorio: true,
      },
      {
        campo: 'datos.sale',
        etiqueta: 'Jugador que sale',
        tipoCampo: 'jugador',
        obligatorio: true,
      },
      {
        campo: 'datos.entra',
        etiqueta: 'Jugador que entra',
        tipoCampo: 'jugador',
        obligatorio: true,
      },
    ],
  },
};

function leerValorCampo(ctx: ContextoEventoParcial, campo: string): unknown {
  if (campo === 'equipoId') return ctx.equipoId;
  if (campo === 'jugadorId') return ctx.jugadorId;
  if (campo.startsWith('datos.')) {
    const clave = campo.slice('datos.'.length);
    return ctx.datos[clave];
  }
  return undefined;
}

function estaValorPresente(valor: unknown): boolean {
  if (valor === undefined || valor === null) return false;
  if (typeof valor === 'string') return valor.trim().length > 0;
  return true;
}

/**
 * Devuelve la lista ordenada de campos obligatorios que aún faltan completar
 * para el tipo de evento según `CONFIG_EVENTOS`.
 */
export function calcularCamposFaltantes(
  tipo: TipoEvento,
  ctx: ContextoEventoParcial,
): string[] {
  const config = CONFIG_EVENTOS[tipo];
  const faltan: string[] = [];

  for (const pregunta of config.preguntas) {
    if (!pregunta.obligatorio) continue;
    if (pregunta.cuando && !pregunta.cuando(ctx)) continue;

    const completo = pregunta.estaCompleto
      ? pregunta.estaCompleto(ctx)
      : estaValorPresente(leerValorCampo(ctx, pregunta.campo));

    if (!completo) {
      faltan.push(pregunta.campo);
    }
  }

  return faltan;
}

/** Devuelve las preguntas de seguimiento aplicables actualmente (en orden). */
export function obtenerPreguntasAplicables(
  tipo: TipoEvento,
  ctx: ContextoEventoParcial,
): PreguntaSeguimiento[] {
  return CONFIG_EVENTOS[tipo].preguntas.filter(
    (p) => !p.cuando || p.cuando(ctx),
  );
}

/** Evalúa según la configuración declarativa si el evento detiene el reloj. */
export function eventoDetieneReloj(
  evento: Pick<Evento, 'tipo' | 'datos'>,
): boolean {
  const regla = CONFIG_EVENTOS[evento.tipo].detieneReloj;
  if (typeof regla === 'function') {
    return regla(evento.datos as Record<string, unknown>);
  }
  return regla;
}
