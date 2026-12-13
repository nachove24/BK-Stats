import type {
  DocumentoPartidoAlmacenado,
  DocumentoPartidoV1,
  RepositorioPartidos,
} from './RepositorioPartidos.ts';
import { RepositorioPartidosMemoria } from './RepositorioPartidosMemoria.ts';

function describirError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export class RepositorioPartidosConRespaldo implements RepositorioPartidos {
  private readonly memoria = new RepositorioPartidosMemoria();
  private usarMemoria: boolean;
  private mensajeAviso: string | null;

  constructor(private readonly persistente: RepositorioPartidos | null) {
    this.usarMemoria = persistente === null;
    this.mensajeAviso = persistente
      ? null
      : 'IndexedDB no está disponible; el partido solo se conserva en memoria mientras la app permanezca abierta.';
  }

  get persistencia(): 'indexeddb' | 'memoria' {
    return this.usarMemoria ? 'memoria' : 'indexeddb';
  }

  get aviso(): string | null {
    return this.mensajeAviso;
  }

  async guardar(documento: DocumentoPartidoV1): Promise<void> {
    await this.ejecutar(
      () => this.persistente?.guardar(documento) ?? Promise.resolve(),
      () => this.memoria.guardar(documento),
    );
  }

  async obtener(id: string): Promise<DocumentoPartidoAlmacenado | null> {
    return this.ejecutar(
      () => this.persistente?.obtener(id) ?? Promise.resolve(null),
      () => this.memoria.obtener(id),
    );
  }

  async obtenerUltimoEnJuego(): Promise<DocumentoPartidoAlmacenado | null> {
    return this.ejecutar(
      () => this.persistente?.obtenerUltimoEnJuego() ?? Promise.resolve(null),
      () => this.memoria.obtenerUltimoEnJuego(),
    );
  }

  async listar(): Promise<DocumentoPartidoAlmacenado[]> {
    return this.ejecutar(
      () => this.persistente?.listar() ?? Promise.resolve([]),
      () => this.memoria.listar(),
    );
  }

  async eliminar(id: string): Promise<void> {
    await this.ejecutar(
      () => this.persistente?.eliminar(id) ?? Promise.resolve(),
      () => this.memoria.eliminar(id),
    );
  }

  private async ejecutar<T>(
    desdeIndexedDb: () => Promise<T>,
    desdeMemoria: () => Promise<T>,
  ): Promise<T> {
    if (this.usarMemoria) return desdeMemoria();

    try {
      return await desdeIndexedDb();
    } catch (error) {
      this.usarMemoria = true;
      this.mensajeAviso =
        `No se pudo acceder a IndexedDB; el partido solo se conservará en memoria. ${describirError(error)}`;
      return desdeMemoria();
    }
  }
}
