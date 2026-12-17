import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from 'react';
import {
  CONFIG_EVENTOS,
  esPuntosEquipoValido,
  obtenerPreguntasAplicables,
  type ContextoEventoParcial,
  type PreguntaSeguimiento,
} from '../dominio/configEventos.ts';
import { crearEvento, type ActualizacionEvento } from '../dominio/eventos.ts';
import { calcularResumenSegmento } from '../dominio/resumen.ts';
import { tirosPorZona } from '../dominio/tiros.ts';
import { duracionDePeriodoMs } from '../dominio/reloj.ts';
import { quintetoEnPista } from '../dominio/pista.ts';
import type {
  DatosEventoPorTipo,
  Evento,
  TipoEvento,
} from '../dominio/tipos.ts';
import type {
  DocumentoPartidoV1,
  RepositorioPartidos,
} from '../persistencia/RepositorioPartidos.ts';
import {
  nombreArchivoPartido,
  obtenerAdvertenciasRespaldoPartidos,
  serializarRespaldoPartidos,
} from '../persistencia/respaldoPartidos.ts';
import { useTiendaPartido } from '../estado/tiendaPartido.ts';
import { ZONAS, etiquetaZona } from './CanchaZonas.tsx';
import { filtrarEventos, type FiltrosEventos } from '../util/filtrosEventos.ts';
import {
  decidirSalidaEdicion,
  describirEventoEdicion,
  formatearTiempoEdicion,
  mensajeErrorConsistencia,
  parsearTiempoEdicion,
} from '../util/edicionEventos.ts';
import {
  borrarEvento,
  completarPendiente,
  descartar,
  deshacer,
  editarEvento,
  guardarSesion,
  iniciarSesion,
  insertarEvento,
  rehacer,
  type SesionEdicion,
} from '../util/sesionEdicion.ts';
import {
  crearReboteDeEquipo,
  crearReboteIndividual,
  obtenerEquiposDePregunta,
  obtenerJugadoresEnPista,
} from '../util/seguimiento.ts';
import {
  ETIQUETAS_OPCIONES,
  etiquetaPeriodo,
  formatearRelojMs,
  nombreJugadorCorto,
} from '../util/formato.ts';

interface PantallaEdicionProps {
  documento: DocumentoPartidoV1;
  soloPendientesInicial?: boolean;
  soloTirosIncompatiblesInicial?: boolean;
  esPartidoActivo: boolean;
  repositorio: RepositorioPartidos;
  alVolver: () => void;
  alAplicarEventos: (eventos: readonly Evento[]) => Promise<void>;
  alPausarReloj: () => void;
}

interface BorradorEvento {
  modo: 'editar' | 'alta';
  idEvento?: string;
  periodo: number;
  tiempo: string;
  equipoId: string;
  tipo: TipoEvento;
  jugadorId: string;
  zona: string;
  datos: Record<string, unknown>;
  jugadorInicial?: string;
  datosIniciales: Record<string, unknown>;
}

interface FiltrosPantalla {
  periodo?: number;
  equipoId?: string;
  jugadorId?: string;
  tipo?: TipoEvento;
  soloPendientes?: boolean;
  soloErroresConsistencia?: boolean;
  soloTirosIncompatibles?: boolean;
}

const TIPOS_EVENTO = Object.keys(CONFIG_EVENTOS) as TipoEvento[];

function clonarDatos(datos: object): Record<string, unknown> {
  return structuredClone(datos) as Record<string, unknown>;
}

