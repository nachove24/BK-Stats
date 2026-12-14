import { useMemo, useRef, useState } from 'react';
import type { SegmentoResumen } from '../dominio/resumen.ts';
import { obtenerRestanteMs, type Reloj } from '../dominio/reloj.ts';
import {
  posicionMarcador,
  tirosPorZona,
  type TiroDeZona,
} from '../dominio/tiros.ts';
import { ZONAS_CANCHA } from '../dominio/zonas.ts';
import type { Partido } from '../dominio/tipos.ts';
import type { Evento } from '../dominio/tipos.ts';
import {
  escalaColorPorcentaje,
  obtenerZonaGrafica,
  obtenerZonasMapa,
} from '../util/mapaTiros.ts';
import { DibujoCancha } from './DibujoCancha.tsx';
import { descargarSVGComoPNG } from '../util/exportacionImagen.ts';

type FiltroEquipo = 'ambos' | string;
type VistaMapa = 'marcadores' | 'zonas';
type CanchaMapa = 'media' | 'completa';

interface MapaTirosProps {
  partido: Partido;
  eventos: readonly Evento[];
  segmento: SegmentoResumen;
  reloj: Reloj;
  ahora: number;
  colores: Record<string, string>;
  etiquetaSegmento: string;
  onRevisarIncompatibles?: () => void;
  nombreArchivoBase: string;
}

function relojEtiqueta(relojMs: number): string {
  const segundosTotales = Math.floor(Math.max(0, relojMs) / 1000);
  return `${String(Math.floor(segundosTotales / 60)).padStart(2, '0')}:${String(
    segundosTotales % 60,
  ).padStart(2, '0')}`;
}

function resultadoEtiqueta(tiro: TiroDeZona): string {
  if (tiro.convertido === null) return 'Pendiente';
  return tiro.convertido ? 'Convertido' : 'Errado';
}

function idZonaVisible(tiro: TiroDeZona, normalizada: boolean): string | null {
  if (!tiro.zonaId) return null;
  if (!normalizada) return tiro.zonaId;
  const zona = ZONAS_CANCHA.find((actual) => actual.id === tiro.zonaId);
  return zona ? `izq-${zona.zonaCanonica}` : null;
}

