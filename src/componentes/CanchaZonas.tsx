import type { KeyboardEvent } from 'react';
import { useTiendaPartido } from '../estado/tiendaPartido.ts';
import { ZONAS_CANCHA as ZONAS } from '../dominio/zonas.ts';
import { DibujoCancha } from './DibujoCancha.tsx';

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
      <DibujoCancha
        className="cancha-zonas-svg"
        role="group"
        ariaLabel="Cancha completa; seleccioná una zona"
        zonas={ZONAS.map((zona) => (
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
      />
    </section>
  );
}
