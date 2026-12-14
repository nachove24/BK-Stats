import { CONFIG_EVENTOS, calcularCamposFaltantes } from '../dominio/configEventos.ts';
import { calcularEstadisticas } from '../dominio/estadisticas.ts';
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
  jugadorPorId: Map<string, { equipoId: string }>;
  equipoIds: Set<string>;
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

  const jugadorPorId = new Map<string, { equipoId: string }>();
  const numerosPorEquipo = new Map<string, Set<number>>();
  for (const jugador of partido.jugadores) {
    if (
      !esObjeto(jugador) ||
      !esTexto(jugador.id) ||
      !esTexto(jugador.nombre) ||
      !Number.isInteger(jugador.numero) ||
      (jugador.numero as number) < 0 ||
      (jugador.numero as number) > 99 ||
      !esTexto(jugador.equipoId) ||
      !equipoIds.has(jugador.equipoId)
    ) {
      fallar('Hay un jugador con campos inválidos o equipo inexistente.');
    }
    if (jugadorPorId.has(jugador.id)) {
      fallar(`El identificador de jugador ${jugador.id} está repetido.`);
    }
    const numeros = numerosPorEquipo.get(jugador.equipoId) ?? new Set<number>();
    if (numeros.has(jugador.numero as number)) {
      fallar(`El número ${jugador.numero} está repetido en un equipo.`);
    }
    numeros.add(jugador.numero as number);
    numerosPorEquipo.set(jugador.equipoId, numeros);
    jugadorPorId.set(jugador.id, { equipoId: jugador.equipoId });
  }

  for (const equipoId of equipoIds) {
    const cantidad = [...jugadorPorId.values()].filter(
      (jugador) => jugador.equipoId === equipoId,
    ).length;
    if (cantidad < 5 || cantidad > 15) {
      fallar('Cada equipo debe tener entre 5 y 15 jugadores.');
    }
  }

  if (!Number.isInteger(partido.periodos) || (partido.periodos as number) < 1) {
    fallar('La cantidad de períodos del partido es inválida.');
  }

  if (partido.quintetosIniciales !== undefined) {
    if (!esObjeto(partido.quintetosIniciales)) {
      fallar('Los quintetos iniciales tienen un formato inválido.');
    }
    for (const equipoId of equipoIds) {
      const quinteto = partido.quintetosIniciales[equipoId];
      if (
        !Array.isArray(quinteto) ||
        quinteto.length !== 5 ||
        new Set(quinteto).size !== 5 ||
        quinteto.some(
          (jugadorId) => jugadorPorId.get(String(jugadorId))?.equipoId !== equipoId,
        )
      ) {
        fallar(`El quinteto inicial de ${equipoId} debe tener cinco jugadores válidos.`);
      }
    }
  }

  return {
    partido: partido as unknown as Partido,
    jugadorPorId,
    equipoIds,
  };
}

function validarEnumOpcional<T extends string>(
  datos: Record<string, unknown>,
  campo: string,
  opciones: readonly T[],
  etiqueta: string,
): void {
  const valor = datos[campo];
  if (valor !== undefined && !opciones.includes(valor as T)) {
    fallar(`El campo ${etiqueta} del evento es inválido.`);
  }
}

function validarBooleanos(
  datos: Record<string, unknown>,
  campos: readonly string[],
): void {
  for (const campo of campos) {
    if (datos[campo] !== undefined && typeof datos[campo] !== 'boolean') {
      fallar(`El campo ${campo} del evento debe ser booleano.`);
    }
  }
}

function validarJugadorRelacionado(
  jugadorId: unknown,
  equipoId: string | undefined,
  jugadorPorId: Map<string, { equipoId: string }>,
  etiqueta: string,
  equipoContrario = false,
): void {
  if (jugadorId === undefined) return;
  if (!esTexto(jugadorId)) fallar(`El campo ${etiqueta} debe ser un identificador.`);
  const jugador = jugadorPorId.get(jugadorId);
  if (!jugador) fallar(`El jugador ${jugadorId} de ${etiqueta} no existe.`);
  if (
    equipoId &&
    (equipoContrario
      ? jugador.equipoId === equipoId
      : jugador.equipoId !== equipoId)
  ) {
    fallar(`El jugador ${jugadorId} de ${etiqueta} pertenece al equipo incorrecto.`);
  }
}

