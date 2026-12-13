import { useEffect, useState } from 'react';
import { EQUIPO_PROPIO_ID } from '../datosPrueba.ts';
import {
  CONFIG_EVENTOS,
  obtenerPreguntasAplicables,
  type ContextoEventoParcial,
  type PreguntaSeguimiento,
} from '../dominio/configEventos.ts';
import type { ActualizacionEvento } from '../dominio/eventos.ts';
import type { Evento } from '../dominio/tipos.ts';
import { useTiendaPartido } from '../estado/tiendaPartido.ts';
import {
  ETIQUETAS_OPCIONES,
  formatearRelojMs,
  nombreJugadorCorto,
} from '../util/formato.ts';
import {
  crearReboteDeEquipo,
  crearReboteIndividual,
  obtenerEquiposDePregunta,
  obtenerJugadoresEnPista,
} from '../util/seguimiento.ts';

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
  const eventoActivoId = useTiendaPartido((s) => s.eventoActivoId);
  const coloresEquipos = useTiendaPartido((s) => s.coloresEquipos);
  const actualizarEventoActivo = useTiendaPartido(
    (s) => s.actualizarEventoActivo,
  );
  const cerrarEventoActivo = useTiendaPartido((s) => s.cerrarEventoActivo);
  const modoSoloMiEquipo = useTiendaPartido((s) => s.modoSoloMiEquipo);

  const [saltadas, setSaltadas] = useState<string[]>([]);

  const evento = eventos.find((e) => e.id === eventoActivoId);

  useEffect(() => {
    setSaltadas([]);
  }, [eventoActivoId]);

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

  const equiposDePregunta = (pregunta: PreguntaSeguimiento) =>
    obtenerEquiposDePregunta(
      partido,
      evento.equipoId,
      pregunta.alcanceEquipo ?? 'mismo',
      modoSoloMiEquipo,
      EQUIPO_PROPIO_ID,
    );
  const jugadoresDePregunta = (pregunta: PreguntaSeguimiento) =>
    equiposDePregunta(pregunta).flatMap((equipo) =>
      obtenerJugadoresEnPista(partido, eventos, evento, equipo),
    );
  const equipoContrario = partido.equipos.find(
    (equipo) => equipo.id !== evento.equipoId,
  );
  const equipoDelEventoId = evento.equipoId;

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
        {
          const opciones = jugadoresDePregunta(pregunta).filter(
            ({ jugador }) => jugador.id !== evento.jugadorId,
          );
          return (
            <div className="opciones-equipo">
              <span
                className="etiqueta-equipo-opciones"
                style={{
                  color: opciones[0]
                    ? coloresEquipos[opciones[0].equipo.id] ?? '#334155'
                    : undefined,
                }}
              >
                {opciones[0]?.equipo.nombre ?? 'Compañeros en pista'}
              </span>
              <div className="opciones-grid">
                {opciones.map(({ jugador }) => (
                  <button
                    key={jugador.id}
                    type="button"
                    className="btn-opcion"
                    onClick={() =>
                      responder({ datos: { asistenciaJugadorId: jugador.id } })
                    }
                  >
                    #{jugador.numero} {jugador.nombre.split(' ')[0]}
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
            </div>
          );
        }

      case 'rebote':
        if (!equipoDelEventoId) return null;
        return (
          <div className="bloque-rebote">
            <div className="columnas-equipos-rebote">
              {partido.equipos.map((equipo) => {
                const jugadores =
                  modoSoloMiEquipo && equipo.id !== EQUIPO_PROPIO_ID
                    ? []
                    : obtenerJugadoresEnPista(
                        partido,
                        eventos,
                        evento,
                        equipo,
                      );
                const tipoEquipo =
                  equipo.id === evento.equipoId ? 'ofensivo' : 'defensivo';

                return (
                  <div key={equipo.id} className="columna-equipo-rebote">
                    <h3
                      className="etiqueta-equipo-opciones"
                      style={{
                        color: coloresEquipos[equipo.id] ?? '#334155',
                      }}
                    >
                      {equipo.nombre}
                    </h3>
                    <div className="opciones-grid">
                      {jugadores.map(({ jugador }) => {
                        const rebote = crearReboteIndividual(
                          equipoDelEventoId,
                          jugador,
                        );
                        return (
                          <button
                            key={jugador.id}
                            type="button"
                            className="btn-opcion"
                            onClick={() => responder({ datos: { rebote } })}
                          >
                            #{jugador.numero} {jugador.nombre.split(' ')[0]}{' '}
                            <small>
                              {rebote.tipo === 'ofensivo'
                                ? 'Ofensivo'
                                : 'Defensivo'}
                            </small>
                          </button>
                        );
                      })}
                      <button
                        type="button"
                        className={`btn-opcion ${
                          equipo.id === EQUIPO_PROPIO_ID
                            ? 'btn-neutro'
                            : 'btn-rival-op'
                        }`}
                        onClick={() =>
                          responder({
                            datos: {
                              rebote: crearReboteDeEquipo(
                                equipoDelEventoId,
                                equipo.id,
                              ),
                            },
                          })
                        }
                      >
                        Rebote de equipo ·{' '}
                        {tipoEquipo === 'ofensivo' ? 'Ofensivo' : 'Defensivo'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        );

      case 'jugador': {
        const opciones = jugadoresDePregunta(pregunta);
        const responderJugador = (jugadorId: string) => {
          if (pregunta.campo === 'jugadorId') {
            responder({ jugadorId });
            return;
          }
          const clave = pregunta.campo.slice('datos.'.length);
          responder({ datos: { [clave]: jugadorId } });
        };

        if (
          pregunta.campo === 'datos.roboJugadorId' &&
          modoSoloMiEquipo &&
          equipoContrario
        ) {
          return (
            <div className="opciones-grid">
              <button
                type="button"
                className="btn-opcion grande btn-rival-op"
                onClick={() =>
                  responder({
                    datos: { roboEquipoId: equipoContrario.id },
                  })
                }
              >
                Robo de {equipoContrario.nombre}
              </button>
            </div>
          );
        }

        if (
          pregunta.campo === 'datos.taponJugadorId' &&
          modoSoloMiEquipo &&
          equipoContrario
        ) {
          return (
            <div className="opciones-grid">
              <button
                type="button"
                className="btn-opcion grande btn-rival-op"
                onClick={() =>
                  responder({
                    datos: { taponEquipoId: equipoContrario.id },
                  })
                }
              >
                Tapón de {equipoContrario.nombre}
              </button>
            </div>
          );
        }

        if (
          opciones.length === 0 &&
          (pregunta.campo === 'datos.roboJugadorId' ||
            pregunta.campo === 'datos.taponJugadorId')
        ) {
          return (
            <p className="opciones-sin-jugadores">
              No hay jugadores disponibles para este equipo.
            </p>
          );
        }

        const equipos = equiposDePregunta(pregunta);
        return (
          <div className="opciones-por-equipo">
            {equipos.map((equipo) => {
              const opcionesEquipo = opciones.filter(
                (opcion) => opcion.equipo.id === equipo.id,
              );
              return (
                <div key={equipo.id} className="opciones-equipo">
                  <h3
                    className="etiqueta-equipo-opciones"
                    style={{
                      color: coloresEquipos[equipo.id] ?? '#334155',
                    }}
                  >
                    {equipo.nombre}
                  </h3>
                  <div className="opciones-grid">
                    {opcionesEquipo.map(({ jugador }) => (
                      <button
                        key={jugador.id}
                        type="button"
                        className="btn-opcion"
                        onClick={() => responderJugador(jugador.id)}
                      >
                        #{jugador.numero} {jugador.nombre.split(' ')[0]}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
            {opciones.length === 0 && (
              <p className="opciones-sin-jugadores">
                No hay jugadores individuales disponibles en este modo.
              </p>
            )}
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
            <span
              className={`chip-equipo ${
                evento.equipoId === partido.equipos[1]?.id
                  ? 'equipo-rival'
                  : ''
              }`}
              style={{
                color: coloresEquipos[evento.equipoId ?? ''] ?? '#64748b',
                borderColor: coloresEquipos[evento.equipoId ?? ''] ?? '#64748b',
                backgroundColor: `${
                  coloresEquipos[evento.equipoId ?? ''] ?? '#64748b'
                }22`,
              }}
            >
              {partido.equipos.find((equipo) => equipo.id === evento.equipoId)
                ?.nombre ?? 'Sin equipo'}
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
