export type MitadZona = 'izq' | 'der';
export type CategoriaZona = 'dos' | 'tres' | 'otra';

export interface CajaDispersion {
  x: number;
  y: number;
  ancho: number;
  alto: number;
}

export interface ZonaCancha {
  id: string;
  etiqueta: string;
  mitad: MitadZona;
  zonaCanonica: string;
  categoria: CategoriaZona;
  referencia: { x: number; y: number };
  dispersion: CajaDispersion;
  forma: string;
  espejo: boolean;
}

interface ZonaBase {
  nombre: string;
  categoria: CategoriaZona;
  forma: string;
  referencia: { x: number; y: number };
  dispersion: CajaDispersion;
}

const ZONAS_BASE: readonly ZonaBase[] = [
  {
    nombre: 'Zona restringida',
    categoria: 'dos',
    forma: 'M30 170 H82 V250 H30 Z',
    referencia: { x: 56, y: 210 },
    dispersion: { x: 34, y: 174, ancho: 44, alto: 72 },
  },
  {
    nombre: 'Pintura',
    categoria: 'dos',
    forma:
      'M30 110 H155 V170 H30 Z M30 250 H155 V310 H30 Z M82 170 H155 V250 H82 Z',
    referencia: { x: 118, y: 210 },
    dispersion: { x: 88, y: 176, ancho: 62, alto: 68 },
  },
  {
    nombre: 'Tiro libre / codo',
    categoria: 'dos',
    forma: 'M155 110 H255 V310 H155 Z',
    referencia: { x: 205, y: 210 },
    dispersion: { x: 163, y: 118, ancho: 84, alto: 184 },
  },
  {
    nombre: 'Media distancia izquierda',
    categoria: 'dos',
    forma: 'M80 24 H220 V110 H80 Z',
    referencia: { x: 150, y: 67 },
    dispersion: { x: 86, y: 30, ancho: 128, alto: 74 },
  },
  {
    nombre: 'Media distancia central',
    categoria: 'dos',
    forma: 'M255 110 H340 V310 H255 Z',
    referencia: { x: 297, y: 210 },
    dispersion: { x: 261, y: 118, ancho: 73, alto: 184 },
  },
  {
    nombre: 'Media distancia derecha',
    categoria: 'dos',
    forma: 'M80 310 H220 V396 H80 Z',
    referencia: { x: 150, y: 353 },
    dispersion: { x: 86, y: 318, ancho: 128, alto: 72 },
  },
  {
    nombre: 'Esquina izquierda de triple',
    categoria: 'tres',
    forma: 'M30 24 H80 V110 H30 Z',
    referencia: { x: 55, y: 67 },
    dispersion: { x: 34, y: 30, ancho: 42, alto: 74 },
  },
  {
    nombre: 'Esquina derecha de triple',
    categoria: 'tres',
    forma: 'M30 310 H80 V396 H30 Z',
    referencia: { x: 55, y: 353 },
    dispersion: { x: 34, y: 318, ancho: 42, alto: 72 },
  },
  {
    nombre: 'Ala izquierda de triple',
    categoria: 'tres',
    forma: 'M220 24 H340 V110 H220 Z',
    referencia: { x: 280, y: 67 },
    dispersion: { x: 226, y: 30, ancho: 108, alto: 74 },
  },
  {
    nombre: 'Tope del arco de triple',
    categoria: 'tres',
    forma: 'M340 24 H450 V396 H340 V310 H350 V110 H340 Z',
    referencia: { x: 400, y: 210 },
    dispersion: { x: 358, y: 30, ancho: 82, alto: 360 },
  },
  {
    nombre: 'Ala derecha de triple',
    categoria: 'tres',
    forma: 'M220 310 H340 V396 H220 Z',
    referencia: { x: 280, y: 353 },
    dispersion: { x: 226, y: 318, ancho: 108, alto: 72 },
  },
  {
    nombre: 'Fuera de cancha / lateral',
    categoria: 'otra',
    forma: 'M30 0 H450 V24 H30 Z M30 396 H450 V420 H30 Z',
    referencia: { x: 240, y: 12 },
    dispersion: { x: 36, y: 4, ancho: 408, alto: 16 },
  },
];

function idDesdeNombre(nombre: string): string {
  return nombre
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

function reflejarCaja(caja: CajaDispersion): CajaDispersion {
  return {
    ...caja,
    x: 900 - caja.x - caja.ancho,
  };
}

export const ZONAS_CANCHA: readonly ZonaCancha[] = ZONAS_BASE.flatMap(
  ({ nombre, categoria, forma, referencia, dispersion }) => {
    const zonaCanonica = idDesdeNombre(nombre);
    return (['izq', 'der'] as const).map((mitad) => {
      const espejo = mitad === 'der';
      const caja = espejo ? reflejarCaja(dispersion) : dispersion;
      return {
        id: `${mitad}-${zonaCanonica}`,
        etiqueta: `${mitad === 'izq' ? 'Izq' : 'Der'} - ${nombre}`,
        mitad,
        zonaCanonica,
        categoria,
        referencia: {
          x: espejo ? 900 - referencia.x : referencia.x,
          y: referencia.y,
        },
        dispersion: { ...caja },
        forma,
        espejo,
      };
    });
  },
);

export const TRANSFORMACION_NORMALIZACION_ZONA =
  'La mitad der se refleja sobre la mitad izq con xNormalizada = 900 - x; y no cambia.';

export function obtenerZona(id: string): ZonaCancha | undefined {
  return ZONAS_CANCHA.find((zona) => zona.id === id);
}