function validarDatosEvento(
  tipo: TipoEvento,
  datos: Record<string, unknown>,
  equipoId: string | undefined,
  jugadorPorId: Map<string, { equipoId: string }>,
  equipoIds: Set<string>,
): void {
  const equipoContrario = (id: string, etiqueta: string) => {
    if (!equipoIds.has(id)) fallar(`El equipo de ${etiqueta} no existe.`);
    if (equipoId && id === equipoId) {
      fallar(`El equipo de ${etiqueta} debe ser el contrario.`);
    }
  };

  switch (tipo) {
    case 'tiro2':
    case 'tiro3':
    case 'tiroLibre':
      validarEnumOpcional(datos, 'resultado', ['convertido', 'errado'], 'resultado');
      validarBooleanos(datos, ['sinAsistencia', 'bloqueado', 'sinRebote', 'soloEquipo']);
      validarJugadorRelacionado(
        datos.asistenciaJugadorId,
        equipoId,
        jugadorPorId,
        'asistencia',
      );
      validarJugadorRelacionado(
        datos.taponJugadorId,
        equipoId,
        jugadorPorId,
        'tapón',
        true,
      );
      if (datos.taponEquipoId !== undefined) {
        if (!esTexto(datos.taponEquipoId)) fallar('El equipo del tapón es inválido.');
        equipoContrario(datos.taponEquipoId, 'tapón');
      }
      break;
    case 'rebote':
      validarEnumOpcional(datos, 'tipo', ['ofensivo', 'defensivo'], 'tipo');
      validarBooleanos(datos, ['reboteDeEquipo', 'soloEquipo']);
      break;
    case 'falta':
      validarEnumOpcional(
        datos,
        'tipo',
        ['personal', 'ofensiva', 'tecnica', 'antideportiva', 'descalificante'],
        'tipo',
      );
      validarEnumOpcional(datos, 'sobreTiro', ['ninguno', 'tiro2', 'tiro3'], 'sobreTiro');
      validarBooleanos(datos, ['soloEquipo']);
      if (
        datos.tirosLibres !== undefined &&
        (!Number.isInteger(datos.tirosLibres) ||
          (datos.tirosLibres as number) < 1 ||
          (datos.tirosLibres as number) > 6)
      ) {
        fallar('La cantidad de tiros libres de la falta es inválida.');
      }
      validarJugadorRelacionado(
        datos.jugadorRecibeId,
        equipoId,
        jugadorPorId,
        'receptor de la falta',
        true,
      );
      break;
    case 'perdida':
      validarEnumOpcional(
        datos,
        'tipo',
        ['fueraDeLimites', 'robo', 'pasos', 'cambioDireccion', 'otra'],
        'tipo',
      );
      validarBooleanos(datos, ['soloEquipo']);
      validarJugadorRelacionado(
        datos.roboJugadorId,
        equipoId,
        jugadorPorId,
        'robo',
        true,
      );
      if (datos.roboEquipoId !== undefined) {
        if (!esTexto(datos.roboEquipoId)) fallar('El equipo del robo es inválido.');
        equipoContrario(datos.roboEquipoId, 'robo');
      }
      break;
    case 'robo':
    case 'tapon':
      validarBooleanos(datos, ['soloEquipo']);
      break;
    case 'tiempoMuerto':
      break;
    case 'sustitucion':
      if (!esTexto(datos.sale) || !esTexto(datos.entra) || datos.sale === datos.entra) {
        fallar('Los jugadores de la sustitución son inválidos.');
      }
      validarJugadorRelacionado(datos.sale, equipoId, jugadorPorId, 'sale');
      validarJugadorRelacionado(datos.entra, equipoId, jugadorPorId, 'entra');
      break;
  }

  const rebote = datos.rebote;
  if (
    (tipo === 'tiro2' || tipo === 'tiro3' || tipo === 'tiroLibre') &&
    rebote !== undefined
  ) {
    if (!esObjeto(rebote)) fallar('Los datos del rebote del tiro son inválidos.');
    validarEnumOpcional(rebote, 'tipo', ['ofensivo', 'defensivo'], 'tipo de rebote');
    if (!esTexto(rebote.equipoId) || !equipoIds.has(rebote.equipoId)) {
      fallar('El equipo del rebote no existe.');
    }
    validarJugadorRelacionado(
      rebote.jugadorId,
      rebote.equipoId,
      jugadorPorId,
      'rebote',
    );
    validarBooleanos(rebote, ['reboteDeEquipo']);
    if (equipoId && rebote.tipo) {
      const esOfensivo = rebote.equipoId === equipoId;
      if ((rebote.tipo === 'ofensivo') !== esOfensivo) {
        fallar('El tipo del rebote no coincide con el equipo que lo tomó.');
      }
    }
  }
}

