import { CONFIG_EVENTOS } from '../dominio/configEventos.ts';
import type { ErrorConsistencia, Evento, Partido } from '../dominio/tipos.ts';
import { describirEventoHistorial, ETIQUETAS_OPCIONES, nombreJugadorCorto } from './formato.ts';

export type ResultadoTiempoEdicion =
  | { valido: true; relojMs: number }
  | { valido: false; error: string };

export type OpcionSalidaEdicion = 'guardar' | 'descartar' | 'seguir';

export type DecisionSalidaEdicion =
  | 'sin-confirmacion'
  | 'guardar-y-salir'
  | 'salir-sin-guardar'
  | 'seguir-editando';

const MENSAJES_ERRORES_CONSISTENCIA: Record<
  ErrorConsistencia['codigo'],
  string
> = {
  QUINTETO_INICIAL_INVALIDO:
    'El quinteto inicial debe tener exactamente cinco jugadores válidos del equipo.',
  SUSTITUCION_INCOMPLETA:
    'La sustitución no tiene equipo, jugador que sale o jugador que entra.',
  SUSTITUCION_MISMO_JUGADOR:
    'El mismo jugador no puede salir y entrar en una sustitución.',
  SUSTITUCION_EQUIPO_INVALIDO:
    'Los jugadores de la sustitución deben pertenecer al equipo indicado.',
  SUSTITUCION_NO_EN_PISTA:
    'El jugador indicado para salir no estaba en pista.',
  SUSTITUCION_YA_EN_PISTA:
    'El jugador indicado para entrar ya estaba en pista.',
};

function etiquetaFaltante(evento: Evento, campo: string): string {
  return (
    CONFIG_EVENTOS[evento.tipo].preguntas.find(
      (pregunta) => pregunta.campo === campo,
    )?.etiqueta ?? campo
  );
}

function describirRebote(
  partido: Partido,
  tipo: string | undefined,
  equipoId: string | undefined,
  jugadorId: string | undefined,
  reboteDeEquipo: boolean | undefined,
): string | undefined {
  if (!tipo && !equipoId && !jugadorId && !reboteDeEquipo) return undefined;
  const equipo = partido.equipos.find((item) => item.id === equipoId)?.nombre;
  const tomador = jugadorId
    ? nombreJugadorCorto(partido, jugadorId)
    : reboteDeEquipo
      ? 'equipo'
      : equipo;
  const etiquetaTipo = tipo ? ETIQUETAS_OPCIONES[tipo] ?? tipo : 'rebote';
  return `Rebote ${etiquetaTipo.toLowerCase()}${tomador ? ` de ${tomador}` : ''}`;
}

export function formatearTiempoEdicion(relojMs: number): string {
  const segundos = Math.floor(Math.max(0, relojMs) / 1000);
  return `${String(Math.floor(segundos / 60)).padStart(2, '0')}:${String(
    segundos % 60,
  ).padStart(2, '0')}`;
}

export function parsearTiempoEdicion(
  texto: string,
  duracionPeriodoMs: number,
): ResultadoTiempoEdicion {
  const coincidencia = /^(\d+):([0-5]\d)$/.exec(texto.trim());
  if (!coincidencia) {
    return {
      valido: false,
      error: 'Ingresá el tiempo como mm:ss, con segundos entre 00 y 59.',
    };
  }
  const minutos = Number(coincidencia[1]);
  const segundos = Number(coincidencia[2]);
  const relojMs = (minutos * 60 + segundos) * 1000;
  if (relojMs > duracionPeriodoMs) {
    return {
      valido: false,
      error: `El tiempo supera la duración del período (${formatearTiempoEdicion(duracionPeriodoMs)}).`,
    };
  }
  return { valido: true, relojMs };
}

