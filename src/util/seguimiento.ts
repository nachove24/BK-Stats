import { quintetoEnPista } from '../dominio/pista.ts';
import type {
  Equipo,
  Evento,
  Jugador,
  Partido,
  ReboteEnTiro,
} from '../dominio/tipos.ts';

export type AlcanceEquipoJugador = 'mismo' | 'contrario' | 'ambos';

export interface OpcionJugador {
  equipo: Equipo;
  jugador: Jugador;
}

export function obtenerEquiposDePregunta(
  partido: Partido,
  equipoEventoId: string | undefined,
  alcance: AlcanceEquipoJugador,
  modoSoloMiEquipo: boolean,
  equipoPropioId: string,
): Equipo[] {
  const equipoEvento = partido.equipos.find(
    (equipo) => equipo.id === equipoEventoId,
  );
  if (!equipoEvento) return [];

  const equipos =
    alcance === 'mismo'
      ? [equipoEvento]
      : alcance === 'contrario'
        ? partido.equipos.filter((equipo) => equipo.id !== equipoEvento.id)
        : partido.equipos;

  return modoSoloMiEquipo
    ? equipos.filter((equipo) => equipo.id === equipoPropioId)
    : equipos;
}

export function obtenerJugadoresEnPista(
  partido: Partido,
  eventos: readonly Evento[],
  evento: Pick<Evento, 'periodo' | 'relojMs'>,
  equipo: Equipo,
): OpcionJugador[] {
  const { quinteto } = quintetoEnPista(
    partido,
    eventos,
    evento.periodo,
    evento.relojMs,
    equipo.id,
  );

  return quinteto
    .map((id) => partido.jugadores.find((jugador) => jugador.id === id))
    .filter((jugador): jugador is Jugador => Boolean(jugador))
    .map((jugador) => ({ equipo, jugador }));
}

export function crearReboteIndividual(
  equipoTiradorId: string,
  jugador: Jugador,
): ReboteEnTiro {
  return {
    tipo: jugador.equipoId === equipoTiradorId ? 'ofensivo' : 'defensivo',
    equipoId: jugador.equipoId,
    jugadorId: jugador.id,
  };
}

export function crearReboteDeEquipo(
  equipoTiradorId: string,
  equipoReboteId: string,
): ReboteEnTiro {
  return {
    tipo: equipoReboteId === equipoTiradorId ? 'ofensivo' : 'defensivo',
    equipoId: equipoReboteId,
    reboteDeEquipo: true,
  };
}
