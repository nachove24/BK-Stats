import { useEffect, useMemo, useReducer, useState } from 'react';
import {
  calcularResumenSegmento,
  listarSegmentosDisponibles,
  type EquipoResumenSegmento,
  type JugadorResumenSegmento,
} from '../dominio/resumen.ts';
import {
  obtenerRestanteMs,
  type Reloj,
} from '../dominio/reloj.ts';
import type { DocumentoPartidoV1 } from '../persistencia/RepositorioPartidos.ts';
import { useTiendaPartido } from '../estado/tiendaPartido.ts';
import {
  crearCSVCompleto,
  crearCSVResumen,
  crearTextoResumen,
  etiquetaSegmentoResumen,
  formatearMinutosResumen,
  formatearPorcentajeResumen,
  nombreArchivoResumen,
  nombreArchivoResumenCompleto,
  ordenarJugadoresResumen,
  type ColumnaOrdenJugador,
  type ParcialResumen,
} from '../util/resumen.ts';
import { etiquetaPeriodo, formatearRelojMs } from '../util/formato.ts';
import { ResumenEquipos } from './ResumenEquipos.tsx';
import { MapaTiros } from './MapaTiros.tsx';
import { GraficosResumen } from './GraficosResumen.tsx';
import {
  ESTADO_PESTANAS_RESUMEN_INICIAL,
  reducirPestanasResumen,
  type PestanaResumen,
} from '../util/pestanasResumen.ts';

interface PantallaResumenProps {
  documento?: DocumentoPartidoV1;
  onVolver: () => void;
  onEditar?: (soloPendientes: boolean, soloTirosIncompatibles?: boolean) => void;
}

interface ColumnaTabla {
  id: ColumnaOrdenJugador;
  titulo: string;
  avanzada?: boolean;
  valor: (jugador: JugadorResumenSegmento) => string | number;
}

const COLUMNAS: ColumnaTabla[] = [
  { id: 'numero', titulo: '#', valor: (jugador) => jugador.numero },
  { id: 'nombre', titulo: 'Jugador', valor: (jugador) => jugador.nombre },
  {
    id: 'minutosMs',
    titulo: 'MIN',
    valor: (jugador) => formatearMinutosResumen(jugador.minutosMs),
  },
  { id: 'puntos', titulo: 'PTS', valor: (jugador) => jugador.puntos },
  {
    id: 'tirosCampo',
    titulo: 'TC',
    valor: (jugador) =>
      `${jugador.tirosCampo.convertidos}/${jugador.tirosCampo.intentos}`,
  },
  {
    id: 'porcentajeTc',
    titulo: '%TC',
    avanzada: true,
    valor: (jugador) => `${formatearPorcentajeResumen(jugador.tirosCampo.porcentaje)}%`,
  },
  {
    id: 'tiros3',
    titulo: '3P',
    valor: (jugador) => `${jugador.tiros3.convertidos}/${jugador.tiros3.intentos}`,
  },
  {
    id: 'porcentaje3',
    titulo: '%3P',
    avanzada: true,
    valor: (jugador) => `${formatearPorcentajeResumen(jugador.tiros3.porcentaje)}%`,
  },
  {
    id: 'tirosLibres',
    titulo: 'TL',
    valor: (jugador) =>
      `${jugador.tirosLibres.convertidos}/${jugador.tirosLibres.intentos}`,
  },
  {
    id: 'porcentajeTl',
    titulo: '%TL',
    avanzada: true,
    valor: (jugador) =>
      `${formatearPorcentajeResumen(jugador.tirosLibres.porcentaje)}%`,
  },
  {
    id: 'rebotes',
    titulo: 'REB O/D/T',
    valor: (jugador) =>
      `${jugador.rebotes.ofensivos}/${jugador.rebotes.defensivos}/${jugador.rebotes.total}`,
  },
  { id: 'asistencias', titulo: 'AST', valor: (jugador) => jugador.asistencias },
  { id: 'robos', titulo: 'ROB', valor: (jugador) => jugador.robos },
  { id: 'tapones', titulo: 'TAP', valor: (jugador) => jugador.tapones },
  { id: 'perdidas', titulo: 'PER', valor: (jugador) => jugador.perdidas },
  {
    id: 'faltasCometidas',
    titulo: 'F',
    valor: (jugador) => jugador.faltasCometidas,
  },
  {
    id: 'masMenos',
    titulo: '+/-',
    valor: (jugador) => jugador.masMenos,
  },
  {
    id: 'efgPorcentaje',
    titulo: 'eFG%',
    avanzada: true,
    valor: (jugador) => `${formatearPorcentajeResumen(jugador.efgPorcentaje)}%`,
  },
  {
    id: 'tsPorcentaje',
    titulo: 'TS%',
    avanzada: true,
    valor: (jugador) => `${formatearPorcentajeResumen(jugador.tsPorcentaje)}%`,
  },
];