function validarEventos(
  eventos: unknown[],
  partido: Partido,
  jugadorPorId: Map<string, { equipoId: string }>,
  equipoIds: Set<string>,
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
      (evento.zona !== undefined && typeof evento.zona !== 'string') ||
      (evento.equipoId !== undefined &&
        (!esTexto(evento.equipoId) || !equipoIds.has(evento.equipoId))) ||
      (evento.jugadorId !== undefined && !esTexto(evento.jugadorId)) ||
      typeof evento.tipo !== 'string' ||
      !Object.prototype.hasOwnProperty.call(CONFIG_EVENTOS, evento.tipo) ||
      !esObjeto(evento.datos) ||
      (evento.estado !== 'completo' && evento.estado !== 'pendiente') ||
      !Array.isArray(evento.faltan) ||
      evento.faltan.some((campo) => typeof campo !== 'string')
    ) {
      fallar(`El evento ${indice + 1} tiene campos inválidos o inconsistentes.`);
    }
    if (ids.has(evento.id)) {
      fallar(`El identificador del evento ${evento.id} está repetido.`);
    }
    ids.add(evento.id);

    const faltanEvento = evento.faltan as string[];
    const tipo = evento.tipo as TipoEvento;
    const equipoId = evento.equipoId as string | undefined;
    const jugadorId = evento.jugadorId as string | undefined;
    validarJugadorRelacionado(
      jugadorId,
      equipoId,
      jugadorPorId,
      'del evento',
    );
    validarDatosEvento(
      tipo,
      evento.datos,
      equipoId,
      jugadorPorId,
      equipoIds,
    );

    const faltan = calcularCamposFaltantes(tipo, {
      equipoId,
      jugadorId,
      datos: evento.datos,
    });
    const faltanCoinciden =
      faltanEvento.length === faltan.length &&
      faltan.every((campo, posicion) => faltanEvento[posicion] === campo);
    if (
      !faltanCoinciden ||
      (evento.estado === 'completo' && faltan.length !== 0) ||
      (evento.estado === 'pendiente' && faltan.length === 0)
    ) {
      fallar(`El estado o los campos pendientes del evento ${evento.id} no coinciden.`);
    }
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
  const { partido, jugadorPorId, equipoIds } =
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
  validarEventos(documento.eventos, partido, jugadorPorId, equipoIds);
  const erroresConsistencia = calcularEstadisticas(
    partido,
    documento.eventos,
  ).errores;
  if (erroresConsistencia.length > 0) {
    fallar(
      `La secuencia de eventos tiene inconsistencias: ${erroresConsistencia[0]?.mensaje ?? 'error de consistencia'}`,
    );
  }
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
    partidos: documentos.map(validarDocumentoDeRespaldo),
  };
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
  const documentos = (await repositorio.listar()).map(validarDocumentoDeRespaldo);
  return crearRespaldoPartidos(ordenarPartidos(documentos), exportadoEn);
}
