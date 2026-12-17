import {
  CONFIG_EVENTOS,
  esPuntosEquipoValido,
} from '../dominio/configEventos.ts';
import type { Partido, TipoEvento } from '../dominio/tipos.ts';
import {
  migrar,
  type DocumentoPartidoV1,
  type RepositorioPartidos,
} from './RepositorioPartidos.ts';

export const TIPO_RESPALDO_PARTIDOS = 'bk-stats-respaldo';

export interface RespaldoPartidosV1 {
  tipo: typeof TIPO_RESPALDO_PARTIDOS;
  version: 1;
  exportadoEn: number;
  partidos: DocumentoPartidoV1[];
}

export type DecisionDuplicado = 'reemplazar' | 'copia' | 'omitir';

export interface ResultadoImportacion {
  importados: number;
  omitidos: number;
}

function esObjeto(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === 'object' && valor !== null && !Array.isArray(valor);
}

function esTexto(valor: unknown): valor is string {
  return typeof valor === 'string' && valor.trim().length > 0;
}

function fallar(mensaje: string): never {
  throw new Error(mensaje);
}

function validarEquipoYJugadores(partido: Record<string, unknown>): {
  partido: Partido;
  equipoIds: Set<string>;
  jugadorIds: Set<string>;
} {
  if (!esTexto(partido.id)) fallar('Falta el identificador del partido.');
  if (!Array.isArray(partido.equipos) || partido.equipos.length !== 2) {
    fallar('El partido debe incluir exactamente dos equipos.');
  }
  if (!Array.isArray(partido.jugadores)) {
    fallar('Falta la lista de jugadores del partido.');
  }

  const equipoIds = new Set<string>();
  for (const equipo of partido.equipos) {
    if (!esObjeto(equipo) || !esTexto(equipo.id) || !esTexto(equipo.nombre)) {
      fallar('Hay un equipo con campos inválidos.');
    }
    if (equipoIds.has(equipo.id)) {
      fallar(`El identificador de equipo ${equipo.id} está repetido.`);
    }
    equipoIds.add(equipo.id);
  }

  const jugadorIds = new Set<string>();
  const numerosPorEquipo = new Map<string, Set<number>>();
  for (const jugador of partido.jugadores) {
    if (
      !esObjeto(jugador) ||
      !esTexto(jugador.id) ||
      !esTexto(jugador.nombre) ||
      typeof jugador.numero !== 'number' ||
      !Number.isInteger(jugador.numero) ||
      jugador.numero < 0 ||
      jugador.numero > 99 ||
      !esTexto(jugador.equipoId) ||
      !equipoIds.has(jugador.equipoId)
    ) {
      fallar('Hay un jugador con campos inválidos o equipo inexistente.');
    }
    if (jugadorIds.has(jugador.id)) {
      fallar(`El identificador de jugador ${jugador.id} está repetido.`);
    }
    const numeros = numerosPorEquipo.get(jugador.equipoId) ?? new Set<number>();
    if (numeros.has(jugador.numero)) {
      fallar(
        `El número ${jugador.numero} está repetido en el equipo ${jugador.equipoId}.`,
      );
    }
    jugadorIds.add(jugador.id);
    numeros.add(jugador.numero);
    numerosPorEquipo.set(jugador.equipoId, numeros);
  }

  if (
    typeof partido.periodos !== 'number' ||
    !Number.isInteger(partido.periodos) ||
    partido.periodos < 1
  ) {
    fallar('La cantidad de períodos del partido es inválida.');
  }

  if (partido.quintetosIniciales !== undefined) {
    if (!esObjeto(partido.quintetosIniciales)) {
      fallar('Los quintetos iniciales tienen un formato inválido.');
    }
    for (const quinteto of Object.values(partido.quintetosIniciales)) {
      if (!Array.isArray(quinteto) || quinteto.some((id) => typeof id !== 'string')) {
        fallar('Los quintetos iniciales tienen un formato inválido.');
      }
    }
  }

  return {
    partido: partido as unknown as Partido,
    equipoIds,
    jugadorIds,
  };
}

function validarEnumOpcional<T extends string>(
  datos: Record<string, unknown>,
  campo: string,
  opciones: readonly T[],
  etiqueta: string,
): void {
  const valor = datos[campo];
  if (valor !== undefined && valor !== null && !opciones.includes(valor as T)) {
    fallar(`El campo ${etiqueta} del evento es inválido.`);
  }
}

