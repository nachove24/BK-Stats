import { create } from 'zustand';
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

  iniciarPartido: (configuracion: ConfiguracionPartido, ahora: number) => void;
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
  abrirEvento: (eventoId: string) => void;
  cerrarEventoActivo: () => void;
  deshacer: () => void;
}

export function crearTiendaPartido(
  partidoInicial: Partido = PARTIDO_PRUEBA,
  configReloj?: Partial<ConfigReloj>,
) {
  return create<EstadoTiendaPartido>((set, get) => ({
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

    iniciarPartido: (configuracion, ahora) => {
      const resultado = crearPartidoDesdeConfiguracion(configuracion, ahora);
      set({
        partido: resultado.partido,
        eventos: [],
        reloj: crearReloj(resultado.configReloj),
        eventoActivoId: null,
        zonaActiva: null,
        equipoSeleccionadoId: EQUIPO_PROPIO_ID,
        modoSoloMiEquipo: resultado.modoSoloMiEquipo,
        coloresEquipos: resultado.coloresEquipos,
      });
    },

    alternarReloj: (ahora) =>
      set((estado) => ({
        reloj: alternar(estado.reloj, ahora),
      })),

    iniciarReloj: (ahora) =>
      set((estado) => ({
        reloj: iniciar(estado.reloj, ahora),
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
}

export const useTiendaPartido = crearTiendaPartido();
