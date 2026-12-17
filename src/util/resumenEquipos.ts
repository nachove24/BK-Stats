import type {
  EquipoResumenSegmento,
  JugadorResumenSegmento,
  ResumenSegmento,
} from '../dominio/resumen.ts';
import type { ParcialResumen } from './resumen.ts';

export interface FilaComparativaEquipos {
  id: string;
  etiqueta: string;
  local: string;
  rival: string;
  diferencia: string;
  mejor: 'local' | 'rival' | 'empate';
}

export interface DestacadoEquipo {
  categoria: 'PTS' | 'REB' | 'AST' | 'ROB';
  jugador: JugadorResumenSegmento | null;
  valor: number;
}

function decimal(valor: number): string {
  return valor.toFixed(1).replace('.', ',');
}

function porcentaje(valor: number): string {
  return `${decimal(valor)}%`;
}

function mejorDe(
  local: number,
  rival: number,
  menosEsMejor = false,
): FilaComparativaEquipos['mejor'] {
  if (local === rival) return 'empate';
  const ganaLocal = menosEsMejor ? local < rival : local > rival;
  return ganaLocal ? 'local' : 'rival';
}

function diferencia(
  local: number,
  rival: number,
  formatear: (valor: number) => string = (valor) => String(valor),
): string {
  const valor = local - rival;
  return `${valor > 0 ? '+' : ''}${formatear(valor)}`;
}

function fila(
  id: string,
  etiqueta: string,
  local: number,
  rival: number,
  mostrar: (valor: number) => string = (valor) => String(valor),
  menosEsMejor = false,
  mostrarDiferencia: (valor: number) => string = mostrar,
): FilaComparativaEquipos {
  return {
    id,
    etiqueta,
    local: mostrar(local),
    rival: mostrar(rival),
    diferencia: diferencia(local, rival, mostrarDiferencia),
    mejor: mejorDe(local, rival, menosEsMejor),
  };
}

function filaTiro(
  id: string,
  etiqueta: string,
  local: EquipoResumenSegmento['tirosCampo'],
  rival: EquipoResumenSegmento['tirosCampo'],
): FilaComparativaEquipos {
  return {
    id,
    etiqueta,
    local: `${local.convertidos}/${local.intentos} · ${porcentaje(local.porcentaje)}`,
    rival: `${rival.convertidos}/${rival.intentos} · ${porcentaje(rival.porcentaje)}`,
    diferencia: `${diferencia(local.convertidos, rival.convertidos)} C · ${diferencia(
      local.intentos,
      rival.intentos,
    )} I · ${diferencia(
      local.porcentaje,
      rival.porcentaje,
      decimal,
    )} pp`,
    mejor: mejorDe(local.porcentaje, rival.porcentaje),
  };
}

function totalRebotes(equipo: EquipoResumenSegmento): number {
  return equipo.rebotes.total + equipo.rebotesEquipo.total;
}

export function crearFilasComparativasEquipos(
  resumen: ResumenSegmento,
): FilaComparativaEquipos[] {
  const [local, rival] = resumen.equipos;
  if (!local || !rival) return [];

  return [
    fila('puntos', 'Puntos', local.puntos, rival.puntos),
    fila(
      'puntos-sin-asignar',
      'Puntos sin asignar',
      local.puntosSinAsignar,
      rival.puntosSinAsignar,
    ),
    filaTiro('tiros-campo', 'Tiros de campo', local.tirosCampo, rival.tirosCampo),
    filaTiro('tiros-2', 'Tiros de 2', local.tiros2, rival.tiros2),
    filaTiro('tiros-3', 'Tiros de 3', local.tiros3, rival.tiros3),
    filaTiro('tiros-libres', 'Tiros libres', local.tirosLibres, rival.tirosLibres),
    fila(
      'efg',
      'eFG%',
      local.efgPorcentaje,
      rival.efgPorcentaje,
      porcentaje,
      false,
      (valor) => `${decimal(valor)} pp`,
    ),
    fila(
      'ts',
      'TS%',
      local.tsPorcentaje,
      rival.tsPorcentaje,
      porcentaje,
      false,
      (valor) => `${decimal(valor)} pp`,
    ),
    fila('rebotes-ofensivos', 'Rebotes ofensivos', local.rebotes.ofensivos + local.rebotesEquipo.ofensivos, rival.rebotes.ofensivos + rival.rebotesEquipo.ofensivos),
    fila('rebotes-defensivos', 'Rebotes defensivos', local.rebotes.defensivos + local.rebotesEquipo.defensivos, rival.rebotes.defensivos + rival.rebotesEquipo.defensivos),
    fila('rebotes-totales', 'Rebotes totales', totalRebotes(local), totalRebotes(rival)),
    fila('asistencias', 'Asistencias', local.asistencias, rival.asistencias),
    fila('robos', 'Robos', local.robos, rival.robos),
    fila('tapones', 'Tapones', local.tapones, rival.tapones),
    fila('perdidas', 'Pérdidas', local.perdidas, rival.perdidas, undefined, true),
    fila('faltas', 'Faltas', local.faltasCometidas, rival.faltasCometidas, undefined, true),
    fila('posesiones', 'Posesiones estimadas', local.posesionesEstimadas, rival.posesionesEstimadas, decimal, false, decimal),
    fila('eficiencia-ofensiva', 'Eficiencia ofensiva', local.eficienciaOfensiva, rival.eficienciaOfensiva, decimal, false, decimal),
    fila('eficiencia-defensiva', 'Eficiencia defensiva', local.eficienciaDefensiva, rival.eficienciaDefensiva, decimal, true, decimal),
    fila('puntos-rival', 'Puntos del rival', local.puntosRival, rival.puntosRival, undefined, true),
  ];
}

