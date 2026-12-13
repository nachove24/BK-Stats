import { RepositorioPartidosConRespaldo } from './RepositorioPartidosConRespaldo.ts';
import { RepositorioPartidosDexie } from './RepositorioPartidosDexie.ts';
import type { RepositorioPartidos } from './RepositorioPartidos.ts';

export function crearRepositorioPartidos(): RepositorioPartidos {
  if (typeof indexedDB === 'undefined') {
    return new RepositorioPartidosConRespaldo(null);
  }
  return new RepositorioPartidosConRespaldo(
    new RepositorioPartidosDexie(),
  );
}
