import { useTiendaPartido } from '../estado/tiendaPartido.ts';
import { etiquetaZona } from './CanchaZonas.tsx';
import {
  describirEventoHistorial,
  etiquetaPeriodo,
  formatearRelojMs,
  nombreJugadorCorto,
} from '../util/formato.ts';

export function HistorialEventos() {
  const partido = useTiendaPartido((s) => s.partido);
  const eventos = useTiendaPartido((s) => s.eventos);
  const reloj = useTiendaPartido((s) => s.reloj);
  const coloresEquipos = useTiendaPartido((s) => s.coloresEquipos);

  const recientes = [...eventos].reverse();

  return (
    <aside className="historial-panel" aria-label="Historial de eventos">
      <h2 className="historial-titulo">Historial ({eventos.length})</h2>
      <div className="historial-lista">
        {recientes.length === 0 ? (
          <p className="historial-vacio">Todavía no hay eventos registrados.</p>
        ) : (
          recientes.map((ev) => (
            <div
              key={ev.id}
              className={`historial-item ${ev.estado === 'pendiente' ? 'pendiente' : ''}`}
            >
              <span
                className={`hist-equipo ${
                  ev.equipoId === partido.equipos[1]?.id
                    ? 'equipo-rival'
                    : ''
                }`}
                style={{
                  color: coloresEquipos[ev.equipoId ?? ''] ?? '#64748b',
                  borderColor: coloresEquipos[ev.equipoId ?? ''] ?? '#64748b',
                  backgroundColor: `${
                    coloresEquipos[ev.equipoId ?? ''] ?? '#64748b'
                  }22`,
                }}
              >
                {partido.equipos.find((equipo) => equipo.id === ev.equipoId)
                  ?.nombre ?? 'Sin equipo'}
              </span>
              <span className="hist-tiempo">
                {etiquetaPeriodo(ev.periodo, reloj.config.periodosRegulares)}{' '}
                {formatearRelojMs(ev.relojMs)}
              </span>
              <span className="hist-jugador">
                {ev.jugadorId
                  ? nombreJugadorCorto(partido, ev.jugadorId)
                  : '—'}
              </span>
              <span className="hist-accion">
                {describirEventoHistorial(ev, partido)}
              </span>
              {ev.zona && (
                <span className="hist-zona">Zona: {etiquetaZona(ev.zona)}</span>
              )}
              {ev.estado === 'pendiente' && (
                <span className="hist-badge">Pendiente</span>
              )}
            </div>
          ))
        )}
      </div>
    </aside>
  );
}
