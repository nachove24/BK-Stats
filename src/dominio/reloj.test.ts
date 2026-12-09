import { describe, expect, it } from 'vitest';
import { completarEvento, crearEvento } from './eventos.ts';
import {
  ajustar,
  alternar,
  aplicarReglaDeReloj,
  crearReloj,
  fijarRestante,
  iniciar,
  obtenerRestanteMs,
  pausar,
  periodoTerminado,
  relojMsParaEvento,
  siguientePeriodo,
} from './reloj.ts';

describe('reloj del partido', () => {
  it('1. Corre 3 s y pausa: restante = duración - 3 s exactos', () => {
    const reloj0 = crearReloj();
    const t0 = 1_000_000;
    const corriendo = iniciar(reloj0, t0);
    const pausado = pausar(corriendo, t0 + 3_000);

    expect(pausado.corriendo).toBe(false);
    expect(obtenerRestanteMs(pausado, t0 + 3_000)).toBe(600_000 - 3_000);
    expect(reloj0.corriendo).toBe(false);
  });

  it('2. Varias pausas y reanudaciones acumulan bien el tiempo', () => {
    let reloj = crearReloj({ duracionPeriodoMs: 60_000 });
    reloj = iniciar(reloj, 10_000); // corre 2.5s
    reloj = pausar(reloj, 12_500);
    expect(obtenerRestanteMs(reloj, 20_000)).toBe(57_500);

    reloj = alternar(reloj, 20_000); // reanuda y corre 4s
    reloj = alternar(reloj, 24_000); // pausa
    expect(obtenerRestanteMs(reloj, 50_000)).toBe(53_500);

    reloj = iniciar(reloj, 50_000); // corre 1.5s más
    expect(obtenerRestanteMs(reloj, 51_500)).toBe(52_000);
  });

  it('3. Pausado, el restante no cambia aunque pase el ahora', () => {
    const reloj = pausar(iniciar(crearReloj(), 1_000), 6_000);
    expect(obtenerRestanteMs(reloj, 6_000)).toBe(595_000);
    expect(obtenerRestanteMs(reloj, 999_999)).toBe(595_000);
  });

  it('4. ajustar ±1s y ±5s corriendo y pausado respeta límites 0 y duración', () => {
    // Pausado cerca del máximo
    let pausado = crearReloj({ duracionPeriodoMs: 10_000 });
    pausado = ajustar(pausado, -5_000, 1_000);
    expect(obtenerRestanteMs(pausado, 1_000)).toBe(5_000);
    pausado = ajustar(pausado, +1_000, 1_000);
    expect(obtenerRestanteMs(pausado, 1_000)).toBe(6_000);
    pausado = ajustar(pausado, +5_000, 1_000); // tope en 10_000
    expect(obtenerRestanteMs(pausado, 1_000)).toBe(10_000);
    expect(pausado.corriendo).toBe(false);

    // Corriendo: conserva estado corriendo y sigue descontando desde el nuevo restante
    let corriendo = iniciar(crearReloj({ duracionPeriodoMs: 10_000 }), 1_000);
    corriendo = ajustar(corriendo, -5_000, 3_000); // quedaban 8s -> ahora 3s
    expect(corriendo.corriendo).toBe(true);
    expect(obtenerRestanteMs(corriendo, 3_000)).toBe(3_000);
    expect(obtenerRestanteMs(corriendo, 4_000)).toBe(2_000);

    // Restar por debajo de 0 deja en 0 y pausa
    corriendo = ajustar(corriendo, -5_000, 4_000);
    expect(obtenerRestanteMs(corriendo, 4_000)).toBe(0);
    expect(corriendo.corriendo).toBe(false);
  });

  it('5. Al llegar a 0 queda pausado y periodoTerminado es true', () => {
    const corriendo = iniciar(crearReloj({ duracionPeriodoMs: 5_000 }), 1_000);
    expect(periodoTerminado(corriendo, 5_999)).toBe(false);
    expect(periodoTerminado(corriendo, 6_000)).toBe(true);
    expect(periodoTerminado(corriendo, 9_000)).toBe(true);
    expect(obtenerRestanteMs(corriendo, 9_000)).toBe(0);

    // Si llegó a 0 y se ajusta +1s, queda pausado en 1s para reanudar manualmente
    const ajustadoTrasTerminar = ajustar(corriendo, +1_000, 7_000);
    expect(ajustadoTrasTerminar.corriendo).toBe(false);
    expect(obtenerRestanteMs(ajustadoTrasTerminar, 9_000)).toBe(1_000);

    // Intentar iniciar en 0 mantiene pausado
    const enCero = fijarRestante(corriendo, 0, 2_000);
    expect(enCero.corriendo).toBe(false);
    expect(iniciar(enCero, 3_000).corriendo).toBe(false);
  });

  it('fijarRestante mantiene corriendo si > 0 y pausa si es 0', () => {
    const corriendo = iniciar(crearReloj({ duracionPeriodoMs: 60_000 }), 1_000);
    const corregido = fijarRestante(corriendo, 15_000, 5_000);
    expect(corregido.corriendo).toBe(true);
    expect(obtenerRestanteMs(corregido, 7_000)).toBe(13_000);
  });

  it('6. siguientePeriodo reinicia el tiempo y el período 5 es prórroga con su duración', () => {
    let reloj = crearReloj({
      duracionPeriodoMs: 600_000,
      periodosRegulares: 4,
      duracionProrrogaMs: 300_000,
    });
    reloj = iniciar(reloj, 1_000);
    expect(reloj.periodo).toBe(1);

    reloj = siguientePeriodo(reloj);
    expect(reloj.periodo).toBe(2);
    expect(reloj.corriendo).toBe(false);
    expect(obtenerRestanteMs(reloj, 5_000)).toBe(600_000);

    reloj = siguientePeriodo(siguientePeriodo(siguientePeriodo(reloj)));
    expect(reloj.periodo).toBe(5);
    expect(reloj.corriendo).toBe(false);
    expect(obtenerRestanteMs(reloj, 5_000)).toBe(300_000);
  });

  it('7 y 8. Integración con eventos: falta pausa; pérdida por robo no; pérdida "pasos" pausa al completarse conservando relojMs del toque', () => {
    let reloj = iniciar(crearReloj({ duracionPeriodoMs: 600_000 }), 10_000);

    // Tiro normal no pausa
    const tiro = crearEvento({
      id: 't1',
      partidoId: 'p1',
      periodo: reloj.periodo,
      relojMs: relojMsParaEvento(reloj, 12_000),
      equipoId: 'eqA',
      jugadorId: 'j1',
      tipo: 'tiro2',
      datos: { resultado: 'convertido', sinAsistencia: true },
    });
    reloj = aplicarReglaDeReloj(reloj, tiro, 12_000);
    expect(reloj.corriendo).toBe(true);

    // Pérdida sin tipo aún (pendiente): NO pausa al crear y guarda relojMs del toque (596_000)
    const tToquePerdida = 14_000;
    const relojMsGuardado = relojMsParaEvento(reloj, tToquePerdida);
    expect(relojMsGuardado).toBe(596_000);

    const perdidaPendiente = crearEvento({
      id: 'per1',
      partidoId: 'p1',
      periodo: reloj.periodo,
      relojMs: relojMsGuardado,
      equipoId: 'eqA',
      jugadorId: 'j1',
      tipo: 'perdida',
    });
    reloj = aplicarReglaDeReloj(reloj, perdidaPendiente, tToquePerdida);
    expect(reloj.corriendo).toBe(true);

    // Si se completa como "robo" en t=16_000, sigue corriendo
    const [perdidaRobo] = completarEvento([perdidaPendiente], 'per1', {
      datos: { tipo: 'robo', roboJugadorId: 'j2' },
    });
    reloj = aplicarReglaDeReloj(reloj, perdidaRobo!, 16_000);
    expect(reloj.corriendo).toBe(true);
    expect(perdidaRobo?.relojMs).toBe(596_000);

    // Si en cambio se completa como "pasos" en t=17_000, recién ahí pausa y relojMs sigue siendo 596_000
    const [perdidaPasos] = completarEvento([perdidaPendiente], 'per1', {
      datos: { tipo: 'pasos' },
    });
    reloj = aplicarReglaDeReloj(reloj, perdidaPasos!, 17_000);
    expect(reloj.corriendo).toBe(false);
    expect(obtenerRestanteMs(reloj, 20_000)).toBe(593_000);
    expect(perdidaPasos?.relojMs).toBe(596_000);

    // Reanuda en t=20_000 y ocurre una falta pendiente (sin jugador): pausa inmediatamente
    reloj = iniciar(reloj, 20_000);
    const faltaPendiente = crearEvento({
      id: 'fal1',
      partidoId: 'p1',
      periodo: reloj.periodo,
      relojMs: relojMsParaEvento(reloj, 22_000),
      equipoId: 'eqB',
      tipo: 'falta',
      datos: { tipo: 'personal' },
    });
    reloj = aplicarReglaDeReloj(reloj, faltaPendiente, 22_000);
    expect(reloj.corriendo).toBe(false);
    expect(obtenerRestanteMs(reloj, 25_000)).toBe(591_000);
  });
});