function valorDestacado(
  jugador: JugadorResumenSegmento,
  categoria: DestacadoEquipo['categoria'],
): number {
  switch (categoria) {
    case 'PTS':
      return jugador.puntos;
    case 'REB':
      return jugador.rebotes.total;
    case 'AST':
      return jugador.asistencias;
    case 'ROB':
      return jugador.robos;
  }
}

export function crearDestacadosEquipo(
  jugadores: readonly JugadorResumenSegmento[],
  equipoId: string,
): DestacadoEquipo[] {
  return (['PTS', 'REB', 'AST', 'ROB'] as const).map((categoria) => {
    const candidatos = jugadores
      .filter((jugador) => jugador.equipoId === equipoId)
      .slice()
      .sort(
        (a, b) =>
          valorDestacado(b, categoria) - valorDestacado(a, categoria) ||
          a.numero - b.numero ||
          a.nombre.localeCompare(b.nombre, 'es') ||
          a.jugadorId.localeCompare(b.jugadorId),
      );
    const primero = candidatos[0];
    const valor = primero ? valorDestacado(primero, categoria) : 0;
    return {
      categoria,
      jugador: valor > 0 ? primero! : null,
      valor,
    };
  });
}

function escaparCSV(valor: string | number): string {
  const texto = String(valor);
  return /[;"\r\n]/.test(texto) ? `"${texto.replace(/"/g, '""')}"` : texto;
}

export function crearCSVEquipos(
  resumen: ResumenSegmento,
  parciales: readonly ParcialResumen[],
  resumenCompleto: ResumenSegmento = resumen,
): string {
  const filas: (string | number)[][] = [
    ['Estadística', resumen.equipos[0]?.nombre ?? 'Local', resumen.equipos[1]?.nombre ?? 'Rival', 'Diferencia'],
    ...crearFilasComparativasEquipos(resumen).map((actual) => [
      actual.etiqueta,
      actual.local,
      actual.rival,
      actual.diferencia,
    ]),
    [],
    ['Período', resumen.equipos[0]?.nombre ?? 'Local', resumen.equipos[1]?.nombre ?? 'Rival'],
    ...parciales.map((parcial) => [
      parcial.etiqueta,
      parcial.marcador[resumen.equipos[0]?.equipoId ?? ''] ?? 0,
      parcial.marcador[resumen.equipos[1]?.equipoId ?? ''] ?? 0,
    ]),
    [
      'TOTAL',
      resumenCompleto.marcador[resumen.equipos[0]?.equipoId ?? ''] ?? 0,
      resumenCompleto.marcador[resumen.equipos[1]?.equipoId ?? ''] ?? 0,
    ],
    [],
    [
      'Destacados',
      resumen.equipos[0]?.nombre ?? 'Local',
      resumen.equipos[1]?.nombre ?? 'Rival',
    ],
    ...(['PTS', 'REB', 'AST', 'ROB'] as const).map((categoria) => {
      const local = crearDestacadosEquipo(
        resumen.jugadores,
        resumen.equipos[0]?.equipoId ?? '',
      ).find((actual) => actual.categoria === categoria);
      const rival = crearDestacadosEquipo(
        resumen.jugadores,
        resumen.equipos[1]?.equipoId ?? '',
      ).find((actual) => actual.categoria === categoria);
      const describir = (destacado: DestacadoEquipo | undefined) =>
        destacado?.jugador
          ? `#${destacado.jugador.numero} ${destacado.jugador.nombre} (${destacado.valor})`
          : '—';
      return [categoria, describir(local), describir(rival)];
    }),
  ];
  return `\uFEFF${filas
    .map((actual) => actual.map(escaparCSV).join(';'))
    .join('\r\n')}`;
}
