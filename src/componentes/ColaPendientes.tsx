import { useTiendaPartido } from '../estado/tiendaPartido.ts';
import { describirPendiente, formatearRelojMs } from '../util/formato.ts';

export function ColaPendientes() {
  const partido = useTiendaPartido((s) => s.partido);
  const eventos = useTiendaPartido((s) => s.eventos);
  const coloresEquipos = useTiendaPartido((s) => s.coloresEquipos);
  const eventoActivoId = useTiendaPartido((s) => s.eventoActivoId);
  const abrirEvento = useTiendaPartido((s) => s.abrirEvento);

  const pendientes = eventos.filter((e) => e.estado === 'pendiente');

  return (
    <section className="cola-pendientes" aria-label="Cola de eventos pendientes">
      <div className="cola-titulo">
        Pendientes ({pendientes.length})
      </div>
      <div className="cola-lista">
        {pendientes.length === 0 ? (
          <span className="cola-vacia">Todo completo</span>
        ) : (
          pendientes.map((ev) => (
            <button
              key={ev.id}
              type="button"
              className={`chip-pendiente ${ev.id === eventoActivoId ? 'activo' : ''}`}
              onClick={() => abrirEvento(ev.id)}
            >
              <span className="chip-reloj">{formatearRelojMs(ev.relojMs)}</span>
              <span
                className={`chip-equipo ${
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
              <span>{describirPendiente(ev)}</span>
            </button>
          ))
        )}
      </div>
    </section>
  );
}
