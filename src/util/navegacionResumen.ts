import type { DocumentoPartidoV1 } from '../persistencia/RepositorioPartidos.ts';

export type PantallaNavegacion =
  | 'configuracion'
  | 'partido'
  | 'mis-partidos'
  | 'resumen';

export interface EstadoNavegacion {
  pantalla: PantallaNavegacion;
  documentoResumen: DocumentoPartidoV1 | null;
  volverResumenA: 'configuracion' | 'partido' | 'mis-partidos';
}

export type AccionNavegacion =
  | { tipo: 'ir'; pantalla: Exclude<PantallaNavegacion, 'resumen'> }
  | { tipo: 'abrir-resumen-activo' }
  | { tipo: 'abrir-resumen-finalizado' }
  | { tipo: 'abrir-resumen-guardado'; documento: DocumentoPartidoV1 }
  | { tipo: 'volver-resumen' };

export const ESTADO_NAVEGACION_INICIAL: EstadoNavegacion = {
  pantalla: 'configuracion',
  documentoResumen: null,
  volverResumenA: 'partido',
};

export function reducirNavegacion(
  estado: EstadoNavegacion,
  accion: AccionNavegacion,
): EstadoNavegacion {
  switch (accion.tipo) {
    case 'ir':
      return {
        ...estado,
        pantalla: accion.pantalla,
        documentoResumen: null,
      };
    case 'abrir-resumen-activo':
      return {
        pantalla: 'resumen',
        documentoResumen: null,
        volverResumenA: 'partido',
      };
    case 'abrir-resumen-finalizado':
      return {
        pantalla: 'resumen',
        documentoResumen: null,
        volverResumenA: 'configuracion',
      };
    case 'abrir-resumen-guardado':
      return {
        pantalla: 'resumen',
        documentoResumen: accion.documento,
        volverResumenA: 'mis-partidos',
      };
    case 'volver-resumen':
      return {
        ...estado,
        pantalla: estado.volverResumenA,
        documentoResumen: null,
      };
  }
}
