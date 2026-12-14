import type {
  EquipoConfiguracion,
  ConfiguracionPartido,
  ErrorConfiguracion,
  JugadorConfiguracion,
} from './configuracionPartido.ts';
import {
  JUGADORES_POR_QUINTETO,
  PALETA_COLORES_EQUIPO,
  validarPlantelEquipo,
} from './configuracionPartido.ts';
import type {
  EquipoGuardado,
  JugadorEquipoGuardado,
} from '../persistencia/RepositorioEquipos.ts';

export interface JugadorEquipoEdicion {
  id: string;
  numero: string;
  nombre: string;
}

export interface EquipoEdicion {
  nombre: string;
  color: string;
  jugadores: JugadorEquipoEdicion[];
}

export function generarIdEquipoGuardado(tipo: string): string {
  const aleatorio =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
  return `${tipo}-${aleatorio}`;
}

function normalizarNombre(nombre: string): string {
  return nombre.trim().toLocaleLowerCase('es');
}

export function validarEquipoGuardado(
  equipo: EquipoEdicion,
  existentes: readonly EquipoGuardado[],
  actualId: string | null = null,
): ErrorConfiguracion[] {
  const errores: ErrorConfiguracion[] = [];
  if (!equipo.nombre.trim()) {
    errores.push({ campo: 'nombre', mensaje: 'Ingresá el nombre del equipo.' });
  } else if (
    existentes.some(
      (existente) =>
        existente.id !== actualId &&
        normalizarNombre(existente.nombre) === normalizarNombre(equipo.nombre),
    )
  ) {
    errores.push({
      campo: 'nombre',
      mensaje: 'Ya existe un equipo guardado con ese nombre.',
    });
  }

  if (!PALETA_COLORES_EQUIPO.some((color) => color.valor === equipo.color)) {
    errores.push({ campo: 'color', mensaje: 'Elegí un color de la paleta.' });
  }

  errores.push(
    ...validarPlantelEquipo(
      equipo.jugadores,
      'jugadores',
    ),
  );
  return errores;
}

export function crearDocumentoEquipoGuardado(
  edicion: EquipoEdicion,
  existente: EquipoGuardado | null,
  ahora: number,
  generarId: (tipo: string) => string = generarIdEquipoGuardado,
): EquipoGuardado {
  const idsOriginales = new Set(
    existente?.jugadores.map((jugador) => jugador.id) ?? [],
  );
  const jugadores: JugadorEquipoGuardado[] = edicion.jugadores.map(
    (jugador) => ({
      id: idsOriginales.has(jugador.id)
        ? jugador.id
        : generarId('jugador'),
      numero: Number(jugador.numero),
      nombre: jugador.nombre.trim(),
    }),
  );

  return {
    version: 1,
    id: existente?.id ?? generarId('equipo'),
    nombre: edicion.nombre.trim(),
    color: edicion.color,
    jugadores,
    creadoEn: existente?.creadoEn ?? ahora,
    actualizadoEn: ahora,
  };
}

export function duplicarEquipoGuardado(
  equipo: EquipoGuardado,
  existentes: readonly EquipoGuardado[],
  ahora: number,
  generarId: (tipo: string) => string = generarIdEquipoGuardado,
): EquipoGuardado {
  const nombres = new Set(
    existentes.map((existente) => normalizarNombre(existente.nombre)),
  );
  let nombre = `${equipo.nombre} (copia)`;
  let sufijo = 2;
  while (nombres.has(normalizarNombre(nombre))) {
    nombre = `${equipo.nombre} (copia ${sufijo})`;
    sufijo += 1;
  }

  return {
    ...structuredClone(equipo),
    id: generarId('equipo'),
    nombre,
    creadoEn: ahora,
    actualizadoEn: ahora,
    jugadores: equipo.jugadores.map((jugador) => ({
      ...jugador,
      id: generarId('jugador'),
    })),
  };
}

export function crearEquipoConfiguracionDesdeGuardado(
  equipo: EquipoGuardado,
): EquipoConfiguracion {
  const color =
    PALETA_COLORES_EQUIPO.find((opcion) => opcion.valor === equipo.color) ??
    PALETA_COLORES_EQUIPO[0];
  return {
    nombre: equipo.nombre,
    colorId: color.id,
    jugadores: equipo.jugadores.map((jugador) => ({
      id: jugador.id,
      numero: String(jugador.numero),
      nombre: jugador.nombre,
      inicial: false,
    })),
  };
}

export function aplicarEquipoGuardado(
  configuracion: ConfiguracionPartido,
  indice: 0 | 1,
  equipo: EquipoGuardado,
): ConfiguracionPartido {
  const equipos: [EquipoConfiguracion, EquipoConfiguracion] = [
    configuracion.equipos[0],
    configuracion.equipos[1],
  ];
  equipos[indice] = crearEquipoConfiguracionDesdeGuardado(equipo);
  return { ...configuracion, equipos };
}

export function equipoGuardadoYaElegido(
  idsElegidos: readonly [string | null, string | null],
  indice: 0 | 1,
  id: string,
): boolean {
  return idsElegidos[indice === 0 ? 1 : 0] === id;
}

export function equipoGuardadoElegibleParaPartido(
  equipo: Pick<EquipoGuardado, 'jugadores' | 'incompleto'>,
): boolean {
  return (
    !equipo.incompleto &&
    equipo.jugadores.length >= JUGADORES_POR_QUINTETO
  );
}

export function aplicarIdsGuardadosAlFormulario(
  configuracion: ConfiguracionPartido,
  indice: 0 | 1,
  equipo: EquipoGuardado,
): ConfiguracionPartido {
  const actual = configuracion.equipos[indice];
  if (actual.jugadores.length !== equipo.jugadores.length) {
    throw new Error('No se pudieron sincronizar los identificadores del plantel.');
  }
  const jugadores: JugadorConfiguracion[] = actual.jugadores.map(
    (jugador, posicion) => ({
      ...jugador,
      id: equipo.jugadores[posicion]!.id,
    }),
  );
  const equipos: [EquipoConfiguracion, EquipoConfiguracion] = [
    configuracion.equipos[0],
    configuracion.equipos[1],
  ];
  equipos[indice] = { ...actual, jugadores };
  return { ...configuracion, equipos };
}
