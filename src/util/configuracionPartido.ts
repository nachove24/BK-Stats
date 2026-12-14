import { EQUIPO_PROPIO_ID, EQUIPO_RIVAL_ID } from '../datosPrueba.ts';
import type { ConfigReloj } from '../dominio/reloj.ts';
import type { Partido } from '../dominio/tipos.ts';

export const PALETA_COLORES_EQUIPO = [
  { id: 'azul', nombre: 'Azul', valor: '#2563eb' },
  { id: 'rojo', nombre: 'Rojo', valor: '#dc2626' },
  { id: 'verde', nombre: 'Verde', valor: '#059669' },
  { id: 'naranja', nombre: 'Naranja', valor: '#c2410c' },
  { id: 'violeta', nombre: 'Violeta', valor: '#7c3aed' },
  { id: 'turquesa', nombre: 'Turquesa', valor: '#0e7490' },
] as const;

export const MIN_JUGADORES_PLANTEL = 3;
export const MAX_JUGADORES_PLANTEL = 20;
export const JUGADORES_POR_QUINTETO = 5;

export type IdColorEquipo = (typeof PALETA_COLORES_EQUIPO)[number]['id'];

export interface JugadorConfiguracion {
  id: string;
  numero: string;
  nombre: string;
  inicial: boolean;
}

export interface EquipoConfiguracion {
  nombre: string;
  colorId: IdColorEquipo;
  jugadores: JugadorConfiguracion[];
}

export interface ConfiguracionPartido {
  equipos: [EquipoConfiguracion, EquipoConfiguracion];
  duracionPeriodoMinutos: string;
  periodosRegulares: string;
  duracionProrrogaMinutos: string;
  modoSoloMiEquipo: boolean;
}

export interface ErrorConfiguracion {
  campo: string;
  mensaje: string;
}

export interface PartidoConfigurado {
  partido: Partido;
  configReloj: ConfigReloj;
  coloresEquipos: Record<string, string>;
  modoSoloMiEquipo: boolean;
}

export const COLORES_EQUIPO_INICIALES: Record<string, string> = {
  [EQUIPO_PROPIO_ID]: '#2563eb',
  [EQUIPO_RIVAL_ID]: '#dc2626',
};

function agregarError(
  errores: ErrorConfiguracion[],
  campo: string,
  mensaje: string,
): void {
  if (!errores.some((error) => error.campo === campo)) {
    errores.push({ campo, mensaje });
  }
}

function leerNumero(valor: string): number {
  if (valor.trim() === '') return Number.NaN;
  return Number(valor);
}

export function validarPlantelEquipo(
  jugadores: readonly Pick<JugadorConfiguracion, 'numero' | 'nombre'>[],
  prefijo: string,
): ErrorConfiguracion[] {
  const errores: ErrorConfiguracion[] = [];
  if (jugadores.length < MIN_JUGADORES_PLANTEL) {
    agregarError(
      errores,
      prefijo,
      `El plantel debe tener entre ${MIN_JUGADORES_PLANTEL} y ${MAX_JUGADORES_PLANTEL} jugadores.`,
    );
  } else if (jugadores.length > MAX_JUGADORES_PLANTEL) {
    agregarError(
      errores,
      prefijo,
      `El plantel debe tener entre ${MIN_JUGADORES_PLANTEL} y ${MAX_JUGADORES_PLANTEL} jugadores.`,
    );
  }

  const posicionesPorNumero = new Map<number, string[]>();
  jugadores.forEach((jugador, indiceJugador) => {
    const campoNumero = `${prefijo}.${indiceJugador}.numero`;
    const campoNombre = `${prefijo}.${indiceJugador}.nombre`;
    const numero = leerNumero(jugador.numero);

    if (!Number.isInteger(numero) || numero < 0 || numero > 99) {
      agregarError(
        errores,
        campoNumero,
        'El número debe ser un entero entre 0 y 99.',
      );
    } else {
      const campos = posicionesPorNumero.get(numero) ?? [];
      campos.push(campoNumero);
      posicionesPorNumero.set(numero, campos);
    }

    if (!jugador.nombre.trim()) {
      agregarError(errores, campoNombre, 'Ingresá el nombre del jugador.');
    }
  });

  posicionesPorNumero.forEach((campos) => {
    if (campos.length > 1) {
      campos.forEach((campo) =>
        agregarError(
          errores,
          campo,
          'Este número ya está asignado a otro jugador del equipo.',
        ),
      );
    }
  });

  return errores;
}

