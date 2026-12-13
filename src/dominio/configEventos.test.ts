import { describe, expect, it } from 'vitest';
import { CONFIG_EVENTOS } from './configEventos.ts';

function alcancePregunta(tipo: keyof typeof CONFIG_EVENTOS, campo: string) {
  return CONFIG_EVENTOS[tipo].preguntas.find(
    (pregunta) => pregunta.campo === campo,
  )?.alcanceEquipo;
}

describe('alcance de jugadores por equipo en preguntas de seguimiento', () => {
  it('limita la asistencia y el jugador que lanza al equipo del evento', () => {
    expect(alcancePregunta('tiro2', 'datos.asistencia')).toBe('mismo');
    expect(alcancePregunta('tiro2', 'jugadorId')).toBe('mismo');
  });

  it('permite rebote de ambos equipos y asigna las demás preguntas al contrario', () => {
    expect(alcancePregunta('tiro2', 'datos.rebote')).toBe('ambos');
    expect(alcancePregunta('tiroLibre', 'datos.rebote')).toBe('ambos');
    expect(alcancePregunta('tiro2', 'datos.taponJugadorId')).toBe('contrario');
    expect(alcancePregunta('perdida', 'datos.roboJugadorId')).toBe('contrario');
    expect(alcancePregunta('falta', 'datos.jugadorRecibeId')).toBe('contrario');
    expect(alcancePregunta('falta', 'jugadorId')).toBe('mismo');
  });
});
