import { useEffect } from 'react';
import { EQUIPO_PROPIO_ID, EQUIPO_RIVAL_ID } from './datosPrueba.ts';
import { BarraReloj } from './componentes/BarraReloj.tsx';
import { CanchaZonas } from './componentes/CanchaZonas.tsx';
import { ColaPendientes } from './componentes/ColaPendientes.tsx';
import { HistorialEventos } from './componentes/HistorialEventos.tsx';
import { TablaJugadores } from './componentes/TablaJugadores.tsx';
import { VentanitaSeguimiento } from './componentes/VentanitaSeguimiento.tsx';
import { useTiendaPartido } from './estado/tiendaPartido.ts';

function esElementoDeTexto(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return (
    tag === 'INPUT' ||
    tag === 'TEXTAREA' ||
    tag === 'SELECT' ||
    target.isContentEditable
  );
}

export function App() {
  const alternarReloj = useTiendaPartido((s) => s.alternarReloj);
  const ajustarReloj = useTiendaPartido((s) => s.ajustarReloj);
  const deshacer = useTiendaPartido((s) => s.deshacer);
  const cerrarEventoActivo = useTiendaPartido((s) => s.cerrarEventoActivo);

  useEffect(() => {
    const manejarTecla = (e: KeyboardEvent) => {
      if (esElementoDeTexto(e.target)) return;

      if (e.code === 'Space') {
        e.preventDefault();
        alternarReloj(Date.now());
        return;
      }

      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        ajustarReloj(e.shiftKey ? -5_000 : -1_000, Date.now());
        return;
      }

      if (e.key === 'ArrowRight') {
        e.preventDefault();
        ajustarReloj(e.shiftKey ? 5_000 : 1_000, Date.now());
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        deshacer();
        return;
      }

      if (e.key === 'Escape') {
        e.preventDefault();
        cerrarEventoActivo();
      }
    };

    window.addEventListener('keydown', manejarTecla);
    return () => window.removeEventListener('keydown', manejarTecla);
  }, [alternarReloj, ajustarReloj, deshacer, cerrarEventoActivo]);

  return (
    <div className="app-contenedor">
      <BarraReloj />
      <CanchaZonas />
      <ColaPendientes />
      <main className="zona-principal">
        <div className="layout-ancho">
          <TablaJugadores equipoFijoId={EQUIPO_PROPIO_ID} />
          <TablaJugadores equipoFijoId={EQUIPO_RIVAL_ID} />
        </div>
        <div className="layout-pestanas">
          <TablaJugadores />
        </div>
        <div className="historial-compacto">
          <HistorialEventos />
        </div>
      </main>
      <details className="historial-ancho">
        <summary>Historial</summary>
        <HistorialEventos />
      </details>
      <VentanitaSeguimiento />
    </div>
  );
}
