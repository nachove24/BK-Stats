import {
  MAX_JUGADORES_PLANTEL,
  MIN_JUGADORES_PLANTEL,
} from '../util/configuracionPartido.ts';

export interface JugadorEquipoGuardado {
  id: string;
  numero: number;
  nombre: string;
}

export interface EquipoGuardado {
  version: 1;
  id: string;
  nombre: string;
  color: string;
  jugadores: JugadorEquipoGuardado[];
  incompleto?: boolean;
  creadoEn: number;
  actualizadoEn: number;
}

export type EquipoGuardadoAlmacenado = Omit<EquipoGuardado, 'version'> & {
  version: number;
};

export interface RepositorioEquipos {
  readonly persistencia?: 'indexeddb' | 'memoria';
  readonly aviso?: string | null;
  guardar(equipo: EquipoGuardado): Promise<void>;
  obtener(id: string): Promise<EquipoGuardado | null>;
  listar(): Promise<EquipoGuardado[]>;
  eliminar(id: string): Promise<void>;
}

function esObjeto(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === 'object' && valor !== null && !Array.isArray(valor);
}

export function migrarEquipo(documento: unknown): EquipoGuardado {
  if (!esObjeto(documento)) {
    throw new Error('El documento del equipo no tiene un formato válido.');
  }
  if (documento.version !== 1) {
    throw new Error(
      `Versión de equipo no soportada: ${String(documento.version)}.`,
    );
  }
  if (
    typeof documento.id !== 'string' ||
    !documento.id.trim() ||
    typeof documento.nombre !== 'string' ||
    !documento.nombre.trim() ||
    typeof documento.color !== 'string' ||
    !documento.color.trim() ||
    (documento.incompleto !== undefined &&
      typeof documento.incompleto !== 'boolean') ||
    !Array.isArray(documento.jugadores) ||
    typeof documento.creadoEn !== 'number' ||
    !Number.isFinite(documento.creadoEn) ||
    typeof documento.actualizadoEn !== 'number' ||
    !Number.isFinite(documento.actualizadoEn)
  ) {
    throw new Error('El documento del equipo versión 1 está incompleto.');
  }
  if (
    (documento.jugadores.length < MIN_JUGADORES_PLANTEL ||
      documento.jugadores.length > MAX_JUGADORES_PLANTEL) &&
    documento.incompleto !== true
  ) {
    throw new Error(
      `El plantel debe tener entre ${MIN_JUGADORES_PLANTEL} y ${MAX_JUGADORES_PLANTEL} jugadores.`,
    );
  }

  const ids = new Set<string>();
  const numeros = new Set<number>();
  for (const jugador of documento.jugadores) {
    if (
      !esObjeto(jugador) ||
      typeof jugador.id !== 'string' ||
      !jugador.id.trim() ||
      typeof jugador.nombre !== 'string' ||
      !jugador.nombre.trim() ||
      !Number.isInteger(jugador.numero) ||
      (jugador.numero as number) < 0 ||
      (jugador.numero as number) > 99
    ) {
      throw new Error('El documento del equipo contiene un jugador inválido.');
    }
    if (ids.has(jugador.id)) {
      throw new Error(`El identificador de jugador ${jugador.id} está repetido.`);
    }
    if (numeros.has(jugador.numero as number)) {
      throw new Error(`El número ${jugador.numero} está repetido en el equipo.`);
    }
    ids.add(jugador.id);
    numeros.add(jugador.numero as number);
  }

  return documento as unknown as EquipoGuardado;
}
