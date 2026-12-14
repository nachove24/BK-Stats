import { PALETA_COLORES_EQUIPO } from '../util/configuracionPartido.ts';
import { generarIdEquipoGuardado } from '../util/equiposGuardados.ts';
import {
  migrarEquipo,
  type EquipoGuardado,
  type RepositorioEquipos,
} from './RepositorioEquipos.ts';

export const TIPO_RESPALDO_EQUIPOS = 'bk-stats-equipos';
const TIPO_RESPALDO_PARTIDOS = 'bk-stats-respaldo';

export interface RespaldoEquiposV1 {
  tipo: typeof TIPO_RESPALDO_EQUIPOS;
  version: 1;
  exportadoEn: number;
  equipos: EquipoGuardado[];
}

export type TipoConflictoEquipo = 'id' | 'nombre';
export type DecisionConflictoEquipo = 'reemplazar' | 'copia' | 'omitir';

export interface ConflictoEquipo {
  tipo: TipoConflictoEquipo;
  importado: EquipoGuardado;
  existente: EquipoGuardado;
}

export interface ResultadoImportacionEquipos {
  importados: number;
  omitidos: number;
}

function esObjeto(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === 'object' && valor !== null && !Array.isArray(valor);
}

function fallar(mensaje: string): never {
  throw new Error(mensaje);
}

function normalizarNombre(nombre: string): string {
  return nombre.trim().toLocaleLowerCase('es');
}

function validarEquipos(equipos: unknown): EquipoGuardado[] {
  if (!Array.isArray(equipos)) {
    fallar('El respaldo no contiene una lista de equipos.');
  }

  const ids = new Set<string>();
  return equipos.map((valor, indice) => {
    const referencia =
      esObjeto(valor) && typeof valor.id === 'string' && valor.id.trim()
        ? `«${valor.id}»`
        : `#${indice + 1}`;
    try {
      const equipo = migrarEquipo(valor);
      if (!PALETA_COLORES_EQUIPO.some((color) => color.valor === equipo.color)) {
        fallar(`El color de ${referencia} no pertenece a la paleta.`);
      }
      if (ids.has(equipo.id)) {
        fallar(`El id de equipo ${equipo.id} está repetido en el archivo.`);
      }
      ids.add(equipo.id);
      return equipo;
    } catch (causa) {
      const detalle = causa instanceof Error ? causa.message : String(causa);
      fallar(`Equipo ${referencia}: ${detalle}`);
    }
  });
}

export function crearRespaldoEquipos(
  equipos: readonly EquipoGuardado[],
  exportadoEn: number,
): RespaldoEquiposV1 {
  if (!Number.isFinite(exportadoEn)) {
    fallar('La fecha de exportación no es válida.');
  }
  return {
    tipo: TIPO_RESPALDO_EQUIPOS,
    version: 1,
    exportadoEn,
    equipos: validarEquipos(equipos),
  };
}

export function serializarRespaldoEquipos(
  equipos: readonly EquipoGuardado[],
  exportadoEn: number,
): string {
  return JSON.stringify(crearRespaldoEquipos(equipos, exportadoEn), null, 2);
}

