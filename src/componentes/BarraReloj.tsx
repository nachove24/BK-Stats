import { useEffect, useState } from 'react';
import { EQUIPO_PROPIO_ID, EQUIPO_RIVAL_ID } from '../datosPrueba.ts';
import { calcularEstadisticas } from '../dominio/estadisticas.ts';
import { obtenerRestanteMs, periodoTerminado } from '../dominio/reloj.ts';
import { useTiendaPartido } from '../estado/tiendaPartido.ts';
import { etiquetaPeriodo, formatearRelojMs } from '../util/formato.ts';

interface BarraRelojProps {
  onNuevoPartido: () => void | Promise<void>;
  onFinalizarPartido: () => void | Promise<void>;
  onMisPartidos: () => void | Promise<void>;
  onResumen: () => void;
}

export function BarraReloj({
  onNuevoPartido,
  onFinalizarPartido,
  onMisPartidos,
  onResumen,
}: BarraRelojProps) {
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
  const partidoActivo = useTiendaPartido((s) => s.partidoActivo);
  const guardadoEn = useTiendaPartido((s) => s.guardadoEn);
  const persistenciaAviso = useTiendaPartido((s) => s.persistenciaAviso);
  const persistenciaError = useTiendaPartido((s) => s.persistenciaError);
  const avisoRelojRetomado = useTiendaPartido(
    (s) => s.avisoRelojRetomado,
  );

  const [ahora, setAhora] = useState(() => Date.now());
  const [conectado, setConectado] = useState(() => navigator.onLine);

  useEffect(() => {
    const alConectar = () => setConectado(true);
    const alDesconectar = () => setConectado(false);
    window.addEventListener('online', alConectar);
    window.addEventListener('offline', alDesconectar);
    return () => {
      window.removeEventListener('online', alConectar);
      window.removeEventListener('offline', alDesconectar);
    };
  }, []);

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
    const resumenEventos =
      eventos.length === 1 ? '1 evento' : `${eventos.length} eventos`;
    if (
      partidoActivo &&
      !window.confirm(
        `El partido actual (${resumenEventos}) seguirá guardado como “en juego” y podrás retomarlo más tarde. ¿Querés volver a la configuración?`,
      )
    ) {
      return;
    }
    void onNuevoPartido();
  };

  const solicitarFinalizarPartido = () => {
    if (
      !window.confirm(
        `¿Finalizar el partido ${equipoPropio.nombre} vs. ${equipoRival.nombre}? El partido quedará guardado como finalizado.`,
      )
    ) {
      return;
    }
    void onFinalizarPartido();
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
        {!conectado && (
          <span className="indicador-sin-conexion" role="status">
            Sin conexión
          </span>
        )}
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
        <button
          type="button"
          className="btn-reloj btn-mis-partidos"
          onClick={() => void onMisPartidos()}
        >
          Mis partidos
        </button>
        <button
          type="button"
          className="btn-reloj btn-resumen"
          onClick={onResumen}
        >
          Resumen
        </button>
        <button
          type="button"
          className="btn-reloj btn-finalizar-partido"
          onClick={solicitarFinalizarPartido}
        >
          Finalizar partido
        </button>
        <span
          className={`estado-guardado ${persistenciaError ? 'error-persistencia' : ''} ${persistenciaAviso && !persistenciaError ? 'aviso-solo-memoria' : ''}`}
          role={persistenciaError ? 'alert' : 'status'}
          title={persistenciaError ?? persistenciaAviso ?? undefined}
        >
          {persistenciaError
            ? 'Error al guardar'
            : persistenciaAviso
              ? 'Solo memoria · sin guardado'
              : guardadoEn
                ? `Guardado ${new Date(guardadoEn).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false })}`
                : 'Guardando…'}
        </span>
      </div>
      {avisoRelojRetomado && (
        <p className="aviso-reloj-retomado" role="status">
          Reloj pausado en {formatearRelojMs(restanteMs, false)}: verificá el
          tiempo antes de continuar.
        </p>
      )}
    </header>
  );
}
