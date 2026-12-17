import { calcularEstadisticas } from './estadisticas.ts';
import { esPuntosEquipoValido } from './configEventos.ts';
import { calcularMasMenos, calcularMinutos } from './pista.ts';
import { duracionDePeriodoMs, obtenerRestanteMs, type Reloj } from './reloj.ts';
import type {
  EstadisticaTiro,
  ErrorConsistencia,
  Evento,
  Partido,
  TipoRebote,
} from './tipos.ts';

export type SegmentoResumen =
  | { tipo: 'partido' }
  | { tipo: 'periodo'; periodo: number }
  | { tipo: 'mitad'; mitad: 1 | 2 };

export type TiroResumen = EstadisticaTiro;

export interface RebotesResumen {
  ofensivos: number;
  defensivos: number;
  total: number;
}

export interface EstadisticasResumenComunes {
  puntos: number;
  tiros2: TiroResumen;
  tiros3: TiroResumen;
  tirosCampo: TiroResumen;
  tirosLibres: TiroResumen;
  efgPorcentaje: number;
  tsPorcentaje: number;
  rebotes: RebotesResumen;
  asistencias: number;
  robos: number;
  tapones: number;
  perdidas: number;
  faltasCometidas: number;
  minutosMs: number;
  masMenos: number;
}

export interface JugadorResumenSegmento extends EstadisticasResumenComunes {
  jugadorId: string;
  equipoId: string;
  numero: number;
  nombre: string;
}

export interface EquipoResumenSegmento extends EstadisticasResumenComunes {
  equipoId: string;
  nombre: string;
  puntosSinAsignar: number;
  rebotesEquipo: RebotesResumen;
  puntosRival: number;
  posesionesEstimadas: number;
  eficienciaOfensiva: number;
  eficienciaDefensiva: number;
}

export interface ResumenSegmento {
  segmento: SegmentoResumen;
  marcador: Record<string, number>;
  equipos: EquipoResumenSegmento[];
  jugadores: JugadorResumenSegmento[];
  eventosPendientes: number;
  errores: ErrorConsistencia[];
}

interface RangoPeriodo {
  inicio: number;
  fin: number;
}

interface ConteoTiros {
  intentos: number;
  convertidos: number;
}

function crearConteoTiros(): ConteoTiros {
  return { intentos: 0, convertidos: 0 };
}

function crearRebotes(): RebotesResumen {
  return { ofensivos: 0, defensivos: 0, total: 0 };
}

function crearMapaRebotesEquipo(partido: Partido): Record<string, RebotesResumen> {
  return Object.fromEntries(
    partido.equipos.map((equipo) => [equipo.id, crearRebotes()]),
  );
}

function rangoDelSegmento(segmento: SegmentoResumen): RangoPeriodo {
  switch (segmento.tipo) {
    case 'partido':
      return { inicio: 1, fin: Number.POSITIVE_INFINITY };
    case 'periodo':
      if (!Number.isInteger(segmento.periodo) || segmento.periodo < 1) {
        throw new RangeError('El período del segmento debe ser un entero positivo.');
      }
      return { inicio: segmento.periodo, fin: segmento.periodo };
    case 'mitad':
      return segmento.mitad === 1
        ? { inicio: 1, fin: 2 }
        : { inicio: 3, fin: 4 };
  }
}

function esEventoHastaAhora(
  evento: Evento,
  partido: Partido,
  periodoActual: number,
  restanteActualMs: number,
): boolean {
  if (evento.partidoId !== partido.id || evento.periodo < 1) return false;
  if (evento.periodo < periodoActual) return true;
  return (
    evento.periodo === periodoActual && evento.relojMs >= restanteActualMs
  );
}

function eventosHastaAhora(
  partido: Partido,
  eventos: readonly Evento[],
  reloj: Reloj,
  restanteActualMs: number,
): Evento[] {
  return eventos.filter((evento) =>
    esEventoHastaAhora(
      evento,
      partido,
      reloj.periodo,
      restanteActualMs,
    ),
  );
}