function descargarCSV(nombre: string, contenido: string): void {
  const archivo = new Blob([contenido], {
    type: 'text/csv;charset=utf-8',
  });
  const url = URL.createObjectURL(archivo);
  const enlace = document.createElement('a');
  enlace.href = url;
  enlace.download = nombre;
  document.body.appendChild(enlace);
  enlace.click();
  enlace.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1_000);
}

function estadoRelojResumen(
  relojActivo: Reloj,
  documento: DocumentoPartidoV1 | undefined,
  ahora: number,
): Reloj {
  if (documento) {
    return {
      config: documento.reloj.config,
      periodo: documento.reloj.periodo,
      restanteBaseMs: documento.reloj.restanteMs,
      corriendo: false,
      instanteInicioMs: null,
    };
  }

  return {
    ...relojActivo,
    restanteBaseMs: obtenerRestanteMs(relojActivo, ahora),
    corriendo: false,
    instanteInicioMs: null,
  };
}

function formatearPuntaje(
  equipoId: string,
  marcador: Record<string, number>,
): number {
  return marcador[equipoId] ?? 0;
}

interface TablaEquipoProps {
  equipo: EquipoResumenSegmento;
  jugadores: JugadorResumenSegmento[];
  avanzadas: boolean;
  columnaOrden: ColumnaOrdenJugador;
  direccion: 'asc' | 'desc';
  onOrdenar: (columna: ColumnaOrdenJugador) => void;
}

function valorTotalColumna(
  equipo: EquipoResumenSegmento,
  columna: ColumnaOrdenJugador,
): string | number {
  switch (columna) {
    case 'numero':
      return '';
    case 'nombre':
      return 'TOTAL';
    case 'minutosMs':
      return formatearMinutosResumen(equipo.minutosMs);
    case 'puntos':
      return equipo.puntos;
    case 'tirosCampo':
      return `${equipo.tirosCampo.convertidos}/${equipo.tirosCampo.intentos}`;
    case 'porcentajeTc':
      return `${formatearPorcentajeResumen(equipo.tirosCampo.porcentaje)}%`;
    case 'tiros3':
      return `${equipo.tiros3.convertidos}/${equipo.tiros3.intentos}`;
    case 'porcentaje3':
      return `${formatearPorcentajeResumen(equipo.tiros3.porcentaje)}%`;
    case 'tirosLibres':
      return `${equipo.tirosLibres.convertidos}/${equipo.tirosLibres.intentos}`;
    case 'porcentajeTl':
      return `${formatearPorcentajeResumen(equipo.tirosLibres.porcentaje)}%`;
    case 'rebotes':
      return `${equipo.rebotes.ofensivos}/${equipo.rebotes.defensivos}/${equipo.rebotes.total}`;
    case 'asistencias':
      return equipo.asistencias;
    case 'robos':
      return equipo.robos;
    case 'tapones':
      return equipo.tapones;
    case 'perdidas':
      return equipo.perdidas;
    case 'faltasCometidas':
      return equipo.faltasCometidas;
    case 'efgPorcentaje':
      return `${formatearPorcentajeResumen(equipo.efgPorcentaje)}%`;
    case 'tsPorcentaje':
      return `${formatearPorcentajeResumen(equipo.tsPorcentaje)}%`;
    case 'masMenos':
      return equipo.masMenos;
  }
}

function valorSinAsignarColumna(
  columna: ColumnaOrdenJugador,
  puntosSinAsignar: number,
): string | number {
  switch (columna) {
    case 'numero':
      return '';
    case 'nombre':
      return 'Sin asignar (equipo)';
    case 'minutosMs':
      return '00:00';
    case 'puntos':
      return puntosSinAsignar;
    case 'tirosCampo':
    case 'tiros3':
    case 'tirosLibres':
      return '0/0';
    case 'porcentajeTc':
    case 'porcentaje3':
    case 'porcentajeTl':
    case 'efgPorcentaje':
    case 'tsPorcentaje':
      return '0,0%';
    case 'rebotes':
      return '0/0/0';
    default:
      return 0;
  }
}

