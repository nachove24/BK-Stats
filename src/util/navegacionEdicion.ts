import type { DocumentoPartidoV1 } from '../persistencia/RepositorioPartidos.ts';

export interface ContextoPantallaEdicion {
  documento: DocumentoPartidoV1;
  soloPendientes: boolean;
  partidoActivoId: string | null;
  soloTirosIncompatibles?: boolean;
}

export function abrirPantallaEdicion(
  documento: DocumentoPartidoV1,
  soloPendientes = false,
  partidoActivoId: string | null = null,
  soloTirosIncompatibles = false,
): ContextoPantallaEdicion {
  return {
    documento,
    soloPendientes,
    partidoActivoId,
    ...(soloTirosIncompatibles ? { soloTirosIncompatibles: true } : {}),
  };
}

export function cerrarPantallaEdicion(): null {
  return null;
}
