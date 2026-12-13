import type { KeyboardEvent } from 'react';
import { useTiendaPartido } from '../estado/tiendaPartido.ts';

interface DefinicionZona {
  nombre: string;
  forma: string;
}

const ZONAS_BASE: readonly DefinicionZona[] = [
  { nombre: 'Zona restringida', forma: 'M30 170 H82 V250 H30 Z' },
  {
    nombre: 'Pintura',
    forma:
      'M30 110 H155 V170 H30 Z M30 250 H155 V310 H30 Z M82 170 H155 V250 H82 Z',
  },
  { nombre: 'Tiro libre / codo', forma: 'M155 110 H255 V310 H155 Z' },
  { nombre: 'Media distancia izquierda', forma: 'M80 24 H220 V110 H80 Z' },
  { nombre: 'Media distancia central', forma: 'M255 110 H340 V310 H255 Z' },
  { nombre: 'Media distancia derecha', forma: 'M80 310 H220 V396 H80 Z' },
  { nombre: 'Esquina izquierda de triple', forma: 'M30 24 H80 V110 H30 Z' },
  { nombre: 'Esquina derecha de triple', forma: 'M30 310 H80 V396 H30 Z' },
  { nombre: 'Ala izquierda de triple', forma: 'M220 24 H340 V110 H220 Z' },
  { nombre: 'Tope del arco de triple', forma: 'M340 24 H450 V396 H340 V310 H350 V110 H340 Z' },
  { nombre: 'Ala derecha de triple', forma: 'M220 310 H340 V396 H220 Z' },
  {
    nombre: 'Fuera de cancha / lateral',
    forma: 'M30 0 H450 V24 H30 Z M30 396 H450 V420 H30 Z',
  },
];

interface ZonaCancha {
  id: string;
  etiqueta: string;
  forma: string;
  espejo: boolean;
}

export const ZONAS: readonly ZonaCancha[] = ZONAS_BASE.flatMap(
  ({ nombre, forma }) => [
    {
      id: `izq-${idDesdeNombre(nombre)}`,
      etiqueta: `Izq - ${nombre}`,
      forma,
      espejo: false,
    },
    {
      id: `der-${idDesdeNombre(nombre)}`,
      etiqueta: `Der - ${nombre}`,
      forma,
      espejo: true,
    },
  ],
);

function idDesdeNombre(nombre: string): string {
  return nombre
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

export function etiquetaZona(id: string): string {
  return ZONAS.find((zona) => zona.id === id)?.etiqueta ?? id;
}

export function CanchaZonas() {
  const zonaActiva = useTiendaPartido((estado) => estado.zonaActiva);
  const armarZona = useTiendaPartido((estado) => estado.armarZona);

  const activarConTeclado = (
    evento: KeyboardEvent<SVGPathElement>,
    id: string,
  ) => {
    if (evento.key === 'Enter' || evento.key === ' ') {
      evento.preventDefault();
      armarZona(id, Date.now());
    }
  };

  const zonaSeleccionada = zonaActiva
    ? ZONAS.find((zona) => zona.id === zonaActiva.id)
    : undefined;

  return (
    <section className="cancha-zonas" aria-label="Selección de zona de cancha">
      <div className="cancha-zonas-cabecera">
        <h2 className="cancha-zonas-titulo">Zona de la jugada</h2>
        <span className="cancha-zonas-seleccion" aria-live="polite">
          {zonaSeleccionada
            ? `Zona: ${zonaSeleccionada.etiqueta}`
            : 'Sin zona seleccionada'}
        </span>
      </div>
      <svg
        className="cancha-zonas-svg"
        viewBox="0 0 900 420"
        role="group"
        aria-label="Cancha completa; seleccioná una zona"
        preserveAspectRatio="none"
      >
        {ZONAS.map((zona) => (
          <path
            key={zona.id}
            d={zona.forma}
            transform={zona.espejo ? 'translate(900 0) scale(-1 1)' : undefined}
            className={`cancha-zona ${zonaActiva?.id === zona.id ? 'activa' : ''}`}
            role="button"
            aria-label={zona.etiqueta}
            aria-pressed={zonaActiva?.id === zona.id}
            tabIndex={0}
            onClick={() => armarZona(zona.id, Date.now())}
            onKeyDown={(evento) => activarConTeclado(evento, zona.id)}
          >
            <title>{zona.etiqueta}</title>
          </path>
        ))}
        <g className="cancha-lineas" aria-hidden="true">
          <rect x="30" y="24" width="840" height="372" />
          <line x1="450" y1="24" x2="450" y2="396" />
          <circle cx="450" cy="210" r="52" />
          <rect x="30" y="125" width="125" height="170" />
          <rect x="745" y="125" width="125" height="170" />
          <circle cx="155" cy="210" r="55" />
          <circle cx="745" cy="210" r="55" />
          <path d="M30 95 Q250 95 315 210 Q250 325 30 325" />
          <path d="M870 95 Q650 95 585 210 Q650 325 870 325" />
          <circle cx="60" cy="210" r="10" />
          <circle cx="840" cy="210" r="10" />
        </g>
      </svg>
    </section>
  );
}
