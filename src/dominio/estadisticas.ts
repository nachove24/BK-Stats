import {
  calcularMasMenos,
  calcularMinutos,
  ordenarEventosCronologicamente,
  type InstanteReloj,
} from './pista.ts';
import { esPuntosEquipoValido } from './configEventos.ts';
import { CONFIG_RELOJ_POR_DEFECTO } from './reloj.ts';
import type {
  ErrorConsistencia,
  EstadisticaTiro,
  EstadisticasBase,
  EstadisticasEquipo,
  EstadisticasJugador,
  Evento,
  Partido,
  ReboteEnTiro,
  ResumenEstadisticas,
  TipoRebote,
} from './tipos.ts';

function crearTiroVacio(): EstadisticaTiro {
  return { intentos: 0, convertidos: 0, porcentaje: 0 };
}

function crearEstadisticasVacias(): EstadisticasBase {
  return {
    pts: 0,
    tc: crearTiroVacio(),
    triples: crearTiroVacio(),
    tl: crearTiroVacio(),
    reb: { ofensivo: 0, defensivo: 0, total: 0 },
    ast: 0,
    rob: 0,
    tap: 0,
    per: 0,
    faltas: 0,
  };
}

function calcularPorcentaje(convertidos: number, intentos: number): number {
  if (intentos === 0) return 0;
  return (convertidos / intentos) * 100;
}

function finalizarPorcentajes(stats: EstadisticasBase): void {
  stats.tc.porcentaje = calcularPorcentaje(
    stats.tc.convertidos,
    stats.tc.intentos,
  );
  stats.triples.porcentaje = calcularPorcentaje(
    stats.triples.convertidos,
    stats.triples.intentos,
  );
  stats.tl.porcentaje = calcularPorcentaje(
    stats.tl.convertidos,
    stats.tl.intentos,
  );
}

/**
 * Calcula todas las estadísticas por equipo, por jugador y el marcador
 * exclusivamente a partir de la lista de eventos (función pura).
 */
