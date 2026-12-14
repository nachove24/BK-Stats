import type { LimitePeriodoSerie, PuntoSerieMarcador, SerieMarcador } from '../dominio/serieMarcador.ts';
import type { SegmentoResumen } from '../dominio/resumen.ts';

export interface EscalaEje {
  minimo: number;
  maximo: number;
  ticks: number[];
}

export interface CoordenadaPuntoSerie extends PuntoSerieMarcador {
  x: number;
  y: number;
}

export interface CoordenadasSerie {
  puntos: CoordenadaPuntoSerie[];
  limites: Array<LimitePeriodoSerie & { xInicio: number; xFin: number }>;
  anchoInterior: number;
  altoInterior: number;
}

export function extenderSerieHastaActualidad(
  serie: SerieMarcador,
): SerieMarcador {
  const ultimo = serie.puntos[serie.puntos.length - 1];
  if (!ultimo || serie.tiempoActualMs <= ultimo.tiempoMs) return serie;
  const limite = serie.limitesPeriodos.find(
    (periodo) =>
      serie.tiempoActualMs >= periodo.inicioMs &&
      serie.tiempoActualMs <= periodo.finMs,
  );
  const periodo = limite?.periodo ?? ultimo.periodo;
  return {
    ...serie,
    puntos: [
      ...serie.puntos,
      {
        tiempoMs: serie.tiempoActualMs,
        periodo,
        relojMs: limite ? limite.finMs - serie.tiempoActualMs : 0,
        puntosLocal: ultimo.puntosLocal,
        puntosRival: ultimo.puntosRival,
        diferencia: ultimo.diferencia,
        eventoId: null,
      },
    ],
  };
}

function pasoBonito(rango: number, cantidad: number): number {
  if (rango <= 0) return 1;
  const crudo = rango / Math.max(1, cantidad);
  const potencia = 10 ** Math.floor(Math.log10(crudo));
  const normalizado = crudo / potencia;
  const factor =
    normalizado <= 1 ? 1 : normalizado <= 2 ? 2 : normalizado <= 5 ? 5 : 10;
  return factor * potencia;
}

export function calcularEscalaEje(
  valores: readonly number[],
  cantidadTicks = 5,
): EscalaEje {
  const finitos = valores.filter(Number.isFinite);
  if (finitos.length === 0) {
    return { minimo: 0, maximo: 1, ticks: [0, 0.2, 0.4, 0.6, 0.8, 1] };
  }
  let minimo = Math.min(0, ...finitos);
  let maximo = Math.max(0, ...finitos);
  if (minimo === maximo) maximo = minimo + 1;
  const paso = pasoBonito(maximo - minimo, cantidadTicks);
  minimo = Math.floor(minimo / paso) * paso;
  maximo = Math.ceil(maximo / paso) * paso;
  if (minimo === maximo) maximo = minimo + paso;
  const ticks: number[] = [];
  for (let valor = minimo; valor <= maximo + paso / 1000; valor += paso) {
    ticks.push(Number(valor.toPrecision(12)));
  }
  return { minimo, maximo, ticks };
}

export function calcularCoordenadasSerie(
  serie: SerieMarcador,
  ancho: number,
  alto: number,
  margen = { izquierda: 44, derecha: 14, arriba: 18, abajo: 32 },
  valoresY: readonly number[] = serie.puntos.map((punto) => punto.diferencia),
): CoordenadasSerie {
  const anchoInterior = Math.max(1, ancho - margen.izquierda - margen.derecha);
  const altoInterior = Math.max(1, alto - margen.arriba - margen.abajo);
  const duracion = Math.max(
    1,
    serie.limitesPeriodos[serie.limitesPeriodos.length - 1]?.finMs ?? 1,
  );
  const escalaY = calcularEscalaEje(valoresY);
  const x = (tiempoMs: number) =>
    margen.izquierda + (Math.max(0, tiempoMs) / duracion) * anchoInterior;
  const y = (valor: number) =>
    margen.arriba +
    ((escalaY.maximo - valor) / (escalaY.maximo - escalaY.minimo)) *
      altoInterior;

  return {
    puntos: serie.puntos.map((punto, indice) => ({
      ...punto,
      x: x(punto.tiempoMs),
      y: y(valoresY[indice] ?? 0),
    })),
    limites: serie.limitesPeriodos.map((limite) => ({
      ...limite,
      xInicio: x(limite.inicioMs),
      xFin: x(limite.finMs),
    })),
    anchoInterior,
    altoInterior,
  };
}

export function rangoSegmentoEnSerie(
  segmento: SegmentoResumen,
  serie: SerieMarcador,
): { inicioMs: number; finMs: number } {
  const primerLimite = serie.limitesPeriodos[0];
  const ultimoLimite = serie.limitesPeriodos[serie.limitesPeriodos.length - 1];
  if (!primerLimite || !ultimoLimite) {
    return { inicioMs: 0, finMs: serie.tiempoActualMs };
  }
  if (segmento.tipo === 'partido') {
    return { inicioMs: 0, finMs: ultimoLimite.finMs };
  }
  const inicioPeriodo =
    segmento.tipo === 'periodo'
      ? segmento.periodo
      : segmento.mitad === 1
        ? 1
        : 3;
  const finPeriodo =
    segmento.tipo === 'periodo'
      ? segmento.periodo
      : segmento.mitad === 1
        ? 2
        : 4;
  return {
    inicioMs:
      serie.limitesPeriodos[inicioPeriodo - 1]?.inicioMs ??
      ultimoLimite.finMs,
    finMs:
      serie.limitesPeriodos[finPeriodo - 1]?.finMs ??
      ultimoLimite.finMs,
  };
}
