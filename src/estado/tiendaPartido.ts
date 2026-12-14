import { create, type StoreApi, type UseBoundStore } from 'zustand';
import { EQUIPO_PROPIO_ID, PARTIDO_PRUEBA } from '../datosPrueba.ts';
import {
  agregarEvento,
  completarEvento,
  crearEvento,
  deshacerUltimoEvento,
  type ActualizacionEvento,
} from '../dominio/eventos.ts';
import {
  ajustar,
  alternar,
  aplicarReglaDeReloj,
  crearReloj,
  iniciar,
  pausar,
  obtenerRestanteMs,
  relojMsParaEvento,
  siguientePeriodo as avanzarPeriodoReloj,
  type ConfigReloj,
  type Reloj,
} from '../dominio/reloj.ts';
import type {
  DatosEventoPorTipo,
  Evento,
  EventoBase,
  Partido,
  TipoEvento,
} from '../dominio/tipos.ts';
import {
  COLORES_EQUIPO_INICIALES,
  crearPartidoDesdeConfiguracion,
  type ConfiguracionPartido,
} from '../util/configuracionPartido.ts';
import { crearRepositorioPartidos } from '../persistencia/crearRepositorioPartidos.ts';
import {
  migrar,
  type DocumentoPartidoV1,
  type EstadoDocumentoPartido,
  type RepositorioPartidos,
} from '../persistencia/RepositorioPartidos.ts';
import {
  ejecutarImportacionPartidos,
  ordenarPartidos,
  type DecisionDuplicado,
  type ResultadoImportacion,
} from '../persistencia/respaldoPartidos.ts';

const DEMORA_GUARDADO_MS = 300;
const AVISO_SOLO_MEMORIA =
  'IndexedDB no está disponible; el partido solo se conserva en memoria mientras la app permanezca abierta.';
let secuenciaPartido = 0;

function describirError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function avisoDelRepositorio(
  repositorio: RepositorioPartidos,
): string | null {
  if (repositorio.aviso) return repositorio.aviso;
  return repositorio.persistencia === 'memoria' ? AVISO_SOLO_MEMORIA : null;
}

function ordenCreacionMaximo(eventos: readonly Evento[]): number {
  return Math.max(0, ...eventos.map((evento) => evento.ordenCreacion));
}

function crearDocumento(
  estado: EstadoTiendaPartido,
  ahora: number,
  estadoDocumento: EstadoDocumentoPartido,
): DocumentoPartidoV1 | null {
  if (estado.partidoCreadoEn === null) return null;
  return {
    version: 1,
    id: estado.partido.id,
    creadoEn: estado.partidoCreadoEn,
    actualizadoEn: ahora,
    estado: estadoDocumento,
    partido: estado.partido,
    eventos: estado.eventos,
    reloj: {
      config: estado.reloj.config,
      periodo: estado.reloj.periodo,
      restanteMs: obtenerRestanteMs(estado.reloj, ahora),
      estabaCorriendo: estado.reloj.corriendo,
    },
    modoRegistro: estado.modoSoloMiEquipo
      ? 'solo_mi_equipo'
      : 'ambos_equipos',
    metadataInterfaz: {
      coloresEquipos: estado.coloresEquipos,
      equipoVisibleId: estado.equipoSeleccionadoId,
    },
  };
}

export interface EntradaRegistroInmediato<T extends TipoEvento = TipoEvento> {
  tipo: T;
  equipoId: string;
  jugadorId?: string;
  datos?: Partial<DatosEventoPorTipo[T]>;
}

export interface ZonaActiva {
  id: string;
  marcaTiempo: number;
}

export interface EstadoTiendaPartido {
  partido: Partido;
  eventos: Evento[];
  reloj: Reloj;
  eventoActivoId: string | null;
  zonaActiva: ZonaActiva | null;
  equipoSeleccionadoId: string;
  modoSoloMiEquipo: boolean;
  coloresEquipos: Record<string, string>;
  partidoActivo: boolean;
  partidoCreadoEn: number | null;
  ultimoPartidoEnJuego: DocumentoPartidoV1 | null;
  persistenciaInicializada: boolean;
  persistenciaAviso: string | null;
  persistenciaError: string | null;
  guardadoEn: number | null;
  avisoRelojRetomado: boolean;

