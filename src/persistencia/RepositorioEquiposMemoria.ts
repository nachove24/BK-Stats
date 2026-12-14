import type {
  EquipoGuardado,
  RepositorioEquipos,
} from './RepositorioEquipos.ts';

function clonar<T>(valor: T): T {
  return structuredClone(valor);
}

export class RepositorioEquiposMemoria implements RepositorioEquipos {
  readonly persistencia = 'memoria' as const;
  private readonly equipos = new Map<string, EquipoGuardado>();

  async guardar(equipo: EquipoGuardado): Promise<void> {
    this.equipos.set(equipo.id, clonar(equipo));
  }

  async obtener(id: string): Promise<EquipoGuardado | null> {
    const equipo = this.equipos.get(id);
    return equipo ? clonar(equipo) : null;
  }

  async listar(): Promise<EquipoGuardado[]> {
    return [...this.equipos.values()]
      .sort(
        (a, b) =>
          a.nombre.localeCompare(b.nombre, 'es', { sensitivity: 'base' }) ||
          a.id.localeCompare(b.id),
      )
      .map(clonar);
  }

  async eliminar(id: string): Promise<void> {
    this.equipos.delete(id);
  }
}
