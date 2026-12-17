import type {
  JugadorResumenSegmento,
  ResumenSegmento,
  SegmentoResumen,
} from '../dominio/resumen.ts';

export type ColumnaOrdenJugador =
  | 'numero'
  | 'nombre'
  | 'minutosMs'
  | 'puntos'
  | 'tirosCampo'
  | 'porcentajeTc'
  | 'tiros3'
  | 'porcentaje3'
  | 'tirosLibres'
  | 'porcentajeTl'
  | 'rebotes'
  | 'asistencias'
  | 'robos'
  | 'tapones'
  | 'perdidas'
  | 'faltasCometidas'
  | 'efgPorcentaje'
  | 'tsPorcentaje'
  | 'masMenos';

export interface ParcialResumen {
  etiqueta: string;
  marcador: Record<string, number>;
}

export interface SegmentoExportable {
  etiqueta: string;
  resumen: ResumenSegmento;
}

function valorOrden(
  jugador: JugadorResumenSegmento,
  columna: ColumnaOrdenJugador,
): number | string {
  switch (columna) {
    case 'numero':
      return jugador.numero;
    case 'nombre':
      return jugador.nombre;
    case 'minutosMs':
      return jugador.minutosMs;
    case 'puntos':
      return jugador.puntos;
    case 'tirosCampo':
      return jugador.tirosCampo.convertidos;
    case 'porcentajeTc':
      return jugador.tirosCampo.porcentaje;
    case 'tiros3':
      return jugador.tiros3.convertidos;
    case 'porcentaje3':
      return jugador.tiros3.porcentaje;
    case 'tirosLibres':
      return jugador.tirosLibres.convertidos;
    case 'porcentajeTl':
      return jugador.tirosLibres.porcentaje;
    case 'rebotes':
      return jugador.rebotes.total;
    case 'asistencias':
      return jugador.asistencias;
    case 'robos':
      return jugador.robos;
    case 'tapones':
      return jugador.tapones;
    case 'perdidas':
      return jugador.perdidas;
    case 'faltasCometidas':
      return jugador.faltasCometidas;
    case 'efgPorcentaje':
      return jugador.efgPorcentaje;
    case 'tsPorcentaje':
      return jugador.tsPorcentaje;
    case 'masMenos':
      return jugador.masMenos;
  }
}

export function ordenarJugadoresResumen(
  jugadores: readonly JugadorResumenSegmento[],
  columna: ColumnaOrdenJugador,
  direccion: 'asc' | 'desc',
): JugadorResumenSegmento[] {
  const factor = direccion === 'asc' ? 1 : -1;
  return jugadores
    .map((jugador, indice) => ({ jugador, indice }))
    .sort((a, b) => {
      const sinMinutosA = a.jugador.minutosMs === 0;
      const sinMinutosB = b.jugador.minutosMs === 0;
      if (sinMinutosA !== sinMinutosB) return sinMinutosA ? 1 : -1;

      const valorA = valorOrden(a.jugador, columna);
      const valorB = valorOrden(b.jugador, columna);
      const comparacion =
        typeof valorA === 'string' && typeof valorB === 'string'
          ? valorA.localeCompare(valorB, 'es')
          : Number(valorA) - Number(valorB);
      if (comparacion !== 0) return comparacion * factor;

      return (
        a.jugador.numero - b.jugador.numero ||
        a.jugador.nombre.localeCompare(b.jugador.nombre, 'es') ||
        a.indice - b.indice
      );
    })
    .map(({ jugador }) => jugador);
}

export function formatearMinutosResumen(ms: number): string {
  const segundos = Math.floor(Math.max(0, ms) / 1000);
  const minutos = Math.floor(segundos / 60);
  return `${String(minutos).padStart(2, '0')}:${String(segundos % 60).padStart(2, '0')}`;
}

export function formatearPorcentajeResumen(valor: number): string {
  return valor.toFixed(1).replace('.', ',');
}

export function etiquetaSegmentoResumen(
  segmento: SegmentoResumen,
  periodosRegulares = 4,
): string {
  switch (segmento.tipo) {
    case 'partido':
      return 'Partido';
    case 'mitad':
      return segmento.mitad === 1 ? '1.ª mitad' : '2.ª mitad';
    case 'periodo':
      return segmento.periodo <= periodosRegulares
        ? `Q${segmento.periodo}`
        : `PR${segmento.periodo - periodosRegulares}`;
  }
}

