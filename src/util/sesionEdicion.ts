import {
  calcularCamposFaltantes,
  obtenerPreguntasAplicables,
  type PreguntaSeguimiento,
} from '../dominio/configEventos.ts';
import {
  crearEvento,
  editarEvento as editarEventoDominio,
  eliminarEvento as eliminarEventoDominio,
  type ActualizacionEvento,
} from '../dominio/eventos.ts';
import { calcularMinutos, ordenarEventosCronologicamente } from '../dominio/pista.ts';
import { duracionDePeriodoMs } from '../dominio/reloj.ts';
import type {
  ErrorConsistencia,
  Evento,
  Partido,
} from '../dominio/tipos.ts';
import type {
  DocumentoPartidoV1,
  RepositorioPartidos,
} from '../persistencia/RepositorioPartidos.ts';

export interface SesionEdicion {
  original: DocumentoPartidoV1;
  actual: Evento[];
  historialDeshacer: Evento[][];
  historialRehacer: Evento[][];
  cambiosSinGuardar: boolean;
  eventosOrdenados: Evento[];
  cantidadPendientes: number;
  erroresConsistencia: ErrorConsistencia[];
}

export interface RespuestasPendiente {
  jugadorId?: string;
  datos?: Record<string, unknown>;
}

export interface OpcionesGuardarSesion {
  ahora: number;
}

export type ResultadoGuardarSesion =
  | { ok: true; sesion: SesionEdicion }
  | { ok: false; sesion: SesionEdicion; error: Error };

const ALIAS_CAMPO_PREGUNTA: Record<string, string> = {
  asistenciaJugadorId: 'asistencia',
  sinAsistencia: 'asistencia',
  sinRebote: 'rebote',
  taponEquipoId: 'taponJugadorId',
  roboEquipoId: 'roboJugadorId',
  reboteDeEquipo: 'jugadorId',
  soloEquipo: 'jugadorId',
};

function clonar<T>(valor: T): T {
  return structuredClone(valor);
}

function serializarEventos(eventos: readonly Evento[]): string {
  return JSON.stringify(ordenarEventosCronologicamente(eventos));
}

function calcularErrores(
  partido: Partido,
  eventos: readonly Evento[],
  documento: DocumentoPartidoV1,
): ErrorConsistencia[] {
  const ultimoPeriodo = Math.max(
    partido.periodos,
    documento.reloj.periodo,
    ...eventos.map((evento) => evento.periodo),
  );
  return calcularMinutos(partido, eventos, {
    periodo: ultimoPeriodo,
    relojMs: 0,
    configReloj: documento.reloj.config,
  }).errores;
}

function construirSesion(
  original: DocumentoPartidoV1,
  actual: Evento[],
  historialDeshacer: Evento[][],
  historialRehacer: Evento[][],
): SesionEdicion {
  const eventosOrdenados = ordenarEventosCronologicamente(actual);
  return {
    original,
    actual,
    historialDeshacer,
    historialRehacer,
    cambiosSinGuardar:
      serializarEventos(actual) !== serializarEventos(original.eventos),
    eventosOrdenados,
    cantidadPendientes: eventosOrdenados.filter(
      (evento) => evento.estado === 'pendiente',
    ).length,
    erroresConsistencia: calcularErrores(
      original.partido,
      eventosOrdenados,
      original,
    ),
  };
}

function crearSesionConCambio(
  sesion: SesionEdicion,
  nuevosEventos: readonly Evento[],
): SesionEdicion {
  const eventosOrdenados = ordenarEventosCronologicamente(nuevosEventos);
  if (serializarEventos(eventosOrdenados) === serializarEventos(sesion.actual)) {
    return sesion;
  }
  return construirSesion(
    sesion.original,
    clonar(eventosOrdenados),
    [...sesion.historialDeshacer, clonar(sesion.actual)],
    [],
  );
}

export function iniciarSesion(
  documentoPartido: DocumentoPartidoV1,
): SesionEdicion {
  const original = clonar(documentoPartido);
  return construirSesion(original, clonar(original.eventos), [], []);
}