function eventosDelSegmento(
  partido: Partido,
  eventos: readonly Evento[],
  rango: RangoPeriodo,
  reloj: Reloj,
  restanteActualMs: number,
): Evento[] {
  return eventos.filter(
    (evento) =>
      evento.partidoId === partido.id &&
      evento.periodo >= rango.inicio &&
      evento.periodo <= rango.fin &&
      esEventoHastaAhora(
        evento,
        partido,
        reloj.periodo,
        restanteActualMs,
      ),
  );
}

function calcularConteosDeDosPuntos(
  partido: Partido,
  eventos: readonly Evento[],
): {
  porJugador: Record<string, ConteoTiros>;
  porEquipo: Record<string, ConteoTiros>;
} {
  const porJugador: Record<string, ConteoTiros> = Object.fromEntries(
    partido.jugadores.map((jugador) => [jugador.id, crearConteoTiros()]),
  );
  const porEquipo: Record<string, ConteoTiros> = Object.fromEntries(
    partido.equipos.map((equipo) => [equipo.id, crearConteoTiros()]),
  );
  const equipoDeJugador = new Map(
    partido.jugadores.map((jugador) => [jugador.id, jugador.equipoId]),
  );

  for (const evento of eventos) {
    if (
      evento.tipo !== 'tiro2' ||
      (evento.datos.resultado !== 'convertido' &&
        evento.datos.resultado !== 'errado')
    ) {
      continue;
    }

    const equipoId =
      evento.equipoId ??
      (evento.jugadorId ? equipoDeJugador.get(evento.jugadorId) : undefined);
    if (equipoId && porEquipo[equipoId]) {
      porEquipo[equipoId].intentos += 1;
      if (evento.datos.resultado === 'convertido') {
        porEquipo[equipoId].convertidos += 1;
      }
    }
    if (evento.jugadorId && porJugador[evento.jugadorId]) {
      porJugador[evento.jugadorId].intentos += 1;
      if (evento.datos.resultado === 'convertido') {
        porJugador[evento.jugadorId].convertidos += 1;
      }
    }
  }

  return { porJugador, porEquipo };
}

function acreditarReboteDeEquipo(
  destino: Record<string, RebotesResumen>,
  equipoId: string,
  tipo: TipoRebote | undefined,
): void {
  const rebotes = destino[equipoId];
  if (!rebotes || (tipo !== 'ofensivo' && tipo !== 'defensivo')) return;
  rebotes[tipo === 'ofensivo' ? 'ofensivos' : 'defensivos'] += 1;
  rebotes.total += 1;
}

function contarRebotesDeEquipo(
  partido: Partido,
  eventos: readonly Evento[],
): Record<string, RebotesResumen> {
  const rebotes = crearMapaRebotesEquipo(partido);

  for (const evento of eventos) {
    if (evento.tipo === 'rebote') {
      if (evento.datos.reboteDeEquipo || !evento.jugadorId) {
        acreditarReboteDeEquipo(rebotes, evento.equipoId ?? '', evento.datos.tipo);
      }
      continue;
    }
    if (
      evento.tipo !== 'tiro2' &&
      evento.tipo !== 'tiro3' &&
      evento.tipo !== 'tiroLibre'
    ) {
      continue;
    }

    const rebote = evento.datos.rebote;
    if (rebote && (rebote.reboteDeEquipo || !rebote.jugadorId)) {
      acreditarReboteDeEquipo(rebotes, rebote.equipoId, rebote.tipo);
    }
  }

  return rebotes;
}

function porcentaje(convertidos: number, intentos: number): number {
  return intentos === 0 ? 0 : (convertidos / intentos) * 100;
}

function crearTiro(estadistica: EstadisticaTiro): TiroResumen {
  return {
    intentos: estadistica.intentos,
    convertidos: estadistica.convertidos,
    porcentaje: porcentaje(estadistica.convertidos, estadistica.intentos),
  };
}