export function slugSegmentoResumen(
  segmento: SegmentoResumen,
  periodosRegulares = 4,
): string {
  switch (segmento.tipo) {
    case 'partido':
      return 'partido';
    case 'mitad':
      return segmento.mitad === 1 ? 'primera-mitad' : 'segunda-mitad';
    case 'periodo':
      return segmento.periodo <= periodosRegulares
        ? `q${segmento.periodo}`
        : `pr${segmento.periodo - periodosRegulares}`;
  }
}

function sanearNombre(nombre: string): string {
  const saneado = nombre
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return saneado || 'equipo';
}

function fechaArchivo(fecha: Date): string {
  const anio = fecha.getFullYear();
  const mes = String(fecha.getMonth() + 1).padStart(2, '0');
  const dia = String(fecha.getDate()).padStart(2, '0');
  return `${anio}-${mes}-${dia}`;
}

function nombreBaseArchivo(local: string, rival: string): string {
  return `resumen-${sanearNombre(local)}-vs-${sanearNombre(rival)}`;
}

export function nombreArchivoResumen(
  local: string,
  rival: string,
  segmento: SegmentoResumen,
  fecha = new Date(),
  periodosRegulares = 4,
): string {
  return `${nombreBaseArchivo(local, rival)}-${slugSegmentoResumen(segmento, periodosRegulares)}-${fechaArchivo(fecha)}.csv`;
}

export function nombreArchivoResumenCompleto(
  local: string,
  rival: string,
  fecha = new Date(),
): string {
  return `${nombreBaseArchivo(local, rival)}-completo-${fechaArchivo(fecha)}.csv`;
}

function decimalCSV(valor: number): string {
  return formatearPorcentajeResumen(valor);
}

