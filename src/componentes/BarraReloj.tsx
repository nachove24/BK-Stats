import { useEffect, useState } from 'react';
import { EQUIPO_PROPIO_ID, EQUIPO_RIVAL_ID } from '../datosPrueba.ts';
import { calcularEstadisticas } from '../dominio/estadisticas.ts';
import { obtenerRestanteMs, periodoTerminado } from '../dominio/reloj.ts';
import { useTiendaPartido } from '../estado/tiendaPartido.ts';
import { etiquetaPeriodo, formatearRelojMs } from '../util/formato.ts';

interface BarraRelojProps {
  onNuevoPartido: () => void;
}

export function BarraReloj({ onNuevoPartido }: BarraRelojProps) {
  const partido = useTiendaPartido((s) => s.partido);
  const eventos = useTiendaPartido((s) => s.eventos);
  const reloj = useTiendaPartido((s) => s.reloj);
  const coloresEquipos = useTiendaPartido((s) => s.coloresEquipos);
  const alternarReloj = useTiendaPartido((s) => s.alternarReloj);
  const pausarReloj = useTiendaPartido((s) => s.pausarReloj);
  const ajustarReloj = useTiendaPartido((s) => s.ajustarReloj);
  const siguientePeriodo = useTiendaPartido((s) => s.siguientePeriodo);
  const deshacer = useTiendaPartido((s) => s.deshacer);
  const modoSoloMiEquipo = useTiendaPartido((s) => s.modoSoloMiEquipo);
  const cambiarModoSoloMiEquipo = useTiendaPartido(
    (s) => s.cambiarModoSoloMiEquipo,
  );

  const [ahora, setAhora] = useState(() => Date.now());

  useEffect(() => {
    setAhora(Date.now());
    if (!reloj.corriendo) return;

    const id = window.setInterval(() => {
      const instante = Date.now();
      setAhora(instante);
      if (periodoTerminado(reloj, instante)) {
        pausarReloj(instante);
      }
    }, 50);

    return () => window.clearInterval(id);
  }, [reloj, pausarReloj]);

  const restanteMs = obtenerRestanteMs(reloj, ahora);
  const { marcador } = calcularEstadisticas(partido, eventos);
  const equipoPropio = partido.equipos[0];
  const equipoRival = partido.equipos[1];
  const puntosPropio = marcador[EQUIPO_PROPIO_ID] ?? 0;
  const puntosRival = marcador[EQUIPO_RIVAL_ID] ?? 0;

  const solicitarNuevoPartido = () => {
    if (
      eventos.length > 0 &&
      !window.confirm(
        `Se descartarán ${eventos.length} ${
          eventos.length === 1 ? 'evento' : 'eventos'
        } del partido actual; no hay guardado automático. ¿Querés volver a la configuración?`,
      )
    ) {
      return;
    }
    onNuevoPartido();
  };

  return (
    <header className="barra-reloj">
      <div className="marcador-bloque">
        <div className="equipo-marcador">
          <span
            className="equipo-nombre"
            style={{ color: coloresEquipos[EQUIPO_PROPIO_ID] ?? '#cbd5e1' }}
          >
            {equipoPropio.nombre}
          </span>
          <span
            className="equipo-puntos"
            style={{
              borderBottom: `3px solid ${coloresEquipos[EQUIPO_PROPIO_ID] ?? '#2563eb'}`,
            }}
          >
            {puntosPropio}
          </span>
        </div>
        <span className="marcador-sep">—</span>
        <div className="equipo-marcador">
          <span
            className="equipo-puntos rival"
            style={{
              borderBottom: `3px solid ${coloresEquipos[EQUIPO_RIVAL_ID] ?? '#dc2626'}`,
            }}
          >
            {puntosRival}
          </span>
          <span
            className="equipo-nombre"
            style={{ color: coloresEquipos[EQUIPO_RIVAL_ID] ?? '#cbd5e1' }}
          >
            {equipoRival.nombre}
          </span>
        </div>
      </div>

      <div className="reloj-bloque">
        <span className="badge-periodo">
          {etiquetaPeriodo(reloj.periodo, reloj.config.periodosRegulares)}
        </span>
        <span
          className={`reloj-display ${reloj.corriendo ? 'corriendo' : 'pausado'}`}
        >
          {formatearRelojMs(restanteMs)}
        </span>
      </div>

      <div className="controles-reloj">
        <button
          type="button"
          className={`btn-reloj btn-modo ${modoSoloMiEquipo ? 'activo' : ''}`}
          aria-pressed={modoSoloMiEquipo}
          onClick={() => cambiarModoSoloMiEquipo(!modoSoloMiEquipo)}
        >
          {modoSoloMiEquipo ? 'Solo mi equipo' : 'Ambos equipos'}
        </button>
        <button
          type="button"
          className="btn-reloj"
          onClick={() => ajustarReloj(-5_000, Date.now())}
          title="Restar 5 segundos (Shift + ←)"
        >
          −5s
        </button>
        <button
          type="button"
          className="btn-reloj"
          onClick={() => ajustarReloj(-1_000, Date.now())}
          title="Restar 1 segundo (←)"
        >
          −1s
        </button>
        <button
          type="button"
          className={`btn-reloj btn-play ${reloj.corriendo ? 'activo' : ''}`}
          onClick={() => alternarReloj(Date.now())}
          title="Pausar o reanudar (Espacio)"
        >
          {reloj.corriendo ? 'Pausar' : 'Iniciar'}
        </button>
        <button
          type="button"
          className="btn-reloj"
          onClick={() => ajustarReloj(1_000, Date.now())}
          title="Sumar 1 segundo (→)"
        >
          +1s
        </button>
        <button
          type="button"
          className="btn-reloj"
          onClick={() => ajustarReloj(5_000, Date.now())}
          title="Sumar 5 segundos (Shift + →)"
        >
          +5s
        </button>
        <button
          type="button"
          className="btn-reloj btn-secundario"
          onClick={() => siguientePeriodo()}
          title="Pasar al siguiente período"
        >
          Sig. período
        </button>
        <button
          type="button"
          className="btn-reloj btn-deshacer"
          onClick={() => deshacer()}
          disabled={eventos.length === 0}
          title="Deshacer último evento (Ctrl+Z)"
        >
          Deshacer
        </button>
        <button
          type="button"
          className="btn-reloj btn-nuevo-partido"
          onClick={solicitarNuevoPartido}
        >
          Nuevo partido
        </button>
      </div>
    </header>
  );
}
