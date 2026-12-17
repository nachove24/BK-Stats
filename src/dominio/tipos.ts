export interface Equipo {
  id: string;
  nombre: string;
}

export interface Jugador {
  id: string;
  numero: number;
  nombre: string;
  equipoId: string;
}

export interface Partido {
  id: string;
  equipos: [Equipo, Equipo];
  jugadores: Jugador[];
  periodos: number;
  /** Cinco jugadores iniciales por equipoId. */
  quintetosIniciales?: Record<string, string[]>;
}

export type TipoEvento =
  | 'tiro2'
  | 'tiro3'
  | 'tiroLibre'
  | 'puntosEquipo'
  | 'rebote'
  | 'falta'
  | 'perdida'
  | 'robo'
  | 'tapon'
  | 'tiempoMuerto'
  | 'sustitucion';

export type EstadoEvento = 'completo' | 'pendiente';

export type ResultadoTiro = 'convertido' | 'errado';

export type TipoRebote = 'ofensivo' | 'defensivo';

export interface ReboteEnTiro {
  tipo: TipoRebote;
  equipoId: string;
  jugadorId?: string;
  reboteDeEquipo?: boolean;
}

export type TipoFalta =
  | 'personal'
  | 'ofensiva'
  | 'tecnica'
  | 'antideportiva'
  | 'descalificante';

export type FaltaSobreTiro = 'ninguno' | 'tiro2' | 'tiro3';

export type TipoPerdida =
  | 'fueraDeLimites'
  | 'robo'
  | 'pasos'
  | 'cambioDireccion'
  | 'otra';

export interface DatosTiro {
  resultado?: ResultadoTiro;
  asistenciaJugadorId?: string;
  sinAsistencia?: boolean;
  bloqueado?: boolean;
  taponJugadorId?: string;
  taponEquipoId?: string;
  rebote?: ReboteEnTiro;
  soloEquipo?: boolean;
}

export interface DatosTiroLibre {
  resultado?: ResultadoTiro;
  rebote?: ReboteEnTiro;
  sinRebote?: boolean;
  soloEquipo?: boolean;
}

export interface DatosPuntosEquipo {
  puntos: number;
  nota?: string;
}

export interface DatosRebote {
  tipo?: TipoRebote;
  reboteDeEquipo?: boolean;
  soloEquipo?: boolean;
}

export interface DatosFalta {
  tipo?: TipoFalta;
  jugadorRecibeId?: string;
  sobreTiro?: FaltaSobreTiro;
  tirosLibres?: number;
  soloEquipo?: boolean;
}

export interface DatosPerdida {
  tipo?: TipoPerdida;
  roboJugadorId?: string;
  roboEquipoId?: string;
  soloEquipo?: boolean;
}

export interface DatosRobo {
  soloEquipo?: boolean;
  [clave: string]: unknown;
}

export interface DatosTapon {
  soloEquipo?: boolean;
  [clave: string]: unknown;
}

export interface DatosTiempoMuerto {
  [clave: string]: unknown;
}

export interface DatosSustitucion {
  sale: string;
  entra: string;
}

export interface DatosEventoPorTipo {
  tiro2: DatosTiro;
  tiro3: DatosTiro;
  tiroLibre: DatosTiroLibre;
  puntosEquipo: DatosPuntosEquipo;
  rebote: DatosRebote;
  falta: DatosFalta;
  perdida: DatosPerdida;
  robo: DatosRobo;
  tapon: DatosTapon;
  tiempoMuerto: DatosTiempoMuerto;
  sustitucion: DatosSustitucion;
}

export interface EventoBase<T extends TipoEvento = TipoEvento> {
  id: string;
  partidoId: string;
  periodo: number;
  relojMs: number;
  /** Secuencia monotónica de creación para desempatar eventos con igual período y relojMs. */
  ordenCreacion: number;
  zona?: string;
  equipoId?: string;
  jugadorId?: string;
  tipo: T;
  datos: DatosEventoPorTipo[T];
  estado: EstadoEvento;
  faltan: string[];
}

export type Evento = { [K in TipoEvento]: EventoBase<K> }[TipoEvento];

export interface EstadisticaTiro {
  intentos: number;
  convertidos: number;
  porcentaje: number;
}

export interface EstadisticaRebotes {
  ofensivo: number;
  defensivo: number;
  total: number;
}

export interface EstadisticasBase {
  pts: number;
  tc: EstadisticaTiro;
  triples: EstadisticaTiro;
  tl: EstadisticaTiro;
  reb: EstadisticaRebotes;
  ast: number;
  rob: number;
  tap: number;
  per: number;
  faltas: number;
}

export type CodigoErrorConsistencia =
  | 'QUINTETO_INICIAL_INVALIDO'
  | 'SUSTITUCION_INCOMPLETA'
  | 'SUSTITUCION_MISMO_JUGADOR'
  | 'SUSTITUCION_EQUIPO_INVALIDO'
  | 'SUSTITUCION_NO_EN_PISTA'
  | 'SUSTITUCION_YA_EN_PISTA';

export interface ErrorConsistencia {
  codigo: CodigoErrorConsistencia;
  mensaje: string;
  eventoId?: string;
  equipoId?: string;
}

export interface EstadisticasJugador extends EstadisticasBase {
  jugadorId: string;
  equipoId: string;
  minutos: number;
  masMenos: number;
}

export interface EstadisticasEquipo extends EstadisticasBase {
  equipoId: string;
}

export interface ResumenEstadisticas {
  marcador: Record<string, number>;
  equipos: Record<string, EstadisticasEquipo>;
  jugadores: Record<string, EstadisticasJugador>;
  errores: ErrorConsistencia[];
}