function validarBooleanos(
  datos: Record<string, unknown>,
  campos: readonly string[],
): void {
  for (const campo of campos) {
    if (
      datos[campo] !== undefined &&
      datos[campo] !== null &&
      typeof datos[campo] !== 'boolean'
    ) {
      fallar(`El campo ${campo} del evento debe ser booleano.`);
    }
  }
}

function validarJugadorRelacionado(
  jugadorId: unknown,
  etiqueta: string,
  jugadorIds: ReadonlySet<string>,
): void {
  if (jugadorId === undefined || jugadorId === null) return;
  if (!esTexto(jugadorId)) fallar(`El campo ${etiqueta} debe ser un identificador.`);
  if (!jugadorIds.has(jugadorId)) {
    fallar(`El jugador ${jugadorId} de ${etiqueta} no existe en el partido.`);
  }
}

function validarEquipoRelacionado(
  equipoId: unknown,
  etiqueta: string,
  equipoIds: ReadonlySet<string>,
): void {
  if (equipoId === undefined || equipoId === null) return;
  if (!esTexto(equipoId)) fallar(`El campo ${etiqueta} debe ser un identificador.`);
  if (!equipoIds.has(equipoId)) {
    fallar(`El equipo ${equipoId} de ${etiqueta} no existe en el partido.`);
  }
}

function validarDatosEvento(
  tipo: TipoEvento,
  datos: Record<string, unknown>,
  jugadorIds: ReadonlySet<string>,
  equipoIds: ReadonlySet<string>,
): void {
  const opcionesDe = (tipoPregunta: TipoEvento, campo: string) =>
    CONFIG_EVENTOS[tipoPregunta].preguntas.find(
      (pregunta) => pregunta.campo === campo,
    )?.opciones;
  const opcionesTipoRebote = opcionesDe('rebote', 'datos.tipo');
  switch (tipo) {
    case 'tiro2':
    case 'tiro3':
    case 'tiroLibre':
      validarEnumOpcional(
        datos,
        'resultado',
        opcionesDe(tipo, 'datos.resultado') ?? [],
        'resultado',
      );
      validarBooleanos(datos, ['sinAsistencia', 'bloqueado', 'sinRebote', 'soloEquipo']);
      validarJugadorRelacionado(
        datos.asistenciaJugadorId,
        'asistencia',
        jugadorIds,
      );
      validarJugadorRelacionado(datos.taponJugadorId, 'tapón', jugadorIds);
      validarEquipoRelacionado(datos.taponEquipoId, 'tapón', equipoIds);
      break;
    case 'puntosEquipo':
      if (!esPuntosEquipoValido(datos.puntos)) {
        fallar('Los puntos de equipo deben ser un entero entre 1 y 99.');
      }
      if (typeof datos.nota !== 'undefined' && typeof datos.nota !== 'string') {
        fallar('La nota de puntos de equipo debe ser texto.');
      }
      break;
    case 'rebote':
      validarEnumOpcional(
        datos,
        'tipo',
        opcionesDe(tipo, 'datos.tipo') ?? [],
        'tipo',
      );
      validarBooleanos(datos, ['reboteDeEquipo', 'soloEquipo']);
      break;
    case 'falta':
      validarEnumOpcional(
        datos,
        'tipo',
        opcionesDe(tipo, 'datos.tipo') ?? [],
        'tipo',
      );
      validarEnumOpcional(
        datos,
        'sobreTiro',
        opcionesDe(tipo, 'datos.sobreTiro') ?? [],
        'sobreTiro',
      );
      validarBooleanos(datos, ['soloEquipo']);
      if (
        datos.tirosLibres !== undefined &&
        datos.tirosLibres !== null &&
        (typeof datos.tirosLibres !== 'number' ||
          !Number.isFinite(datos.tirosLibres))
      ) {
        fallar('La cantidad de tiros libres de la falta es inválida.');
      }
      validarJugadorRelacionado(
        datos.jugadorRecibeId,
        'receptor de la falta',
        jugadorIds,
      );
      break;
    case 'perdida':
      validarEnumOpcional(
        datos,
        'tipo',
        opcionesDe(tipo, 'datos.tipo') ?? [],
        'tipo',
      );
      validarBooleanos(datos, ['soloEquipo']);
      validarJugadorRelacionado(datos.roboJugadorId, 'robo', jugadorIds);
      validarEquipoRelacionado(datos.roboEquipoId, 'robo', equipoIds);
      break;
    case 'robo':
    case 'tapon':
      validarBooleanos(datos, ['soloEquipo']);
      break;
    case 'tiempoMuerto':
      break;
    case 'sustitucion':
      if (!esTexto(datos.sale) || !esTexto(datos.entra)) {
        fallar('Los jugadores de la sustitución son inválidos.');
      }
      validarJugadorRelacionado(datos.sale, 'sale', jugadorIds);
      validarJugadorRelacionado(datos.entra, 'entra', jugadorIds);
      break;
  }

  const rebote = datos.rebote;
  if (
    (tipo === 'tiro2' || tipo === 'tiro3' || tipo === 'tiroLibre') &&
    rebote !== undefined &&
    rebote !== null
  ) {
    if (!esObjeto(rebote)) fallar('Los datos del rebote del tiro son inválidos.');
    validarEnumOpcional(
      rebote,
      'tipo',
      opcionesTipoRebote ?? [],
      'tipo de rebote',
    );
    validarEquipoRelacionado(rebote.equipoId, 'rebote', equipoIds);
    validarJugadorRelacionado(rebote.jugadorId, 'rebote', jugadorIds);
    validarBooleanos(rebote, ['reboteDeEquipo']);
  }
}