export function parsearRespaldoEquipos(contenido: string): EquipoGuardado[] {
  let valor: unknown;
  try {
    valor = JSON.parse(contenido) as unknown;
  } catch {
    fallar('El archivo no contiene JSON válido.');
  }

  if (!esObjeto(valor)) {
    fallar('El respaldo de equipos debe ser un objeto JSON.');
  }
  if (valor.tipo === TIPO_RESPALDO_PARTIDOS) {
    fallar('Este archivo es un respaldo de partidos. Importalo desde «Mis partidos».');
  }
  if (valor.tipo !== TIPO_RESPALDO_EQUIPOS) {
    fallar(`Tipo de respaldo no reconocido: ${String(valor.tipo)}.`);
  }
  if (valor.version !== 1) {
    fallar(`Versión de respaldo de equipos no soportada: ${String(valor.version)}.`);
  }
  if (
    typeof valor.exportadoEn !== 'number' ||
    !Number.isFinite(valor.exportadoEn) ||
    !Array.isArray(valor.equipos)
  ) {
    fallar('El respaldo de equipos no tiene la estructura requerida.');
  }

  return validarEquipos(valor.equipos);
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

export function nombreArchivoEquipo(
  equipo: Pick<EquipoGuardado, 'nombre'>,
  fecha = new Date(),
): string {
  return `equipo-${limpiarNombreArchivo(equipo.nombre)}-${fechaArchivo(fecha)}.json`;
}

export function nombreArchivoRespaldoEquipos(fecha = new Date()): string {
  return `bk-stats-equipos-${fechaArchivo(fecha)}.json`;
}

function idDisponible(
  tipo: string,
  usados: ReadonlySet<string>,
  generarId: (tipo: string) => string,
): string {
  for (let intento = 0; intento < 100; intento += 1) {
    const id = generarId(tipo);
    if (id.trim() && !usados.has(id)) return id;
  }
  throw new Error('No se pudo generar un identificador único para la copia.');
}

function nombreImportadoUnico(
  nombre: string,
  equipos: Iterable<EquipoGuardado>,
): string {
  const nombres = new Set(
    [...equipos].map((equipo) => normalizarNombre(equipo.nombre)),
  );
  let candidato = `${nombre} (importado)`;
  let sufijo = 2;
  while (nombres.has(normalizarNombre(candidato))) {
    candidato = `${nombre} (importado ${sufijo})`;
    sufijo += 1;
  }
  return candidato;
}

function crearCopiaImportada(
  equipo: EquipoGuardado,
  existentes: Iterable<EquipoGuardado>,
  generarId: (tipo: string) => string,
  idsReservados: ReadonlySet<string>,
): EquipoGuardado {
  const equipos = [...existentes];
  const idsEquipo = new Set([
    ...equipos.map((actual) => actual.id),
    ...idsReservados,
  ]);
  const idsJugador = new Set(equipo.jugadores.map((jugador) => jugador.id));
  const nuevoId = idDisponible('equipo-importado', idsEquipo, generarId);
  const ahora = Date.now();
  return {
    ...equipo,
    id: nuevoId,
    nombre: nombreImportadoUnico(equipo.nombre, equipos),
    creadoEn: ahora,
    actualizadoEn: ahora,
    jugadores: equipo.jugadores.map((jugador) => {
      const id = idDisponible('jugador-importado', idsJugador, generarId);
      idsJugador.add(id);
      return { ...jugador, id };
    }),
  };
}

function buscarConflictoNombre(
  equipo: EquipoGuardado,
  existentes: Iterable<EquipoGuardado>,
): EquipoGuardado | undefined {
  const nombre = normalizarNombre(equipo.nombre);
  return [...existentes].find(
    (existente) =>
      existente.id !== equipo.id &&
      normalizarNombre(existente.nombre) === nombre,
  );
}

export async function ejecutarImportacionEquipos(
  equipos: readonly EquipoGuardado[],
  repositorio: RepositorioEquipos,
  resolverConflicto: (
    conflicto: ConflictoEquipo,
  ) => Promise<DecisionConflictoEquipo>,
  generarId: (tipo: string) => string = generarIdEquipoGuardado,
): Promise<ResultadoImportacionEquipos> {
  const validados = validarEquipos(equipos);
  const virtuales = new Map(
    (await repositorio.listar()).map((equipo) => [equipo.id, equipo]),
  );
  const idsImportados = new Set(validados.map((equipo) => equipo.id));
  const operaciones: EquipoGuardado[] = [];
  const resultado: ResultadoImportacionEquipos = {
    importados: 0,
    omitidos: 0,
  };

  const guardarEnPlan = (equipo: EquipoGuardado) => {
    operaciones.push(equipo);
    virtuales.set(equipo.id, equipo);
    resultado.importados += 1;
  };

  const guardarComoCopia = (equipo: EquipoGuardado) => {
    const copia = crearCopiaImportada(
      equipo,
      virtuales.values(),
      generarId,
      idsImportados,
    );
    guardarEnPlan(copia);
  };

  for (const equipo of validados) {
    const existentePorId = virtuales.get(equipo.id);
    if (existentePorId) {
      const decision = await resolverConflicto({
        tipo: 'id',
        importado: equipo,
        existente: existentePorId,
      });
      if (decision === 'omitir') {
        resultado.omitidos += 1;
        continue;
      }
      if (decision === 'copia') {
        guardarComoCopia(equipo);
        continue;
      }

      const existentePorNombre = buscarConflictoNombre(
        equipo,
        virtuales.values(),
      );
      if (existentePorNombre) {
        const decisionNombre = await resolverConflicto({
          tipo: 'nombre',
          importado: equipo,
          existente: existentePorNombre,
        });
        if (decisionNombre === 'copia') {
          guardarComoCopia(equipo);
        } else {
          resultado.omitidos += 1;
        }
        continue;
      }
      guardarEnPlan(equipo);
      continue;
    }

    const existentePorNombre = buscarConflictoNombre(
      equipo,
      virtuales.values(),
    );
    if (existentePorNombre) {
      const decision = await resolverConflicto({
        tipo: 'nombre',
        importado: equipo,
        existente: existentePorNombre,
      });
      if (decision === 'copia') {
        guardarComoCopia(equipo);
      } else {
        resultado.omitidos += 1;
      }
      continue;
    }
    guardarEnPlan(equipo);
  }

  for (const equipo of operaciones) {
    await repositorio.guardar(equipo);
  }
  return resultado;
}

export async function importarRespaldoEquipos(
  contenido: string,
  repositorio: RepositorioEquipos,
  resolverConflicto: (
    conflicto: ConflictoEquipo,
  ) => Promise<DecisionConflictoEquipo>,
  generarId: (tipo: string) => string = generarIdEquipoGuardado,
): Promise<ResultadoImportacionEquipos> {
  const equipos = parsearRespaldoEquipos(contenido);
  return ejecutarImportacionEquipos(
    equipos,
    repositorio,
    resolverConflicto,
    generarId,
  );
}

export async function crearRespaldoDesdeRepositorioEquipos(
  repositorio: RepositorioEquipos,
  exportadoEn: number,
): Promise<RespaldoEquiposV1> {
  return crearRespaldoEquipos(await repositorio.listar(), exportadoEn);
}