function crearTiroDesdeConteo(conteo: ConteoTiros): TiroResumen {
  return {
    ...conteo,
    porcentaje: porcentaje(conteo.convertidos, conteo.intentos),
  };
}

function crearEstadisticasComunes(
  base: {
    pts: number;
    tc: EstadisticaTiro;
    triples: EstadisticaTiro;
    tl: EstadisticaTiro;
    reb: { ofensivo: number; defensivo: number; total: number };
    ast: number;
    rob: number;
    tap: number;
    per: number;
    faltas: number;
  },
  tiros2: ConteoTiros,
  minutosMs: number,
  masMenos: number,
): EstadisticasResumenComunes {
  const tirosCampo = crearTiro(base.tc);
  const tiros3 = crearTiro(base.triples);
  const tirosLibres = crearTiro(base.tl);
  const tiros2Resumen = crearTiroDesdeConteo(tiros2);
  // eFG% = (TC convertidos + 0,5 × triples convertidos) / TC intentos.
  const efgPorcentaje =
    tirosCampo.intentos === 0
      ? 0
      : ((tirosCampo.convertidos + 0.5 * tiros3.convertidos) /
          tirosCampo.intentos) *
        100;
  const puntosDeTiros =
    2 * base.tc.convertidos +
    base.triples.convertidos +
    base.tl.convertidos;
  // TS% considera solo puntos originados en tiros registrados.
  const intentosPonderados =
    tirosCampo.intentos + 0.44 * tirosLibres.intentos;
  const tsPorcentaje =
    intentosPonderados === 0
      ? 0
      : (puntosDeTiros / (2 * intentosPonderados)) * 100;

  return {
    puntos: base.pts,
    tiros2: tiros2Resumen,
    tiros3,
    tirosCampo,
    tirosLibres,
    efgPorcentaje,
    tsPorcentaje,
    rebotes: {
      ofensivos: base.reb.ofensivo,
      defensivos: base.reb.defensivo,
      total: base.reb.total,
    },
    asistencias: base.ast,
    robos: base.rob,
    tapones: base.tap,
    perdidas: base.per,
    faltasCometidas: base.faltas,
    minutosMs,
    masMenos,
  };
}

function eventosHastaLimite(
  partido: Partido,
  eventos: readonly Evento[],
  periodo: number,
  relojMs: number,
  incluirLimite: boolean,
): Evento[] {
  return eventos.filter((evento) => {
    if (evento.partidoId !== partido.id) return false;
    if (evento.periodo < periodo) return true;
    if (evento.periodo > periodo) return false;
    return incluirLimite
      ? evento.relojMs >= relojMs
      : evento.relojMs > relojMs;
  });
}

function calcularMinutosSegmento(
  partido: Partido,
  eventos: readonly Evento[],
  rango: RangoPeriodo,
  reloj: Reloj,
  restanteActualMs: number,
): Record<string, number> {
  const minutosVacios = Object.fromEntries(
    partido.jugadores.map((jugador) => [jugador.id, 0]),
  );
  const periodoFin = Math.min(rango.fin, reloj.periodo);
  if (rango.inicio > reloj.periodo || periodoFin < rango.inicio) {
    return minutosVacios;
  }

  const restanteFin =
    periodoFin < reloj.periodo ? 0 : restanteActualMs;
  const inicio = calcularMinutos(partido, eventos, {
    periodo: rango.inicio,
    relojMs: duracionDePeriodoMs(reloj.config, rango.inicio),
    configReloj: reloj.config,
  }).minutos;
  const fin = calcularMinutos(partido, eventos, {
    periodo: periodoFin,
    relojMs: restanteFin,
    configReloj: reloj.config,
  }).minutos;

  return Object.fromEntries(
    partido.jugadores.map((jugador) => [
      jugador.id,
      (fin[jugador.id] ?? 0) - (inicio[jugador.id] ?? 0),
    ]),
  );
}