function validarEventos(
  eventos: unknown[],
  partido: Partido,
  jugadorIds: ReadonlySet<string>,
  equipoIds: ReadonlySet<string>,
): void {
  const ids = new Set<string>();

  for (let indice = 0; indice < eventos.length; indice += 1) {
    const evento = eventos[indice];
    if (!esObjeto(evento)) fallar(`El evento ${indice + 1} no es un objeto válido.`);
    if (
      !esTexto(evento.id) ||
      !esTexto(evento.partidoId) ||
      evento.partidoId !== partido.id ||
      !Number.isInteger(evento.periodo) ||
      (evento.periodo as number) < 1 ||
      typeof evento.relojMs !== 'number' ||
      !Number.isFinite(evento.relojMs) ||
      evento.relojMs < 0 ||
      !Number.isInteger(evento.ordenCreacion) ||
      (evento.ordenCreacion as number) < 0 ||
      (evento.zona !== undefined &&
        evento.zona !== null &&
        typeof evento.zona !== 'string') ||
      (evento.equipoId !== undefined &&
        evento.equipoId !== null &&
        (!esTexto(evento.equipoId) || !equipoIds.has(evento.equipoId))) ||
      (evento.jugadorId !== undefined &&
        evento.jugadorId !== null &&
        (!esTexto(evento.jugadorId) || !jugadorIds.has(evento.jugadorId))) ||
      typeof evento.tipo !== 'string' ||
      !Object.prototype.hasOwnProperty.call(CONFIG_EVENTOS, evento.tipo) ||
      !esObjeto(evento.datos) ||
      (evento.estado !== 'completo' && evento.estado !== 'pendiente') ||
      !Array.isArray(evento.faltan) ||
      evento.faltan.some((campo) => typeof campo !== 'string')
    ) {
      fallar(`El evento ${indice + 1} tiene campos inválidos o inconsistentes.`);
    }
    if (
      evento.tipo === 'puntosEquipo' &&
      (typeof evento.equipoId !== 'string' || !equipoIds.has(evento.equipoId))
    ) {
      fallar(`El evento ${indice + 1} de puntos de equipo requiere un equipo válido.`);
    }
    if (
      evento.tipo === 'puntosEquipo' &&
      ((evento.jugadorId !== undefined && evento.jugadorId !== null) ||
        (evento.zona !== undefined && evento.zona !== null))
    ) {
      fallar(`El evento ${indice + 1} de puntos de equipo no puede incluir jugador ni zona.`);
    }
    if (ids.has(evento.id)) {
      fallar(`El identificador del evento ${evento.id} está repetido.`);
    }
    ids.add(evento.id);

    const tipo = evento.tipo as TipoEvento;
    validarDatosEvento(tipo, evento.datos, jugadorIds, equipoIds);
  }
}