  iniciarPartido: (configuracion: ConfiguracionPartido, ahora: number) => void;
  cargarUltimoPartidoEnJuego: () => Promise<void>;
  retomarPartido: (ahora: number) => boolean;
  guardarAhora: (ahora: number) => Promise<void>;
  finalizarPartido: (ahora: number) => Promise<void>;
  listarPartidosGuardados: () => Promise<DocumentoPartidoV1[]>;
  eliminarPartidoGuardado: (id: string) => Promise<void>;
  reabrirPartidoGuardado: (id: string, ahora: number) => Promise<void>;
  retomarPartidoGuardado: (id: string, ahora: number) => Promise<boolean>;
  importarPartidosGuardados: (
    documentos: readonly DocumentoPartidoV1[],
    resolverDuplicado: (
      documento: DocumentoPartidoV1,
    ) => Promise<DecisionDuplicado>,
    generarIdCopia: (
      documento: DocumentoPartidoV1,
      intento: number,
    ) => string,
  ) => Promise<ResultadoImportacion>;
  alternarReloj: (ahora: number) => void;
  iniciarReloj: (ahora: number) => void;
  pausarReloj: (ahora: number) => void;
  ajustarReloj: (deltaMs: number, ahora: number) => void;
  siguientePeriodo: () => void;
  armarZona: (id: string, ahora: number) => void;
  desarmarZona: () => void;
  registrarSustitucion: (
    equipoId: string,
    sale: string,
    entra: string,
    ahora: number,
  ) => EventoBase<'sustitucion'>;
  seleccionarEquipo: (equipoId: string) => void;
  cambiarModoSoloMiEquipo: (soloMiEquipo: boolean) => void;

  registrarEventoInmediato: <T extends TipoEvento>(
    entrada: EntradaRegistroInmediato<T>,
    ahora: number,
  ) => EventoBase<T>;
  actualizarEventoActivo: (
    cambios: ActualizacionEvento,
    ahora: number,
    opciones?: { mantenerAbierto?: boolean },
  ) => void;
  reemplazarEventosPartidoActivo: (eventos: readonly Evento[]) => void;
  abrirEvento: (eventoId: string) => void;
  cerrarEventoActivo: () => void;
  deshacer: () => void;
}