export function describirEventoEdicion(
  evento: Evento,
  partido: Partido,
): string {
  const detalles: string[] = [];
  switch (evento.tipo) {
    case 'tiro2':
    case 'tiro3':
    case 'tiroLibre': {
      if (evento.tipo !== 'tiroLibre') {
        if (evento.datos.asistenciaJugadorId) {
          detalles.push(
            `Asistencia: ${nombreJugadorCorto(
              partido,
              evento.datos.asistenciaJugadorId,
            )}`,
          );
        } else if (evento.datos.sinAsistencia) {
          detalles.push('Sin asistencia');
        }
        if (evento.datos.bloqueado) detalles.push('Bloqueado');
        if (evento.datos.taponJugadorId) {
          detalles.push(
            `Tapón: ${nombreJugadorCorto(
              partido,
              evento.datos.taponJugadorId,
            )}`,
          );
        } else if (evento.datos.taponEquipoId) {
          detalles.push(
            `Tapón de ${
              partido.equipos.find(
                (equipo) => equipo.id === evento.datos.taponEquipoId,
              )?.nombre ?? 'equipo'
            }`,
          );
        }
      }
      if (evento.datos.rebote) {
        const rebote = describirRebote(
          partido,
          evento.datos.rebote.tipo,
          evento.datos.rebote.equipoId,
          evento.datos.rebote.jugadorId,
          evento.datos.rebote.reboteDeEquipo,
        );
        if (rebote) detalles.push(rebote);
      }
      if (evento.tipo === 'tiroLibre' && evento.datos.sinRebote) {
        detalles.push('Sin rebote');
      }
      break;
    }
    case 'puntosEquipo':
      if (evento.datos.nota) detalles.push(`Nota: ${evento.datos.nota}`);
      break;
    case 'rebote':
      if (evento.datos.reboteDeEquipo) detalles.push('Rebote de equipo');
      break;
    case 'falta':
      if (evento.datos.jugadorRecibeId) {
        detalles.push(
          `Recibe: ${nombreJugadorCorto(
            partido,
            evento.datos.jugadorRecibeId,
          )}`,
        );
      }
      if (evento.datos.sobreTiro) {
        detalles.push(
          `Sobre ${ETIQUETAS_OPCIONES[evento.datos.sobreTiro] ?? evento.datos.sobreTiro}`,
        );
      }
      if (evento.datos.tirosLibres !== undefined) {
        detalles.push(`${evento.datos.tirosLibres} tiros libres`);
      }
      break;
    case 'perdida':
      if (evento.datos.roboJugadorId) {
        detalles.push(
          `Robo: ${nombreJugadorCorto(
            partido,
            evento.datos.roboJugadorId,
          )}`,
        );
      } else if (evento.datos.roboEquipoId) {
        detalles.push(
          `Robo de ${
            partido.equipos.find(
              (equipo) => equipo.id === evento.datos.roboEquipoId,
            )?.nombre ?? 'equipo'
          }`,
        );
      }
      break;
    case 'robo':
    case 'tapon':
    case 'tiempoMuerto':
    case 'sustitucion':
      break;
  }

  const base = describirEventoHistorial(evento, partido);
  const faltantes =
    evento.estado === 'pendiente'
      ? evento.faltan.map((campo) => etiquetaFaltante(evento, campo))
      : [];
  return [
    base,
    ...detalles,
    ...(faltantes.length > 0
      ? [`Pendiente: falta ${faltantes.join(', ')}`]
      : []),
  ].join(' · ');
}

export function mensajeErrorConsistencia(
  error: ErrorConsistencia,
): string {
  return MENSAJES_ERRORES_CONSISTENCIA[error.codigo];
}

export function decidirSalidaEdicion(
  cambiosSinGuardar: boolean,
  opcion?: OpcionSalidaEdicion,
): DecisionSalidaEdicion {
  if (!cambiosSinGuardar) return 'sin-confirmacion';
  switch (opcion) {
    case 'guardar':
      return 'guardar-y-salir';
    case 'descartar':
      return 'salir-sin-guardar';
    case 'seguir':
      return 'seguir-editando';
    default:
      return 'seguir-editando';
  }
}
