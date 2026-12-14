import type { KeyboardEvent } from 'react';
import { useTiendaPartido } from '../estado/tiendaPartido.ts';
import { ZONAS_CANCHA as ZONAS } from '../dominio/zonas.ts';

export { ZONAS };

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