function exigirEvento(
  sesion: SesionEdicion,
  idEvento: string,
): Evento {
  const evento = sesion.actual.find((item) => item.id === idEvento);
  if (!evento) throw new Error(`No existe el evento "${idEvento}".`);
  return evento;
}

function obtenerContexto(
  evento: Evento,
  actualizacion: ActualizacionEvento,
): { equipoId?: string; jugadorId?: string; datos: Record<string, unknown> } {
  return {
    equipoId: evento.equipoId,
    jugadorId:
      actualizacion.jugadorId === undefined
        ? evento.jugadorId
        : actualizacion.jugadorId,
    datos: {
      ...(evento.datos as Record<string, unknown>),
      ...(actualizacion.datos ?? {}),
    },
  };
}

function equipoDelJugador(partido: Partido, jugadorId: string): string | undefined {
  return partido.jugadores.find((jugador) => jugador.id === jugadorId)?.equipoId;
}

function equiposPermitidos(
  partido: Partido,
  equipoEventoId: string | undefined,
  alcance: PreguntaSeguimiento['alcanceEquipo'],
): string[] {
  if (alcance === 'ambos') return partido.equipos.map((equipo) => equipo.id);
  if (!equipoEventoId) return [];
  if (alcance === 'contrario') {
    return partido.equipos
      .filter((equipo) => equipo.id !== equipoEventoId)
      .map((equipo) => equipo.id);
  }
  return [equipoEventoId];
}

function exigirJugadorEnAlcance(
  partido: Partido,
  equipoEventoId: string | undefined,
  jugadorId: unknown,
  alcance: PreguntaSeguimiento['alcanceEquipo'],
  etiqueta: string,
): void {
  if (jugadorId === undefined || jugadorId === null || jugadorId === '') return;
  if (typeof jugadorId !== 'string') {
    throw new Error(`${etiqueta} debe ser un jugador válido.`);
  }
  const equipoId = equipoDelJugador(partido, jugadorId);
  if (
    !equipoId ||
    !equiposPermitidos(partido, equipoEventoId, alcance).includes(equipoId)
  ) {
    throw new Error(
      `${etiqueta} debe pertenecer al equipo permitido por la pregunta.`,
    );
  }
}

function obtenerPregunta(
  preguntas: readonly PreguntaSeguimiento[],
  campo: string,
): PreguntaSeguimiento | undefined {
  return preguntas.find((pregunta) => pregunta.campo === campo);
}

function validarValorPregunta(
  pregunta: PreguntaSeguimiento,
  valor: unknown,
  partido: Partido,
  equipoEventoId: string | undefined,
  campo: string,
): void {
  if (valor === undefined || valor === null || valor === '') return;
  switch (pregunta.tipoCampo) {
    case 'opcion':
      if (!pregunta.opciones?.includes(String(valor))) {
        throw new Error(`La respuesta de "${campo}" no es una opción válida.`);
      }
      break;
    case 'booleano':
      if (typeof valor !== 'boolean') {
        throw new Error(`La respuesta de "${campo}" debe ser sí o no.`);
      }
      break;
    case 'numero':
      if (typeof valor !== 'number' || !Number.isFinite(valor)) {
        throw new Error(`La respuesta de "${campo}" debe ser un número válido.`);
      }
      break;
    case 'jugador':
      exigirJugadorEnAlcance(
        partido,
        equipoEventoId,
        valor,
        pregunta.alcanceEquipo,
        campo,
      );
      break;
    case 'equipo':
      if (!partido.equipos.some((equipo) => equipo.id === valor)) {
        throw new Error(`La respuesta de "${campo}" no es un equipo válido.`);
      }
      break;
    case 'asistencia':
    case 'rebote':
      break;
  }
}

function validarReferenciaEquipo(
  partido: Partido,
  equipoEventoId: string | undefined,
  equipoId: unknown,
  alcance: PreguntaSeguimiento['alcanceEquipo'],
  etiqueta: string,
): void {
  if (equipoId === undefined || equipoId === null || equipoId === '') return;
  if (
    typeof equipoId !== 'string' ||
    !equiposPermitidos(partido, equipoEventoId, alcance).includes(equipoId)
  ) {
    throw new Error(`${etiqueta} no pertenece al alcance de equipo permitido.`);
  }
}

