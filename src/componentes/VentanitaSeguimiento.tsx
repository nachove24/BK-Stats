import { useEffect, useState } from 'react';
import { EQUIPO_PROPIO_ID, EQUIPO_RIVAL_ID } from '../datosPrueba.ts';
import {
  CONFIG_EVENTOS,
  obtenerPreguntasAplicables,
  type ContextoEventoParcial,
  type PreguntaSeguimiento,
} from '../dominio/configEventos.ts';
import type { ActualizacionEvento } from '../dominio/eventos.ts';
import { quintetoEnPista } from '../dominio/pista.ts';
import { obtenerRestanteMs } from '../dominio/reloj.ts';
import type { Evento, TipoRebote } from '../dominio/tipos.ts';
import { useTiendaPartido } from '../estado/tiendaPartido.ts';
import {
  ETIQUETAS_OPCIONES,
  formatearRelojMs,
  nombreJugadorCorto,
} from '../util/formato.ts';

function estaPreguntaRespondida(
  pregunta: PreguntaSeguimiento,
  ctx: ContextoEventoParcial,
): boolean {
  if (pregunta.estaCompleto) {
    return pregunta.estaCompleto(ctx);
  }
  if (pregunta.campo === 'equipoId') {
    return typeof ctx.equipoId === 'string' && ctx.equipoId.length > 0;
  }
  if (pregunta.campo === 'jugadorId') {
    return (
      (typeof ctx.jugadorId === 'string' && ctx.jugadorId.length > 0) ||
      ctx.datos.soloEquipo === true
    );
  }
  if (pregunta.campo.startsWith('datos.')) {
    const clave = pregunta.campo.slice('datos.'.length);
    return ctx.datos[clave] !== undefined;
  }
  return false;
}

function quedanMasPreguntas(
  evento: Evento,
  cambios: ActualizacionEvento,
  saltadas: readonly string[],
  campoActual: string,
): boolean {
  const ctxSimulado: ContextoEventoParcial = {
    equipoId: 'equipoId' in cambios ? cambios.equipoId : evento.equipoId,
    jugadorId: 'jugadorId' in cambios ? cambios.jugadorId : evento.jugadorId,
    datos: {
      ...(evento.datos as Record<string, unknown>),
      ...(cambios.datos ?? {}),
    },
  };
  const saltadasSimuladas = new Set([...saltadas, campoActual]);
  const aplicables = obtenerPreguntasAplicables(evento.tipo, ctxSimulado);
  return aplicables.some(
    (p) =>
      !saltadasSimuladas.has(p.campo) && !estaPreguntaRespondida(p, ctxSimulado),
  );
}