export function validarConfiguracionPartido(
  configuracion: ConfiguracionPartido,
): ErrorConfiguracion[] {
  const errores: ErrorConfiguracion[] = [];
  const idsJugadorVistos = new Set<string>();

  configuracion.equipos.forEach((equipo, indiceEquipo) => {
    const prefijo = `equipos.${indiceEquipo}`;
    if (!equipo.nombre.trim()) {
      agregarError(errores, `${prefijo}.nombre`, 'Ingresá el nombre del equipo.');
    }

    if (
      !PALETA_COLORES_EQUIPO.some((color) => color.id === equipo.colorId)
    ) {
      agregarError(errores, `${prefijo}.colorId`, 'Elegí un color de la paleta.');
    }

    errores.push(
      ...validarPlantelEquipo(
        equipo.jugadores,
        `${prefijo}.jugadores`,
      ),
    );
    equipo.jugadores.forEach((jugador, indiceJugador) => {
      const campoId = `${prefijo}.jugadores.${indiceJugador}.id`;
      if (!jugador.id || idsJugadorVistos.has(jugador.id)) {
        agregarError(errores, campoId, 'Cada jugador debe tener un identificador único.');
      }
      idsJugadorVistos.add(jugador.id);
    });

    const titulares = equipo.jugadores.filter((jugador) => jugador.inicial);
    if (titulares.length !== JUGADORES_POR_QUINTETO) {
      agregarError(
        errores,
        `${prefijo}.quintetoInicial`,
        `Marcá exactamente ${JUGADORES_POR_QUINTETO} titulares para empezar.`,
      );
    }
  });

  const duracionPeriodo = leerNumero(configuracion.duracionPeriodoMinutos);
  if (!Number.isFinite(duracionPeriodo) || duracionPeriodo <= 0) {
    agregarError(
      errores,
      'duracionPeriodoMinutos',
      'La duración del período debe ser mayor que cero.',
    );
  }

  const periodosRegulares = leerNumero(configuracion.periodosRegulares);
  if (!Number.isInteger(periodosRegulares) || periodosRegulares < 1) {
    agregarError(
      errores,
      'periodosRegulares',
      'La cantidad de períodos debe ser un entero mayor que cero.',
    );
  }

  const duracionProrroga = leerNumero(configuracion.duracionProrrogaMinutos);
  if (!Number.isFinite(duracionProrroga) || duracionProrroga <= 0) {
    agregarError(
      errores,
      'duracionProrrogaMinutos',
      'La duración de la prórroga debe ser mayor que cero.',
    );
  }

  return errores;
}

export function crearPartidoDesdeConfiguracion(
  configuracion: ConfiguracionPartido,
  ahora: number,
  partidoId = `partido-${ahora}`,
): PartidoConfigurado {
  const errores = validarConfiguracionPartido(configuracion);
  if (errores.length > 0) {
    throw new Error(`Configuración inválida: ${errores[0]?.mensaje}`);
  }

  const equipos: Partido['equipos'] = [
    { id: EQUIPO_PROPIO_ID, nombre: configuracion.equipos[0].nombre.trim() },
    { id: EQUIPO_RIVAL_ID, nombre: configuracion.equipos[1].nombre.trim() },
  ];
  const crearJugadores = (
    equipo: EquipoConfiguracion,
    equipoId: string,
  ) =>
    equipo.jugadores.map((jugador) => ({
      id: jugador.id,
      numero: Number(jugador.numero),
      nombre: jugador.nombre.trim(),
      equipoId,
    }));
  const jugadores = [
    ...crearJugadores(configuracion.equipos[0], EQUIPO_PROPIO_ID),
    ...crearJugadores(configuracion.equipos[1], EQUIPO_RIVAL_ID),
  ];
  const quintetosIniciales = {
    [EQUIPO_PROPIO_ID]: configuracion.equipos[0]
      .jugadores.filter((jugador) => jugador.inicial)
      .map((jugador) => jugador.id),
    [EQUIPO_RIVAL_ID]: configuracion.equipos[1]
      .jugadores.filter((jugador) => jugador.inicial)
      .map((jugador) => jugador.id),
  };
  const duracionPeriodoMs =
    leerNumero(configuracion.duracionPeriodoMinutos) * 60_000;
  const periodosRegulares = leerNumero(configuracion.periodosRegulares);
  const duracionProrrogaMs =
    leerNumero(configuracion.duracionProrrogaMinutos) * 60_000;
  const obtenerColor = (colorId: IdColorEquipo): string => {
    const color = PALETA_COLORES_EQUIPO.find(
      (opcion) => opcion.id === colorId,
    );
    if (!color) throw new Error(`Color de equipo desconocido: ${colorId}`);
    return color.valor;
  };

  return {
    partido: {
      id: partidoId,
      equipos,
      jugadores,
      periodos: periodosRegulares,
      quintetosIniciales,
    },
    configReloj: {
      duracionPeriodoMs,
      periodosRegulares,
      duracionProrrogaMs,
    },
    coloresEquipos: {
      [EQUIPO_PROPIO_ID]: obtenerColor(configuracion.equipos[0].colorId),
      [EQUIPO_RIVAL_ID]: obtenerColor(configuracion.equipos[1].colorId),
    },
    modoSoloMiEquipo: configuracion.modoSoloMiEquipo,
  };
}

export function crearConfiguracionVacia(): ConfiguracionPartido {
  const crearJugadoresVacios = (lado: 'local' | 'rival') =>
    Array.from({ length: 5 }, (_, indice) => ({
      id: `${lado}-borrador-${indice + 1}`,
      numero: '',
      nombre: '',
      inicial: true,
    }));

  return {
    equipos: [
      {
        nombre: 'Local',
        colorId: 'azul',
        jugadores: crearJugadoresVacios('local'),
      },
      {
        nombre: 'Rival',
        colorId: 'rojo',
        jugadores: crearJugadoresVacios('rival'),
      },
    ],
    duracionPeriodoMinutos: '10',
    periodosRegulares: '4',
    duracionProrrogaMinutos: '5',
    modoSoloMiEquipo: false,
  };
}