function validarRebote(
  partido: Partido,
  evento: Evento,
  valor: unknown,
  pregunta: PreguntaSeguimiento,
): void {
  if (valor === undefined || valor === null) return;
  if (typeof valor !== 'object' || Array.isArray(valor)) {
    throw new Error('El rebote debe tener una estructura válida.');
  }
  const rebote = valor as Record<string, unknown>;
  if (
    rebote.tipo !== undefined &&
    rebote.tipo !== 'ofensivo' &&
    rebote.tipo !== 'defensivo'
  ) {
    throw new Error('El tipo de rebote debe ser ofensivo o defensivo.');
  }
  if (
    rebote.reboteDeEquipo !== undefined &&
    typeof rebote.reboteDeEquipo !== 'boolean'
  ) {
    throw new Error('La marca de rebote de equipo debe ser sí o no.');
  }
  validarReferenciaEquipo(
    partido,
    evento.equipoId,
    rebote.equipoId,
    pregunta.alcanceEquipo,
    'El equipo del rebote',
  );
  if (rebote.jugadorId !== undefined) {
    const equipoJugador = equipoDelJugador(partido, String(rebote.jugadorId));
    if (!equipoJugador || equipoJugador !== rebote.equipoId) {
      throw new Error('El jugador del rebote debe pertenecer a su equipo.');
    }
    exigirJugadorEnAlcance(
      partido,
      evento.equipoId,
      rebote.jugadorId,
      pregunta.alcanceEquipo,
      'El jugador del rebote',
    );
  }
}

function validarSustitucion(evento: Evento, partido: Partido): void {
  if (evento.tipo !== 'sustitucion') return;
  const { sale, entra } = evento.datos;
  if (sale && entra && sale === entra) {
    throw new Error('En una sustitución, sale y entra deben ser distintos.');
  }
  for (const [etiqueta, jugadorId] of [
    ['sale', sale],
    ['entra', entra],
  ] as const) {
    if (jugadorId && equipoDelJugador(partido, jugadorId) !== evento.equipoId) {
      throw new Error(
        `El jugador que ${etiqueta} debe pertenecer al equipo de la sustitución.`,
      );
    }
  }
}

function validarCambiosDeSeguimiento(
  partido: Partido,
  evento: Evento,
  cambios: ActualizacionEvento,
): void {
  const contexto = obtenerContexto(evento, cambios);
  const preguntas = obtenerPreguntasAplicables(evento.tipo, contexto);
  if (cambios.jugadorId !== undefined) {
    const pregunta = obtenerPregunta(preguntas, 'jugadorId');
    if (!pregunta) {
      throw new Error('Este tipo de evento no permite editar el jugador.');
    }
    validarValorPregunta(
      pregunta,
      cambios.jugadorId,
      partido,
      evento.equipoId,
      'jugadorId',
    );
  }

  for (const [campo, valor] of Object.entries(cambios.datos ?? {})) {
    if (campo === 'asistencia') {
      throw new Error(
        'Use asistenciaJugadorId o sinAsistencia para responder la asistencia.',
      );
    }
    const campoConfig = ALIAS_CAMPO_PREGUNTA[campo] ?? campo;
    const campoPregunta =
      campoConfig === 'jugadorId'
        ? 'jugadorId'
        : `datos.${campoConfig}`;
    const pregunta = obtenerPregunta(
      preguntas,
      campoPregunta,
    );
    if (!pregunta) {
      throw new Error(
        `El campo "datos.${campo}" no corresponde a una pregunta aplicable de ${evento.tipo}.`,
      );
    }
    if (campo === 'rebote') {
      validarRebote(partido, evento, valor, pregunta);
    } else if (campo === 'asistenciaJugadorId') {
      exigirJugadorEnAlcance(
        partido,
        evento.equipoId,
        valor,
        pregunta.alcanceEquipo,
        'asistenciaJugadorId',
      );
    } else if (
      campo === 'sinAsistencia' ||
      campo === 'sinRebote' ||
      campo === 'reboteDeEquipo' ||
      campo === 'soloEquipo'
    ) {
      if (typeof valor !== 'boolean') {
        throw new Error(`El campo "datos.${campo}" debe ser sí o no.`);
      }
    } else if (campo === 'taponEquipoId' || campo === 'roboEquipoId') {
      validarReferenciaEquipo(
        partido,
        evento.equipoId,
        valor,
        pregunta.alcanceEquipo,
        `El equipo de ${campo}`,
      );
    } else {
      validarValorPregunta(
        pregunta,
        valor,
        partido,
        evento.equipoId,
        `datos.${campo}`,
      );
    }
  }

  if (cambios.jugadorId !== undefined && !contexto.equipoId) {
    throw new Error('No se puede validar el jugador sin el equipo del evento.');
  }

}

