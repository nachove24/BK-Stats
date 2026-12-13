import { describe, expect, it } from 'vitest';
import { EQUIPO_PROPIO_ID, EQUIPO_RIVAL_ID } from '../datosPrueba.ts';
import { calcularEstadisticas } from '../dominio/estadisticas.ts';
import { obtenerRestanteMs } from '../dominio/reloj.ts';
import { crearTiendaPartido } from './tiendaPartido.ts';

describe('tiendaPartido (Zustand store)', () => {
  it('crea evento inmediato con relojMs del instante del toque', () => {
    const tienda = crearTiendaPartido();
    const t0 = 100_000;

    tienda.getState().iniciarReloj(t0);
    // Pasan 12.5 segundos desde el inicio
    const evento = tienda.getState().registrarEventoInmediato(
      {
        tipo: 'tiro2',
        equipoId: EQUIPO_PROPIO_ID,
        jugadorId: 'p4',
      },
      t0 + 12_500,
    );

    expect(evento.relojMs).toBe(600_000 - 12_500);
    expect(evento.periodo).toBe(1);
    expect(evento.estado).toBe('pendiente');
    expect(tienda.getState().eventoActivoId).toBe(evento.id);
    // El tiro no detiene el reloj
    expect(tienda.getState().reloj.corriendo).toBe(true);
  });

  it('guarda la zona armada en el evento y la desarma al registrar una acción', () => {
    const tienda = crearTiendaPartido();
    const ahora = 20_000;

    tienda.getState().armarZona('izq-pintura', ahora);
    const evento = tienda.getState().registrarEventoInmediato(
      {
        tipo: 'tiro2',
        equipoId: EQUIPO_PROPIO_ID,
        jugadorId: 'p4',
      },
      ahora + 1_000,
    );

    expect(evento.zona).toBe('izq-pintura');
    expect(tienda.getState().zonaActiva).toBeNull();
  });

  it('no agrega una zona que venció hace más de ocho segundos', () => {
    const tienda = crearTiendaPartido();

    tienda.getState().armarZona('der-pintura', 20_000);
    const evento = tienda.getState().registrarEventoInmediato(
      {
        tipo: 'tiro2',
        equipoId: EQUIPO_PROPIO_ID,
        jugadorId: 'p4',
      },
      28_001,
    );

    expect(evento.zona).toBeUndefined();
    expect(tienda.getState().zonaActiva).toBeNull();
  });

  it('desarma una zona al tocarla de nuevo', () => {
    const tienda = crearTiendaPartido();

    tienda.getState().armarZona('izq-pintura', 20_000);
    tienda.getState().armarZona('izq-pintura', 21_000);

    expect(tienda.getState().zonaActiva).toBeNull();
  });

  it('crea una acción sin zona cuando no hay ninguna armada', () => {
    const tienda = crearTiendaPartido();

    const evento = tienda.getState().registrarEventoInmediato(
      {
        tipo: 'tiro2',
        equipoId: EQUIPO_PROPIO_ID,
        jugadorId: 'p4',
      },
      20_000,
    );

    expect(evento.zona).toBeUndefined();
    expect(tienda.getState().zonaActiva).toBeNull();
  });

  it('flujo tiro convertido + asistencia actualiza marcador, estadísticas y cierra la ventanita', () => {
    const tienda = crearTiendaPartido();
    const t0 = 10_000;
    tienda.getState().iniciarReloj(t0);

    tienda.getState().registrarEventoInmediato(
      {
        tipo: 'tiro3',
        equipoId: EQUIPO_PROPIO_ID,
        jugadorId: 'p7',
      },
      t0 + 5_000,
    );

    // Paso 1: resultado convertido -> sigue abierto esperando asistencia
    tienda
      .getState()
      .actualizarEventoActivo({ datos: { resultado: 'convertido' } }, t0 + 6_000);
    expect(typeof tienda.getState().eventoActivoId).toBe('string');
    expect(tienda.getState().eventos[0]?.faltan).toEqual(['datos.asistencia']);

    // Paso 2: asistencia de p4 -> se completa y cierra ventanita
    tienda
      .getState()
      .actualizarEventoActivo(
        { datos: { asistenciaJugadorId: 'p4' } },
        t0 + 7_000,
      );

    const estado = tienda.getState();
    expect(estado.eventoActivoId).toBeNull();
    expect(estado.eventos[0]?.estado).toBe('completo');

    const stats = calcularEstadisticas(estado.partido, estado.eventos);
    expect(stats.marcador[EQUIPO_PROPIO_ID]).toBe(3);
    expect(stats.jugadores.p7.pts).toBe(3);
    expect(stats.jugadores.p4.ast).toBe(1);
  });

  it('falta sin jugador queda pendiente, pausa el reloj y se completa después', () => {
    const tienda = crearTiendaPartido();
    const t0 = 50_000;
    tienda.getState().iniciarReloj(t0);

    const falta = tienda.getState().registrarEventoInmediato(
      {
        tipo: 'falta',
        equipoId: EQUIPO_PROPIO_ID,
      },
      t0 + 10_000,
    );

    // La falta pausa el reloj automáticamente en el toque
    expect(tienda.getState().reloj.corriendo).toBe(false);
    expect(obtenerRestanteMs(tienda.getState().reloj, t0 + 25_000)).toBe(
      590_000,
    );
    expect(falta.estado).toBe('pendiente');
    expect(falta.faltan).toEqual(['jugadorId', 'datos.tipo']);

    // Se cierra con Esc sin elegir jugador -> queda en la cola de pendientes
    tienda.getState().cerrarEventoActivo();
    expect(tienda.getState().eventoActivoId).toBeNull();

    // Ningún jugador tiene la falta todavía
    let stats = calcularEstadisticas(
      tienda.getState().partido,
      tienda.getState().eventos,
    );
    expect(stats.jugadores.p5.faltas).toBe(0);
    expect(stats.equipos[EQUIPO_PROPIO_ID].faltas).toBe(1);

    // Se reabre desde la cola de pendientes y se completa
    tienda.getState().abrirEvento(falta.id);
    tienda.getState().actualizarEventoActivo(
      {
        jugadorId: 'p5',
        datos: { tipo: 'personal' },
      },
      t0 + 30_000,
    );

    expect(tienda.getState().eventoActivoId).toBeNull();
    expect(tienda.getState().eventos[0]?.estado).toBe('completo');

    stats = calcularEstadisticas(
      tienda.getState().partido,
      tienda.getState().eventos,
    );
    expect(stats.jugadores.p5.faltas).toBe(1);
  });

  it('deshacer saca el último evento y limpia eventoActivoId si correspondía', () => {
    const tienda = crearTiendaPartido();
    const t0 = 1_000;

    tienda.getState().registrarEventoInmediato(
      {
        tipo: 'robo',
        equipoId: EQUIPO_PROPIO_ID,
        jugadorId: 'p4',
      },
      t0,
    );
    const pendiente = tienda.getState().registrarEventoInmediato(
      {
        tipo: 'tiro2',
        equipoId: EQUIPO_PROPIO_ID,
        jugadorId: 'p5',
      },
      t0 + 1_000,
    );

    expect(tienda.getState().eventos).toHaveLength(2);
    expect(tienda.getState().eventoActivoId).toBe(pendiente.id);

    tienda.getState().deshacer();
    expect(tienda.getState().eventos).toHaveLength(1);
    expect(tienda.getState().eventoActivoId).toBeNull();
  });

  it('pérdida "pasos" pausa el reloj al completarse; pérdida "robo" del rival completa sin pausar', () => {
    const tienda = crearTiendaPartido();
    const t0 = 100_000;
    tienda.getState().iniciarReloj(t0);

    // Pérdida pendiente al segundo 4 -> no pausa todavía
    tienda.getState().registrarEventoInmediato(
      {
        tipo: 'perdida',
        equipoId: EQUIPO_PROPIO_ID,
        jugadorId: 'p9',
      },
      t0 + 4_000,
    );
    expect(tienda.getState().reloj.corriendo).toBe(true);

    // Completada como "robo" del rival -> sigue corriendo y se completa en 1 paso adicional
    tienda
      .getState()
      .actualizarEventoActivo(
        { datos: { tipo: 'robo', roboEquipoId: EQUIPO_RIVAL_ID } },
        t0 + 5_000,
      );
    expect(tienda.getState().reloj.corriendo).toBe(true);
    expect(tienda.getState().eventos[0]?.estado).toBe('completo');

    // Segunda pérdida pendiente -> completada como "pasos" -> pausa en el instante de completado
    const perPasos = tienda.getState().registrarEventoInmediato(
      {
        tipo: 'perdida',
        equipoId: EQUIPO_PROPIO_ID,
        jugadorId: 'p11',
      },
      t0 + 10_000,
    );
    expect(perPasos.relojMs).toBe(590_000);
    expect(tienda.getState().reloj.corriendo).toBe(true);

    tienda
      .getState()
      .actualizarEventoActivo({ datos: { tipo: 'pasos' } }, t0 + 12_000);
    expect(tienda.getState().reloj.corriendo).toBe(false);
    expect(obtenerRestanteMs(tienda.getState().reloj, t0 + 20_000)).toBe(
      588_000,
    );
    // El relojMs guardado en el evento sigue siendo el del toque inicial
    expect(tienda.getState().eventos[1]?.relojMs).toBe(590_000);
  });
});
