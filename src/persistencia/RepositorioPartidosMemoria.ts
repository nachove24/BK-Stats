import type {
  DocumentoPartidoAlmacenado,
  DocumentoPartidoV1,
  RepositorioPartidos,
} from './RepositorioPartidos.ts';

function clonar<T>(valor: T): T {
  return structuredClone(valor);
}

export class RepositorioPartidosMemoria implements RepositorioPartidos {
  readonly persistencia = 'memoria' as const;
  private readonly documentos = new Map<string, DocumentoPartidoAlmacenado>();

  async guardar(documento: DocumentoPartidoV1): Promise<void> {
    this.documentos.set(documento.id, clonar(documento));
  }

  async obtener(id: string): Promise<DocumentoPartidoAlmacenado | null> {
    const documento = this.documentos.get(id);
    return documento ? clonar(documento) : null;
  }

  async obtenerUltimoEnJuego(): Promise<DocumentoPartidoAlmacenado | null> {
    const documento = [...this.documentos.values()]
      .filter((actual) => actual.estado === 'en_juego')
      .sort(
        (a, b) =>
          b.actualizadoEn - a.actualizadoEn || b.id.localeCompare(a.id),
      )[0];
    return documento ? clonar(documento) : null;
  }

  async listar(): Promise<DocumentoPartidoAlmacenado[]> {
    return [...this.documentos.values()]
      .sort(
        (a, b) =>
          b.actualizadoEn - a.actualizadoEn || b.id.localeCompare(a.id),
      )
      .map(clonar);
  }

  async eliminar(id: string): Promise<void> {
    this.documentos.delete(id);
  }
}