function TablaEquipo({
  equipo,
  jugadores,
  avanzadas,
  columnaOrden,
  direccion,
  onOrdenar,
}: TablaEquipoProps) {
  const ordenados = ordenarJugadoresResumen(
    jugadores,
    columnaOrden,
    direccion,
  );
  const columnas = COLUMNAS.filter(
    (columna) => avanzadas || !columna.avanzada,
  );

  return (
    <>
      <div className="resumen-tabla-scroll" role="region" aria-label={`Box score ${equipo.nombre}`} tabIndex={0}>
        <table className="resumen-tabla">
          <thead>
            <tr>
              {columnas.map((columna) => (
                <th
                  key={columna.id}
                  scope="col"
                  aria-sort={
                    columnaOrden === columna.id
                      ? direccion === 'asc'
                        ? 'ascending'
                        : 'descending'
                      : 'none'
                  }
                >
                  <button
                    type="button"
                    className="resumen-orden"
                    onClick={() => onOrdenar(columna.id)}
                    title={`Ordenar por ${columna.titulo}`}
                  >
                    {columna.titulo}
                    {columnaOrden === columna.id
                      ? direccion === 'asc'
                        ? ' ▲'
                        : ' ▼'
                      : ''}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {ordenados.map((jugador) => (
              <tr
                key={jugador.jugadorId}
                className={jugador.minutosMs === 0 ? 'resumen-jugador-sin-minutos' : ''}
              >
                {columnas.map((columna) => (
                  <td
                    key={columna.id}
                    className={
                      columna.id === 'numero'
                        ? 'resumen-col-numero'
                        : columna.id === 'nombre'
                          ? 'resumen-col-nombre'
                          : undefined
                    }
                  >
                    {columna.valor(jugador)}
                  </td>
                ))}
              </tr>
            ))}
            {equipo.puntosSinAsignar > 0 && (
              <tr className="resumen-fila-sin-asignar">
                {columnas.map((columna) => (
                  <td
                    key={columna.id}
                    className={
                      columna.id === 'numero'
                        ? 'resumen-col-numero'
                        : columna.id === 'nombre'
                          ? 'resumen-col-nombre'
                          : undefined
                    }
                  >
                    {valorSinAsignarColumna(columna.id, equipo.puntosSinAsignar)}
                  </td>
                ))}
              </tr>
            )}
            <tr className="resumen-fila-total">
              {columnas.map((columna) => (
                <td
                  key={columna.id}
                  className={
                    columna.id === 'numero'
                      ? 'resumen-col-numero'
                      : columna.id === 'nombre'
                        ? 'resumen-col-nombre'
                        : undefined
                  }
                >
                  {valorTotalColumna(equipo, columna.id)}
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
      {equipo.rebotesEquipo.total > 0 && (
        <p className="resumen-rebotes-equipo">
          Incluye {equipo.rebotesEquipo.total} rebotes de equipo sin jugador:
          {' '}
          {equipo.rebotesEquipo.ofensivos} ofensivos ·{' '}
          {equipo.rebotesEquipo.defensivos} defensivos.
        </p>
      )}
      <dl className="resumen-metricas-equipo">
        <div>
          <dt>Posesiones estimadas</dt>
          <dd>{equipo.posesionesEstimadas.toFixed(1).replace('.', ',')}</dd>
        </div>
        <div>
          <dt>Eficiencia ofensiva</dt>
          <dd>{equipo.eficienciaOfensiva.toFixed(1).replace('.', ',')}</dd>
        </div>
        <div>
          <dt>Eficiencia defensiva</dt>
          <dd>{equipo.eficienciaDefensiva.toFixed(1).replace('.', ',')}</dd>
        </div>
        <div>
          <dt>Puntos del rival</dt>
          <dd>{equipo.puntosRival}</dd>
        </div>
      </dl>
    </>
  );
}

export function PantallaResumen({
  documento,
  onVolver,
  onEditar,
}: PantallaResumenProps) {
  const partidoActivo = useTiendaPartido((estado) => estado.partidoActivo);
  const partidoTienda = useTiendaPartido((estado) => estado.partido);
  const eventosTienda = useTiendaPartido((estado) => estado.eventos);
  const relojTienda = useTiendaPartido((estado) => estado.reloj);
  const coloresTienda = useTiendaPartido((estado) => estado.coloresEquipos);
  const creadoEnTienda = useTiendaPartido(
    (estado) => estado.partidoCreadoEn,
  );
  const [ahora, setAhora] = useState(() => Date.now());
  const esEnVivo = !documento && partidoActivo;
  const [pestanas, navegarPestanas] = useReducer(
    reducirPestanasResumen,
    ESTADO_PESTANAS_RESUMEN_INICIAL,
  );
  const { pestana, segmento: segmentoElegido } = pestanas;
  const [equipoMovil, setEquipoMovil] = useState<'local' | 'rival'>('local');
  const [avanzadas, setAvanzadas] = useState(false);
  const [columnaOrden, setColumnaOrden] =
    useState<ColumnaOrdenJugador>('numero');
  const [direccionOrden, setDireccionOrden] = useState<'asc' | 'desc'>('asc');
  const [copiado, setCopiado] = useState(false);
  const [textoManual, setTextoManual] = useState<string | null>(null);

  const partido = documento?.partido ?? partidoTienda;
  const eventos = documento?.eventos ?? eventosTienda;
  const reloj = useMemo(
    () =>
      documento
        ? estadoRelojResumen(relojTienda, documento, ahora)
        : esEnVivo
          ? relojTienda
          : estadoRelojResumen(relojTienda, undefined, ahora),
    [documento, esEnVivo, relojTienda, ahora],
  );
  const colores =
    documento?.metadataInterfaz.coloresEquipos ?? coloresTienda;
  const estadoFinalizado =
    documento?.estado === 'finalizado' || (!documento && !partidoActivo);
  const fechaCreacion = documento?.creadoEn ?? creadoEnTienda;

  useEffect(() => {
    setAhora(Date.now());
    if (!esEnVivo || !relojTienda.corriendo) return;
    const temporizador = window.setInterval(() => setAhora(Date.now()), 1_000);
    return () => window.clearInterval(temporizador);
  }, [esEnVivo, relojTienda.corriendo]);

  useEffect(() => {
    const manejarEscape = (evento: KeyboardEvent) => {
      if (evento.key !== 'Escape') return;
      evento.preventDefault();
      evento.stopPropagation();
      if (textoManual !== null) {
        setTextoManual(null);
      } else {
        onVolver();
      }
    };
    window.addEventListener('keydown', manejarEscape);
    return () => window.removeEventListener('keydown', manejarEscape);
  }, [onVolver, textoManual]);

  const segmentosDisponibles = useMemo(
    () => {
      const segmentosMotor = listarSegmentosDisponibles(
        partido,
        eventos,
        reloj,
      );
      const periodos = new Set<number>(
        segmentosMotor.flatMap((opcion) =>
          opcion.tipo === 'periodo' ? [opcion.periodo] : [],
        ),
      );
      for (let periodo = 1; periodo <= partido.periodos; periodo += 1) {
        periodos.add(periodo);
      }
      return [
        { tipo: 'partido' as const },
        ...(partido.periodos >= 2
          ? [{ tipo: 'mitad' as const, mitad: 1 as const }]
          : []),
        ...(partido.periodos >= 4
          ? [{ tipo: 'mitad' as const, mitad: 2 as const }]
          : []),
        ...[...periodos]
          .sort((a, b) => a - b)
          .map((periodo) => ({ tipo: 'periodo' as const, periodo })),
      ];
    },
    [partido, eventos, reloj],
  );
  const segmento =
    segmentosDisponibles.find(
      (opcion) =>
        opcion.tipo === 'partido'
          ? segmentoElegido === 'partido'
          : opcion.tipo === 'mitad'
            ? segmentoElegido === `mitad-${opcion.mitad}`
            : segmentoElegido === `periodo-${opcion.periodo}`,
    ) ?? { tipo: 'partido' as const };
  const resumen = useMemo(
    () => calcularResumenSegmento(partido, eventos, segmento, reloj, ahora),
    [partido, eventos, segmento, reloj, ahora],
  );
  const resumenCompleto = useMemo(
    () =>
      segmento.tipo === 'partido'
        ? resumen
        : calcularResumenSegmento(
            partido,
            eventos,
            { tipo: 'partido' },
            reloj,
            ahora,
          ),
    [partido, eventos, reloj, ahora, resumen, segmento],
  );
  const local = partido.equipos[0];
  const rival = partido.equipos[1];
  const etiqueta = etiquetaSegmentoResumen(segmento, partido.periodos);
  const restanteMs = obtenerRestanteMs(reloj, ahora);
  const periodosConEventos = eventos
    .filter((evento) => evento.partidoId === partido.id)
    .map((evento) => evento.periodo);
  const periodoMaximo = Math.max(
    partido.periodos,
    reloj.periodo,
    ...periodosConEventos,
  );
  const parciales: ParcialResumen[] = useMemo(
    () =>
      Array.from({ length: periodoMaximo }, (_, indice) => {
        const periodo = indice + 1;
        const resumenPeriodo = calcularResumenSegmento(
          partido,
          eventos,
          { tipo: 'periodo', periodo },
          reloj,
          ahora,
        );
        return {
          etiqueta: etiquetaPeriodo(periodo, reloj.config.periodosRegulares),
          marcador: resumenPeriodo.marcador,
        };
      }),
    [partido, eventos, reloj, ahora, periodoMaximo],
  );
  const resumenTexto = crearTextoResumen(resumen, parciales, etiqueta);
  const nombreArchivo = nombreArchivoResumen(
    local.nombre,
    rival.nombre,
    segmento,
    new Date(),
    partido.periodos,
  );
  const equiposResumen = resumen.equipos;

  const ordenarPor = (columna: ColumnaOrdenJugador) => {
    if (columna === columnaOrden) {
      setDireccionOrden((direccion) =>
        direccion === 'asc' ? 'desc' : 'asc',
      );
    } else {
      setColumnaOrden(columna);
      setDireccionOrden('asc');
    }
  };

  const exportarVisible = () => {
    descargarCSV(nombreArchivo, crearCSVResumen(resumen));
  };

  const exportarCompleto = () => {
    const segmentos = segmentosDisponibles.map((opcion) => ({
      etiqueta: etiquetaSegmentoResumen(opcion, partido.periodos),
      resumen: calcularResumenSegmento(
        partido,
        eventos,
        opcion,
        reloj,
        ahora,
      ),
    }));
    descargarCSV(
      nombreArchivoResumenCompleto(local.nombre, rival.nombre),
      crearCSVCompleto(segmentos),
    );
  };

  const copiarTexto = async () => {
    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error('El portapapeles no está disponible.');
      }
      await navigator.clipboard.writeText(resumenTexto);
      setCopiado(true);
      setTextoManual(null);
    } catch {
      setCopiado(false);
      setTextoManual(resumenTexto);
    }
  };

  const onOrdenar = (columna: ColumnaOrdenJugador) => ordenarPor(columna);
  const maximoRegular = reloj.config.periodosRegulares;
  const etiquetaActual = etiquetaPeriodo(reloj.periodo, maximoRegular);
  const marcadorLocal = formatearPuntaje(local.id, resumen.marcador);
  const marcadorRival = formatearPuntaje(rival.id, resumen.marcador);
  const estadoTexto = estadoFinalizado
    ? 'Final'
    : `En juego, ${etiquetaActual} ${formatearRelojMs(restanteMs, false)}`;

  return (
    <main className="pantalla-resumen">
      {esEnVivo && (
        <div className="resumen-franja-en-vivo">
          <span>
            {etiquetaActual} · {formatearRelojMs(restanteMs, false)} ·{' '}
            {reloj.corriendo ? 'Corriendo' : 'Pausado'}
          </span>
          <button type="button" className="resumen-btn" onClick={onVolver}>
            Volver al partido
          </button>
        </div>
      )}

      <header className="resumen-cabecera">
        <div>
          <span className="configuracion-etiqueta">BK Stats · Resumen</span>
          <h1>Resumen del partido</h1>
          <p>
            {fechaCreacion
              ? new Date(fechaCreacion).toLocaleString('es-AR')
              : 'Partido sin guardar'}
            {' · '}
            {estadoTexto}
          </p>
        </div>
        <div className="resumen-cabecera-acciones resumen-controles">
          {onEditar && (
            <button
              type="button"
              className="resumen-btn"
              onClick={() => onEditar(false)}
            >
              Editar eventos
            </button>
          )}
          {pestana === 'jugadores' && (
            <>
              <button
                type="button"
                className="resumen-btn"
                onClick={exportarVisible}
              >
                Exportar CSV
              </button>
              <button
                type="button"
                className="resumen-btn"
                onClick={exportarCompleto}
              >
                Exportar CSV completo
              </button>
            </>
          )}
          <button
            type="button"
            className="resumen-btn"
            onClick={() => window.print()}
          >
            Imprimir / PDF
          </button>
          <button type="button" className="resumen-btn" onClick={() => void copiarTexto()}>
            Copiar resumen
          </button>
          {!esEnVivo && (
            <button type="button" className="resumen-btn resumen-btn-volver" onClick={onVolver}>
              Volver
            </button>
          )}
        </div>
      </header>

      {copiado && (
        <p className="resumen-aviso-exito" role="status">
          Copiado
        </p>
      )}

      <section className="resumen-marcador" aria-label="Marcador del segmento">
        <p className="resumen-segmento-elegido">
          {etiqueta} · Marcador del segmento
        </p>
        <div className="resumen-equipo-marcador">
          <span
            className="resumen-color-equipo"
            style={{ backgroundColor: colores[local.id] ?? '#2563eb' }}
          />
          <strong>{local.nombre}</strong>
          <b>{marcadorLocal}</b>
        </div>
        <span className="resumen-separador">—</span>
        <div className="resumen-equipo-marcador">
          <b>{marcadorRival}</b>
          <span
            className="resumen-color-equipo"
            style={{ backgroundColor: colores[rival.id] ?? '#dc2626' }}
          />
          <strong>{rival.nombre}</strong>
        </div>
      </section>

      <section className="resumen-parciales" aria-label="Parciales por período">
        {parciales.map((parcial) => (
          <div className="resumen-parcial" key={parcial.etiqueta}>
            <span>{parcial.etiqueta}</span>
            <strong>
              {formatearPuntaje(local.id, parcial.marcador)}-
              {formatearPuntaje(rival.id, parcial.marcador)}
            </strong>
          </div>
        ))}
      </section>

      {resumen.eventosPendientes > 0 && (
        <div className="resumen-aviso-pendientes" role="status">
          <span>
            Hay {resumen.eventosPendientes}{' '}
            {resumen.eventosPendientes === 1
              ? 'evento pendiente'
              : 'eventos pendientes'}{' '}
            en este segmento. Los datos confirmados ya se incluyen.
          </span>
          {onEditar && (
            <button
              type="button"
              className="resumen-btn"
              onClick={() => onEditar(true)}
            >
              Completar pendientes
            </button>
          )}
        </div>
      )}
      {resumen.errores.length > 0 && (
        <details className="resumen-errores" open>
          <summary>
            Errores de consistencia ({resumen.errores.length})
          </summary>
          <ul>
            {resumen.errores.map((error, indice) => (
              <li key={`${error.eventoId ?? error.codigo}-${indice}`}>
                {error.mensaje}
              </li>
            ))}
          </ul>
        </details>
      )}

      <nav className="resumen-segmentos resumen-controles" aria-label="Segmento">
        {segmentosDisponibles.map((opcion) => {
          const clave =
            opcion.tipo === 'partido'
              ? 'partido'
              : opcion.tipo === 'mitad'
                ? `mitad-${opcion.mitad}`
                : `periodo-${opcion.periodo}`;
          return (
            <button
              type="button"
              key={clave}
              className={`resumen-btn ${clave === segmentoElegido ? 'activo' : ''}`}
              aria-pressed={clave === segmentoElegido}
              onClick={() =>
                navegarPestanas({ tipo: 'segmento', segmento: opcion })
              }
            >
              {etiquetaSegmentoResumen(opcion, partido.periodos)}
            </button>
          );
        })}
      </nav>

      <nav className="resumen-pestanas resumen-controles" aria-label="Pestañas del resumen">
        {(
          [
            ['equipos', 'Equipos'],
            ['jugadores', 'Jugadores'],
            ['mapa', 'Mapa de tiros'],
            ['graficos', 'Gráficos'],
          ] as const satisfies readonly [PestanaResumen, string][]
        ).map(([id, texto]) => (
          <button
            type="button"
            key={id}
            className={`resumen-btn ${pestana === id ? 'activo' : ''}`}
            aria-pressed={pestana === id}
            onClick={() => navegarPestanas({ tipo: 'pestana', pestana: id })}
          >
            {texto}
          </button>
        ))}
      </nav>

      {pestana === 'equipos' && (
        <ResumenEquipos
          resumen={resumen}
          resumenCompleto={resumenCompleto}
          parciales={parciales}
          colores={colores}
          nombreArchivo={nombreArchivo}
        />
      )}

      {pestana === 'jugadores' && (
        <section className="resumen-tab-pane">
          <div className="resumen-tabla-controles resumen-controles">
            <label className="resumen-switch">
              <input
                type="checkbox"
                checked={avanzadas}
                onChange={(evento) => setAvanzadas(evento.currentTarget.checked)}
              />
              Avanzadas
            </label>
          </div>

          <nav className="resumen-pestanas-movil resumen-controles" aria-label="Equipo">
            <button
              type="button"
              className={`resumen-btn ${equipoMovil === 'local' ? 'activo' : ''}`}
              aria-pressed={equipoMovil === 'local'}
              onClick={() => setEquipoMovil('local')}
            >
              Local
            </button>
            <button
              type="button"
              className={`resumen-btn ${equipoMovil === 'rival' ? 'activo' : ''}`}
              aria-pressed={equipoMovil === 'rival'}
              onClick={() => setEquipoMovil('rival')}
            >
              Rival
            </button>
          </nav>

          <section className="resumen-equipos" aria-label="Box score">
            {equiposResumen.map((equipo, indice) => {
              const esLocal = indice === 0;
              const jugadores = resumen.jugadores.filter(
                (jugador) => jugador.equipoId === equipo.equipoId,
              );
              return (
                <article
                  className={`resumen-equipo-panel ${esLocal ? 'resumen-panel-local' : 'resumen-panel-rival'} ${equipoMovil === (esLocal ? 'local' : 'rival') ? 'seleccionado-movil' : ''}`}
                  key={equipo.equipoId}
                  style={{ borderTopColor: colores[equipo.equipoId] ?? '#64748b' }}
                >
                  <h2>{equipo.nombre}</h2>
                  <TablaEquipo
                    equipo={equipo}
                    jugadores={jugadores}
                    avanzadas={avanzadas}
                    columnaOrden={columnaOrden}
                    direccion={direccionOrden}
                    onOrdenar={onOrdenar}
                  />
                </article>
              );
            })}
          </section>
        </section>
      )}

      {pestana === 'mapa' && (
        <MapaTiros
          partido={partido}
          eventos={eventos}
          segmento={segmento}
          reloj={reloj}
          ahora={ahora}
          colores={colores}
          etiquetaSegmento={etiqueta}
          nombreArchivoBase={nombreArchivo.replace(/\.csv$/, '')}
          onRevisarIncompatibles={
            onEditar ? () => onEditar(false, true) : undefined
          }
        />
      )}

      {pestana === 'graficos' && (
        <GraficosResumen
          partido={partido}
          eventos={eventos}
          reloj={{ ...reloj, ahora }}
          segmento={segmento}
          parciales={parciales}
          equipos={resumen.equipos}
          jugadores={resumen.jugadores}
          colores={colores}
          periodosRegulares={reloj.config.periodosRegulares}
          nombreArchivoBase={nombreArchivo.replace(/\.csv$/, '')}
        />
      )}

      {textoManual !== null && (
        <div className="resumen-dialogo-fondo">
          <section
            className="resumen-dialogo"
            role="dialog"
            aria-modal="true"
            aria-labelledby="resumen-dialogo-titulo"
          >
            <h2 id="resumen-dialogo-titulo">Copiá el texto del resumen</h2>
            <p>El navegador no permitió acceder al portapapeles.</p>
            <textarea
              autoFocus
              readOnly
              value={textoManual}
              onFocus={(evento) => evento.currentTarget.select()}
              aria-label="Texto del resumen para copiar manualmente"
            />
            <button
              type="button"
              className="resumen-btn"
              onClick={() => setTextoManual(null)}
            >
              Cerrar
            </button>
          </section>
        </div>
      )}
    </main>
  );
}

