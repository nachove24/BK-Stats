export type ResultadoAlmacenamientoPersistente =
  | 'aceptado'
  | 'denegado'
  | 'no-soportado';

export interface APIAlmacenamientoPersistente {
  persist?: () => Promise<boolean>;
}

export async function solicitarAlmacenamientoPersistente(
  almacenamiento: APIAlmacenamientoPersistente | null | undefined =
    typeof navigator === 'undefined' ? undefined : navigator.storage,
): Promise<ResultadoAlmacenamientoPersistente> {
  if (!almacenamiento || typeof almacenamiento.persist !== 'function') {
    return 'no-soportado';
  }

  try {
    return (await almacenamiento.persist()) ? 'aceptado' : 'denegado';
  } catch {
    return 'denegado';
  }
}