export function VentanitaSeguimiento() {
  const partido = useTiendaPartido((s) => s.partido);
  const eventos = useTiendaPartido((s) => s.eventos);
  const reloj = useTiendaPartido((s) => s.reloj);
  const eventoActivoId = useTiendaPartido((s) => s.eventoActivoId);
  const actualizarEventoActivo = useTiendaPartido(
    (s) => s.actualizarEventoActivo,
  );
  const cerrarEventoActivo = useTiendaPartido((s) => s.cerrarEventoActivo);

  const [saltadas, setSaltadas] = useState<string[]>([]);
  const [tipoReboteElegido, setTipoReboteElegido] =
    useState<TipoRebote>('ofensivo');

  const evento = eventos.find((e) => e.id === eventoActivoId);

  useEffect(() => {
    setSaltadas([]);
    if (evento) {
      setTipoReboteElegido(
        evento.equipoId === EQUIPO_PROPIO_ID ? 'ofensivo' : 'defensivo',
      );
    }
  }, [eventoActivoId, evento?.id]);

  if (!evento) return null;

  const ctx: ContextoEventoParcial = {
    equipoId: evento.equipoId,
    jugadorId: evento.jugadorId,
    datos: evento.datos as Record<string, unknown>,
  };

  const preguntas = obtenerPreguntasAplicables(evento.tipo, ctx);
  const preguntaActual = preguntas.find(
    (p) => !saltadas.includes(p.campo) && !estaPreguntaRespondida(p, ctx),
  );

  // Si ya no quedan preguntas (ej. se saltaron todas las opcionales), cerrar.
  if (!preguntaActual) {
    return null;
  }

  const { quinteto } = quintetoEnPista(
    partido,
    eventos,
    reloj.periodo,
    obtenerRestanteMs(reloj, Date.now()),
    EQUIPO_PROPIO_ID,
  );
  const jugadoresEnPista = quinteto
    .map((id) => partido.jugadores.find((j) => j.id === id))
    .filter((j): j is NonNullable<typeof j> => Boolean(j));

  const responder = (cambios: ActualizacionEvento) => {
    const mantenerAbierto = quedanMasPreguntas(
      evento,
      cambios,
      saltadas,
      preguntaActual.campo,
    );
    actualizarEventoActivo(cambios, Date.now(), { mantenerAbierto });
  };

  const saltarPregunta = () => {
    const nuevasSaltadas = [...saltadas, preguntaActual.campo];
    const quedan = preguntas.some(
      (p) => !nuevasSaltadas.includes(p.campo) && !estaPreguntaRespondida(p, ctx),
    );
    if (!quedan && evento.estado === 'completo') {
      cerrarEventoActivo();
      return;
    }
    setSaltadas(nuevasSaltadas);
  };

  const renderizarOpcionesPregunta = (pregunta: PreguntaSeguimiento) => {
    switch (pregunta.tipoCampo) {
      case 'opcion':
        return (
          <div className="opciones-grid">
            {(pregunta.opciones ?? []).map((opcion) => (
              <button
                key={opcion}
                type="button"
                className="btn-opcion grande"
                onClick={() => {
                  const clave = pregunta.campo.slice('datos.'.length);
                  // Si la falta fue sin tiro ("ninguno"), fija 0 tiros libres en un solo toque.
                  if (pregunta.campo === 'datos.sobreTiro' && opcion === 'ninguno') {
                    responder({
                      datos: { sobreTiro: 'ninguno', tirosLibres: 0 },
                    });
                    return;
                  }
                  responder({ datos: { [clave]: opcion } });
                }}
              >
                {ETIQUETAS_OPCIONES[opcion] ?? opcion}
              </button>
            ))}
          </div>
        );

      case 'booleano':
        return (
          <div className="opciones-grid">
            <button
              type="button"
              className="btn-opcion grande"
              onClick={() => {
                const clave = pregunta.campo.slice('datos.'.length);
                responder({ datos: { [clave]: true } });
              }}
            >
              Sí
            </button>
            <button
              type="button"
              className="btn-opcion grande"
              onClick={() => {
                const clave = pregunta.campo.slice('datos.'.length);
                responder({ datos: { [clave]: false } });
              }}
            >
              No
            </button>
          </div>
        );

      case 'asistencia':
        return (
          <div className="opciones-grid">
            {jugadoresEnPista
              .filter((j) => j.id !== evento.jugadorId)
              .map((j) => (
                <button
                  key={j.id}
                  type="button"
                  className="btn-opcion"
                  onClick={() =>
                    responder({ datos: { asistenciaJugadorId: j.id } })
                  }
                >
                  #{j.numero} {j.nombre.split(' ')[0]}
                </button>
              ))}
            <button
              type="button"
              className="btn-opcion btn-neutro"
              onClick={() => responder({ datos: { sinAsistencia: true } })}
            >
              Sin asistencia
            </button>
          </div>
        );

      case 'rebote':
        return (
          <div className="bloque-rebote">
            <div className="toggle-rebote">
              <button
                type="button"
                className={`btn-toggle ${tipoReboteElegido === 'ofensivo' ? 'activo' : ''}`}
                onClick={() => setTipoReboteElegido('ofensivo')}
              >
                Ofensivo
              </button>
              <button
                type="button"
                className={`btn-toggle ${tipoReboteElegido === 'defensivo' ? 'activo' : ''}`}
                onClick={() => setTipoReboteElegido('defensivo')}
              >
                Defensivo
              </button>
            </div>
            <div className="opciones-grid">
              {jugadoresEnPista.map((j) => (
                <button
                  key={j.id}
                  type="button"
                  className="btn-opcion"
                  onClick={() =>
                    responder({
                      datos: {
                        rebote: {
                          tipo: tipoReboteElegido,
                          equipoId: EQUIPO_PROPIO_ID,
                          jugadorId: j.id,
                        },
                      },
                    })
                  }
                >
                  #{j.numero} {j.nombre.split(' ')[0]}
                </button>
              ))}
              <button
                type="button"
                className="btn-opcion btn-neutro"
                onClick={() =>
                  responder({
                    datos: {
                      rebote: {
                        tipo: tipoReboteElegido,
                        equipoId: EQUIPO_PROPIO_ID,
                        reboteDeEquipo: true,
                      },
                    },
                  })
                }
              >
                Rebote de equipo
              </button>
              <button
                type="button"
                className="btn-opcion btn-rival-op"
                onClick={() =>
                  responder({
                    datos: {
                      rebote: {
                        tipo:
                          evento.equipoId === EQUIPO_PROPIO_ID
                            ? 'defensivo'
                            : 'ofensivo',
                        equipoId: EQUIPO_RIVAL_ID,
                        reboteDeEquipo: true,
                      },
                    },
                  })
                }
              >
                Rebote del rival
              </button>
            </div>
          </div>
        );

      case 'jugador': {
        if (pregunta.campo === 'datos.roboJugadorId') {
          return (
            <div className="opciones-grid">
              <button
                type="button"
                className="btn-opcion grande btn-rival-op"
                onClick={() =>
                  responder({ datos: { roboEquipoId: EQUIPO_RIVAL_ID } })
                }
              >
                Robo del Rival
              </button>
            </div>
          );
        }

        if (pregunta.campo === 'datos.taponJugadorId') {
          return (
            <div className="opciones-grid">
              <button
                type="button"
                className="btn-opcion grande btn-rival-op"
                onClick={() =>
                  responder({ datos: { taponEquipoId: EQUIPO_RIVAL_ID } })
                }
              >
                Tapón del Rival
              </button>
            </div>
          );
        }

        return (
          <div className="opciones-grid">
            {jugadoresEnPista.map((j) => (
              <button
                key={j.id}
                type="button"
                className="btn-opcion"
                onClick={() => {
                  if (pregunta.campo === 'jugadorId') {
                    responder({ jugadorId: j.id });
                    return;
                  }
                  const clave = pregunta.campo.slice('datos.'.length);
                  responder({ datos: { [clave]: j.id } });
                }}
              >
                #{j.numero} {j.nombre.split(' ')[0]}
              </button>
            ))}
          </div>
        );
      }

      case 'numero': {
        const clave = pregunta.campo.slice('datos.'.length);
        return (
          <div className="opciones-grid">
            {[0, 1, 2, 3].map((n) => (
              <button
                key={n}
                type="button"
                className="btn-opcion grande"
                onClick={() => responder({ datos: { [clave]: n } })}
              >
                {n} {n === 1 ? 'tiro' : 'tiros'}
              </button>
            ))}
          </div>
        );
      }

      case 'equipo':
        return (
          <div className="opciones-grid">
            {partido.equipos.map((eq) => (
              <button
                key={eq.id}
                type="button"
                className="btn-opcion grande"
                onClick={() => responder({ equipoId: eq.id })}
              >
                {eq.nombre}
              </button>
            ))}
          </div>
        );
    }
  };

  return (
    <div
      className="modal-fondo"
      role="dialog"
      aria-modal="true"
      aria-label={`Seguimiento de ${CONFIG_EVENTOS[evento.tipo].etiqueta}`}
    >
      <div className="ventanita">
        <div className="ventanita-cabecera">
          <div>
            <span className="ventanita-tipo">
              {CONFIG_EVENTOS[evento.tipo].etiqueta}
            </span>
            <span className="ventanita-contexto">
              {formatearRelojMs(evento.relojMs)} ·{' '}
              {nombreJugadorCorto(partido, evento.jugadorId, evento.equipoId)}
            </span>
          </div>
          <button
            type="button"
            className="btn-cerrar-modal"
            onClick={() => cerrarEventoActivo()}
          >
            Dejar pendiente (Esc)
          </button>
        </div>

        <h2 className="ventanita-pregunta">{preguntaActual.etiqueta}</h2>

        {renderizarOpcionesPregunta(preguntaActual)}

        <div className="ventanita-pie">
          {!preguntaActual.obligatorio && (
            <button
              type="button"
              className="btn-saltear"
              onClick={saltarPregunta}
            >
              Saltear
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
