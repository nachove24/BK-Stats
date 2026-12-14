import { describe, expect, it } from 'vitest';
import { EQUIPO_PROPIO_ID, EQUIPO_RIVAL_ID, PARTIDO_PRUEBA } from '../datosPrueba.ts';
import { crearEvento } from '../dominio/eventos.ts';
import type { CodigoErrorConsistencia, Evento } from '../dominio/tipos.ts';
import {
  decidirSalidaEdicion,
  describirEventoEdicion,
  formatearTiempoEdicion,
  mensajeErrorConsistencia,
  parsearTiempoEdicion,
} from './edicionEventos.ts';

const RELOJ_PERIODO_MS = 600_000;

describe('utilidades de pantalla de edición', () => {
  it('convierte mm:ss y valida el formato y el límite del período', () => {
    expect(parsearTiempoEdicion('04:05', RELOJ_PERIODO_MS)).toEqual({
      valido: true,
      relojMs: 245_000,
    });
    expect(formatearTiempoEdicion(245_999)).toBe('04:05');
    expect(parsearTiempoEdicion('10:00', RELOJ_PERIODO_MS)).toEqual({
      valido: true,
      relojMs: RELOJ_PERIODO_MS,
    });
    expect(parsearTiempoEdicion('4:5', RELOJ_PERIODO_MS).valido).toBe(false);
    expect(parsearTiempoEdicion('04:60', RELOJ_PERIODO_MS).valido).toBe(false);
    expect(parsearTiempoEdicion('10:01', RELOJ_PERIODO_MS)).toMatchObject({
      valido: false,
      error: expect.stringContaining('supera la duración'),
    });
  });

  it('describe los diez tipos de evento con datos completos o pendientes', () => {
    const crear = (tipo: Evento['tipo'], datos: Record<string, unknown> = {}) =>
      crearEvento({
        id: `evento-${tipo}`,
        partidoId: PARTIDO_PRUEBA.id,
        periodo: 2,
        relojMs: 330_000,
        equipoId: EQUIPO_PROPIO_ID,
        jugadorId: tipo === 'tiempoMuerto' || tipo === 'sustitucion' ? undefined : 'p7',
        tipo,
        datos,
      }) as Evento;
    const eventos = [
      crear('tiro2', { resultado: 'convertido', asistenciaJugadorId: 'p5' }),
      crear('tiro3'),
      crear('tiroLibre', { resultado: 'errado', sinRebote: true }),
      crear('rebote', { tipo: 'ofensivo' }),
      crear('falta', { tipo: 'personal', jugadorRecibeId: 'r4', tirosLibres: 2 }),
      crear('perdida', { tipo: 'robo', roboJugadorId: 'r4' }),
      crear('robo'),
      crear('tapon'),
      crear('tiempoMuerto'),
      crear('sustitucion', { sale: 'p7', entra: 'p12' }),
    ];
    const descripciones = eventos.map((evento) =>
      describirEventoEdicion(evento, PARTIDO_PRUEBA),
    );

    expect(descripciones[0]).toContain('Asistencia: #5 Lucas');
    expect(descripciones[1]).toContain('Pendiente: falta');
    expect(descripciones[2]).toContain('Sin rebote');
    expect(descripciones[3]).toContain('Rebote (Ofensivo)');
    expect(descripciones[4]).toContain('Recibe: #4 Rival');
    expect(descripciones[5]).toContain('Robo: #4 Rival');
    expect(descripciones[6]).toContain('Robo');
    expect(descripciones[7]).toContain('Tapón');
    expect(descripciones[8]).toContain('Tiempo muerto');
    expect(descripciones[9]).toContain('Cambio: sale');
  });

  it('traduce todos los códigos de error de consistencia', () => {
    const codigos: CodigoErrorConsistencia[] = [
      'QUINTETO_INICIAL_INVALIDO',
      'SUSTITUCION_INCOMPLETA',
      'SUSTITUCION_MISMO_JUGADOR',
      'SUSTITUCION_EQUIPO_INVALIDO',
      'SUSTITUCION_NO_EN_PISTA',
      'SUSTITUCION_YA_EN_PISTA',
    ];
    const mensajes = codigos.map((codigo) =>
      mensajeErrorConsistencia({
        codigo,
        mensaje: 'mensaje de dominio',
      }),
    );

    expect(mensajes).toHaveLength(codigos.length);
    expect(mensajes.every((mensaje) => mensaje.length > 10)).toBe(true);
    expect(new Set(mensajes).size).toBe(codigos.length);
  });

  it('solo pide confirmación de salida cuando hay cambios pendientes', () => {
    expect(decidirSalidaEdicion(false)).toBe('sin-confirmacion');
    expect(decidirSalidaEdicion(true)).toBe('seguir-editando');
    expect(decidirSalidaEdicion(true, 'guardar')).toBe('guardar-y-salir');
    expect(decidirSalidaEdicion(true, 'descartar')).toBe('salir-sin-guardar');
    expect(decidirSalidaEdicion(true, 'seguir')).toBe('seguir-editando');
  });

  it('incluye la etiqueta de rival y mantiene descripciones localizadas', () => {
    const tiro = crearEvento({
      id: 'tiro-rival',
      partidoId: PARTIDO_PRUEBA.id,
      periodo: 1,
      relojMs: 500_000,
      equipoId: EQUIPO_RIVAL_ID,
      jugadorId: 'r4',
      tipo: 'tiro2',
      datos: { resultado: 'errado', bloqueado: true, taponJugadorId: 'p5' },
    });

    expect(describirEventoEdicion(tiro, PARTIDO_PRUEBA)).toContain('Tapón: #5 Lucas');
  });
});
