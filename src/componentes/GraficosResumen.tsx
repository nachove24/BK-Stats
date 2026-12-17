import {
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from 'react';
import {
  serieMarcador,
  type PuntoSerieMarcador,
  type SerieMarcador,
} from '../dominio/serieMarcador.ts';
import type {
  EquipoResumenSegmento,
  JugadorResumenSegmento,
  SegmentoResumen,
} from '../dominio/resumen.ts';
import type { EstadoRelojSerie } from '../dominio/serieMarcador.ts';
import {
  calcularCoordenadasSerie,
  calcularEscalaEje,
  extenderSerieHastaActualidad,
  rangoSegmentoEnSerie,
} from '../util/graficosResumen.ts';
import { descargarSVGComoPNG } from '../util/exportacionImagen.ts';
import type { ParcialResumen } from '../util/resumen.ts';

const ANCHO = 900;
const ALTO = 330;
const MARGEN = { izquierda: 54, derecha: 20, arriba: 24, abajo: 42 };
const ESTILOS_PNG = `
  text { font-family: Arial, sans-serif; fill: #0f172a; }
  .resumen-grafico-rejilla { stroke: #cbd5e1; stroke-width: 1; }
  .resumen-grafico-limite { stroke: #64748b; stroke-width: 1; stroke-dasharray: 4 4; }
  .resumen-grafico-linea { fill: none; stroke-width: 3; }
  .resumen-grafico-linea-discontinua { stroke-dasharray: 8 5; }
`;

interface GraficosResumenProps {
  partido: Parameters<typeof serieMarcador>[0];
  eventos: Parameters<typeof serieMarcador>[1];
  reloj: EstadoRelojSerie;
  segmento: SegmentoResumen;
  parciales: readonly ParcialResumen[];
  equipos: readonly EquipoResumenSegmento[];
  jugadores: readonly JugadorResumenSegmento[];
  colores: Record<string, string>;
  periodosRegulares: number;
  nombreArchivoBase: string;
}

function SvgPanel({
  titulo,
  nombre,
  svgRef,
  error,
  descargar,
  children,
}: {
  titulo: string;
  nombre: string;
  svgRef: RefObject<SVGSVGElement | null>;
  error: string | null;
  descargar: (ref: RefObject<SVGSVGElement | null>, nombre: string) => void;
  children: ReactNode;
}) {
  return (
    <article className="resumen-grafico">
      <div className="resumen-seccion-titulo">
        <h3>{titulo}</h3>
        <button
          type="button"
          className="resumen-btn resumen-controles"
          onClick={() => descargar(svgRef, nombre)}
        >
          Descargar imagen (PNG)
        </button>
      </div>
      {children}
      {error && <p className="resumen-error-exportacion" role="alert">{error}</p>}
    </article>
  );
}

function formatearTiempoPartido(
  punto: PuntoSerieMarcador,
  periodosRegulares: number,
): string {
  const segundosTotales = Math.floor(Math.max(0, punto.relojMs) / 1000);
  const minutos = Math.floor(segundosTotales / 60);
  const segundos = segundosTotales % 60;
  const etiqueta =
    punto.periodo <= periodosRegulares
      ? `Q${punto.periodo}`
      : `PR${punto.periodo - periodosRegulares}`;
  return `${etiqueta} ${String(minutos).padStart(2, '0')}:${String(segundos).padStart(2, '0')}`;
}

function SerieMarcadorGrafico({
  serie,
  segmento,
  colores,
  modo,
  localId,
  rivalId,
  svgRef,
  periodosRegulares,
  alHover,
}: {
  serie: SerieMarcador;
  segmento: SegmentoResumen;
  colores: Record<string, string>;
  modo: 'diferencia' | 'acumulado';
  localId: string;
  rivalId: string;
  svgRef: RefObject<SVGSVGElement | null>;
  periodosRegulares: number;
  alHover: (texto: string | null) => void;
}) {
  const puntosY =
    modo === 'diferencia'
      ? serie.puntos.map((punto) => punto.diferencia)
      : serie.puntos.flatMap((punto) => [
          punto.puntosLocal,
          punto.puntosRival,
        ]);
  const coords = calcularCoordenadasSerie(
    serie,
    ANCHO,
    ALTO,
    MARGEN,
    serie.puntos.map((punto) => punto.diferencia),
  );
  const escala = calcularEscalaEje(puntosY);
  const rango = rangoSegmentoEnSerie(segmento, serie);
  const total =
    serie.limitesPeriodos[serie.limitesPeriodos.length - 1]?.finMs ?? 1;
  const x = (ms: number) => MARGEN.izquierda + (ms / total) * coords.anchoInterior;
  const valoresLocal = coords.puntos.map((punto) => ({
    x: punto.x,
    y:
      MARGEN.arriba +
      ((escala.maximo - punto.puntosLocal) /
        (escala.maximo - escala.minimo)) *
        coords.altoInterior,
  }));
  const valoresRival = coords.puntos.map((punto) => ({
    x: punto.x,
    y:
      MARGEN.arriba +
      ((escala.maximo - punto.puntosRival) /
        (escala.maximo - escala.minimo)) *
        coords.altoInterior,
  }));
  const path = (puntos: readonly { x: number; y: number }[]) =>
    puntos.map((punto, indice) => `${indice === 0 ? 'M' : 'L'}${punto.x},${punto.y}`).join(' ');
  const maxTicks = escala.ticks;
  const periodoEtiqueta = (periodo: number) =>
    periodo <= periodosRegulares
      ? `Q${periodo}`
      : `PR${periodo - periodosRegulares}`;

  return (
    <svg
      ref={svgRef}
      className="resumen-grafico-svg"
      viewBox={`0 0 ${ANCHO} ${ALTO}`}
      role="img"
      aria-label="Evolución del marcador durante el partido"
    >
      <rect
        x={x(rango.inicioMs)}
        y={MARGEN.arriba}
        width={Math.max(0, x(rango.finMs) - x(rango.inicioMs))}
        height={coords.altoInterior}
        fill="#dbeafe"
        opacity="0.55"
      />
      {maxTicks.map((tick) => {
        const tickY =
          MARGEN.arriba +
          ((escala.maximo - tick) / (escala.maximo - escala.minimo)) *
            coords.altoInterior;
        return (
          <g key={tick}>
            <line
              className="resumen-grafico-rejilla"
              x1={MARGEN.izquierda}
              x2={ANCHO - MARGEN.derecha}
              y1={tickY}
              y2={tickY}
            />
            <text x={MARGEN.izquierda - 8} y={tickY + 4} textAnchor="end">
              {tick}
            </text>
          </g>
        );
      })}
      {coords.limites.map((limite, indice) => (
        <g key={limite.periodo}>
          <line
            className="resumen-grafico-limite"
            x1={limite.xInicio}
            x2={limite.xInicio}
            y1={MARGEN.arriba}
            y2={ALTO - MARGEN.abajo}
          />
          <text x={(limite.xInicio + limite.xFin) / 2} y={ALTO - 10} textAnchor="middle">
            {periodoEtiqueta(limite.periodo)}
          </text>
          {indice === coords.limites.length - 1 && (
            <line
              className="resumen-grafico-limite"
              x1={limite.xFin}
              x2={limite.xFin}
              y1={MARGEN.arriba}
              y2={ALTO - MARGEN.abajo}
            />
          )}
        </g>
      ))}
      {modo === 'diferencia' ? (
        <path
          className="resumen-grafico-linea"
          d={path(coords.puntos)}
          stroke={colores[localId ?? ''] ?? '#2563eb'}
        />
      ) : (
        <>
          <path
            className="resumen-grafico-linea"
            d={path(valoresLocal)}
            stroke={colores[localId ?? ''] ?? '#2563eb'}
          />
          <path
            className="resumen-grafico-linea resumen-grafico-linea-discontinua"
            d={path(valoresRival)}
            stroke={colores[rivalId ?? ''] ?? '#dc2626'}
          />
        </>
      )}
      {coords.puntos.map((punto, indice) => (
        <g
          key={`${punto.eventoId ?? 'inicio'}-${indice}`}
          className="resumen-grafico-punto"
          tabIndex={0}
          onMouseEnter={() =>
            alHover(
              `${punto.puntosLocal}-${punto.puntosRival} · ${formatearTiempoPartido(punto, periodosRegulares)}`,
            )
          }
          onMouseLeave={() => alHover(null)}
          onFocus={() =>
            alHover(
              `${punto.puntosLocal}-${punto.puntosRival} · ${formatearTiempoPartido(punto, periodosRegulares)}`,
            )
          }
          onBlur={() => alHover(null)}
        >
          <title>
            {`${punto.puntosLocal}-${punto.puntosRival} · ${formatearTiempoPartido(punto, periodosRegulares)}`}
          </title>
          <circle
            cx={punto.x}
            cy={modo === 'diferencia' ? punto.y : valoresLocal[indice]?.y}
            r="4"
            fill={colores[localId ?? ''] ?? '#2563eb'}
          />
          {modo === 'acumulado' && (
            <rect
              x={(punto.x ?? 0) - 3}
              y={(valoresRival[indice]?.y ?? 0) - 3}
              width="6"
              height="6"
              fill={colores[rivalId ?? ''] ?? '#dc2626'}
            />
          )}
        </g>
      ))}
    </svg>
  );
}

function GraficoParciales({
  parciales,
  localId,
  rivalId,
  localNombre,
  rivalNombre,
  colores,
  svgRef,
}: {
  parciales: readonly ParcialResumen[];
  localId: string;
  rivalId: string;
  localNombre: string;
  rivalNombre: string;
  colores: Record<string, string>;
  svgRef: RefObject<SVGSVGElement | null>;
}) {
  const escala = calcularEscalaEje(
    parciales.flatMap((parcial) => [
      parcial.marcador[localId] ?? 0,
      parcial.marcador[rivalId] ?? 0,
    ]),
  );
  const maximo = escala.maximo;
  const baseY = 250;
  const techo = 190;
  const anchoGrupo = Math.min(120, 760 / Math.max(1, parciales.length));
  return (
    <svg ref={svgRef} className="resumen-grafico-svg" viewBox="0 0 900 300" role="img" aria-label="Puntos por período">
      <rect x="260" y="12" width="12" height="12" fill={colores[localId] ?? '#2563eb'} />
      <text x="278" y="22">{localNombre}</text>
      <rect x="510" y="12" width="12" height="12" fill={colores[rivalId] ?? '#dc2626'} />
      <text x="528" y="22">{rivalNombre}</text>
      {escala.ticks.map((valor) => {
        const fraccion = valor / maximo;
        const y = baseY - techo * fraccion;
        return (
          <g key={fraccion}>
            <line className="resumen-grafico-rejilla" x1="58" x2="880" y1={y} y2={y} />
            <text x="50" y={y + 4} textAnchor="end">{valor}</text>
          </g>
        );
      })}
      {parciales.map((parcial, indice) => {
        const centro = 90 + indice * (760 / Math.max(1, parciales.length));
        const valorLocal = parcial.marcador[localId] ?? 0;
        const valorRival = parcial.marcador[rivalId] ?? 0;
        const altoLocal = (valorLocal / maximo) * techo;
        const altoRival = (valorRival / maximo) * techo;
        return (
          <g key={parcial.etiqueta}>
            <rect
              x={centro - anchoGrupo / 2}
              y={baseY - altoLocal}
              width={anchoGrupo / 2 - 2}
              height={altoLocal}
              fill={colores[localId] ?? '#2563eb'}
            >
              <title>{`${parcial.etiqueta}: local ${valorLocal}`}</title>
            </rect>
            <rect
              x={centro + 2}
              y={baseY - altoRival}
              width={anchoGrupo / 2 - 2}
              height={altoRival}
              fill={colores[rivalId] ?? '#dc2626'}
            >
              <title>{`${parcial.etiqueta}: rival ${valorRival}`}</title>
            </rect>
            <text x={centro} y="276" textAnchor="middle">{parcial.etiqueta}</text>
          </g>
        );
      })}
    </svg>
  );
}

function GraficoComparativa({
  equipos,
  colores,
  svgRef,
}: {
  equipos: readonly EquipoResumenSegmento[];
  colores: Record<string, string>;
  svgRef: RefObject<SVGSVGElement | null>;
}) {
  const [local, rival] = equipos;
  if (!local || !rival) return null;
  const valores = [
    { etiqueta: '% TC', local: local.tirosCampo.porcentaje, rival: rival.tirosCampo.porcentaje, sufijo: '%' },
    { etiqueta: '% 3P', local: local.tiros3.porcentaje, rival: rival.tiros3.porcentaje, sufijo: '%' },
    { etiqueta: '% TL', local: local.tirosLibres.porcentaje, rival: rival.tirosLibres.porcentaje, sufijo: '%' },
    { etiqueta: 'REB', local: local.rebotes.total + local.rebotesEquipo.total, rival: rival.rebotes.total + rival.rebotesEquipo.total, sufijo: '' },
    { etiqueta: 'AST', local: local.asistencias, rival: rival.asistencias, sufijo: '' },
    { etiqueta: 'ROB', local: local.robos, rival: rival.robos, sufijo: '' },
    { etiqueta: 'PER', local: local.perdidas, rival: rival.perdidas, sufijo: '' },
    { etiqueta: 'F', local: local.faltasCometidas, rival: rival.faltasCometidas, sufijo: '' },
  ];
  const centro = 450;
  const largo = 350;
  return (
    <svg ref={svgRef} className="resumen-grafico-svg" viewBox="0 0 900 430" role="img" aria-label="Comparativa estadística de los equipos">
      <text x="80" y="24" fill={colores[local.equipoId] ?? '#2563eb'}>{`← ${local.nombre}`}</text>
      <text x="820" y="24" textAnchor="end" fill={colores[rival.equipoId] ?? '#dc2626'}>{`${rival.nombre} →`}</text>
      {valores.map((fila, indice) => {
        const y = 55 + indice * 46;
        const escalaFila = calcularEscalaEje([fila.local, fila.rival], 4);
        const maximo = escalaFila.maximo;
        const anchoLocal = (fila.local / maximo) * largo;
        const anchoRival = (fila.rival / maximo) * largo;
        return (
          <g key={fila.etiqueta}>
            <title>{`${fila.etiqueta}: escala de 0 a ${maximo}`}</title>
            <text x={centro} y={y + 15} textAnchor="middle">{fila.etiqueta}</text>
            <rect x={centro - anchoLocal} y={y - 10} width={anchoLocal} height="18" fill={colores[local.equipoId] ?? '#2563eb'} />
            <rect x={centro} y={y - 10} width={anchoRival} height="18" fill={colores[rival.equipoId] ?? '#dc2626'} />
            <text x={centro - anchoLocal - 6} y={y + 5} textAnchor="end">{`${fila.local}${fila.sufijo}`}</text>
            <text x={centro + anchoRival + 6} y={y + 5}>{`${fila.rival}${fila.sufijo}`}</text>
          </g>
        );
      })}
      <line className="resumen-grafico-limite" x1={centro} x2={centro} y1="30" y2="410" />
    </svg>
  );
}

function GraficoAporte({
  jugadores,
  equipoId,
  puntosSinAsignar,
  color,
  svgRef,
}: {
  jugadores: readonly JugadorResumenSegmento[];
  equipoId: string;
  puntosSinAsignar: number;
  color: string;
  svgRef: RefObject<SVGSVGElement | null>;
}) {
  const datosJugadores = jugadores
    .filter((jugador) => jugador.equipoId === equipoId)
    .slice()
    .sort(
      (a, b) =>
        b.puntos - a.puntos ||
        a.numero - b.numero ||
        a.nombre.localeCompare(b.nombre, 'es'),
    );
  const datos = [
    ...datosJugadores.map((jugador) => ({
      id: jugador.jugadorId,
      etiqueta: `#${jugador.numero} ${jugador.nombre}`,
      puntos: jugador.puntos,
    })),
    ...(puntosSinAsignar > 0
      ? [{
          id: 'sin-asignar',
          etiqueta: 'Sin asignar',
          puntos: puntosSinAsignar,
        }]
      : []),
  ].sort((a, b) => b.puntos - a.puntos);
  const escala = calcularEscalaEje(datos.map((jugador) => jugador.puntos));
  const maximo = escala.maximo;
  return (
    <svg
      ref={svgRef}
      className="resumen-grafico-svg resumen-grafico-aporte"
      viewBox={`0 0 900 ${Math.max(210, 45 + datos.length * 34)}`}
      role="img"
      aria-label="Puntos aportados por jugador y sin asignar"
    >
      {escala.ticks.map((tick) => {
        const x = 235 + (tick / maximo) * 650;
        return (
          <g key={tick}>
            <line className="resumen-grafico-rejilla" x1={x} x2={x} y1="18" y2={Math.max(210, 45 + datos.length * 34) - 12} />
            <text x={x} y="14" textAnchor="middle">{tick}</text>
          </g>
        );
      })}
      {datos.map((jugador, indice) => {
        const y = 28 + indice * 34;
        const ancho = (jugador.puntos / maximo) * 650;
        return (
          <g key={jugador.id}>
            <text x="12" y={y + 16}>{jugador.etiqueta}</text>
            <rect x="235" y={y} width={ancho} height="22" rx="4" fill={color} />
            <text x={245 + ancho} y={y + 16}>{jugador.puntos}</text>
          </g>
        );
      })}
    </svg>
  );
}

export function GraficosResumen({
  partido,
  eventos,
  reloj,
  segmento,
  parciales,
  equipos,
  jugadores,
  colores,
  periodosRegulares,
  nombreArchivoBase,
}: GraficosResumenProps) {
  const [modoSerie, setModoSerie] = useState<'diferencia' | 'acumulado'>('diferencia');
  const [equipoAporte, setEquipoAporte] = useState(partido.equipos[0].id);
  const [puntoActivo, setPuntoActivo] = useState<string | null>(null);
  const [errorExportacion, setErrorExportacion] = useState<string | null>(null);
  const serieRef = useRef<SVGSVGElement>(null);
  const parcialesRef = useRef<SVGSVGElement>(null);
  const comparativaRef = useRef<SVGSVGElement>(null);
  const aporteRef = useRef<SVGSVGElement>(null);

  const serie = useMemo(
    () =>
      extenderSerieHastaActualidad(
        serieMarcador(partido, eventos, {
          ...reloj,
          ahora: reloj.corriendo ? reloj.ahora : 0,
        }),
      ),
    [partido, eventos, reloj],
  );
  const nombrePeriodo = (periodo: number) =>
    periodo <= periodosRegulares ? `Q${periodo}` : `PR${periodo - periodosRegulares}`;

  const descargar = (
    ref: RefObject<SVGSVGElement | null>,
    nombre: string,
  ) => {
    if (!ref.current) return;
    setErrorExportacion(null);
    void descargarSVGComoPNG(ref.current, nombre, ESTILOS_PNG).catch((causa: unknown) =>
      setErrorExportacion(
        causa instanceof Error ? causa.message : 'No se pudo exportar la imagen.',
      ),
    );
  };
  const localId = partido.equipos[0].id;
  const rivalId = partido.equipos[1].id;

  return (
    <section className="resumen-seccion resumen-graficos">
      <article className="resumen-grafico">
        <div className="resumen-seccion-titulo">
          <h2>Evolución del marcador</h2>
          <label className="resumen-switch resumen-controles">
            <input
              type="checkbox"
              checked={modoSerie === 'acumulado'}
              onChange={(evento) =>
                setModoSerie(evento.currentTarget.checked ? 'acumulado' : 'diferencia')
              }
            />
            Puntos acumulados
          </label>
          <button
            type="button"
            className="resumen-btn resumen-controles"
            onClick={() => descargar(serieRef, `${nombreArchivoBase}-evolucion`)}
          >
            Descargar imagen (PNG)
          </button>
        </div>
        <SerieMarcadorGrafico
          serie={serie}
          segmento={segmento}
          colores={{ [localId]: colores[localId] ?? '#2563eb', [rivalId]: colores[rivalId] ?? '#dc2626' }}
          modo={modoSerie}
          localId={localId}
          rivalId={rivalId}
          svgRef={serieRef}
          periodosRegulares={periodosRegulares}
          alHover={setPuntoActivo}
        />
        <p className="resumen-leyenda-grafico" aria-live="polite">
          {puntoActivo ?? (modoSerie === 'diferencia' ? 'Diferencia: Local − Rival' : `${partido.equipos[0].nombre} (línea sólida) · ${partido.equipos[1].nombre} (línea discontinua)`)}
        </p>
        {errorExportacion && <p className="resumen-error-exportacion" role="alert">{errorExportacion}</p>}
      </article>

      <SvgPanel
        titulo="Parciales por período"
        nombre={`${nombreArchivoBase}-parciales`}
        svgRef={parcialesRef}
        error={errorExportacion}
        descargar={descargar}
      >
        <GraficoParciales
          parciales={parciales}
          localId={localId}
          rivalId={rivalId}
          localNombre={partido.equipos[0].nombre}
          rivalNombre={partido.equipos[1].nombre}
          colores={colores}
          svgRef={parcialesRef}
        />
      </SvgPanel>

      <SvgPanel
        titulo="Comparativa de equipos"
        nombre={`${nombreArchivoBase}-comparativa`}
        svgRef={comparativaRef}
        error={errorExportacion}
        descargar={descargar}
      >
        <GraficoComparativa equipos={equipos} colores={colores} svgRef={comparativaRef} />
      </SvgPanel>

      <SvgPanel
        titulo="Aporte de puntos por jugador"
        nombre={`${nombreArchivoBase}-puntos-jugadores`}
        svgRef={aporteRef}
        error={errorExportacion}
        descargar={descargar}
      >
        <label className="resumen-switch resumen-controles">
          Equipo
          <select
            value={equipoAporte}
            onChange={(evento) => setEquipoAporte(evento.currentTarget.value)}
          >
            {partido.equipos.map((equipo) => (
              <option key={equipo.id} value={equipo.id}>{equipo.nombre}</option>
            ))}
          </select>
        </label>
        <GraficoAporte
          jugadores={jugadores}
          equipoId={equipoAporte}
          puntosSinAsignar={
            equipos.find((equipo) => equipo.equipoId === equipoAporte)
              ?.puntosSinAsignar ?? 0
          }
          color={colores[equipoAporte] ?? '#2563eb'}
          svgRef={aporteRef}
        />
      </SvgPanel>
      <span className="resumen-lectura-oculta">{serie.limitesPeriodos.map((limite) => `${nombrePeriodo(limite.periodo)} `).join('')}</span>
    </section>
  );
}
