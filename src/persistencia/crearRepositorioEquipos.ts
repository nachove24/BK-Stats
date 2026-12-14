import { RepositorioEquiposConRespaldo } from './RepositorioEquiposConRespaldo.ts';
import { RepositorioEquiposDexie } from './RepositorioPartidosDexie.ts';
import type { RepositorioEquipos } from './RepositorioEquipos.ts';

export function crearRepositorioEquipos(): RepositorioEquipos {
  if (typeof indexedDB === 'undefined') {
    return new RepositorioEquiposConRespaldo(null);
  }
  return new RepositorioEquiposConRespaldo(new RepositorioEquiposDexie());
}

export const repositorioEquipos = crearRepositorioEquipos();