export function crearTiendaPartido(
  partidoInicial: Partido = PARTIDO_PRUEBA,
  configReloj?: Partial<ConfigReloj>,
  repositorio: RepositorioPartidos = crearRepositorioPartidos(),
) {
  let tienda: UseBoundStore<StoreApi<EstadoTiendaPartido>>;
  let temporizadorGuardado: ReturnType<typeof setTimeout> | null = null;
  let colaGuardados: Promise<void> = Promise.resolve();
  let secuenciaOrdenCreacion = 0;

  const guardarDocumento = async (
    ahora: number,
    estadoDocumento: EstadoDocumentoPartido,
  ): Promise<void> => {
    if (temporizadorGuardado !== null) {
      clearTimeout(temporizadorGuardado);
      temporizadorGuardado = null;
    }

    const documento = crearDocumento(
      tienda.getState(),
      ahora,
      estadoDocumento,
    );
    if (!documento) return;

    const operacion = colaGuardados
      .then(async () => {
        await repositorio.guardar(documento);
        const aviso = avisoDelRepositorio(repositorio);
        tienda.setState((estado) => ({
          guardadoEn: ahora,
          persistenciaAviso: aviso,
          persistenciaError: null,
          ...(estadoDocumento === 'en_juego' &&
          estado.partido.id === documento.id
            ? { ultimoPartidoEnJuego: documento }
            : {}),
        }));
      })
      .catch((error: unknown) => {
        tienda.setState({
          persistenciaError: `No se pudo guardar el partido: ${describirError(error)}`,
        });
      });

    colaGuardados = operacion;
    await operacion;
  };

  tienda = create<EstadoTiendaPartido>((set, get) => ({
    partido: partidoInicial,
    eventos: [],
    zonaActiva: null,
    equipoSeleccionadoId: EQUIPO_PROPIO_ID,
    modoSoloMiEquipo: false,
    coloresEquipos: { ...COLORES_EQUIPO_INICIALES },
    reloj: crearReloj({
      periodosRegulares: partidoInicial.periodos,
      ...configReloj,
    }),
    eventoActivoId: null,
    partidoActivo: false,
    partidoCreadoEn: null,
    ultimoPartidoEnJuego: null,
    persistenciaInicializada: false,
    persistenciaAviso: avisoDelRepositorio(repositorio),
    persistenciaError: null,
    guardadoEn: null,
    avisoRelojRetomado: false,

    iniciarPartido: (configuracion, ahora) => {
      secuenciaPartido += 1;
      secuenciaOrdenCreacion = 0;
      const resultado = crearPartidoDesdeConfiguracion(
        configuracion,
        ahora,
        `partido-${ahora}-${String(secuenciaPartido).padStart(8, '0')}`,
      );
      set({
        partido: resultado.partido,
        eventos: [],
        reloj: crearReloj(resultado.configReloj),
        eventoActivoId: null,
        zonaActiva: null,
        equipoSeleccionadoId: EQUIPO_PROPIO_ID,
        modoSoloMiEquipo: resultado.modoSoloMiEquipo,
        coloresEquipos: resultado.coloresEquipos,
        partidoActivo: true,
        partidoCreadoEn: ahora,
        guardadoEn: null,
        avisoRelojRetomado: false,
      });
    },

    cargarUltimoPartidoEnJuego: async () => {
      try {
        const guardado = await repositorio.obtenerUltimoEnJuego();
        const documento = guardado ? migrar(guardado) : null;
        set({
          ultimoPartidoEnJuego: documento,
          persistenciaInicializada: true,
          persistenciaAviso: avisoDelRepositorio(repositorio),
        });
      } catch (error) {
        set({
          ultimoPartidoEnJuego: null,
          persistenciaInicializada: true,
          persistenciaError: `No se pudo recuperar el partido: ${describirError(error)}`,
        });
      }
    },

    retomarPartido: (ahora) => {
      void ahora;
      const guardado = get().ultimoPartidoEnJuego;
      if (!guardado) return false;

      try {
        const documento = migrar(guardado);
        secuenciaOrdenCreacion = ordenCreacionMaximo(documento.eventos);
        set({
          partido: documento.partido,
          eventos: documento.eventos,
          reloj: {
            config: documento.reloj.config,
            periodo: documento.reloj.periodo,
            restanteBaseMs: documento.reloj.restanteMs,
            corriendo: false,
            instanteInicioMs: null,
          },
          eventoActivoId: null,
          zonaActiva: null,
          equipoSeleccionadoId:
            documento.metadataInterfaz.equipoVisibleId,
          modoSoloMiEquipo:
            documento.modoRegistro === 'solo_mi_equipo',
          coloresEquipos: documento.metadataInterfaz.coloresEquipos,
          partidoActivo: true,
          partidoCreadoEn: documento.creadoEn,
          persistenciaInicializada: true,
          persistenciaAviso: avisoDelRepositorio(repositorio),
          guardadoEn: documento.actualizadoEn,
          avisoRelojRetomado: true,
        });
        return true;
      } catch (error) {
        set({
          persistenciaError: `No se pudo retomar el partido: ${describirError(error)}`,
        });
        return false;
      }
    },

    guardarAhora: (ahora) => guardarDocumento(ahora, 'en_juego'),

    finalizarPartido: async (ahora) => {
      if (!get().partidoActivo) return;
      await guardarDocumento(ahora, 'finalizado');
      set({
        partidoActivo: false,
        avisoRelojRetomado: false,
      });
      await get().cargarUltimoPartidoEnJuego();
    },

    listarPartidosGuardados: async () => {
      const documentos = (await repositorio.listar()).map(migrar);
      return ordenarPartidos(documentos);
    },

    eliminarPartidoGuardado: async (id) => {
      await repositorio.eliminar(id);
      if (get().ultimoPartidoEnJuego?.id === id) {
        await get().cargarUltimoPartidoEnJuego();
      }
    },

    reabrirPartidoGuardado: async (id, ahora) => {
      const guardado = await repositorio.obtener(id);
      if (!guardado) throw new Error('No se encontró el partido guardado.');
      const documento = migrar(guardado);
      await repositorio.guardar({
        ...documento,
        actualizadoEn: ahora,
        estado: 'en_juego',
        reloj: { ...documento.reloj, estabaCorriendo: false },
      });
      await get().cargarUltimoPartidoEnJuego();
    },

    retomarPartidoGuardado: async (id, ahora) => {
      try {
        const guardado = await repositorio.obtener(id);
        if (!guardado) throw new Error('No se encontró el partido guardado.');
        set({ ultimoPartidoEnJuego: migrar(guardado) });
        return get().retomarPartido(ahora);
      } catch (error) {
        set({
          persistenciaError: `No se pudo retomar el partido: ${describirError(error)}`,
        });
        return false;
      }
    },

    importarPartidosGuardados: async (
      documentos,
      resolverDuplicado,
      generarIdCopia,
    ) => {
      const resultado = await ejecutarImportacionPartidos(
        documentos,
        repositorio,
        resolverDuplicado,
        generarIdCopia,
      );
      await get().cargarUltimoPartidoEnJuego();
      return resultado;
    },

    alternarReloj: (ahora) =>
      set((estado) => {
        const reloj = alternar(estado.reloj, ahora);
        return {
          reloj,
          avisoRelojRetomado: reloj.corriendo
            ? false
            : estado.avisoRelojRetomado,
        };
      }),

    iniciarReloj: (ahora) =>
      set((estado) => ({
        reloj: iniciar(estado.reloj, ahora),
        avisoRelojRetomado: false,
      })),

    pausarReloj: (ahora) =>
      set((estado) => ({
        reloj: pausar(estado.reloj, ahora),
      })),

    ajustarReloj: (deltaMs, ahora) =>
      set((estado) => ({
        reloj: ajustar(estado.reloj, deltaMs, ahora),
      })),

    siguientePeriodo: () =>
      set((estado) => ({
        reloj: avanzarPeriodoReloj(estado.reloj),
      })),

    armarZona: (id, ahora) =>
      set((estado) => ({
        zonaActiva:
          estado.zonaActiva?.id === id ? null : { id, marcaTiempo: ahora },
      })),

    desarmarZona: () => set({ zonaActiva: null }),

    registrarSustitucion: (equipoId, sale, entra, ahora) =>
      get().registrarEventoInmediato(
        {
          tipo: 'sustitucion',
          equipoId,
          datos: { sale, entra },
        },
        ahora,
      ),

    seleccionarEquipo: (equipoId) =>
      set((estado) => {
        if (
          estado.modoSoloMiEquipo &&
          equipoId !== EQUIPO_PROPIO_ID
        ) {
          return {};
        }
        return { equipoSeleccionadoId: equipoId };
      }),

    cambiarModoSoloMiEquipo: (soloMiEquipo) =>
      set((estado) => ({
        modoSoloMiEquipo: soloMiEquipo,
        equipoSeleccionadoId: soloMiEquipo
          ? EQUIPO_PROPIO_ID
          : estado.equipoSeleccionadoId,
      })),

    registrarEventoInmediato: (entrada, ahora) => {
      const { partido, reloj, eventos, zonaActiva } = get();
      const relojMs = relojMsParaEvento(reloj, ahora);
      secuenciaOrdenCreacion = Math.max(
        secuenciaOrdenCreacion,
        ordenCreacionMaximo(eventos),
      );
      const esAccionDeJugador =
        entrada.jugadorId !== undefined &&
        [
          'tiro2',
          'tiro3',
          'tiroLibre',
          'rebote',
          'falta',
          'robo',
          'perdida',
          'tapon',
        ].includes(entrada.tipo);
      const zonaDelEvento =
        esAccionDeJugador &&
        zonaActiva &&
        ahora >= zonaActiva.marcaTiempo &&
        ahora - zonaActiva.marcaTiempo <= 8_000
          ? zonaActiva.id
          : undefined;

      const nuevoEvento = crearEvento({
        partidoId: partido.id,
        periodo: reloj.periodo,
        relojMs,
        ordenCreacion: ++secuenciaOrdenCreacion,
        zona: zonaDelEvento,
        equipoId: entrada.equipoId,
        jugadorId: entrada.jugadorId,
        tipo: entrada.tipo,
        datos: entrada.datos,
      });

      const eventoUnion = nuevoEvento as Evento;
      const nuevosEventos = agregarEvento(eventos, eventoUnion);
      const nuevoReloj = aplicarReglaDeReloj(reloj, eventoUnion, ahora);

      set({
        eventos: nuevosEventos,
        reloj: nuevoReloj,
        zonaActiva: esAccionDeJugador ? null : zonaActiva,
        eventoActivoId:
          nuevoEvento.estado === 'pendiente' ? nuevoEvento.id : null,
      });

      return nuevoEvento;
    },

    actualizarEventoActivo: (cambios, ahora, opciones) => {
      const { eventoActivoId, eventos, reloj } = get();
      if (!eventoActivoId) return;

      const nuevosEventos = completarEvento(eventos, eventoActivoId, cambios);
      const actualizado = nuevosEventos.find((e) => e.id === eventoActivoId);
      if (!actualizado) return;

      const nuevoReloj = aplicarReglaDeReloj(reloj, actualizado, ahora);
      const debeCerrar =
        actualizado.estado === 'completo' && !opciones?.mantenerAbierto;

      set({
        eventos: nuevosEventos,
        reloj: nuevoReloj,
        eventoActivoId: debeCerrar ? null : actualizado.id,
      });
    },

    reemplazarEventosPartidoActivo: (eventos) => {
      if (!get().partidoActivo) return;
      const nuevosEventos = [...structuredClone(eventos)];
      secuenciaOrdenCreacion = ordenCreacionMaximo(nuevosEventos);
      set((estado) => {
        const eventoActivo = nuevosEventos.find(
          (evento) => evento.id === estado.eventoActivoId,
        );
        return {
          eventos: nuevosEventos,
          eventoActivoId:
            eventoActivo?.estado === 'pendiente' ? eventoActivo.id : null,
        };
      });
    },

    abrirEvento: (eventoId) =>
      set({
        eventoActivoId: eventoId,
      }),

    cerrarEventoActivo: () =>
      set({
        eventoActivoId: null,
      }),

    deshacer: () =>
      set((estado) => {
        const nuevosEventos = deshacerUltimoEvento(estado.eventos);
        const sigueActivo =
          estado.eventoActivoId !== null &&
          nuevosEventos.some((e) => e.id === estado.eventoActivoId);

        return {
          eventos: nuevosEventos,
          eventoActivoId: sigueActivo ? estado.eventoActivoId : null,
        };
      }),
  }));

  tienda.subscribe((estado, anterior) => {
    const cambioPersistible =
      estado.partidoActivo &&
      (estado.partido.id !== anterior.partido.id ||
        estado.eventos !== anterior.eventos ||
        estado.reloj !== anterior.reloj ||
        estado.modoSoloMiEquipo !== anterior.modoSoloMiEquipo ||
        estado.coloresEquipos !== anterior.coloresEquipos ||
        estado.equipoSeleccionadoId !== anterior.equipoSeleccionadoId);
    if (!cambioPersistible) return;

    if (temporizadorGuardado !== null) {
      clearTimeout(temporizadorGuardado);
    }
    temporizadorGuardado = setTimeout(() => {
      temporizadorGuardado = null;
      void tienda.getState().guardarAhora(Date.now());
    }, DEMORA_GUARDADO_MS);
  });

  return tienda;
}

export const repositorioPartidosApp = crearRepositorioPartidos();
export const useTiendaPartido = crearTiendaPartido(
  PARTIDO_PRUEBA,
  undefined,
  repositorioPartidosApp,
);