export function validarDocumentoDeRespaldo(
  documentoDesconocido: unknown,
): DocumentoPartidoV1 {
  const documento = migrar(documentoDesconocido);
  const partidoDesconocido = documento.partido as unknown;
  if (!esObjeto(partidoDesconocido)) {
    fallar('El partido no tiene una estructura válida.');
  }
  const { partido, jugadorIds, equipoIds } =
    validarEquipoYJugadores(partidoDesconocido);
  if (
    !Number.isFinite(documento.creadoEn) ||
    !Number.isFinite(documento.actualizadoEn) ||
    !Number.isFinite(documento.reloj.config.duracionPeriodoMs) ||
    documento.reloj.config.duracionPeriodoMs <= 0 ||
    !Number.isInteger(documento.reloj.config.periodosRegulares) ||
    documento.reloj.config.periodosRegulares < 1 ||
    !Number.isFinite(documento.reloj.config.duracionProrrogaMs) ||
    documento.reloj.config.duracionProrrogaMs <= 0 ||
    !Number.isInteger(documento.reloj.periodo) ||
    documento.reloj.periodo < 1 ||
    !Number.isFinite(documento.reloj.restanteMs) ||
    documento.reloj.restanteMs < 0
  ) {
    fallar('Los datos del reloj o las fechas del partido son inválidos.');
  }
  if (documento.partido.id !== documento.id) {
    fallar('El id del partido no coincide con el id del documento.');
  }
  if (!Array.isArray(documento.eventos)) {
    fallar('Falta la lista de eventos del partido.');
  }
  validarEventos(documento.eventos, partido, jugadorIds, equipoIds);
  return documento;
}

export function parsearRespaldoPartidos(contenido: string): DocumentoPartidoV1[] {
  let valor: unknown;
  try {
    valor = JSON.parse(contenido) as unknown;
  } catch {
    fallar('El archivo no contiene JSON válido.');
  }

  if (!esObjeto(valor)) fallar('El respaldo debe ser un objeto JSON.');
  if (valor.tipo !== TIPO_RESPALDO_PARTIDOS) {
    fallar(`Tipo de respaldo no reconocido: ${String(valor.tipo)}.`);
  }
  if (valor.version !== 1) {
    fallar(`Versión de respaldo no soportada: ${String(valor.version)}.`);
  }
  if (
    typeof valor.exportadoEn !== 'number' ||
    !Number.isFinite(valor.exportadoEn) ||
    !Array.isArray(valor.partidos)
  ) {
    fallar('El respaldo no tiene la estructura requerida.');
  }

  const ids = new Set<string>();
  return valor.partidos.map((partido, indice) => {
    try {
      const documento = validarDocumentoDeRespaldo(partido);
      if (ids.has(documento.id)) {
        fallar(`El id ${documento.id} aparece más de una vez en el respaldo.`);
      }
      ids.add(documento.id);
      return documento;
    } catch (error) {
      const detalle = error instanceof Error ? error.message : String(error);
      fallar(`Partido ${indice + 1}: ${detalle}`);
    }
  });
}

export function ordenarPartidos(
  documentos: readonly DocumentoPartidoV1[],
): DocumentoPartidoV1[] {
  return [...documentos].sort((a, b) => {
    if (a.estado !== b.estado) return a.estado === 'en_juego' ? -1 : 1;
    return b.creadoEn - a.creadoEn || b.id.localeCompare(a.id);
  });
}

export function crearRespaldoPartidos(
  documentos: readonly DocumentoPartidoV1[],
  exportadoEn: number,
): RespaldoPartidosV1 {
  if (!Number.isFinite(exportadoEn)) {
    fallar('La fecha de exportación no es válida.');
  }
  return {
    tipo: TIPO_RESPALDO_PARTIDOS,
    version: 1,
    exportadoEn,
    partidos: [...documentos],
  };
}

export function obtenerAdvertenciasRespaldoPartidos(
  documentos: readonly DocumentoPartidoV1[],
): string[] {
  return documentos.flatMap((documento, indice) => {
    try {
      validarDocumentoDeRespaldo(documento);
      return [];
    } catch (causa) {
      const detalle = causa instanceof Error ? causa.message : String(causa);
      return [`Partido ${indice + 1}: ${detalle}`];
    }
  });
}

