import type { DocumentoPartidoV1 } from '../persistencia/RepositorioPartidos.ts';

export interface ContextoPantallaEdicion {
  documento: DocumentoPartidoV1;
  soloPendientes: boolean;
  partidoActivoId: string | null;
}

export function abrirPantallaEdicion(
  documento: DocumentoPartidoV1,
  soloPendientes = false,
  partidoActivoId: string | null = null,
): ContextoPantallaEdicion {
  return {
    documento,
    soloPendientes,
    partidoActivoId,
  };
}

export function cerrarPantallaEdicion(): null {
  return null;
}