function escaparCSV(valor: string | number): string {
  const texto = String(valor);
  return /[;"\r\n]/.test(texto) ? `"${texto.replace(/"/g, '""')}"` : texto;
}

function formatearTiros(
  convertidos: number,
  intentos: number,
): (string | number)[] {
  return [convertidos, intentos, decimalCSV(intentos === 0 ? 0 : (convertidos / intentos) * 100)];
}

function encabezadoCSV(incluirSegmento: boolean): (string | number)[] {
  return [
    ...(incluirSegmento ? ['Segmento'] : []),
    'Equipo',
    'Tipo',
    '#',
    'Jugador',
    'MIN',
    'PTS',
    '2P C',
    '2P I',
    '%2P',
    'TC C',
    'TC I',
    '%TC',
    '3P C',
    '3P I',
    '%3P',
    'TL C',
    'TL I',
    '%TL',
    'REB OFF',
    'REB DEF',
    'REB TOT',
    'REB EQ OFF',
    'REB EQ DEF',
    'REB EQ TOT',
    'AST',
    'ROB',
    'TAP',
    'PER',
    'F',
    '+/-',
    'eFG%',
    'TS%',
  ];
}

function filasCSV(
  resumen: ResumenSegmento,
  segmento?: string,
): (string | number)[][] {
  const filas: (string | number)[][] = [
    encabezadoCSV(segmento !== undefined),
  ];
  const tiroVacio = [0, 0, decimalCSV(0)];
  const conteosVacios = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];

  for (const equipo of resumen.equipos) {
    const jugadores = ordenarJugadoresResumen(
      resumen.jugadores.filter((jugador) => jugador.equipoId === equipo.equipoId),
      'numero',
      'asc',
    );
    for (const jugador of jugadores) {
      filas.push([
        ...(segmento === undefined ? [] : [segmento]),
        equipo.nombre,
        'Jugador',
        jugador.numero,
        jugador.nombre,
        formatearMinutosResumen(jugador.minutosMs),
        jugador.puntos,
        ...formatearTiros(jugador.tiros2.convertidos, jugador.tiros2.intentos),
        ...formatearTiros(jugador.tirosCampo.convertidos, jugador.tirosCampo.intentos),
        ...formatearTiros(jugador.tiros3.convertidos, jugador.tiros3.intentos),
        ...formatearTiros(jugador.tirosLibres.convertidos, jugador.tirosLibres.intentos),
        jugador.rebotes.ofensivos,
        jugador.rebotes.defensivos,
        jugador.rebotes.total,
        0,
        0,
        0,
        jugador.asistencias,
        jugador.robos,
        jugador.tapones,
        jugador.perdidas,
        jugador.faltasCometidas,
        jugador.masMenos,
        decimalCSV(jugador.efgPorcentaje),
        decimalCSV(jugador.tsPorcentaje),
      ]);
    }

    if (equipo.puntosSinAsignar > 0) {
      filas.push([
        ...(segmento === undefined ? [] : [segmento]),
        equipo.nombre,
        'Equipo',
        '',
        'Sin asignar (equipo)',
        '00:00',
        equipo.puntosSinAsignar,
        ...tiroVacio,
        ...tiroVacio,
        ...tiroVacio,
        ...tiroVacio,
        ...conteosVacios,
        decimalCSV(0),
        decimalCSV(0),
      ]);
    }

    filas.push([
      ...(segmento === undefined ? [] : [segmento]),
      equipo.nombre,
      'Total',
      '',
      'TOTAL',
      formatearMinutosResumen(equipo.minutosMs),
      equipo.puntos,
      ...formatearTiros(equipo.tiros2.convertidos, equipo.tiros2.intentos),
      ...formatearTiros(equipo.tirosCampo.convertidos, equipo.tirosCampo.intentos),
      ...formatearTiros(equipo.tiros3.convertidos, equipo.tiros3.intentos),
      ...formatearTiros(equipo.tirosLibres.convertidos, equipo.tirosLibres.intentos),
      equipo.rebotes.ofensivos,
      equipo.rebotes.defensivos,
      equipo.rebotes.total,
      equipo.rebotesEquipo.ofensivos,
      equipo.rebotesEquipo.defensivos,
      equipo.rebotesEquipo.total,
      equipo.asistencias,
      equipo.robos,
      equipo.tapones,
      equipo.perdidas,
      equipo.faltasCometidas,
      equipo.masMenos,
      decimalCSV(equipo.efgPorcentaje),
      decimalCSV(equipo.tsPorcentaje),
    ]);
  }

  return filas;
}

function serializarFilasCSV(filas: readonly (readonly (string | number)[])[]): string {
  return `\uFEFF${filas.map((fila) => fila.map(escaparCSV).join(';')).join('\r\n')}`;
}

export function crearCSVResumen(resumen: ResumenSegmento): string {
  return serializarFilasCSV(filasCSV(resumen));
}

export function crearCSVCompleto(
  segmentos: readonly SegmentoExportable[],
): string {
  return serializarFilasCSV(
    [
      encabezadoCSV(true),
      ...segmentos.flatMap(({ etiqueta, resumen }) =>
        filasCSV(resumen, etiqueta).slice(1),
      ),
    ],
  );
}

function maximos(
  jugadores: readonly JugadorResumenSegmento[],
  valor: (jugador: JugadorResumenSegmento) => number,
): string {
  const maximo = Math.max(0, ...jugadores.map(valor));
  if (maximo === 0) return '—';
  return jugadores
    .filter((jugador) => valor(jugador) === maximo)
    .sort(
      (a, b) =>
        a.numero - b.numero ||
        a.nombre.localeCompare(b.nombre, 'es') ||
        a.jugadorId.localeCompare(b.jugadorId),
    )
    .map((jugador) => `#${jugador.numero} ${jugador.nombre} (${maximo})`)
    .join(', ');
}

export function crearTextoResumen(
  resumen: ResumenSegmento,
  parciales: readonly ParcialResumen[],
  etiquetaSegmento: string,
): string {
  const [local, rival] = resumen.equipos;
  const parcialesTexto = parciales
    .map(
      (parcial) =>
        `${parcial.etiqueta} ${parcial.marcador[local.equipoId] ?? 0}-${parcial.marcador[rival.equipoId] ?? 0}`,
    )
    .join(' | ');
  const lideres = resumen.equipos.map((equipo) => {
    const jugadores = resumen.jugadores.filter(
      (jugador) => jugador.equipoId === equipo.equipoId,
    );
    return [
      equipo.nombre,
      `PTS: ${maximos(jugadores, (jugador) => jugador.puntos)}`,
      `REB: ${maximos(jugadores, (jugador) => jugador.rebotes.total)}`,
      `AST: ${maximos(jugadores, (jugador) => jugador.asistencias)}`,
    ].join(' · ');
  });
  const puntosSinAsignar = resumen.equipos
    .filter((equipo) => equipo.puntosSinAsignar > 0)
    .map(
      (equipo) =>
        `${equipo.nombre} · Sin asignar (equipo): ${equipo.puntosSinAsignar}`,
    );

  return [
    `${local.nombre} ${resumen.marcador[local.equipoId] ?? 0} - ${resumen.marcador[rival.equipoId] ?? 0} ${rival.nombre}`,
    `Segmento: ${etiquetaSegmento}`,
    `Parciales: ${parcialesTexto || 'sin períodos'}`,
    ...lideres,
    ...puntosSinAsignar,
  ].join('\n');
}