export function serializarRespaldoPartidos(
  documentos: readonly DocumentoPartidoV1[],
  exportadoEn: number,
): string {
  return JSON.stringify(crearRespaldoPartidos(documentos, exportadoEn), null, 2);
}

function limpiarNombreArchivo(nombre: string): string {
  const limpio = nombre
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  return limpio || 'equipo';
}

function fechaArchivo(fecha: Date): string {
  const año = fecha.getFullYear();
  const mes = String(fecha.getMonth() + 1).padStart(2, '0');
  const dia = String(fecha.getDate()).padStart(2, '0');
  return `${año}-${mes}-${dia}`;
}

export function nombreArchivoPartido(
  documento: DocumentoPartidoV1,
  fecha = new Date(),
): string {
  const [local, rival] = documento.partido.equipos;
  return `partido-${limpiarNombreArchivo(local.nombre)}-vs-${limpiarNombreArchivo(rival.nombre)}-${fechaArchivo(fecha)}.json`;
}

export function nombreArchivoRespaldoCompleto(fecha = new Date()): string {
  return `bk-stats-respaldo-${fechaArchivo(fecha)}.json`;
}

export function crearCopiaDePartido(
  documento: DocumentoPartidoV1,
  nuevoId: string,
): DocumentoPartidoV1 {
  if (!esTexto(nuevoId) || nuevoId === documento.id) {
    fallar('El id nuevo de la copia no es válido.');
  }
  return {
    ...documento,
    id: nuevoId,
    partido: { ...documento.partido, id: nuevoId },
    eventos: documento.eventos.map((evento) => ({
      ...evento,
      partidoId: nuevoId,
    })),
    reloj: { ...documento.reloj, estabaCorriendo: false },
  };
}

export async function ejecutarImportacionPartidos(
  documentos: readonly DocumentoPartidoV1[],
  repositorio: RepositorioPartidos,
  resolverDuplicado: (
    documento: DocumentoPartidoV1,
  ) => Promise<DecisionDuplicado>,
  generarIdCopia: (documento: DocumentoPartidoV1, intento: number) => string,
): Promise<ResultadoImportacion> {
  const validados = documentos.map(validarDocumentoDeRespaldo);
  const resultado: ResultadoImportacion = { importados: 0, omitidos: 0 };

  for (const documento of validados) {
    const importado: DocumentoPartidoV1 = {
      ...documento,
      reloj: { ...documento.reloj, estabaCorriendo: false },
    };
    const existente = await repositorio.obtener(importado.id);
    if (!existente) {
      await repositorio.guardar(importado);
      resultado.importados += 1;
      continue;
    }

    const decision = await resolverDuplicado(importado);
    if (decision === 'omitir') {
      resultado.omitidos += 1;
      continue;
    }
    if (decision === 'reemplazar') {
      await repositorio.guardar(importado);
      resultado.importados += 1;
      continue;
    }

    let intento = 0;
    let copia: DocumentoPartidoV1;
    do {
      intento += 1;
      copia = crearCopiaDePartido(
        importado,
        generarIdCopia(importado, intento),
      );
    } while (await repositorio.obtener(copia.id));
    await repositorio.guardar(copia);
    resultado.importados += 1;
  }
  return resultado;
}

export async function importarRespaldoPartidos(
  contenido: string,
  repositorio: RepositorioPartidos,
  resolverDuplicado: (
    documento: DocumentoPartidoV1,
  ) => Promise<DecisionDuplicado>,
  generarIdCopia: (documento: DocumentoPartidoV1, intento: number) => string,
): Promise<ResultadoImportacion> {
  const documentos = parsearRespaldoPartidos(contenido);
  return ejecutarImportacionPartidos(
    documentos,
    repositorio,
    resolverDuplicado,
    generarIdCopia,
  );
}

export async function crearRespaldoDesdeRepositorio(
  repositorio: RepositorioPartidos,
  exportadoEn: number,
): Promise<RespaldoPartidosV1> {
  return crearRespaldoPartidos(
    ordenarPartidos(
      (await repositorio.listar()).map((documento) => ({
        ...documento,
        version: 1 as const,
      })),
    ),
    exportadoEn,
  );
}
