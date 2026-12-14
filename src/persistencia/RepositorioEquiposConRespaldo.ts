import type {
  EquipoGuardado,
  RepositorioEquipos,
} from './RepositorioEquipos.ts';
import { RepositorioEquiposMemoria } from './RepositorioEquiposMemoria.ts';

function describirError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export class RepositorioEquiposConRespaldo implements RepositorioEquipos {
  private readonly memoria = new RepositorioEquiposMemoria();
  private usarMemoria: boolean;
  private mensajeAviso: string | null;

  constructor(private readonly persistente: RepositorioEquipos | null) {
    this.usarMemoria = persistente === null;
    this.mensajeAviso = persistente
      ? null
      : 'IndexedDB no está disponible; Mis equipos solo se conserva en memoria mientras la app permanezca abierta.';
  }

  get persistencia(): 'indexeddb' | 'memoria' {
    return this.usarMemoria ? 'memoria' : 'indexeddb';
  }

  get aviso(): string | null {
    return this.mensajeAviso;
  }

  async guardar(equipo: EquipoGuardado): Promise<void> {
    await this.ejecutar(
      () => this.persistente?.guardar(equipo) ?? Promise.resolve(),
      () => this.memoria.guardar(equipo),
    );
  }

  async obtener(id: string): Promise<EquipoGuardado | null> {
    return this.ejecutar(
      () => this.persistente?.obtener(id) ?? Promise.resolve(null),
      () => this.memoria.obtener(id),
    );
  }

  async listar(): Promise<EquipoGuardado[]> {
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
        `No se pudo acceder a IndexedDB; Mis equipos solo se conservará en memoria. ${describirError(error)}`;
      return desdeMemoria();
    }
  }
}