export function calcularEstadisticas(
  partido: Partido,
  eventos: readonly Evento[],
  instanteActual?: InstanteReloj,
): ResumenEstadisticas {
  const marcador: Record<string, number> = {};
  const equipos: Record<string, EstadisticasEquipo> = {};
  const jugadores: Record<string, EstadisticasJugador> = {};
  const equipoDeJugador = new Map<string, string>();

  for (const equipo of partido.equipos) {
    marcador[equipo.id] = 0;
    equipos[equipo.id] = {
      equipoId: equipo.id,
      ...crearEstadisticasVacias(),
    };
  }

  for (const jugador of partido.jugadores) {
    equipoDeJugador.set(jugador.id, jugador.equipoId);
    jugadores[jugador.id] = {
      jugadorId: jugador.id,
      equipoId: jugador.equipoId,
      minutos: 0,
      masMenos: 0,
      ...crearEstadisticasVacias(),
    };
  }

  const acreditar = (
    equipoId: string | undefined,
    jugadorId: string | undefined,
    actualizar: (stats: EstadisticasBase) => void,
  ): void => {
    const equipoResuelto =
      equipoId ?? (jugadorId ? equipoDeJugador.get(jugadorId) : undefined);

    if (equipoResuelto && equipos[equipoResuelto]) {
      actualizar(equipos[equipoResuelto]);
    }
    if (jugadorId && jugadores[jugadorId]) {
      actualizar(jugadores[jugadorId]);
    }
  };

  const acreditarPuntos = (
    equipoId: string | undefined,
    jugadorId: string | undefined,
    puntos: number,
  ): void => {
    const equipoResuelto =
      equipoId ?? (jugadorId ? equipoDeJugador.get(jugadorId) : undefined);

    if (equipoResuelto && equipoResuelto in marcador) {
      marcador[equipoResuelto] += puntos;
    }
    acreditar(equipoResuelto, jugadorId, (stats) => {
      stats.pts += puntos;
    });
  };

  const acreditarRebote = (
    tipo: TipoRebote,
    equipoId: string | undefined,
    jugadorId: string | undefined,
    reboteDeEquipo?: boolean,
  ): void => {
    const jugadorEfectivo = reboteDeEquipo ? undefined : jugadorId;
    acreditar(equipoId, jugadorEfectivo, (stats) => {
      stats.reb[tipo] += 1;
      stats.reb.total += 1;
    });
  };

  const procesarReboteEnTiro = (rebote?: ReboteEnTiro): void => {
    if (!rebote) return;
    if (rebote.tipo !== 'ofensivo' && rebote.tipo !== 'defensivo') return;
    acreditarRebote(
      rebote.tipo,
      rebote.equipoId,
      rebote.jugadorId,
      rebote.reboteDeEquipo,
    );
  };

  for (const evento of eventos) {
    if (evento.partidoId !== partido.id) continue;

    switch (evento.tipo) {
      case 'tiro2':
      case 'tiro3': {
        const esTriple = evento.tipo === 'tiro3';
        const valorPuntos = esTriple ? 3 : 2;
        const {
          resultado,
          asistenciaJugadorId,
          taponJugadorId,
          taponEquipoId,
          rebote,
        } = evento.datos;

        if (resultado === 'convertido' || resultado === 'errado') {
          acreditar(evento.equipoId, evento.jugadorId, (stats) => {
            stats.tc.intentos += 1;
            if (esTriple) stats.triples.intentos += 1;

            if (resultado === 'convertido') {
              stats.tc.convertidos += 1;
              if (esTriple) stats.triples.convertidos += 1;
            }
          });

          if (resultado === 'convertido') {
            acreditarPuntos(evento.equipoId, evento.jugadorId, valorPuntos);
            if (asistenciaJugadorId) {
              acreditar(
                equipoDeJugador.get(asistenciaJugadorId) ?? evento.equipoId,
                asistenciaJugadorId,
                (stats) => {
                  stats.ast += 1;
                },
              );
            }
          } else {
            if (taponJugadorId || taponEquipoId) {
              acreditar(
                taponJugadorId
                  ? equipoDeJugador.get(taponJugadorId)
                  : taponEquipoId,
                taponJugadorId,
                (stats) => {
                  stats.tap += 1;
                },
              );
            }
            procesarReboteEnTiro(rebote);
          }
        }
        break;
      }

      case 'tiroLibre': {
        const { resultado, rebote } = evento.datos;
        if (resultado === 'convertido' || resultado === 'errado') {
          acreditar(evento.equipoId, evento.jugadorId, (stats) => {
            stats.tl.intentos += 1;
            if (resultado === 'convertido') {
              stats.tl.convertidos += 1;
            }
          });

          if (resultado === 'convertido') {
            acreditarPuntos(evento.equipoId, evento.jugadorId, 1);
          } else {
            procesarReboteEnTiro(rebote);
          }
        }
        break;
      }

      case 'puntosEquipo':
        if (esPuntosEquipoValido(evento.datos.puntos)) {
          acreditarPuntos(evento.equipoId, undefined, evento.datos.puntos);
        }
        break;

      case 'rebote': {
        const { tipo, reboteDeEquipo } = evento.datos;
        if (tipo === 'ofensivo' || tipo === 'defensivo') {
          acreditarRebote(
            tipo,
            evento.equipoId,
            evento.jugadorId,
            reboteDeEquipo,
          );
        }
        break;
      }

      case 'falta': {
        // Solo acredita los datos confirmados: si falta jugadorId, suma al equipo (si está confirmado) y a ningún jugador.
        acreditar(evento.equipoId, evento.jugadorId, (stats) => {
          stats.faltas += 1;
        });
        break;
      }

      case 'perdida': {
        acreditar(evento.equipoId, evento.jugadorId, (stats) => {
          stats.per += 1;
        });
        if (
          evento.datos.tipo === 'robo' &&
          (evento.datos.roboJugadorId || evento.datos.roboEquipoId)
        ) {
          const roboJugadorId = evento.datos.roboJugadorId;
          const roboEquipoId = roboJugadorId
            ? equipoDeJugador.get(roboJugadorId)
            : evento.datos.roboEquipoId;
          acreditar(roboEquipoId, roboJugadorId, (stats) => {
            stats.rob += 1;
          });
        }
        break;
      }

      case 'robo': {
        acreditar(evento.equipoId, evento.jugadorId, (stats) => {
          stats.rob += 1;
        });
        break;
      }

      case 'tapon': {
        acreditar(evento.equipoId, evento.jugadorId, (stats) => {
          stats.tap += 1;
        });
        break;
      }

      case 'tiempoMuerto':
      case 'sustitucion':
        break;
    }
  }

  let errores: ErrorConsistencia[] = [];
  const eventosPartido = eventos.filter((e) => e.partidoId === partido.id);
  const tieneContextoPista =
    partido.quintetosIniciales !== undefined ||
    eventosPartido.some((e) => e.tipo === 'sustitucion');

  if (tieneContextoPista) {
    const ordenados = ordenarEventosCronologicamente(eventosPartido);
    const ultimo = ordenados[ordenados.length - 1];
    const instante = instanteActual ?? {
      periodo: ultimo ? ultimo.periodo : 1,
      relojMs: ultimo
        ? ultimo.relojMs
        : CONFIG_RELOJ_POR_DEFECTO.duracionPeriodoMs,
    };

    const resMinutos = calcularMinutos(partido, eventosPartido, instante);
    const resMasMenos = calcularMasMenos(partido, eventosPartido);

    for (const [jugadorId, ms] of Object.entries(resMinutos.minutos)) {
      if (jugadores[jugadorId]) {
        jugadores[jugadorId].minutos = ms;
      }
    }
    for (const [jugadorId, mm] of Object.entries(resMasMenos.masMenos)) {
      if (jugadores[jugadorId]) {
        jugadores[jugadorId].masMenos = mm;
      }
    }

    // Evita duplicar errores de validación que aplican tanto a minutos como a +/-.
    errores = resMinutos.errores;
  }

  for (const eq of Object.values(equipos)) {
    finalizarPorcentajes(eq);
  }
  for (const jug of Object.values(jugadores)) {
    finalizarPorcentajes(jug);
  }

  return { marcador, equipos, jugadores, errores };
}