function crearIdEvento(): string {
  const cryptoApi = globalThis.crypto as Crypto | undefined;
  if (typeof cryptoApi?.randomUUID === 'function') {
    return cryptoApi.randomUUID();
  }
  return `edicion-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function obtenerRelojDocumento(documento: DocumentoPartidoV1) {
  return {
    config: documento.reloj.config,
    periodo: documento.reloj.periodo,
    restanteBaseMs: documento.reloj.restanteMs,
    corriendo: false,
    instanteInicioMs: null,
  };
}

function obtenerDatosPregunta(
  pregunta: PreguntaSeguimiento,
  datos: Record<string, unknown>,
): unknown {
  if (pregunta.campo === 'datos.asistencia') {
    if (datos.sinAsistencia === true) return '__sin_asistencia__';
    return datos.asistenciaJugadorId ?? '';
  }
  if (pregunta.campo === 'datos.rebote') {
    const rebote = datos.rebote as
      | { jugadorId?: string; equipoId?: string; reboteDeEquipo?: boolean }
      | undefined;
    if (!rebote) return '';
    return rebote.jugadorId
      ? `jugador:${rebote.jugadorId}`
      : rebote.reboteDeEquipo && rebote.equipoId
        ? `equipo:${rebote.equipoId}`
        : '';
  }
  if (pregunta.campo === 'datos.taponJugadorId' && datos.taponEquipoId) {
    return `equipo:${String(datos.taponEquipoId)}`;
  }
  if (pregunta.campo === 'datos.roboJugadorId' && datos.roboEquipoId) {
    return `equipo:${String(datos.roboEquipoId)}`;
  }
  if (!pregunta.campo.startsWith('datos.')) return '';
  return datos[pregunta.campo.slice('datos.'.length)] ?? '';
}

function esPreguntaRespondida(
  pregunta: PreguntaSeguimiento,
  contexto: ContextoEventoParcial,
): boolean {
  if (pregunta.estaCompleto) return pregunta.estaCompleto(contexto);
  if (pregunta.campo === 'equipoId') return Boolean(contexto.equipoId);
  if (pregunta.campo === 'jugadorId') {
    return Boolean(contexto.jugadorId) || contexto.datos.soloEquipo === true;
  }
  if (pregunta.campo.startsWith('datos.')) {
    return contexto.datos[pregunta.campo.slice('datos.'.length)] !== undefined;
  }
  return false;
}

function chipsFiltro(
  filtros: FiltrosPantalla,
  documento: DocumentoPartidoV1,
): string[] {
  const etiquetas: string[] = [];
  if (filtros.periodo !== undefined) {
    etiquetas.push(
      etiquetaPeriodo(
        filtros.periodo,
        documento.reloj.config.periodosRegulares,
      ),
    );
  }
  if (filtros.equipoId) {
    etiquetas.push(
      documento.partido.equipos.find((equipo) => equipo.id === filtros.equipoId)
        ?.nombre ?? 'Equipo',
    );
  }
  if (filtros.jugadorId) {
    etiquetas.push(
      nombreJugadorCorto(
        documento.partido,
        filtros.jugadorId,
        undefined,
      ),
    );
  }
  if (filtros.tipo) etiquetas.push(CONFIG_EVENTOS[filtros.tipo].etiqueta);
  if (filtros.soloPendientes) etiquetas.push('Solo pendientes');
  if (filtros.soloErroresConsistencia) etiquetas.push('Solo con errores');
  if (filtros.soloTirosIncompatibles) etiquetas.push('Solo tiros con zona incompatible');
  return etiquetas;
}

function describirJugadorEvento(
  evento: Evento,
  documento: DocumentoPartidoV1,
): string {
  if (evento.jugadorId) {
    return nombreJugadorCorto(
      documento.partido,
      evento.jugadorId,
      evento.equipoId,
    );
  }
  if (evento.tipo === 'sustitucion') {
    return `${nombreJugadorCorto(
      documento.partido,
      evento.datos.sale,
    )} → ${nombreJugadorCorto(documento.partido, evento.datos.entra)}`;
  }
  return '—';
}

export function PantallaEdicion({
  documento,
  soloPendientesInicial = false,
  soloTirosIncompatiblesInicial = false,
  esPartidoActivo,
  repositorio,
  alVolver,
  alAplicarEventos,
  alPausarReloj,
}: PantallaEdicionProps) {
  const [sesion, setSesion] = useState<SesionEdicion>(() =>
    iniciarSesion(documento),
  );
  const [filtros, setFiltros] = useState<FiltrosPantalla>(
    {
      ...(soloPendientesInicial ? { soloPendientes: true } : {}),
      ...(soloTirosIncompatiblesInicial
        ? { soloTirosIncompatibles: true }
        : {}),
    },
  );
  const [formulario, setFormulario] = useState<BorradorEvento | null>(null);
  const [confirmarSalida, setConfirmarSalida] = useState(false);
  const [errorFormulario, setErrorFormulario] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [errorGuardado, setErrorGuardado] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [idResaltado, setIdResaltado] = useState<string | null>(null);
  const [filtrosAbiertos, setFiltrosAbiertos] = useState(false);
  const relojActivo = useTiendaPartido((estado) => estado.reloj);
  const formularioRef = useRef<HTMLDivElement>(null);
  const filasPorId = useRef<Record<string, HTMLLIElement | null>>({});
  const timerResaltado = useRef<number | null>(null);
  const partido = sesion.original.partido;
  const colores = sesion.original.metadataInterfaz.coloresEquipos;
  const relojResumen = obtenerRelojDocumento(sesion.original);
  const resumenActual = calcularResumenSegmento(
    partido,
    sesion.eventosOrdenados,
    { tipo: 'partido' },
    relojResumen,
    Date.now(),
  );
  const resumenOriginal = calcularResumenSegmento(
    partido,
    sesion.original.eventos,
    { tipo: 'partido' },
    relojResumen,
    Date.now(),
  );
  const [local, rival] = resumenActual.equipos;
  const marcadorOriginalLocal = resumenOriginal.marcador[local.equipoId] ?? 0;
  const marcadorActualLocal = resumenActual.marcador[local.equipoId] ?? 0;
  const marcadorOriginalRival = resumenOriginal.marcador[rival.equipoId] ?? 0;
  const marcadorActualRival = resumenActual.marcador[rival.equipoId] ?? 0;
  const ultimoPeriodo = Math.max(
    partido.periodos,
    sesion.original.reloj.periodo,
    ...sesion.eventosOrdenados.map((evento) => evento.periodo),
  );
  const periodosDisponibles = Array.from(
    { length: ultimoPeriodo + 1 },
    (_, indice) => indice + 1,
  );
  const tirosIncompatibles = useMemo(
    () =>
      new Set(
        tirosPorZona(partido, sesion.eventosOrdenados).inconsistencias,
      ),
    [partido, sesion.eventosOrdenados],
  );
  const { soloTirosIncompatibles, ...filtrosEventos } = filtros;
  const eventosFiltrados = filtrarEventos(sesion.eventosOrdenados, {
    ...filtrosEventos,
    erroresConsistencia: sesion.erroresConsistencia,
  } satisfies FiltrosEventos).filter(
    (evento) =>
      !soloTirosIncompatibles || tirosIncompatibles.has(evento.id),
  );
  const eventosConError = new Set(
    filtrarEventos(sesion.eventosOrdenados, {
      soloErroresConsistencia: true,
      erroresConsistencia: sesion.erroresConsistencia,
    }).map((evento) => evento.id),
  );
  const jugadoresDelPartido = [...partido.jugadores].sort(
    (a, b) =>
      a.equipoId.localeCompare(b.equipoId) ||
      a.numero - b.numero ||
      a.nombre.localeCompare(b.nombre, 'es'),
  );
  const zonas = ZONAS;

  useEffect(() => {
    if (!formulario) return;
    const control = formularioRef.current?.querySelector<HTMLElement>(
      '[data-foco-inicial]',
    );
    control?.focus();
  }, [formulario?.modo, formulario?.idEvento]);

  useEffect(() => {
    if (!sesion.cambiosSinGuardar) return;
    const advertirAntesDeSalir = (evento: BeforeUnloadEvent) => {
      evento.preventDefault();
      evento.returnValue = '';
    };
    window.addEventListener('beforeunload', advertirAntesDeSalir);
    return () => window.removeEventListener('beforeunload', advertirAntesDeSalir);
  }, [sesion.cambiosSinGuardar]);

  useEffect(
    () => () => {
      if (timerResaltado.current !== null) {
        window.clearTimeout(timerResaltado.current);
      }
    },
    [],
  );

  useEffect(() => {
    const manejarTecla = (evento: globalThis.KeyboardEvent) => {
      if (evento.key === 'Escape' && formulario) {
        evento.preventDefault();
        evento.stopPropagation();
        setFormulario(null);
        setErrorFormulario(null);
        return;
      }
      if (
        formulario &&
        evento.key === 'Tab' &&
        formularioRef.current
      ) {
        const controles = [
          ...formularioRef.current.querySelectorAll<HTMLElement>(
            'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled])',
          ),
        ];
        if (controles.length === 0) return;
        const primero = controles[0];
        const ultimo = controles[controles.length - 1];
        if (evento.shiftKey && document.activeElement === primero) {
          evento.preventDefault();
          ultimo?.focus();
        } else if (!evento.shiftKey && document.activeElement === ultimo) {
          evento.preventDefault();
          primero?.focus();
        }
        return;
      }
      if (
        (evento.ctrlKey || evento.metaKey) &&
        evento.key.toLowerCase() === 'z'
      ) {
        const target = evento.target;
        if (
          target instanceof HTMLElement &&
          ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)
        ) {
          return;
        }
        evento.preventDefault();
        evento.stopPropagation();
        setSesion((actual) =>
          evento.shiftKey ? rehacer(actual) : deshacer(actual),
        );
      }
    };
    window.addEventListener('keydown', manejarTecla, true);
    return () => window.removeEventListener('keydown', manejarTecla, true);
  }, [formulario]);

  const cambiarFiltro = <K extends keyof FiltrosPantalla>(
    campo: K,
    valor: FiltrosPantalla[K],
  ) => {
    setFiltros((actuales) => {
      const nuevos = { ...actuales };
      if (valor === undefined || valor === false || valor === '') {
        delete nuevos[campo];
      } else {
        nuevos[campo] = valor;
      }
      return nuevos;
    });
  };

  const abrirFormularioEditar = (evento: Evento) => {
    setErrorFormulario(null);
    setFormulario({
      modo: 'editar',
      idEvento: evento.id,
      periodo: evento.periodo,
      tiempo: formatearTiempoEdicion(evento.relojMs),
      equipoId: evento.equipoId ?? '',
      tipo: evento.tipo,
      jugadorId:
        evento.tipo === 'puntosEquipo' ? '' : evento.jugadorId ?? '',
      zona: evento.zona ?? '',
      datos: clonarDatos(evento.datos),
      jugadorInicial: evento.jugadorId,
      datosIniciales: clonarDatos(evento.datos),
    });
  };

  const abrirFormularioAlta = (
    eventoPuntoPartida?: Pick<Evento, 'periodo' | 'relojMs' | 'equipoId'>,
  ) => {
    const periodo = eventoPuntoPartida?.periodo ?? sesion.original.reloj.periodo;
    const relojMs =
      eventoPuntoPartida?.relojMs ?? sesion.original.reloj.restanteMs;
    setErrorFormulario(null);
    setFormulario({
      modo: 'alta',
      periodo,
      tiempo: formatearTiempoEdicion(relojMs),
      equipoId: eventoPuntoPartida?.equipoId ?? partido.equipos[0].id,
      tipo: 'tiro2',
      jugadorId: '',
      zona: '',
      datos: {},
      datosIniciales: {},
    });
  };

  const limpiarFormulario = () => {
    setFormulario(null);
    setErrorFormulario(null);
  };

  const guardarFormulario = (evento: FormEvent<HTMLFormElement>) => {
    evento.preventDefault();
    if (!formulario) return;
    const duracion = duracionDePeriodoMs(
      sesion.original.reloj.config,
      formulario.periodo,
    );
    const tiempo = parsearTiempoEdicion(formulario.tiempo, duracion);
    if (!tiempo.valido) {
      setErrorFormulario(tiempo.error);
      return;
    }

    try {
      if (
        formulario.tipo === 'puntosEquipo' &&
        !esPuntosEquipoValido(formulario.datos.puntos)
      ) {
        throw new Error('Los puntos de equipo deben ser un entero entre 1 y 99.');
      }
      if (
        formulario.tipo === 'puntosEquipo' &&
        formulario.datos.nota !== undefined &&
        typeof formulario.datos.nota !== 'string'
      ) {
        throw new Error('La nota de puntos de equipo debe ser texto.');
      }
      if (formulario.modo === 'editar' && formulario.idEvento) {
        const cambios: ActualizacionEvento = {
          periodo: formulario.periodo,
          relojMs: tiempo.relojMs,
          zona:
            formulario.tipo === 'puntosEquipo'
              ? undefined
              : formulario.zona || undefined,
        };
        if (formulario.jugadorId !== (formulario.jugadorInicial ?? '')) {
          cambios.jugadorId = formulario.jugadorId || undefined;
        }
        const camposDatos = new Set([
          ...Object.keys(formulario.datosIniciales),
          ...Object.keys(formulario.datos),
        ]);
        const datosModificados: Record<string, unknown> = {};
        for (const campo of camposDatos) {
          if (
            JSON.stringify(formulario.datos[campo]) !==
            JSON.stringify(formulario.datosIniciales[campo])
          ) {
            datosModificados[campo] = formulario.datos[campo];
          }
        }
        if (Object.keys(datosModificados).length > 0) {
          cambios.datos = datosModificados;
        }
        const eventoActual = sesion.actual.find(
          (item) => item.id === formulario.idEvento,
        );
        if (!eventoActual) throw new Error('El evento ya no existe.');

        const cambiosSeguimiento: {
          jugadorId?: string;
          datos?: Record<string, unknown>;
        } = {};
        const jugadorModificado = 'jugadorId' in cambios;
        if (jugadorModificado) {
          cambiosSeguimiento.jugadorId = cambios.jugadorId;
        }
        if (cambios.datos) cambiosSeguimiento.datos = cambios.datos;
        const camposPendientes = new Set(eventoActual.faltan);
        const aliasPendiente: Record<string, string> = {
          asistenciaJugadorId: 'datos.asistencia',
          sinAsistencia: 'datos.asistencia',
          sinRebote: 'datos.rebote',
          taponEquipoId: 'datos.taponJugadorId',
          roboEquipoId: 'datos.roboJugadorId',
          reboteDeEquipo: 'jugadorId',
          soloEquipo: 'jugadorId',
        };
        const camposRespuesta = [
          ...(jugadorModificado ? ['jugadorId'] : []),
          ...Object.keys(cambiosSeguimiento.datos ?? {}).map(
            (campo) => aliasPendiente[campo] ?? `datos.${campo}`,
          ),
        ];
        let siguiente = editarEvento(sesion, formulario.idEvento, {
          periodo: cambios.periodo,
          relojMs: cambios.relojMs,
          zona: cambios.zona,
        });
        if (
          eventoActual.estado === 'pendiente' &&
          camposRespuesta.length > 0 &&
          camposRespuesta.every((campo) => camposPendientes.has(campo)) &&
          (!jugadorModificado ||
            Boolean(cambiosSeguimiento.jugadorId) ||
            cambiosSeguimiento.datos?.soloEquipo === true)
        ) {
          siguiente = completarPendiente(
            siguiente,
            formulario.idEvento,
            cambiosSeguimiento,
          );
        } else if (jugadorModificado || camposRespuesta.length > 0) {
          siguiente = editarEvento(
            siguiente,
            formulario.idEvento,
            cambiosSeguimiento,
          );
        }
        setSesion(siguiente);
      } else {
        const creado = crearEvento({
          id: crearIdEvento(),
          partidoId: partido.id,
          periodo: formulario.periodo,
          relojMs: tiempo.relojMs,
          ordenCreacion: 0,
          zona: formulario.zona || undefined,
          equipoId: formulario.equipoId || undefined,
          jugadorId: formulario.jugadorId || undefined,
          tipo: formulario.tipo,
          datos: formulario.datos as Partial<
            DatosEventoPorTipo[typeof formulario.tipo]
          >,
          ...(formulario.tipo === 'puntosEquipo'
            ? { jugadorId: undefined, zona: undefined }
            : {}),
        }) as Evento;
        setSesion(insertarEvento(sesion, creado));
      }
      limpiarFormulario();
    } catch (causa) {
      setErrorFormulario(
        causa instanceof Error
          ? causa.message
          : `No se pudo aplicar el cambio: ${String(causa)}`,
      );
    }
  };

  const guardar = async (): Promise<boolean> => {
    if (guardando || !sesion.cambiosSinGuardar) return false;
    if (sesion.erroresConsistencia.length > 0) {
      const confirmar = window.confirm(
        `Hay ${sesion.erroresConsistencia.length} errores de consistencia. ¿Guardar igual?`,
      );
      if (!confirmar) return false;
    }
    setGuardando(true);
    setErrorGuardado(null);
    try {
      const resultado = await guardarSesion(sesion, repositorio, {
        ahora: Date.now(),
      });
      if (!resultado.ok) throw resultado.error;
      setSesion(resultado.sesion);
      if (esPartidoActivo) {
        await alAplicarEventos(resultado.sesion.eventosOrdenados);
      }
      setAviso('Cambios guardados.');
      return true;
    } catch (causa) {
      setErrorGuardado(
        `No se pudieron guardar los cambios: ${
          causa instanceof Error ? causa.message : String(causa)
        }`,
      );
      return false;
    } finally {
      setGuardando(false);
    }
  };

  const solicitarSalida = () => {
    if (
      decidirSalidaEdicion(sesion.cambiosSinGuardar) === 'sin-confirmacion'
    ) {
      alVolver();
      return;
    }
    setConfirmarSalida(true);
  };

  const salirSinGuardar = () => {
    if (sesion.cambiosSinGuardar) setSesion((actual) => descartar(actual));
    setConfirmarSalida(false);
    alVolver();
  };

  const guardarYSalir = async () => {
    if (await guardar()) {
      setConfirmarSalida(false);
      alVolver();
    }
  };

  const descartarCambios = () => {
    if (
      sesion.cambiosSinGuardar &&
      !window.confirm('¿Descartar todos los cambios de esta sesión?')
    ) {
      return;
    }
    setSesion((actual) => descartar(actual));
    setAviso('Cambios descartados.');
    setErrorGuardado(null);
  };

  const exportarRespaldo = () => {
    try {
      const advertencias = obtenerAdvertenciasRespaldoPartidos([
        sesion.original,
      ]);
      const contenido = serializarRespaldoPartidos(
        [sesion.original],
        Date.now(),
      );
      const url = URL.createObjectURL(
        new Blob([contenido], { type: 'application/json' }),
      );
      const enlace = document.createElement('a');
      enlace.href = url;
      enlace.download = nombreArchivoPartido(sesion.original);
      document.body.appendChild(enlace);
      enlace.click();
      enlace.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1_000);
      setErrorGuardado(
        advertencias.length
          ? `El archivo se exportó, pero puede no reimportarse:\n${advertencias.join('\n')}`
          : null,
      );
      setAviso('Se descargó el respaldo del partido guardado.');
    } catch (causa) {
      setErrorGuardado(
        `No se pudo exportar el respaldo: ${
          causa instanceof Error ? causa.message : String(causa)
        }`,
      );
    }
  };

  const saltarAEvento = (idEvento: string) => {
    setFiltros({});
    setIdResaltado(idEvento);
    window.setTimeout(() => {
      filasPorId.current[idEvento]?.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      });
    }, 0);
    if (timerResaltado.current !== null) {
      window.clearTimeout(timerResaltado.current);
    }
    timerResaltado.current = window.setTimeout(
      () => setIdResaltado(null),
      3_500,
    );
  };

  const periodoFiltro = (valor: string) =>
    cambiarFiltro('periodo', valor ? Number(valor) : undefined);

  const mensajeMarcador = (nombre: string, original: number, actual: number) =>
    original === actual ? null : `${nombre} ${original} a ${actual}`;

  const contextoFormulario: ContextoEventoParcial | null = formulario
    ? {
        equipoId: formulario.equipoId || undefined,
        jugadorId: formulario.jugadorId || undefined,
        datos: formulario.datos,
      }
    : null;
  const preguntasFormulario =
    formulario && contextoFormulario
      ? obtenerPreguntasAplicables(formulario.tipo, contextoFormulario)
      : [];
  const contextoEventoFormulario =
    formulario && contextoFormulario
      ? {
          periodo: formulario.periodo,
          relojMs:
            parsearTiempoEdicion(
              formulario.tiempo,
              duracionDePeriodoMs(
                sesion.original.reloj.config,
                formulario.periodo,
              ),
            ).valido
              ? (
                  parsearTiempoEdicion(
                    formulario.tiempo,
                    duracionDePeriodoMs(
                      sesion.original.reloj.config,
                      formulario.periodo,
                    ),
                  ) as { valido: true; relojMs: number }
                ).relojMs
              : 0,
        }
      : { periodo: 1, relojMs: 0 };

  const setDato = (campo: string, valor: unknown) => {
    setFormulario((actual) =>
      actual
        ? { ...actual, datos: { ...actual.datos, [campo]: valor } }
        : actual,
    );
  };

  const renderizarPregunta = (pregunta: PreguntaSeguimiento) => {
    if (!formulario) return null;
    if (
      pregunta.campo === 'equipoId' ||
      pregunta.campo === 'jugadorId' ||
      pregunta.campo === 'datos.sale' ||
      pregunta.campo === 'datos.entra'
    ) {
      return null;
    }
    const campo = pregunta.campo.startsWith('datos.')
      ? pregunta.campo.slice('datos.'.length)
      : pregunta.campo;
    const valor = obtenerDatosPregunta(pregunta, formulario.datos);
    const etiqueta = pregunta.obligatorio
      ? `${pregunta.etiqueta} *`
      : pregunta.etiqueta;
    const claseCampo = `edicion-campo ${
      pregunta.obligatorio &&
      contextoFormulario &&
      !esPreguntaRespondida(pregunta, contextoFormulario)
        ? 'edicion-campo-faltante'
        : ''
    }`;

    if (pregunta.tipoCampo === 'opcion') {
      return (
        <label className={claseCampo} key={pregunta.campo}>
          <span>{etiqueta}</span>
          <select
            value={String(valor)}
            onChange={(evento) =>
              setDato(campo, evento.currentTarget.value || undefined)
            }
          >
            <option value="">Sin respuesta</option>
            {(pregunta.opciones ?? []).map((opcion) => (
              <option value={opcion} key={opcion}>
                {ETIQUETAS_OPCIONES[opcion] ?? opcion}
              </option>
            ))}
          </select>
        </label>
      );
    }

    if (pregunta.tipoCampo === 'booleano') {
      return (
        <label className={claseCampo} key={pregunta.campo}>
          <span>{etiqueta}</span>
          <select
            value={valor === true ? 'si' : valor === false ? 'no' : ''}
            onChange={(evento) =>
              setDato(
                campo,
                evento.currentTarget.value === ''
                  ? undefined
                  : evento.currentTarget.value === 'si',
              )
            }
          >
            <option value="">Sin respuesta</option>
            <option value="si">Sí</option>
            <option value="no">No</option>
          </select>
        </label>
      );
    }

    if (pregunta.tipoCampo === 'numero') {
      return (
        <label className={claseCampo} key={pregunta.campo}>
          <span>{etiqueta}</span>
          <input
            type="number"
            min={pregunta.campo === 'datos.puntos' ? '1' : '0'}
            max={pregunta.campo === 'datos.puntos' ? '99' : undefined}
            step="1"
            value={valor === '' ? '' : String(valor)}
            onChange={(evento) =>
              setDato(
                campo,
                evento.currentTarget.value === ''
                  ? undefined
                  : Number(evento.currentTarget.value),
              )
            }
          />
        </label>
      );
    }

    if (pregunta.tipoCampo === 'texto') {
      return (
        <label className={claseCampo} key={pregunta.campo}>
          <span>{etiqueta}</span>
          <input
            type="text"
            value={String(valor)}
            onChange={(evento) =>
              setDato(campo, evento.currentTarget.value || undefined)
            }
          />
        </label>
      );
    }

    if (pregunta.tipoCampo === 'asistencia') {
      const equipoEvento = partido.equipos.find(
        (equipo) => equipo.id === formulario.equipoId,
      );
      const opciones = equipoEvento
        ? obtenerJugadoresEnPista(
            partido,
            sesion.eventosOrdenados,
            contextoEventoFormulario,
            equipoEvento,
          ).filter(({ jugador }) => jugador.id !== formulario.jugadorId)
        : [];
      return (
        <label className={claseCampo} key={pregunta.campo}>
          <span>{etiqueta}</span>
          <select
            value={String(valor)}
            onChange={(evento) => {
              const seleccionado = evento.currentTarget.value;
              if (seleccionado === '__sin_asistencia__') {
                setFormulario((actual) =>
                  actual
                    ? {
                        ...actual,
                        datos: {
                          ...actual.datos,
                          asistenciaJugadorId: undefined,
                          sinAsistencia: true,
                        },
                      }
                    : actual,
                );
              } else {
                setFormulario((actual) =>
                  actual
                    ? {
                        ...actual,
                        datos: {
                          ...actual.datos,
                          asistenciaJugadorId: seleccionado || undefined,
                          sinAsistencia: undefined,
                        },
                      }
                    : actual,
                );
              }
            }}
          >
            <option value="">Sin respuesta</option>
            {opciones.map(({ jugador }) => (
              <option value={jugador.id} key={jugador.id}>
                #{jugador.numero} {jugador.nombre}
              </option>
            ))}
            {valor !== '' &&
              valor !== '__sin_asistencia__' &&
              !opciones.some(({ jugador }) => jugador.id === valor) && (
                <option value={String(valor)}>
                  {nombreJugadorCorto(partido, String(valor))}
                </option>
              )}
            <option value="__sin_asistencia__">Sin asistencia</option>
          </select>
        </label>
      );
    }

    if (pregunta.tipoCampo === 'rebote') {
      const equipoTirador = formulario.equipoId;
      const opciones = partido.equipos.flatMap((equipo) =>
        obtenerJugadoresEnPista(
          partido,
          sesion.eventosOrdenados,
          contextoEventoFormulario,
          equipo,
        ).map(({ jugador }) => ({ equipo, jugador })),
      );
      const asignarRebote = (seleccionado: string) => {
        if (!seleccionado) {
          setDato('rebote', undefined);
        } else if (seleccionado.startsWith('equipo:')) {
          setDato(
            'rebote',
            crearReboteDeEquipo(
              equipoTirador,
              seleccionado.slice('equipo:'.length),
            ),
          );
        } else {
          const jugador = partido.jugadores.find(
            (item) => item.id === seleccionado.slice('jugador:'.length),
          );
          if (jugador) {
            setDato('rebote', crearReboteIndividual(equipoTirador, jugador));
          }
        }
      };
      return (
        <label className={claseCampo} key={pregunta.campo}>
          <span>{etiqueta}</span>
          <select
            value={String(valor)}
            onChange={(evento) => asignarRebote(evento.currentTarget.value)}
          >
            <option value="">Sin respuesta</option>
            {opciones.map(({ equipo, jugador }) => (
              <option value={`jugador:${jugador.id}`} key={jugador.id}>
                #{jugador.numero} {jugador.nombre} · {equipo.nombre}
              </option>
            ))}
            {partido.equipos.map((equipo) => (
              <option value={`equipo:${equipo.id}`} key={`rebote-${equipo.id}`}>
                Rebote de equipo · {equipo.nombre}
              </option>
            ))}
          </select>
        </label>
      );
    }

    if (pregunta.tipoCampo === 'jugador') {
      const alcance = pregunta.alcanceEquipo ?? 'mismo';
      const equipos = obtenerEquiposDePregunta(
        partido,
        formulario.equipoId,
        alcance,
        false,
        partido.equipos[0].id,
      );
      const opciones = equipos.flatMap((equipo) =>
        obtenerJugadoresEnPista(
          partido,
          sesion.eventosOrdenados,
          contextoEventoFormulario,
          equipo,
        ),
      );
      const campoEquipo =
        pregunta.campo === 'datos.taponJugadorId'
          ? 'taponEquipoId'
          : pregunta.campo === 'datos.roboJugadorId'
            ? 'roboEquipoId'
            : null;
      const equipoActual = campoEquipo
        ? formulario.datos[campoEquipo]
        : undefined;
      const valorSeleccionado = equipoActual
        ? `equipo:${String(equipoActual)}`
        : String(valor);
      return (
        <label className={claseCampo} key={pregunta.campo}>
          <span>{etiqueta}</span>
          <select
            value={valorSeleccionado}
            onChange={(evento) => {
              const seleccionado = evento.currentTarget.value;
              if (seleccionado.startsWith('equipo:') && campoEquipo) {
                setFormulario((actual) =>
                  actual
                    ? {
                        ...actual,
                        datos: {
                          ...actual.datos,
                          [campo]: undefined,
                          [campoEquipo]: seleccionado.slice('equipo:'.length),
                        },
                      }
                    : actual,
                );
              } else {
                setFormulario((actual) =>
                  actual
                    ? {
                        ...actual,
                        datos: {
                          ...actual.datos,
                          [campo]: seleccionado || undefined,
                          ...(campoEquipo ? { [campoEquipo]: undefined } : {}),
                        },
                      }
                    : actual,
                );
              }
            }}
          >
            <option value="">Sin respuesta</option>
            {opciones.map(({ jugador }) => (
              <option value={jugador.id} key={jugador.id}>
                #{jugador.numero} {jugador.nombre}
              </option>
            ))}
            {valor !== '' &&
              !opciones.some(({ jugador }) => jugador.id === valor) &&
              !equipoActual && (
                <option value={String(valor)}>
                  {nombreJugadorCorto(partido, String(valor))}
                </option>
              )}
            {campoEquipo &&
              equipos.map((equipo) => (
                <option value={`equipo:${equipo.id}`} key={`equipo-${equipo.id}`}>
                  {pregunta.campo === 'datos.taponJugadorId'
                    ? 'Tapón de'
                    : 'Robo de'}{' '}
                  {equipo.nombre}
                </option>
              ))}
          </select>
        </label>
      );
    }

    return null;
  };

  const guardarEnFormulario = (evento: FormEvent<HTMLFormElement>) =>
    guardarFormulario(evento);

  const formularioKeyDown = (evento: KeyboardEvent<HTMLDivElement>) => {
    if (evento.key === 'Escape') {
      evento.preventDefault();
      evento.stopPropagation();
      limpiarFormulario();
    }
  };

  const actoresEnPista = (equipoId: string): Set<string> => {
    const eventosSinActual = sesion.eventosOrdenados.filter(
      (evento) => evento.id !== formulario?.idEvento,
    );
    return new Set(
      quintetoEnPista(
        partido,
        eventosSinActual,
        formulario?.periodo ?? 1,
        contextoEventoFormulario.relojMs,
        equipoId,
      ).quinteto,
    );
  };

  const erroresVisibles = sesion.erroresConsistencia;

  return (
    <main className="pantalla-edicion">
      <header className="edicion-cabecera">
        <div className="edicion-cabecera-titulo">
          <span className="configuracion-etiqueta">BK Stats · Edición</span>
          <h1>Editar eventos</h1>
          <p>
            {sesion.original.partido.equipos[0].nombre} vs.{' '}
            {sesion.original.partido.equipos[1].nombre}
            {' · '}
            {sesion.original.estado === 'en_juego' ? 'En juego' : 'Final'}
          </p>
        </div>
        <div className="edicion-marcador" aria-live="polite">
          <span
            style={{ borderColor: colores[local.equipoId] ?? '#64748b' }}
          >
            {local.nombre} <strong>{marcadorActualLocal}</strong>
          </span>
          <b>—</b>
          <span
            style={{ borderColor: colores[rival.equipoId] ?? '#64748b' }}
          >
            <strong>{marcadorActualRival}</strong> {rival.nombre}
          </span>
          {(marcadorOriginalLocal !== marcadorActualLocal ||
            marcadorOriginalRival !== marcadorActualRival) && (
            <small>
              {mensajeMarcador(
                local.nombre,
                marcadorOriginalLocal,
                marcadorActualLocal,
              )}
              {marcadorOriginalLocal !== marcadorActualLocal &&
                marcadorOriginalRival !== marcadorActualRival &&
                ' · '}
              {mensajeMarcador(
                rival.nombre,
                marcadorOriginalRival,
                marcadorActualRival,
              )}
            </small>
          )}
        </div>
        <nav className="edicion-acciones-cabecera" aria-label="Acciones de edición">
          <button
            type="button"
            onClick={() => setSesion((actual) => deshacer(actual))}
            disabled={sesion.historialDeshacer.length === 0 || guardando}
          >
            Deshacer
          </button>
          <button
            type="button"
            onClick={() => setSesion((actual) => rehacer(actual))}
            disabled={sesion.historialRehacer.length === 0 || guardando}
          >
            Rehacer
          </button>
          <button
            type="button"
            onClick={descartarCambios}
            disabled={!sesion.cambiosSinGuardar || guardando}
          >
            Descartar cambios
          </button>
          <button
            type="button"
            className="edicion-boton-guardar"
            onClick={() => void guardar()}
            disabled={!sesion.cambiosSinGuardar || guardando}
          >
            {guardando ? 'Guardando…' : 'Guardar'}
          </button>
          <button type="button" onClick={exportarRespaldo}>
            Exportar respaldo
          </button>
          <button type="button" className="edicion-boton-volver" onClick={solicitarSalida}>
            Volver
          </button>
        </nav>
        {sesion.cambiosSinGuardar && (
          <p className="edicion-cambios-pendientes" role="status">
            Cambios sin guardar
          </p>
        )}
      </header>

      {esPartidoActivo && relojActivo.corriendo && (
        <aside className="edicion-aviso-reloj" role="status">
          <span>El reloj sigue corriendo.</span>
          <button type="button" onClick={alPausarReloj}>
            Pausar reloj
          </button>
        </aside>
      )}
      {aviso && (
        <p className="edicion-aviso-exito" role="status">
          {aviso}
        </p>
      )}
      {errorGuardado && (
        <p className="edicion-aviso-error" role="alert">
          {errorGuardado}
        </p>
      )}

      {erroresVisibles.length > 0 && (
        <details className="edicion-panel-errores">
          <summary>
            Errores de consistencia ({erroresVisibles.length})
          </summary>
          <ul>
            {erroresVisibles.map((error, indice) => (
              <li key={`${error.eventoId ?? error.codigo}-${indice}`}>
                <span>{mensajeErrorConsistencia(error)}</span>
                {error.eventoId && (
                  <button
                    type="button"
                    onClick={() => saltarAEvento(error.eventoId!)}
                  >
                    Ir al evento
                  </button>
                )}
              </li>
            ))}
          </ul>
        </details>
      )}

      <section className="edicion-filtros">
        <button
          type="button"
          className="edicion-filtros-toggle"
          aria-expanded={filtrosAbiertos}
          onClick={() => setFiltrosAbiertos((abierto) => !abierto)}
        >
          Filtros {filtrosAbiertos ? '−' : '+'}
        </button>
        <div className={`edicion-filtros-campos ${filtrosAbiertos ? 'abierto' : ''}`}>
          <label>
            Período
            <select
              value={filtros.periodo ?? ''}
              onChange={(evento) => periodoFiltro(evento.currentTarget.value)}
            >
              <option value="">Todos</option>
              {periodosDisponibles.map((periodo) => (
                <option value={periodo} key={periodo}>
                  {etiquetaPeriodo(
                    periodo,
                    sesion.original.reloj.config.periodosRegulares,
                  )}
                </option>
              ))}
            </select>
          </label>
          <label>
            Equipo
            <select
              value={filtros.equipoId ?? ''}
              onChange={(evento) =>
                cambiarFiltro('equipoId', evento.currentTarget.value || undefined)
              }
            >
              <option value="">Todos</option>
              {partido.equipos.map((equipo) => (
                <option value={equipo.id} key={equipo.id}>
                  {equipo.nombre}
                </option>
              ))}
            </select>
          </label>
          <label>
            Jugador
            <select
              value={filtros.jugadorId ?? ''}
              onChange={(evento) =>
                cambiarFiltro('jugadorId', evento.currentTarget.value || undefined)
              }
            >
              <option value="">Todos</option>
              {jugadoresDelPartido.map((jugador) => (
                <option value={jugador.id} key={jugador.id}>
                  {partido.equipos.find(
                    (equipo) => equipo.id === jugador.equipoId,
                  )?.nombre}{' '}
                  · #{jugador.numero} {jugador.nombre}
                </option>
              ))}
            </select>
          </label>
          <label>
            Tipo
            <select
              value={filtros.tipo ?? ''}
              onChange={(evento) =>
                cambiarFiltro(
                  'tipo',
                  (evento.currentTarget.value || undefined) as
                    | TipoEvento
                    | undefined,
                )
              }
            >
              <option value="">Todos</option>
              {TIPOS_EVENTO.map((tipo) => (
                <option value={tipo} key={tipo}>
                  {CONFIG_EVENTOS[tipo].etiqueta}
                </option>
              ))}
            </select>
          </label>
          <label className="edicion-filtro-check">
            <input
              type="checkbox"
              checked={filtros.soloPendientes ?? false}
              onChange={(evento) =>
                cambiarFiltro('soloPendientes', evento.currentTarget.checked)
              }
            />
            Solo pendientes
          </label>
          <label className="edicion-filtro-check">
            <input
              type="checkbox"
              checked={filtros.soloErroresConsistencia ?? false}
              onChange={(evento) =>
                cambiarFiltro(
                  'soloErroresConsistencia',
                  evento.currentTarget.checked,
                )
              }
            />
            Solo con errores
          </label>
          <label className="edicion-filtro-check">
            <input
              type="checkbox"
              checked={filtros.soloTirosIncompatibles ?? false}
              onChange={(evento) =>
                cambiarFiltro(
                  'soloTirosIncompatibles',
                  evento.currentTarget.checked,
                )
              }
            />
            Solo tiros con zona incompatible
          </label>
          <button
            type="button"
            className="edicion-limpiar-filtros"
            onClick={() => setFiltros({})}
            disabled={Object.keys(filtros).length === 0}
          >
            Limpiar filtros
          </button>
        </div>
        <div className="edicion-filtros-estado">
          <span>
            Mostrando {eventosFiltrados.length} de {sesion.eventosOrdenados.length}{' '}
            eventos
          </span>
          <div className="edicion-chips-filtro">
            {chipsFiltro(filtros, sesion.original).map((chip) => (
              <span className="edicion-chip" key={chip}>
                {chip}
              </span>
            ))}
          </div>
        </div>
      </section>

      <div className="edicion-lista-cabecera">
        <h2>Eventos ({sesion.eventosOrdenados.length})</h2>
        <button
          type="button"
          className="edicion-boton-alta"
          onClick={() => abrirFormularioAlta()}
        >
          Agregar evento
        </button>
      </div>
      <ol className="edicion-lista-eventos" aria-label="Eventos en orden cronológico">
        {eventosFiltrados.length === 0 ? (
          <li className="edicion-lista-vacia">No hay eventos para estos filtros.</li>
        ) : (
          eventosFiltrados.map((evento) => {
            const equipo = partido.equipos.find(
              (item) => item.id === evento.equipoId,
            );
            const color = colores[evento.equipoId ?? ''] ?? '#64748b';
            const erroresDelEvento = eventosConError.has(evento.id);
            return (
              <li
                key={evento.id}
                ref={(elemento) => {
                  filasPorId.current[evento.id] = elemento;
                }}
                className={`edicion-fila-evento ${
                  evento.estado === 'pendiente' ? 'pendiente' : ''
                } ${erroresDelEvento ? 'con-error' : ''} ${
                  idResaltado === evento.id ? 'resaltado' : ''
                }`}
              >
                <span
                  className="edicion-franja-equipo"
                  style={{ backgroundColor: color }}
                  aria-hidden="true"
                />
                <div className="edicion-evento-tiempo">
                  {etiquetaPeriodo(
                    evento.periodo,
                    sesion.original.reloj.config.periodosRegulares,
                  )}{' '}
                  {formatearRelojMs(evento.relojMs, false)}
                </div>
                <span
                  className="edicion-evento-equipo"
                  style={{ color }}
                >
                  {equipo?.nombre ?? 'Sin equipo'}
                </span>
                <span className="edicion-evento-jugador">
                  {describirJugadorEvento(evento, sesion.original)}
                </span>
                <div className="edicion-evento-descripcion">
                  {describirEventoEdicion(evento, partido)}
                  {evento.zona && (
                    <span className="edicion-zona">
                      Zona: {etiquetaZona(evento.zona)}
                    </span>
                  )}
                  {evento.estado === 'pendiente' && (
                    <span className="edicion-chip-pendiente">
                      Pendiente: falta{' '}
                      {evento.faltan
                        .map(
                          (campo) =>
                            CONFIG_EVENTOS[evento.tipo].preguntas.find(
                              (pregunta) => pregunta.campo === campo,
                            )?.etiqueta ?? campo,
                        )
                        .join(', ')}
                    </span>
                  )}
                </div>
                {erroresDelEvento && (
                  <span
                    className="edicion-icono-error"
                    role="img"
                    aria-label="Participa en un error de consistencia"
                    title="Error de consistencia"
                  >
                    !
                  </span>
                )}
                <div className="edicion-acciones-fila">
                  <button
                    type="button"
                    onClick={() => abrirFormularioEditar(evento)}
                  >
                    Editar
                  </button>
                  <button
                    type="button"
                    className="edicion-boton-peligro"
                    onClick={() => {
                      const confirmacion = window.confirm(
                        `Borrar: ${etiquetaPeriodo(
                          evento.periodo,
                          sesion.original.reloj.config.periodosRegulares,
                        )} ${formatearRelojMs(evento.relojMs, false)} ${describirJugadorEvento(
                          evento,
                          sesion.original,
                        )} ${describirEventoEdicion(evento, partido)}?${
                          evento.tipo === 'sustitucion'
                            ? ' Esto puede invalidar sustituciones posteriores.'
                            : ''
                        }`,
                      );
                      if (!confirmacion) return;
                      setSesion((actual) => borrarEvento(actual, evento.id));
                    }}
                  >
                    Borrar
                  </button>
                  <button
                    type="button"
                    onClick={() => abrirFormularioAlta(evento)}
                  >
                    Insertar después de este
                  </button>
                  {evento.estado === 'pendiente' && (
                    <button
                      type="button"
                      onClick={() => abrirFormularioEditar(evento)}
                    >
                      Completar
                    </button>
                  )}
                </div>
              </li>
            );
          })
        )}
      </ol>

      {formulario && (
        <div className="edicion-modal-fondo">
          <div
            ref={formularioRef}
            className="edicion-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="edicion-formulario-titulo"
            onKeyDown={formularioKeyDown}
          >
            <header className="edicion-modal-cabecera">
              <div>
                <span className="configuracion-etiqueta">
                  {formulario.modo === 'editar' ? 'Editar evento' : 'Nuevo evento'}
                </span>
                <h2 id="edicion-formulario-titulo">
                  {formulario.modo === 'editar'
                    ? CONFIG_EVENTOS[formulario.tipo].etiqueta
                    : 'Agregar evento'}
                </h2>
              </div>
              <button
                type="button"
                className="edicion-modal-cerrar"
                onClick={limpiarFormulario}
                aria-label="Cerrar formulario"
              >
                Cerrar
              </button>
            </header>
            {formulario.modo === 'editar' && (
              <p className="edicion-tipo-inmutable">
                El tipo y el equipo no se pueden cambiar. Para cambiarlo, borrá
                este evento y agregá uno nuevo.
              </p>
            )}
            <form onSubmit={guardarEnFormulario}>
              <div className="edicion-formulario-base">
                {formulario.modo === 'alta' && (
                  <>
                    <label className="edicion-campo">
                      <span>Equipo</span>
                      <select
                        data-foco-inicial
                        value={formulario.equipoId}
                        onChange={(evento) =>
                          setFormulario((actual) =>
                            actual
                              ? {
                                  ...actual,
                                  equipoId: evento.currentTarget.value,
                                  jugadorId: '',
                                  datos: {},
                                  datosIniciales: {},
                                }
                              : actual,
                          )
                        }
                      >
                        {partido.equipos.map((equipo) => (
                          <option value={equipo.id} key={equipo.id}>
                            {equipo.nombre}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="edicion-campo">
                      <span>Tipo de evento</span>
                      <select
                        value={formulario.tipo}
                        onChange={(evento) =>
                          setFormulario((actual) =>
                            actual
                              ? {
                                  ...actual,
                                  tipo: evento.currentTarget.value as TipoEvento,
                                  jugadorId: '',
                                  datos: {},
                                  datosIniciales: {},
                                }
                              : actual,
                          )
                        }
                      >
                        {TIPOS_EVENTO.map((tipo) => (
                          <option value={tipo} key={tipo}>
                            {CONFIG_EVENTOS[tipo].etiqueta}
                          </option>
                        ))}
                      </select>
                    </label>
                  </>
                )}
                <label className="edicion-campo">
                  <span>Período</span>
                  <select
                    data-foco-inicial={formulario.modo === 'editar' ? true : undefined}
                    value={formulario.periodo}
                    onChange={(evento) =>
                      setFormulario((actual) =>
                        actual
                          ? { ...actual, periodo: Number(evento.currentTarget.value) }
                          : actual,
                      )
                    }
                  >
                    {periodosDisponibles.map((periodo) => (
                      <option value={periodo} key={periodo}>
                        {etiquetaPeriodo(
                          periodo,
                          sesion.original.reloj.config.periodosRegulares,
                        )}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="edicion-campo">
                  <span>Tiempo (mm:ss)</span>
                  <input
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]+:[0-5][0-9]"
                    value={formulario.tiempo}
                    onChange={(evento) =>
                      setFormulario((actual) =>
                        actual
                          ? { ...actual, tiempo: evento.currentTarget.value }
                          : actual,
                      )
                    }
                    placeholder="05:32"
                  />
                </label>
                {formulario.tipo !== 'sustitucion' &&
                formulario.tipo !== 'puntosEquipo' ? (
                  <label className="edicion-campo">
                    <span>Jugador</span>
                    <select
                      value={formulario.jugadorId}
                      onChange={(evento) =>
                        setFormulario((actual) =>
                          actual
                            ? { ...actual, jugadorId: evento.currentTarget.value }
                            : actual,
                        )
                      }
                    >
                      <option value="">Sin jugador / solo equipo</option>
                      {partido.jugadores
                        .filter(
                          (jugador) =>
                            jugador.equipoId === formulario.equipoId,
                        )
                        .sort(
                          (a, b) =>
                            a.numero - b.numero ||
                            a.nombre.localeCompare(b.nombre, 'es'),
                        )
                        .map((jugador) => (
                          <option value={jugador.id} key={jugador.id}>
                            #{jugador.numero} {jugador.nombre}
                          </option>
                        ))}
                    </select>
                  </label>
                ) : (
                  <div className="edicion-sustitucion">
                    {(['sale', 'entra'] as const).map((campo) => {
                      const enPista = actoresEnPista(formulario.equipoId);
                      const seleccionado = String(formulario.datos[campo] ?? '');
                      return (
                        <label className="edicion-campo" key={campo}>
                          <span>{campo === 'sale' ? 'Sale' : 'Entra'}</span>
                          <select
                            value={seleccionado}
                            onChange={(evento) => setDato(campo, evento.currentTarget.value || undefined)}
                          >
                            <option value="">Seleccionar jugador</option>
                            {partido.jugadores
                              .filter(
                                (jugador) =>
                                  jugador.equipoId === formulario.equipoId,
                              )
                              .sort(
                                (a, b) =>
                                  a.numero - b.numero ||
                                  a.nombre.localeCompare(b.nombre, 'es'),
                              )
                              .map((jugador) => (
                                <option value={jugador.id} key={jugador.id}>
                                  #{jugador.numero} {jugador.nombre} ·{' '}
                                  {enPista.has(jugador.id)
                                    ? 'En pista'
                                    : 'Banco'}
                                </option>
                              ))}
                          </select>
                        </label>
                      );
                    })}
                  </div>
                )}
                {formulario.tipo !== 'puntosEquipo' && (
                  <label className="edicion-campo">
                    <span>Zona</span>
                    <select
                      value={formulario.zona}
                      onChange={(evento) =>
                        setFormulario((actual) =>
                          actual
                            ? { ...actual, zona: evento.currentTarget.value }
                            : actual,
                        )
                      }
                    >
                      <option value="">Sin zona</option>
                      {zonas.map((zona) => (
                        <option value={zona.id} key={zona.id}>
                          {zona.etiqueta}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
              </div>
              {formulario.modo === 'editar' &&
                formulario.idEvento &&
                sesion.actual.find(
                  (evento) => evento.id === formulario.idEvento,
                )?.faltan.length ? (
                <section className="edicion-preguntas-pendientes">
                  <h3>Preguntas pendientes</h3>
                  <div className="edicion-formulario-preguntas">
                    {preguntasFormulario
                      .filter(
                        (pregunta) =>
                          sesion.actual
                            .find((evento) => evento.id === formulario.idEvento)
                            ?.faltan.includes(pregunta.campo),
                      )
                      .map(renderizarPregunta)}
                  </div>
                </section>
              ) : null}
              <section className="edicion-seguimiento">
                <h3>Datos de seguimiento</h3>
                <div className="edicion-formulario-preguntas">
                  {preguntasFormulario
                    .filter(
                      (pregunta) =>
                        !formulario.idEvento ||
                        !sesion.actual
                          .find((evento) => evento.id === formulario.idEvento)
                          ?.faltan.includes(pregunta.campo),
                    )
                    .map(renderizarPregunta)}
                </div>
              </section>
              {errorFormulario && (
                <p className="edicion-aviso-error" role="alert">
                  {errorFormulario}
                </p>
              )}
              <footer className="edicion-modal-acciones">
                <button
                  type="button"
                  className="edicion-boton-secundario"
                  onClick={limpiarFormulario}
                >
                  Cancelar
                </button>
                <button type="submit" className="edicion-boton-guardar">
                  {formulario.modo === 'editar' ? 'Aplicar cambios' : 'Agregar evento'}
                </button>
              </footer>
            </form>
          </div>
        </div>
      )}

      {confirmarSalida && (
        <div className="edicion-modal-fondo edicion-modal-salida">
          <section
            className="edicion-dialogo-salida"
            role="dialog"
            aria-modal="true"
            aria-labelledby="edicion-salida-titulo"
          >
            <h2 id="edicion-salida-titulo">Hay cambios sin guardar</h2>
            <p>¿Querés guardar los cambios antes de salir?</p>
            <div className="edicion-modal-acciones">
              <button
                type="button"
                className="edicion-boton-guardar"
                autoFocus
                onClick={() => void guardarYSalir()}
              >
                Guardar y salir
              </button>
              <button
                type="button"
                className="edicion-boton-peligro"
                onClick={salirSinGuardar}
              >
                Salir sin guardar
              </button>
              <button
                type="button"
                className="edicion-boton-secundario"
                onClick={() => setConfirmarSalida(false)}
              >
                Seguir editando
              </button>
            </div>
          </section>
        </div>
      )}
    </main>
  );
}
