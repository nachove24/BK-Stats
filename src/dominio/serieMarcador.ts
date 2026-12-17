import { duracionDePeriodoMs, obtenerRestanteMs, type Reloj } from './reloj.ts';
import { ordenarEventosCronologicamente } from './pista.ts';
import { esPuntosEquipoValido } from './configEventos.ts';
import type { Evento, Partido } from './tipos.ts';

export interface EstadoRelojSerie extends Reloj {
  ahora: number;
}

export interface PuntoSerieMarcador {
  tiempoMs: number;
  periodo: number;
  relojMs: number;
  puntosLocal: number;
  puntosRival: number;
  diferencia: number;
  eventoId: string | null;
}

export interface LimitePeriodoSerie {
  periodo: number;
  inicioMs: number;
  finMs: number;
}

export interface SerieMarcador {
  puntos: PuntoSerieMarcador[];
  limitesPeriodos: LimitePeriodoSerie[];
  tiempoActualMs: number;
}

export function serieMarcador(
  partido: Partido,
  eventos: readonly Evento[],
  estadoReloj: EstadoRelojSerie,
): SerieMarcador {
  const duraciones: number[] = [];
  const periodosNecesarios = Math.max(
    partido.periodos,
    estadoReloj.periodo,
    ...eventos
      .filter((evento) => evento.partidoId === partido.id)
      .map((evento) => evento.periodo),
  );
  for (let periodo = 1; periodo <= periodosNecesarios; periodo += 1) {
    duraciones.push(duracionDePeriodoMs(estadoReloj.config, periodo));
  }

  const limitesPeriodos: LimitePeriodoSerie[] = [];
  let inicioMs = 0;
  for (let indice = 0; indice < duraciones.length; indice += 1) {
    const finMs = inicioMs + duraciones[indice]!;
    limitesPeriodos.push({
      periodo: indice + 1,
      inicioMs,
      finMs,
    });
    inicioMs = finMs;
  }

  const jugadorEquipo = new Map(
    partido.jugadores.map((jugador) => [jugador.id, jugador.equipoId]),
  );
  const [equipoLocal, equipoRival] = partido.equipos;
  const puntosPorEquipo = new Map([
    [equipoLocal.id, 0],
    [equipoRival.id, 0],
  ]);
  const puntos: PuntoSerieMarcador[] = [
    {
      tiempoMs: 0,
      periodo: 1,
      relojMs: duraciones[0] ?? 0,
      puntosLocal: 0,
      puntosRival: 0,
      diferencia: 0,
      eventoId: null,
    },
  ];

  for (const evento of ordenarEventosCronologicamente(
    eventos.filter((actual) => actual.partidoId === partido.id),
  )) {
    const anotacion = puntosDeEvento(evento);
    if (anotacion === 0) continue;
    const equipoId =
      evento.equipoId ??
      (evento.jugadorId ? jugadorEquipo.get(evento.jugadorId) : undefined);
    const marcadorEquipo = equipoId ? puntosPorEquipo.get(equipoId) : undefined;
    if (marcadorEquipo === undefined) continue;
    puntosPorEquipo.set(equipoId!, marcadorEquipo + anotacion);

    const relojPeriodo = duracionDePeriodoMs(estadoReloj.config, evento.periodo);
    const tiempoPrevio = duraciones
      .slice(0, Math.max(0, evento.periodo - 1))
      .reduce((suma, duracion) => suma + duracion, 0);
    const relojEvento = Math.min(relojPeriodo, Math.max(0, evento.relojMs));
    const puntosLocal = puntosPorEquipo.get(equipoLocal.id)!;
    const puntosRival = puntosPorEquipo.get(equipoRival.id)!;
    puntos.push({
      tiempoMs: tiempoPrevio + relojPeriodo - relojEvento,
      periodo: evento.periodo,
      relojMs: evento.relojMs,
      puntosLocal,
      puntosRival,
      diferencia: puntosLocal - puntosRival,
      eventoId: evento.id,
    });
  }

  const limiteActual = limitesPeriodos[estadoReloj.periodo - 1];
  const transcurridoActual =
    duracionDePeriodoMs(estadoReloj.config, estadoReloj.periodo) -
    obtenerRestanteMs(estadoReloj, estadoReloj.ahora);
  const tiempoActualMs =
    (limiteActual?.inicioMs ?? 0) + transcurridoActual;

  return { puntos, limitesPeriodos, tiempoActualMs };
}

function puntosDeEvento(evento: Evento): number {
  switch (evento.tipo) {
    case 'tiro2':
      return evento.datos.resultado === 'convertido' ? 2 : 0;
    case 'tiro3':
      return evento.datos.resultado === 'convertido' ? 3 : 0;
    case 'tiroLibre':
      return evento.datos.resultado === 'convertido' ? 1 : 0;
    case 'puntosEquipo':
      return esPuntosEquipoValido(evento.datos.puntos)
        ? evento.datos.puntos
        : 0;
    default:
      return 0;
  }
}