function validarTiempo(
  documento: DocumentoPartidoV1,
  eventos: readonly Evento[],
  periodo: number,
  relojMs: number,
): void {
  if (!Number.isInteger(periodo) || periodo < 1) {
    throw new Error('El período debe ser un entero mayor o igual a 1.');
  }
  const periodoMaximo =
    Math.max(
      documento.partido.periodos,
      documento.reloj.periodo,
      ...eventos.map((evento) => evento.periodo),
    ) + 1;
  if (periodo > periodoMaximo) {
    throw new Error(
      `El período ${periodo} no existe; el máximo permitido es ${periodoMaximo}.`,
    );
  }
  const duracion = duracionDePeriodoMs(documento.reloj.config, periodo);
  if (!Number.isFinite(relojMs) || relojMs < 0 || relojMs > duracion) {
    throw new Error(
      `El tiempo debe estar entre 0 y ${duracion} ms para el período ${periodo}.`,
    );
  }
}

function validarClavesActualizacion(
  evento: Evento,
  cambios: ActualizacionEvento,
): void {
  if ('tipo' in cambios) {
    throw new Error(
      'No se puede cambiar el tipo de evento; bórrelo e inserte uno nuevo.',
    );
  }
  if ('equipoId' in cambios) {
    throw new Error(
      'No se puede cambiar el equipo del evento; bórrelo e inserte uno nuevo.',
    );
  }
  const permitidas = new Set([
    'periodo',
    'relojMs',
    'zona',
    'jugadorId',
    'datos',
  ]);
  for (const campo of Object.keys(cambios)) {
    if (!permitidas.has(campo)) {
      throw new Error(`El campo "${campo}" no se puede editar.`);
    }
  }
  if (cambios.datos !== undefined && !cambios.datos) {
    throw new Error('Los datos de seguimiento deben ser un objeto.');
  }
  if (evento.tipo === 'sustitucion' && cambios.jugadorId !== undefined) {
    throw new Error('Una sustitución se edita con sale y entra, no con jugador.');
  }
}

export function editarEvento(
  sesion: SesionEdicion,
  idEvento: string,
  cambios: ActualizacionEvento,
): SesionEdicion {
  const evento = exigirEvento(sesion, idEvento);
  validarClavesActualizacion(evento, cambios);
  const periodo = cambios.periodo ?? evento.periodo;
  const relojMs = cambios.relojMs ?? evento.relojMs;
  if (cambios.periodo !== undefined || cambios.relojMs !== undefined) {
    validarTiempo(sesion.original, sesion.actual, periodo, relojMs);
  }
  validarCambiosDeSeguimiento(sesion.original.partido, evento, cambios);
  const actualizados = editarEventoDominio(sesion.actual, idEvento, cambios);
  const editado = actualizados.find((item) => item.id === idEvento);
  if (!editado) throw new Error(`No existe el evento "${idEvento}".`);
  validarSustitucion(editado, sesion.original.partido);
  return crearSesionConCambio(sesion, actualizados);
}

export function borrarEvento(
  sesion: SesionEdicion,
  idEvento: string,
): SesionEdicion {
  exigirEvento(sesion, idEvento);
  return crearSesionConCambio(
    sesion,
    eliminarEventoDominio(sesion.actual, idEvento),
  );
}