function calcularMasMenosSegmento(
  partido: Partido,
  eventos: readonly Evento[],
  rango: RangoPeriodo,
  reloj: Reloj,
  restanteActualMs: number,
): Record<string, number> {
  const vacio = Object.fromEntries(
    partido.jugadores.map((jugador) => [jugador.id, 0]),
  );
  const periodoFin = Math.min(rango.fin, reloj.periodo);
  if (rango.inicio > reloj.periodo || periodoFin < rango.inicio) return vacio;

  const restanteFin =
    periodoFin < reloj.periodo ? 0 : restanteActualMs;
  const antesDelSegmento = eventosHastaLimite(
    partido,
    eventos,
    rango.inicio,
    duracionDePeriodoMs(reloj.config, rango.inicio),
    false,
  );
  const hastaElFinal = eventosHastaLimite(
    partido,
    eventos,
    periodoFin,
    restanteFin,
    true,
  );
  const antes = calcularMasMenos(partido, antesDelSegmento).masMenos;
  const despues = calcularMasMenos(partido, hastaElFinal).masMenos;

  return Object.fromEntries(
    partido.jugadores.map((jugador) => [
      jugador.id,
      (despues[jugador.id] ?? 0) - (antes[jugador.id] ?? 0),
    ]),
  );
}

function obtenerErroresConsistencia(
  partido: Partido,
  eventos: readonly Evento[],
  reloj: Reloj,
  ahora: number,
  restantesMs: number,
): ErrorConsistencia[] {
  const relevantes = eventosHastaAhora(partido, eventos, reloj, restantesMs);
  const tieneContextoPista =
    partido.quintetosIniciales !== undefined ||
    relevantes.some((evento) => evento.tipo === 'sustitucion');
  if (!tieneContextoPista) return [];
  return calcularMinutos(partido, relevantes, { reloj, ahora }).errores;
}

