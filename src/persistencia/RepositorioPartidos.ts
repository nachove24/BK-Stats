import type { ConfigReloj } from '../dominio/reloj.ts';
import type { Evento, Partido } from '../dominio/tipos.ts';

export type EstadoDocumentoPartido = 'en_juego' | 'finalizado';
export type ModoRegistroPersistido = 'ambos_equipos' | 'solo_mi_equipo';

export interface SnapshotReloj {
  config: ConfigReloj;
  periodo: number;
  restanteMs: number;
  estabaCorriendo: boolean;
}

export interface DocumentoPartidoV1 {
  version: 1;
  id: string;
  creadoEn: number;
  actualizadoEn: number;
  estado: EstadoDocumentoPartido;
  partido: Partido;
  eventos: Evento[];
  reloj: SnapshotReloj;
  modoRegistro: ModoRegistroPersistido;
  metadataInterfaz: {
    coloresEquipos: Record<string, string>;
    equipoVisibleId: string;
  };
}

export type DocumentoPartidoAlmacenado = Omit<
  DocumentoPartidoV1,
  'version'
> & { version: number };

export interface RepositorioPartidos {
  readonly persistencia?: 'indexeddb' | 'memoria';
  readonly aviso?: string | null;
  guardar(documento: DocumentoPartidoV1): Promise<void>;
  obtener(id: string): Promise<DocumentoPartidoAlmacenado | null>;
  obtenerUltimoEnJuego(): Promise<DocumentoPartidoAlmacenado | null>;
  listar(): Promise<DocumentoPartidoAlmacenado[]>;
  eliminar(id: string): Promise<void>;
}

export function migrar(documento: unknown): DocumentoPartidoV1 {
  if (typeof documento !== 'object' || documento === null) {
    throw new Error('El documento del partido no tiene un formato válido.');
  }

  const valor = documento as Record<string, unknown>;
  if (valor.version !== 1) {
    throw new Error(
      `Versión de partido no soportada: ${String(valor.version)}.`,
    );
  }

  const partido = valor.partido as Record<string, unknown> | undefined;
  const reloj = valor.reloj as Record<string, unknown> | undefined;
  const metadata = valor.metadataInterfaz as
    | Record<string, unknown>
    | undefined;
  const snapshotConfig = reloj?.config as Record<string, unknown> | undefined;

  if (
    typeof valor.id !== 'string' ||
    typeof valor.creadoEn !== 'number' ||
    typeof valor.actualizadoEn !== 'number' ||
    (valor.estado !== 'en_juego' && valor.estado !== 'finalizado') ||
    !partido ||
    !Array.isArray(valor.eventos) ||
    !reloj ||
    !snapshotConfig ||
    typeof reloj.periodo !== 'number' ||
    typeof reloj.restanteMs !== 'number' ||
    typeof reloj.estabaCorriendo !== 'boolean' ||
    typeof snapshotConfig.duracionPeriodoMs !== 'number' ||
    typeof snapshotConfig.periodosRegulares !== 'number' ||
    typeof snapshotConfig.duracionProrrogaMs !== 'number' ||
    (valor.modoRegistro !== 'ambos_equipos' &&
      valor.modoRegistro !== 'solo_mi_equipo') ||
    !metadata ||
    typeof metadata.equipoVisibleId !== 'string' ||
    typeof metadata.coloresEquipos !== 'object' ||
    metadata.coloresEquipos === null
  ) {
    throw new Error('El documento del partido versión 1 está incompleto.');
  }

  return documento as DocumentoPartidoV1;
}
