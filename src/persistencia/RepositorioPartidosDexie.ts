import Dexie, { type Table } from 'dexie';
import type {
  DocumentoPartidoAlmacenado,
  DocumentoPartidoV1,
  RepositorioPartidos,
} from './RepositorioPartidos.ts';

class BaseDatosPartidos extends Dexie {
  partidos!: Table<DocumentoPartidoAlmacenado, string>;

  constructor() {
    super('bk-stats');
    this.version(1).stores({
      partidos: 'id, estado, actualizadoEn',
    });
  }
}

export class RepositorioPartidosDexie implements RepositorioPartidos {
  readonly persistencia = 'indexeddb' as const;
  private readonly baseDatos = new BaseDatosPartidos();

  async guardar(documento: DocumentoPartidoV1): Promise<void> {
    await this.baseDatos.partidos.put(documento);
  }

  async obtener(id: string): Promise<DocumentoPartidoAlmacenado | null> {
    return (await this.baseDatos.partidos.get(id)) ?? null;
  }

  async obtenerUltimoEnJuego(): Promise<DocumentoPartidoAlmacenado | null> {
    const documentos = await this.baseDatos.partidos
      .where('estado')
      .equals('en_juego')
      .toArray();
    return (
      documentos.sort(
        (a, b) =>
          b.actualizadoEn - a.actualizadoEn || b.id.localeCompare(a.id),
      )[0] ?? null
    );
  }

  async listar(): Promise<DocumentoPartidoAlmacenado[]> {
    const documentos = await this.baseDatos.partidos.toArray();
    return documentos.sort(
      (a, b) =>
        b.actualizadoEn - a.actualizadoEn || b.id.localeCompare(a.id),
    );
  }

  async eliminar(id: string): Promise<void> {
    await this.baseDatos.partidos.delete(id);
  }
}