export function calcularResumenSegmento(
  partido: Partido,
  eventos: readonly Evento[],
  segmento: SegmentoResumen,
  reloj: Reloj,
  ahora: number,
): ResumenSegmento {
  const rango = rangoDelSegmento(segmento);
  const restanteActualMs = obtenerRestanteMs(reloj, ahora);
  const eventosEnSegmento = eventosDelSegmento(
    partido,
    eventos,
    rango,
    reloj,
    restanteActualMs,
  );
  const resumenConteos = calcularEstadisticas(partido, eventosEnSegmento);
  const conteos2P = calcularConteosDeDosPuntos(partido, eventosEnSegmento);
  const rebotesDeEquipo = contarRebotesDeEquipo(partido, eventosEnSegmento);
  const minutos = calcularMinutosSegmento(
    partido,
    eventos,
    rango,
    reloj,
    restanteActualMs,
  );
  const masMenos = calcularMasMenosSegmento(
    partido,
    eventos,
    rango,
    reloj,
    restanteActualMs,
  );
  const porEquipo = partido.equipos.map((equipo) => {
    const base = resumenConteos.equipos[equipo.id]!;
    const statsJugadores = partido.jugadores.filter(
      (jugador) => jugador.equipoId === equipo.id,
    );
    const comun = crearEstadisticasComunes(
      base,
      conteos2P.porEquipo[equipo.id] ?? crearConteoTiros(),
      statsJugadores.reduce(
        (total, jugador) => total + (minutos[jugador.id] ?? 0),
        0,
      ),
      statsJugadores.reduce(
        (total, jugador) => total + (masMenos[jugador.id] ?? 0),
        0,
      ),
    );
    return { equipo, comun };
  });

  const equipos: EquipoResumenSegmento[] = porEquipo.map(
    ({ equipo, comun }, indice) => {
      const rival = porEquipo[(indice + 1) % porEquipo.length];
      const posesionesEstimadas =
        // Posesiones = TC intentos + 0,44 × TL intentos - rebotes ofensivos + pérdidas.
        comun.tirosCampo.intentos +
        0.44 * comun.tirosLibres.intentos -
        comun.rebotes.ofensivos +
        comun.perdidas;
      const posesionesRival =
        rival.comun.tirosCampo.intentos +
        0.44 * rival.comun.tirosLibres.intentos -
        rival.comun.rebotes.ofensivos +
        rival.comun.perdidas;

      return {
        equipoId: equipo.id,
        nombre: equipo.nombre,
        ...comun,
        puntosSinAsignar: eventosEnSegmento.reduce(
          (total, evento) =>
            evento.tipo === 'puntosEquipo' &&
            evento.equipoId === equipo.id &&
            esPuntosEquipoValido(evento.datos.puntos)
              ? total + evento.datos.puntos
              : total,
          0,
        ),
        rebotesEquipo: rebotesDeEquipo[equipo.id] ?? crearRebotes(),
        puntosRival: rival.comun.puntos,
        posesionesEstimadas,
        // Eficiencia = puntos propios o permitidos por cada 100 posesiones estimadas.
        eficienciaOfensiva:
          posesionesEstimadas > 0
            ? (comun.puntos / posesionesEstimadas) * 100
            : 0,
        eficienciaDefensiva:
          posesionesRival > 0
            ? (rival.comun.puntos / posesionesRival) * 100
            : 0,
      };
    },
  );

  const jugadores: JugadorResumenSegmento[] = partido.equipos
    .flatMap((equipo) =>
      partido.jugadores
        .filter((jugador) => jugador.equipoId === equipo.id)
        .sort(
          (a, b) =>
            a.numero - b.numero ||
            a.nombre.localeCompare(b.nombre, 'es') ||
            a.id.localeCompare(b.id),
        )
        .map((jugador) => {
          const base = resumenConteos.jugadores[jugador.id]!;
          return {
            jugadorId: jugador.id,
            equipoId: jugador.equipoId,
            numero: jugador.numero,
            nombre: jugador.nombre,
            ...crearEstadisticasComunes(
              base,
              conteos2P.porJugador[jugador.id] ?? crearConteoTiros(),
              minutos[jugador.id] ?? 0,
              masMenos[jugador.id] ?? 0,
            ),
          };
        }),
    );

  const marcador = Object.fromEntries(
    equipos.map((equipo) => [equipo.equipoId, equipo.puntos]),
  );
  const errores = obtenerErroresConsistencia(
    partido,
    eventos,
    reloj,
    ahora,
    restanteActualMs,
  );

  return {
    segmento,
    marcador,
    equipos,
    jugadores,
    eventosPendientes: eventosEnSegmento.filter(
      (evento) => evento.estado === 'pendiente',
    ).length,
    errores,
  };
}

export function listarSegmentosDisponibles(
  partido: Partido,
  eventos: readonly Evento[],
  reloj: Reloj,
): SegmentoResumen[] {
  const periodos = new Set<number>(
    eventos
      .filter(
        (evento) =>
          evento.partidoId === partido.id &&
          Number.isInteger(evento.periodo) &&
          evento.periodo > 0,
      )
      .map((evento) => evento.periodo),
  );
  if (Number.isInteger(reloj.periodo) && reloj.periodo > 0) {
    periodos.add(reloj.periodo);
  }

  const disponibles: SegmentoResumen[] = [{ tipo: 'partido' }];
  for (const periodo of [...periodos].sort((a, b) => a - b)) {
    disponibles.push({ tipo: 'periodo', periodo });
  }
  if (periodos.has(1) || periodos.has(2)) {
    disponibles.push({ tipo: 'mitad', mitad: 1 });
  }
  if (periodos.has(3) || periodos.has(4)) {
    disponibles.push({ tipo: 'mitad', mitad: 2 });
  }
  return disponibles;
}