export function insertarEvento(
  sesion: SesionEdicion,
  nuevoEvento: Evento,
): SesionEdicion {
  if (nuevoEvento.partidoId !== sesion.original.partido.id) {
    throw new Error('El evento debe pertenecer al partido de esta sesión.');
  }
  if (sesion.actual.some((evento) => evento.id === nuevoEvento.id)) {
    throw new Error(`Ya existe un evento con id "${nuevoEvento.id}".`);
  }
  validarTiempo(
    sesion.original,
    sesion.actual,
    nuevoEvento.periodo,
    nuevoEvento.relojMs,
  );
  if (
    nuevoEvento.equipoId !== undefined &&
    !sesion.original.partido.equipos.some(
      (equipo) => equipo.id === nuevoEvento.equipoId,
    )
  ) {
    throw new Error('El evento refiere a un equipo que no pertenece al partido.');
  }
  if (nuevoEvento.jugadorId) {
    const pregunta = obtenerPregunta(
      obtenerPreguntasAplicables(nuevoEvento.tipo, {
        equipoId: nuevoEvento.equipoId,
        jugadorId: nuevoEvento.jugadorId,
        datos: nuevoEvento.datos as Record<string, unknown>,
      }),
      'jugadorId',
    );
    exigirJugadorEnAlcance(
      sesion.original.partido,
      nuevoEvento.equipoId,
      nuevoEvento.jugadorId,
      pregunta?.alcanceEquipo ?? 'mismo',
      'El jugador del evento',
    );
  }
  const eventoCreado = crearEvento({
    id: nuevoEvento.id,
    partidoId: nuevoEvento.partidoId,
    periodo: nuevoEvento.periodo,
    relojMs: nuevoEvento.relojMs,
    ordenCreacion:
      Math.max(0, ...sesion.actual.map((evento) => evento.ordenCreacion)) + 1,
    zona: nuevoEvento.zona,
    equipoId: nuevoEvento.equipoId,
    jugadorId: nuevoEvento.jugadorId,
    tipo: nuevoEvento.tipo,
    datos: nuevoEvento.datos,
  }) as Evento;
  validarCambiosDeSeguimiento(sesion.original.partido, eventoCreado, {
    jugadorId: eventoCreado.jugadorId,
    datos: eventoCreado.datos as Record<string, unknown>,
  });
  validarSustitucion(eventoCreado, sesion.original.partido);
  return crearSesionConCambio(sesion, [...sesion.actual, eventoCreado]);
}

function combinarRespuestas(
  respuestas: RespuestasPendiente,
): ActualizacionEvento {
  const actualizacion: ActualizacionEvento = {};
  if (respuestas.jugadorId !== undefined) {
    actualizacion.jugadorId = respuestas.jugadorId;
  }
  if (respuestas.datos !== undefined) {
    actualizacion.datos = respuestas.datos;
  }
  return actualizacion;
}