export function MapaTiros({
  partido,
  eventos,
  segmento,
  reloj,
  ahora,
  colores,
  etiquetaSegmento,
  onRevisarIncompatibles,
  nombreArchivoBase,
}: MapaTirosProps) {
  const [equipoFiltro, setEquipoFiltro] = useState<FiltroEquipo>('ambos');
  const [jugadorFiltro, setJugadorFiltro] = useState('');
  const [tipoTiro, setTipoTiro] = useState<'todos' | 'dos' | 'tres'>('todos');
  const [resultado, setResultado] = useState<
    'todos' | 'convertidos' | 'errados'
  >('todos');
  const [vista, setVista] = useState<VistaMapa>('marcadores');
  const [canchaElegida, setCanchaElegida] = useState<CanchaMapa | null>(null);
  const [tiroSeleccionado, setTiroSeleccionado] = useState<string | null>(null);
  const [zonaSeleccionada, setZonaSeleccionada] = useState<string | null>(null);
  const [errorExportacion, setErrorExportacion] = useState<string | null>(null);
  const mapaRef = useRef<SVGSVGElement>(null);

  const normalizada =
    canchaElegida === null
      ? equipoFiltro !== 'ambos'
      : canchaElegida === 'media';
  const restanteActualMs = obtenerRestanteMs(reloj, ahora);
  const eventosVisibles = useMemo(
    () =>
      eventos.filter((evento) => {
        if (segmento.tipo === 'periodo' && evento.periodo !== segmento.periodo) {
          return false;
        }
        if (
          segmento.tipo === 'mitad' &&
          (segmento.mitad === 1
            ? evento.periodo > 2
            : evento.periodo < 3 || evento.periodo > 4)
        ) {
          return false;
        }
        if (evento.periodo < reloj.periodo) return true;
        return (
          evento.periodo === reloj.periodo &&
          evento.relojMs >= restanteActualMs
        );
      }),
    [eventos, segmento, reloj.periodo, restanteActualMs],
  );
  const equipoSeleccionado =
    equipoFiltro === 'ambos' ? undefined : equipoFiltro;
  const tiros = useMemo(
    () =>
      tirosPorZona(partido, eventosVisibles, {
        equipoId: equipoSeleccionado,
        jugadorId: equipoFiltro === 'ambos' ? undefined : jugadorFiltro || undefined,
        tipo: tipoTiro,
        resultado,
      }),
    [
      partido,
      eventosVisibles,
      equipoSeleccionado,
      equipoFiltro,
      jugadorFiltro,
      tipoTiro,
      resultado,
    ],
  );
  const zonas = useMemo(
    () =>
      obtenerZonasMapa(
        normalizada ? tiros.porZonaNormalizada : tiros.porZona,
        normalizada,
      ),
    [normalizada, tiros.porZona, tiros.porZonaNormalizada],
  );
  const marcadores = useMemo(
    () =>
      vista !== 'marcadores'
        ? []
        : tiros.tiros.flatMap((tiro) => {
            const zona = idZonaVisible(tiro, normalizada);
            return zona
              ? [{ tiro, posicion: posicionMarcador(tiro.eventoId, zona) }]
              : [];
          }),
    [vista, tiros.tiros, normalizada],
  );
  const tiroActivo = tiros.tiros.find((tiro) => tiro.eventoId === tiroSeleccionado);
  const zonaActiva = zonas.find((zona) => zona.id === zonaSeleccionada);
  const jugadoresDelEquipo =
    equipoSeleccionado === undefined
      ? []
      : partido.jugadores
          .filter((jugador) => jugador.equipoId === equipoSeleccionado)
          .slice()
          .sort((a, b) => a.numero - b.numero || a.nombre.localeCompare(b.nombre, 'es'));
  const tituloPNG = `${partido.equipos[0].nombre} vs ${partido.equipos[1].nombre} · ${
    equipoFiltro === 'ambos'
      ? 'Ambos equipos'
      : partido.equipos.find((equipo) => equipo.id === equipoFiltro)?.nombre ?? ''
  }${jugadorFiltro ? ` · ${partido.jugadores.find((jugador) => jugador.id === jugadorFiltro)?.nombre ?? ''}` : ''} · ${etiquetaSegmento}`;
  const canchaCompleta = !normalizada;
  const totalIntentos = tiros.totales.intentos;

  const cambiarEquipo = (nuevo: FiltroEquipo) => {
    setEquipoFiltro(nuevo);
    setJugadorFiltro('');
    setCanchaElegida(null);
    setTiroSeleccionado(null);
    setZonaSeleccionada(null);
  };

  const cambiarCancha = (nueva: CanchaMapa) => {
    setCanchaElegida(nueva);
    setZonaSeleccionada(null);
    setTiroSeleccionado(null);
  };

  const descargarMapa = () => {
    if (!mapaRef.current) return;
    setErrorExportacion(null);
    void descargarSVGComoPNG(
      mapaRef.current,
      `${nombreArchivoBase}-mapa-tiros`,
      `
        text { font-family: Arial, sans-serif; fill: #0f172a; font-size: 15px; }
        .cancha-lineas { fill: none; stroke: #f8fafc; stroke-width: 2; }
        .mapa-zona { stroke: #475569; stroke-width: 1.5; }
        .mapa-zona-etiqueta { fill: #0f172a; stroke: #fff; stroke-width: 3px; paint-order: stroke; font-size: 12px; font-weight: 850; }
        .mapa-marcador-fallado { stroke: #fff; stroke-width: 3; }
      `,
    ).catch((causa: unknown) =>
      setErrorExportacion(
        causa instanceof Error ? causa.message : 'No se pudo exportar la imagen.',
      ),
    );
  };

  const ancho = canchaCompleta ? 900 : 450;
  const viewBox = `0 0 ${ancho} 490`;

  return (
    <section className="resumen-seccion resumen-mapa-tiros">
      <h2>Mapa de tiros</h2>
      <details className="resumen-filtros-mapa" open>
        <summary>Filtros del mapa</summary>
        <div className="resumen-controles resumen-mapa-filtros">
          <label>
            Equipo
            <select
              value={equipoFiltro}
              onChange={(evento) => cambiarEquipo(evento.currentTarget.value)}
            >
              <option value="ambos">Ambos</option>
              {partido.equipos.map((equipo) => (
                <option key={equipo.id} value={equipo.id}>{equipo.nombre}</option>
              ))}
            </select>
          </label>
          <label>
            Jugador
            <select
              value={jugadorFiltro}
              disabled={equipoFiltro === 'ambos'}
              onChange={(evento) => setJugadorFiltro(evento.currentTarget.value)}
            >
              <option value="">Todos</option>
              {jugadoresDelEquipo.map((jugador) => (
                <option key={jugador.id} value={jugador.id}>
                  #{jugador.numero} {jugador.nombre}
                </option>
              ))}
            </select>
          </label>
          <label>
            Tipo de tiro
            <select
              value={tipoTiro}
              onChange={(evento) =>
                setTipoTiro(evento.currentTarget.value as typeof tipoTiro)
              }
            >
              <option value="todos">Todos</option>
              <option value="dos">2 puntos</option>
              <option value="tres">3 puntos</option>
            </select>
          </label>
          <label>
            Resultado
            <select
              value={resultado}
              onChange={(evento) =>
                setResultado(evento.currentTarget.value as typeof resultado)
              }
            >
              <option value="todos">Todos</option>
              <option value="convertidos">Convertidos</option>
              <option value="errados">Errados</option>
            </select>
          </label>
          <label>
            Vista
            <select
              value={vista}
              onChange={(evento) => setVista(evento.currentTarget.value as VistaMapa)}
            >
              <option value="marcadores">Marcadores</option>
              <option value="zonas">Zonas (%)</option>
            </select>
          </label>
          <label>
            Cancha
            <select
              value={normalizada ? 'media' : 'completa'}
              onChange={(evento) =>
                cambiarCancha(evento.currentTarget.value as CanchaMapa)
              }
            >
              <option value="media">Media cancha normalizada</option>
              <option value="completa">Cancha completa</option>
            </select>
          </label>
        </div>
      </details>

      <div className="resumen-mapa-acciones resumen-controles">
        <button type="button" className="resumen-btn" onClick={descargarMapa}>
          Descargar imagen (PNG)
        </button>
      </div>
      {errorExportacion && <p className="resumen-error-exportacion" role="alert">{errorExportacion}</p>}

      <div className="resumen-mapa-cancha">
        <DibujoCancha
          className={`resumen-mapa-svg ${canchaCompleta ? 'resumen-mapa-svg-completa' : 'resumen-mapa-svg-media'}`}
          viewBox={viewBox}
          ariaLabel={vista === 'marcadores' ? 'Mapa de marcadores de tiro' : 'Mapa de porcentajes por zona'}
          role="group"
          zonas={
            <>
            <rect x="0" y="0" width={ancho} height="420" fill="#166534" />
            {vista === 'zonas'
              ? zonas.map((actual) => {
                  const zona = obtenerZonaGrafica(actual.zonaId, normalizada);
                  if (!zona) return null;
                  return (
                    <g key={actual.id}>
                      <path
                        d={zona.forma}
                        transform={zona.espejo ? 'translate(900 0) scale(-1 1)' : undefined}
                        className="mapa-zona"
                        fill={escalaColorPorcentaje(
                          actual.estadistica.porcentaje,
                          actual.estadistica.intentos,
                        )}
                        tabIndex={0}
                        role="button"
                        aria-label={`${actual.etiqueta}: ${actual.estadistica.convertidos}/${actual.estadistica.intentos}, ${actual.estadistica.porcentaje.toFixed(1)} por ciento`}
                        onClick={() => setZonaSeleccionada(actual.id)}
                        onKeyDown={(evento) => {
                          if (evento.key === 'Enter' || evento.key === ' ') {
                            evento.preventDefault();
                            setZonaSeleccionada(actual.id);
                          }
                        }}
                      >
                        <title>{`${actual.estadistica.convertidos}/${actual.estadistica.intentos} · ${actual.estadistica.porcentaje.toFixed(1)}%`}</title>
                      </path>
                      <text
                        className="mapa-zona-etiqueta"
                        x={zona.referencia.x}
                        y={zona.referencia.y}
                        textAnchor="middle"
                      >
                        {actual.estadistica.convertidos}/{actual.estadistica.intentos}
                        {' '}{actual.estadistica.porcentaje.toFixed(0)}%
                      </text>
                    </g>
                  );
                })
              : ZONAS_CANCHA.map((zona) => (
                  <path
                    key={zona.id}
                    d={zona.forma}
                    transform={zona.espejo ? 'translate(900 0) scale(-1 1)' : undefined}
                    fill="transparent"
                    stroke="#cbd5e1"
                    strokeOpacity=".22"
                    strokeWidth="1"
                    aria-hidden="true"
                  />
                ))}
            </>
          }
        >
          <g className="mapa-titulo-svg">
            <text
              x={ancho / 2}
              y="442"
              textAnchor="middle"
              textLength={ancho - 18}
              lengthAdjust="spacingAndGlyphs"
            >
              {tituloPNG}
            </text>
            {vista === 'zonas' ? (
              <>
                <defs>
                  <linearGradient id="escala-porcentaje-zona">
                    <stop offset="0%" stopColor="#dc2626" />
                    <stop offset="50%" stopColor="#f59e0b" />
                    <stop offset="100%" stopColor="#16a34a" />
                  </linearGradient>
                </defs>
                <text x={ancho / 2 - 155} y="468">0%</text>
                <rect
                  x={ancho / 2 - 125}
                  y="453"
                  width="220"
                  height="18"
                  fill="url(#escala-porcentaje-zona)"
                />
                <text x={ancho / 2 + 100} y="468">100%</text>
                <text x={ancho / 2} y="478" textAnchor="middle">
                  Zonas sin tiros: gris
                </text>
              </>
            ) : (
              <>
                <circle cx={ancho / 2 - 100} cy="461" r="7" fill="#334155" />
                <text x={ancho / 2 - 87} y="466">Convertido</text>
                <path
                  d={`M${ancho / 2 + 18} 454 l14 14 m0 -14 l-14 14`}
                  stroke="#334155"
                  strokeWidth="3"
                />
                <text x={ancho / 2 + 39} y="466">Errado</text>
                <rect
                  x={ancho / 2 - 100}
                  y="474"
                  width="10"
                  height="10"
                  fill={colores[partido.equipos[0].id] ?? '#2563eb'}
                />
                <text
                  x={ancho / 2 - 84}
                  y="484"
                  textLength={Math.min(100, ancho / 3)}
                  lengthAdjust="spacingAndGlyphs"
                >
                  {partido.equipos[0].nombre}
                </text>
                <rect
                  x={ancho / 2 + 25}
                  y="474"
                  width="10"
                  height="10"
                  fill={colores[partido.equipos[1].id] ?? '#dc2626'}
                />
                <text
                  x={ancho / 2 + 41}
                  y="484"
                  textLength={Math.min(100, ancho / 3)}
                  lengthAdjust="spacingAndGlyphs"
                >
                  {partido.equipos[1].nombre}
                </text>
              </>
            )}
          </g>
          {marcadores.map(({ tiro, posicion }) => {
              const color = colores[tiro.equipoId] ?? '#334155';
              const convertido = tiro.convertido === true;
              return (
                <g
                  key={tiro.eventoId}
                  role="button"
                  tabIndex={0}
                  className="mapa-marcador"
                  aria-label={`${resultadoEtiqueta(tiro)} · ${partido.jugadores.find((jugador) => jugador.id === tiro.jugadorId)?.nombre ?? 'Sin jugador'}`}
                  onClick={() => setTiroSeleccionado(tiro.eventoId)}
                  onKeyDown={(evento) => {
                    if (evento.key === 'Enter' || evento.key === ' ') {
                      evento.preventDefault();
                      setTiroSeleccionado(tiro.eventoId);
                    }
                  }}
                >
                  {convertido ? (
                    <circle
                      cx={posicion.x}
                      cy={posicion.y}
                      r="7"
                      fill={color}
                      stroke="#fff"
                      strokeWidth="2"
                    />
                  ) : tiro.convertido === false ? (
                    <path
                      className="mapa-marcador-fallado"
                      d={`M${posicion.x - 6} ${posicion.y - 6} l12 12 m0 -12 l-12 12`}
                      stroke={color}
                    />
                  ) : (
                    <circle
                      cx={posicion.x}
                      cy={posicion.y}
                      r="6"
                      fill="#fff"
                      stroke={color}
                      strokeWidth="2"
                      strokeDasharray="2 2"
                    />
                  )}
                  <title>{resultadoEtiqueta(tiro)}</title>
                </g>
              );
          })}
        </DibujoCancha>
        {vista === 'zonas' && (
          <div className="resumen-leyenda-escala" aria-label="Escala de porcentaje">
            <span>0%</span>
            <div />
            <span>50%</span>
            <div />
            <span>100%</span>
            <span>Sin tiros: gris</span>
          </div>
        )}
      </div>

      <div className="resumen-tabla-scroll">
        <table className="resumen-tabla resumen-tabla-zonas">
          <thead>
            <tr>
              <th scope="col">Zona</th>
              <th scope="col">Intentos</th>
              <th scope="col">Convertidos</th>
              <th scope="col">%</th>
              <th scope="col">Puntos por tiro</th>
            </tr>
          </thead>
          <tbody>
            {zonas.map((actual) => (
              <tr
                key={actual.id}
                className={zonaSeleccionada === actual.id ? 'seleccionada' : undefined}
                onClick={() => setZonaSeleccionada(actual.id)}
              >
                <th scope="row">{actual.etiqueta}</th>
                <td>{actual.estadistica.intentos}</td>
                <td>{actual.estadistica.convertidos}</td>
                <td>{actual.estadistica.porcentaje.toFixed(1).replace('.', ',')}%</td>
                <td>{actual.estadistica.puntosPorTiro.toFixed(2).replace('.', ',')}</td>
              </tr>
            ))}
            <tr className="resumen-fila-total">
              <th scope="row">TOTAL</th>
              <td>{tiros.totales.intentos}</td>
              <td>{tiros.totales.convertidos}</td>
              <td>{tiros.totales.porcentaje.toFixed(1).replace('.', ',')}%</td>
              <td>
                {tiros.totales.intentos
                  ? (tiros.totales.puntos / tiros.totales.intentos).toFixed(2).replace('.', ',')
                  : '0,00'}
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <div className="resumen-avisos-tiros" role="status">
        <span>{tiros.sinZona.intentos} tiros sin zona registrada</span>
        <span>{tiros.pendientes} tiros pendientes</span>
        <span>{tiros.inconsistencias.length} tiros con zona incompatible con su tipo</span>
        {tiros.inconsistencias.length > 0 && onRevisarIncompatibles && (
          <button type="button" className="resumen-btn resumen-controles" onClick={onRevisarIncompatibles}>
            Revisar eventos
          </button>
        )}
      </div>

      {tiroActivo && (
        <aside className="resumen-ficha-tiro" aria-live="polite">
          <button
            type="button"
            className="resumen-ficha-cerrar"
            aria-label="Cerrar ficha del tiro"
            onClick={() => setTiroSeleccionado(null)}
          >
            ×
          </button>
          <strong>
            {tiroActivo.jugadorId
              ? `#${partido.jugadores.find((jugador) => jugador.id === tiroActivo.jugadorId)?.numero ?? ''} ${partido.jugadores.find((jugador) => jugador.id === tiroActivo.jugadorId)?.nombre ?? 'Jugador'}`
              : 'Sin jugador'}
          </strong>
          <span>
            {tiroActivo.periodo <= partido.periodos
              ? `Q${tiroActivo.periodo}`
              : `PR${tiroActivo.periodo - partido.periodos}`} {relojEtiqueta(tiroActivo.relojMs)}
          </span>
          <span>{tiroActivo.tipo === 'dos' ? '2 puntos' : '3 puntos'} · {resultadoEtiqueta(tiroActivo)}</span>
          {tiroActivo.asistenteId && (
            <span>
              Asistencia: {partido.jugadores.find((jugador) => jugador.id === tiroActivo.asistenteId)?.nombre ?? '—'}
            </span>
          )}
        </aside>
      )}
      {zonaActiva && (
        <aside className="resumen-ficha-tiro" aria-live="polite">
          <button
            type="button"
            className="resumen-ficha-cerrar"
            aria-label="Cerrar ficha de zona"
            onClick={() => setZonaSeleccionada(null)}
          >
            ×
          </button>
          <strong>{zonaActiva.etiqueta}</strong>
          <span>Intentos: {zonaActiva.estadistica.intentos}</span>
          <span>Convertidos: {zonaActiva.estadistica.convertidos}</span>
          <span>{zonaActiva.estadistica.porcentaje.toFixed(1).replace('.', ',')}%</span>
          <span>{zonaActiva.estadistica.puntosPorTiro.toFixed(2).replace('.', ',')} puntos por tiro</span>
        </aside>
      )}
      <span className="resumen-lectura-oculta">
        {totalIntentos} intentos · {canchaCompleta ? 'Cancha completa' : 'Media cancha normalizada'}
      </span>
    </section>
  );
}
