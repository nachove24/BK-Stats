import type { SegmentoResumen } from '../dominio/resumen.ts';

export type PestanaResumen =
  | 'equipos'
  | 'jugadores'
  | 'mapa'
  | 'graficos';

export interface EstadoPestanasResumen {
  pestana: PestanaResumen;
  segmento: string;
}

export type AccionPestanasResumen =
  | { tipo: 'pestana'; pestana: PestanaResumen }
  | { tipo: 'segmento'; segmento: SegmentoResumen };

export const ESTADO_PESTANAS_RESUMEN_INICIAL: EstadoPestanasResumen = {
  pestana: 'equipos',
  segmento: 'partido',
};

function claveSegmento(segmento: SegmentoResumen): string {
  if (segmento.tipo === 'partido') return 'partido';
  if (segmento.tipo === 'mitad') return `mitad-${segmento.mitad}`;
  return `periodo-${segmento.periodo}`;
}

export function reducirPestanasResumen(
  estado: EstadoPestanasResumen,
  accion: AccionPestanasResumen,
): EstadoPestanasResumen {
  if (accion.tipo === 'pestana') {
    return { ...estado, pestana: accion.pestana };
  }
  return { ...estado, segmento: claveSegmento(accion.segmento) };
}