function validarRespuestasPendientes(
  evento: Evento,
  respuestas: RespuestasPendiente,
): void {
  if (
    typeof respuestas !== 'object' ||
    respuestas === null ||
    Array.isArray(respuestas)
  ) {
    throw new Error('Las respuestas deben ser un objeto.');
  }
  const camposPermitidos = new Set(['jugadorId', 'datos']);
  for (const campo of Object.keys(respuestas)) {
    if (!camposPermitidos.has(campo)) {
      throw new Error(`La respuesta "${campo}" no es un campo de seguimiento.`);
    }
  }
  if (
    respuestas.datos !== undefined &&
    (typeof respuestas.datos !== 'object' ||
      respuestas.datos === null ||
      Array.isArray(respuestas.datos))
  ) {
    throw new Error('Las respuestas de seguimiento deben ser un objeto.');
  }
  const claves = [
    ...(respuestas.jugadorId !== undefined ? ['jugadorId'] : []),
    ...Object.keys(respuestas.datos ?? {}).map(
      (campo) => {
        const mapeado = ALIAS_CAMPO_PREGUNTA[campo] ?? campo;
        return mapeado === 'jugadorId' ? 'jugadorId' : `datos.${mapeado}`;
      },
    ),
  ];
  if (claves.length === 0) {
    throw new Error('Indique al menos una respuesta pendiente.');
  }
  for (const [campo, valor] of [
    ...(respuestas.jugadorId !== undefined
      ? [['jugadorId', respuestas.jugadorId] as const]
      : []),
    ...Object.entries(respuestas.datos ?? {}),
  ]) {
    if (valor === undefined || valor === null || valor === '') {
      throw new Error(`La respuesta "${campo}" no puede estar vacía.`);
    }
  }
  const preguntas = obtenerPreguntasAplicables(evento.tipo, {
    equipoId: evento.equipoId,
    jugadorId:
      respuestas.jugadorId === undefined
        ? evento.jugadorId
        : respuestas.jugadorId,
    datos: {
      ...(evento.datos as Record<string, unknown>),
      ...(respuestas.datos ?? {}),
    },
  });
  const faltantes = new Set(
    calcularCamposFaltantes(evento.tipo, {
      equipoId: evento.equipoId,
      jugadorId: evento.jugadorId,
      datos: evento.datos as Record<string, unknown>,
    }),
  );
  const preguntasOriginales = obtenerPreguntasAplicables(evento.tipo, {
    equipoId: evento.equipoId,
    jugadorId: evento.jugadorId,
    datos: evento.datos as Record<string, unknown>,
  });
  for (const clave of claves) {
    const pregunta = preguntas.find((item) => item.campo === clave);
    const eraAplicable = preguntasOriginales.some(
      (item) => item.campo === clave,
    );
    if (
      !pregunta ||
      (!faltantes.has(clave) &&
        (eraAplicable || !pregunta.obligatorio || !pregunta.cuando))
    ) {
      throw new Error(
        `La respuesta "${clave}" no corresponde a un campo pendiente de ${evento.tipo}.`,
      );
    }
  }
}

export function completarPendiente(
  sesion: SesionEdicion,
  idEvento: string,
  respuestas: RespuestasPendiente,
): SesionEdicion {
  const evento = exigirEvento(sesion, idEvento);
  if (evento.estado !== 'pendiente') {
    throw new Error(`El evento "${idEvento}" no está pendiente.`);
  }
  validarRespuestasPendientes(evento, respuestas);
  const actualizacion = combinarRespuestas(respuestas);
  validarCambiosDeSeguimiento(
    sesion.original.partido,
    evento,
    actualizacion,
  );
  const actualizados = editarEventoDominio(
    sesion.actual,
    idEvento,
    actualizacion,
  );
  return crearSesionConCambio(sesion, actualizados);
}

export function deshacer(sesion: SesionEdicion): SesionEdicion {
  if (sesion.historialDeshacer.length === 0) return sesion;
  const anterior = sesion.historialDeshacer.at(-1)!;
  return construirSesion(
    sesion.original,
    clonar(anterior),
    sesion.historialDeshacer.slice(0, -1),
    [...sesion.historialRehacer, clonar(sesion.actual)],
  );
}

export function rehacer(sesion: SesionEdicion): SesionEdicion {
  if (sesion.historialRehacer.length === 0) return sesion;
  const siguiente = sesion.historialRehacer.at(-1)!;
  return construirSesion(
    sesion.original,
    clonar(siguiente),
    [...sesion.historialDeshacer, clonar(sesion.actual)],
    sesion.historialRehacer.slice(0, -1),
  );
}

export function descartar(sesion: SesionEdicion): SesionEdicion {
  return construirSesion(clonar(sesion.original), clonar(sesion.original.eventos), [], []);
}

export async function guardarSesion(
  sesion: SesionEdicion,
  repositorio: RepositorioPartidos,
  opciones: OpcionesGuardarSesion,
): Promise<ResultadoGuardarSesion> {
  if (!Number.isFinite(opciones.ahora)) {
    throw new Error('La fecha de guardado debe ser un número válido.');
  }
  const eventos = clonar(sesion.eventosOrdenados);
  const documento: DocumentoPartidoV1 = {
    ...clonar(sesion.original),
    actualizadoEn: opciones.ahora,
    eventos,
  };
  try {
    await repositorio.guardar(documento);
  } catch (error) {
    return {
      ok: false,
      sesion,
      error: error instanceof Error ? error : new Error(String(error)),
    };
  }
  return {
    ok: true,
    sesion: construirSesion(
      clonar(documento),
      clonar(eventos),
      [],
      [],
    ),
  };
}

