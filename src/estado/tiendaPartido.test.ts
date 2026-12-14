import { describe, expect, it, vi } from 'vitest';
import { EQUIPO_PROPIO_ID, EQUIPO_RIVAL_ID } from '../datosPrueba.ts';
import { crearEvento } from '../dominio/eventos.ts';
import { calcularEstadisticas } from '../dominio/estadisticas.ts';
import { quintetoEnPista } from '../dominio/pista.ts';
import { obtenerRestanteMs } from '../dominio/reloj.ts';
import { RepositorioPartidosMemoria } from '../persistencia/RepositorioPartidosMemoria.ts';
import {
  migrar,
  type RepositorioPartidos,
} from '../persistencia/RepositorioPartidos.ts';
import type { ConfiguracionPartido } from '../util/configuracionPartido.ts';
import { crearTiendaPartido } from './tiendaPartido.ts';

function obtenerQuintetoActual(
  tienda: ReturnType<typeof crearTiendaPartido>,
  equipoId = EQUIPO_PROPIO_ID,
): string[] {
  const estado = tienda.getState();
  return quintetoEnPista(
    estado.partido,
    estado.eventos,
    estado.reloj.periodo,
    obtenerRestanteMs(estado.reloj, 0),
    equipoId,
  ).quinteto;
}

function crearConfiguracionNueva(): ConfiguracionPartido {
  const crearEquipo = (
    nombre: string,
    colorId: 'azul' | 'rojo',
    prefijo: string,
  ) => ({
    nombre,
    colorId,
    jugadores: Array.from({ length: 6 }, (_, indice) => ({
      id: `${prefijo}-${indice + 1}`,
      numero: String(indice + 1),
      nombre: `${nombre} ${indice + 1}`,
      inicial: indice < 5,
    })),
  });

  return {
    equipos: [
      crearEquipo('Los Halcones', 'azul', 'halcon'),
      crearEquipo('Visitantes', 'rojo', 'visitante'),
    ],
    duracionPeriodoMinutos: '8',
    periodosRegulares: '3',
    duracionProrrogaMinutos: '4',
    modoSoloMiEquipo: true,
  };
}

describe('tiendaPartido (Zustand store)', () => {
  it('iniciarPartido reemplaza el partido y deja el nuevo juego limpio', () => {
    const tienda = crearTiendaPartido();
    const configuracion = crearConfiguracionNueva();
    const ahora = 50_000;

    tienda.getState().registrarEventoInmediato(
      { tipo: 'tiro2', equipoId: EQUIPO_PROPIO_ID, jugadorId: 'p4' },
      ahora,
    );
    tienda.getState().armarZona('izq-pintura', ahora);
    tienda.getState().iniciarPartido(configuracion, ahora + 1);

    const estado = tienda.getState();
    const stats = calcularEstadisticas(estado.partido, estado.eventos);
    expect(estado.eventos).toEqual([]);
    expect(estado.eventoActivoId).toBeNull();
    expect(estado.zonaActiva).toBeNull();
    expect(estado.reloj.periodo).toBe(1);
    expect(estado.reloj.corriendo).toBe(false);
    expect(estado.reloj.config).toEqual({
      duracionPeriodoMs: 8 * 60_000,
      periodosRegulares: 3,
      duracionProrrogaMs: 4 * 60_000,
    });
    expect(obtenerRestanteMs(estado.reloj, ahora + 1)).toBe(8 * 60_000);
    expect(estado.partido.equipos.map((equipo) => equipo.nombre)).toEqual([
      'Los Halcones',
      'Visitantes',
    ]);
    expect(estado.partido.quintetosIniciales?.[EQUIPO_PROPIO_ID]).toEqual([
      'halcon-1',
      'halcon-2',
      'halcon-3',
      'halcon-4',
      'halcon-5',
    ]);
    expect(obtenerQuintetoActual(tienda)).toEqual([
      'halcon-1',
      'halcon-2',
      'halcon-3',
      'halcon-4',
      'halcon-5',
    ]);
    expect(stats.marcador[EQUIPO_PROPIO_ID]).toBe(0);
    expect(stats.marcador[EQUIPO_RIVAL_ID]).toBe(0);
    expect(estado.modoSoloMiEquipo).toBe(true);
    expect(estado.coloresEquipos).toEqual({
      [EQUIPO_PROPIO_ID]: '#2563eb',
      [EQUIPO_RIVAL_ID]: '#dc2626',
    });
  });

  it('el partido de ejemplo tiene siete jugadores rivales y un quinteto inicial', () => {
    const tienda = crearTiendaPartido();
    const estado = tienda.getState();

    expect(
      estado.partido.jugadores.filter(
        (jugador) => jugador.equipoId === EQUIPO_RIVAL_ID,
      ),
    ).toHaveLength(7);
    expect(estado.partido.quintetosIniciales?.[EQUIPO_RIVAL_ID]).toHaveLength(
      5,
    );
  });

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

  it('una sustitución cambia el quinteto en pista y el banco', () => {
    const tienda = crearTiendaPartido();
    const quintetoInicial = obtenerQuintetoActual(tienda);

    tienda
      .getState()
      .registrarSustitucion(EQUIPO_PROPIO_ID, 'p4', 'p12', 10_000);

    const quinteto = obtenerQuintetoActual(tienda);
    const banco = tienda
      .getState()
      .partido.jugadores.filter(
        (jugador) =>
          jugador.equipoId === EQUIPO_PROPIO_ID && !quinteto.includes(jugador.id),
      )
      .map((jugador) => jugador.id);

    expect(quinteto).toHaveLength(5);
    expect(quinteto).not.toContain('p4');
    expect(quinteto).toContain('p12');
    expect(banco).toContain('p4');
    expect(banco).not.toContain('p12');
    expect(quinteto).not.toEqual(quintetoInicial);
  });

  it('mantiene cinco jugadores en pista durante una secuencia válida de cambios', () => {
    const tienda = crearTiendaPartido();
    const cambios: [string, string][] = [
      ['p4', 'p12'],
      ['p5', 'p15'],
      ['p7', 'p4'],
      ['p9', 'p5'],
      ['p11', 'p7'],
    ];

    cambios.forEach(([sale, entra], indice) => {
      tienda
        .getState()
        .registrarSustitucion(EQUIPO_PROPIO_ID, sale, entra, 20_000 + indice);
      const quinteto = obtenerQuintetoActual(tienda);

      expect(quinteto).toHaveLength(5);
      expect(new Set(quinteto).size).toBe(5);
    });
  });

  it('una sustitución inválida conserva el quinteto y reporta el error del dominio', () => {
    const tienda = crearTiendaPartido();

    tienda
      .getState()
      .registrarSustitucion(EQUIPO_PROPIO_ID, 'p12', 'p5', 10_000);

    const resultado = quintetoEnPista(
      tienda.getState().partido,
      tienda.getState().eventos,
      1,
      600_000,
      EQUIPO_PROPIO_ID,
    );
    expect(resultado.quinteto).toHaveLength(5);
    expect(resultado.quinteto).toContain('p5');
    expect(resultado.quinteto).not.toContain('p12');
    expect(resultado.errores.map((error) => error.codigo)).toContain(
      'SUSTITUCION_NO_EN_PISTA',
    );
  });

  it('deshacer una sustitución restaura el quinteto anterior', () => {
    const tienda = crearTiendaPartido();
    const quintetoInicial = obtenerQuintetoActual(tienda);

    tienda
      .getState()
      .registrarSustitucion(EQUIPO_PROPIO_ID, 'p4', 'p12', 10_000);
    tienda.getState().deshacer();

    expect(obtenerQuintetoActual(tienda)).toEqual(quintetoInicial);
  });

  it('ordena cambios con el mismo relojMs por orden de creación', () => {
    const tienda = crearTiendaPartido();
    const ahora = 10_000;

    tienda
      .getState()
      .registrarSustitucion(EQUIPO_PROPIO_ID, 'p4', 'p12', ahora);
    tienda
      .getState()
      .registrarSustitucion(EQUIPO_PROPIO_ID, 'p12', 'p4', ahora);

    const sustituciones = tienda.getState().eventos.filter(
      (evento) => evento.tipo === 'sustitucion',
    );
    expect(sustituciones[0]?.ordenCreacion).toBeLessThan(
      sustituciones[1]?.ordenCreacion ?? 0,
    );
    expect(obtenerQuintetoActual(tienda).sort()).toEqual([
      'p4',
      'p5',
      'p7',
      'p9',
      'p11',
    ].sort());
  });

  it('una sustitución no consume la zona activa', () => {
    const tienda = crearTiendaPartido();
    const ahora = 9_000;

    tienda.getState().iniciarReloj(ahora);
    tienda.getState().armarZona('izq-pintura', ahora);
    tienda
      .getState()
      .registrarSustitucion(
        EQUIPO_PROPIO_ID,
        'p4',
        'p12',
        ahora + 1_000,
      );

    expect(tienda.getState().zonaActiva).toEqual({
      id: 'izq-pintura',
      marcaTiempo: ahora,
    });
    expect(tienda.getState().reloj.corriendo).toBe(true);
  });

  it('reemplazar eventos conserva reloj y zona y continúa el orden de creación', () => {
    const tienda = crearTiendaPartido();
    const ahora = 12_000;
    tienda.getState().iniciarPartido(crearConfiguracionNueva(), ahora);
    tienda.getState().iniciarReloj(ahora);
    tienda.getState().armarZona('izq-pintura', ahora);
    const relojAntes = tienda.getState().reloj;
    const eventoEditado = crearEvento({
      id: 'evento-editado',
      partidoId: tienda.getState().partido.id,
      periodo: 1,
      relojMs: 480_000,
      ordenCreacion: 40,
      equipoId: EQUIPO_PROPIO_ID,
      jugadorId: 'halcon-1',
      tipo: 'robo',
    });

    tienda.getState().reemplazarEventosPartidoActivo([eventoEditado]);
    const eventoNuevo = tienda.getState().registrarSustitucion(
      EQUIPO_PROPIO_ID,
      'halcon-1',
      'halcon-6',
      ahora + 1_000,
    );

    expect(tienda.getState().reloj).toBe(relojAntes);
    expect(tienda.getState().zonaActiva).toEqual({
      id: 'izq-pintura',
      marcaTiempo: ahora,
    });
    expect(eventoNuevo.ordenCreacion).toBe(41);
  });

  it('una acción seleccionada para Rival guarda el equipoId rival', () => {
    const tienda = crearTiendaPartido();
    tienda.getState().seleccionarEquipo(EQUIPO_RIVAL_ID);

    const evento = tienda.getState().registrarEventoInmediato(
      {
        tipo: 'tiro2',
        equipoId: tienda.getState().equipoSeleccionadoId,
        jugadorId: 'r4',
        datos: { resultado: 'convertido', sinAsistencia: true },
      },
      10_000,
    );

    expect(evento.equipoId).toBe(EQUIPO_RIVAL_ID);
    expect(evento.jugadorId).toBe('r4');
  });

  it('las sustituciones del rival no modifican el quinteto local', () => {
    const tienda = crearTiendaPartido();
    const quintetoLocal = obtenerQuintetoActual(tienda);

    tienda
      .getState()
      .registrarSustitucion(EQUIPO_RIVAL_ID, 'r4', 'r14', 10_000);

    expect(obtenerQuintetoActual(tienda, EQUIPO_RIVAL_ID)).toHaveLength(5);
    expect(obtenerQuintetoActual(tienda, EQUIPO_RIVAL_ID)).toContain('r14');
    expect(obtenerQuintetoActual(tienda, EQUIPO_RIVAL_ID)).not.toContain('r4');
    expect(obtenerQuintetoActual(tienda)).toEqual(quintetoLocal);
  });

  it('el marcador suma los puntos de los dos equipos desde eventos de jugadores', () => {
    const tienda = crearTiendaPartido();

    tienda.getState().registrarEventoInmediato(
      {
        tipo: 'tiro2',
        equipoId: EQUIPO_PROPIO_ID,
        jugadorId: 'p4',
        datos: { resultado: 'convertido', sinAsistencia: true },
      },
      10_000,
    );
    tienda.getState().registrarEventoInmediato(
      {
        tipo: 'tiro3',
        equipoId: EQUIPO_RIVAL_ID,
        jugadorId: 'r4',
        datos: { resultado: 'convertido', sinAsistencia: true },
      },
      11_000,
    );

    const marcador = calcularEstadisticas(
      tienda.getState().partido,
      tienda.getState().eventos,
    ).marcador;
    expect(marcador[EQUIPO_PROPIO_ID]).toBe(2);
    expect(marcador[EQUIPO_RIVAL_ID]).toBe(3);
  });

  it('cambiar el modo de equipos no modifica los eventos existentes', () => {
    const tienda = crearTiendaPartido();
    tienda.getState().registrarEventoInmediato(
      {
        tipo: 'robo',
        equipoId: EQUIPO_RIVAL_ID,
        jugadorId: 'r6',
      },
      10_000,
    );
    const eventosAntes = tienda.getState().eventos;

    tienda.getState().cambiarModoSoloMiEquipo(true);
    tienda.getState().seleccionarEquipo(EQUIPO_RIVAL_ID);
    tienda.getState().cambiarModoSoloMiEquipo(false);

    expect(tienda.getState().eventos).toBe(eventosAntes);
    expect(tienda.getState().equipoSeleccionadoId).toBe(EQUIPO_PROPIO_ID);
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

  it('guarda y recupera eventos pendientes, configuración y snapshot del reloj', async () => {
    const repositorio = new RepositorioPartidosMemoria();
    const tienda = crearTiendaPartido(undefined, undefined, repositorio);
    const configuracion = crearConfiguracionNueva();

    tienda.getState().iniciarPartido(configuracion, 50_000);
    tienda.getState().iniciarReloj(100_000);
    const evento = tienda.getState().registrarEventoInmediato(
      {
        tipo: 'tiro2',
        equipoId: EQUIPO_PROPIO_ID,
        jugadorId: 'halcon-1',
      },
      102_000,
    );
    tienda.getState().armarZona('izq-pintura', 103_000);
    await tienda.getState().guardarAhora(105_000);

    const documento = await repositorio.obtener(
      tienda.getState().partido.id,
    );
    expect(documento?.eventos).toEqual([evento]);
    expect(documento?.eventos[0]?.estado).toBe('pendiente');
    expect(documento?.reloj.restanteMs).toBe(8 * 60_000 - 5_000);
    expect(documento?.reloj.estabaCorriendo).toBe(true);
    expect(migrar(documento)).toEqual(documento);

    const reanudacion = crearTiendaPartido(
      undefined,
      undefined,
      repositorio,
    );
    await reanudacion.getState().cargarUltimoPartidoEnJuego();
    expect(reanudacion.getState().retomarPartido(1_000_000)).toBe(true);

    const estado = reanudacion.getState();
    expect(estado.partido).toEqual(tienda.getState().partido);
    expect(estado.eventos).toEqual([evento]);
    expect(estado.reloj.corriendo).toBe(false);
    expect(estado.reloj.restanteBaseMs).toBe(8 * 60_000 - 5_000);
    expect(estado.modoSoloMiEquipo).toBe(true);
    expect(estado.coloresEquipos).toEqual(
      tienda.getState().coloresEquipos,
    );
    expect(estado.equipoSeleccionadoId).toBe(EQUIPO_PROPIO_ID);
    expect(estado.eventoActivoId).toBeNull();
    expect(estado.zonaActiva).toBeNull();
    expect(estado.avisoRelojRetomado).toBe(true);
  });

  it('rechaza versiones desconocidas de documentos guardados', () => {
    expect(() => migrar({ version: 2 })).toThrow(
      'Versión de partido no soportada: 2',
    );
  });

  it('finalizar cambia el documento y deja de ofrecerlo como en juego', async () => {
    const repositorio = new RepositorioPartidosMemoria();
    const tienda = crearTiendaPartido(undefined, undefined, repositorio);
    tienda.getState().iniciarPartido(crearConfiguracionNueva(), 70_000);
    const partidoId = tienda.getState().partido.id;

    await tienda.getState().guardarAhora(70_100);
    await tienda.getState().finalizarPartido(71_000);

    expect((await repositorio.obtener(partidoId))?.estado).toBe('finalizado');
    expect(await repositorio.obtenerUltimoEnJuego()).toBeNull();
    expect(tienda.getState().partidoActivo).toBe(false);
    expect(tienda.getState().ultimoPartidoEnJuego).toBeNull();
  });

  it('un partido nuevo crea otro documento sin sobrescribir el anterior', async () => {
    const repositorio = new RepositorioPartidosMemoria();
    const tienda = crearTiendaPartido(undefined, undefined, repositorio);
    const configuracion = crearConfiguracionNueva();

    tienda.getState().iniciarPartido(configuracion, 80_000);
    const primerId = tienda.getState().partido.id;
    await tienda.getState().guardarAhora(80_100);

    tienda.getState().iniciarPartido(configuracion, 80_000);
    const segundoId = tienda.getState().partido.id;
    await tienda.getState().guardarAhora(80_200);

    const documentos = await repositorio.listar();
    expect(segundoId).not.toBe(primerId);
    expect(documentos.map((documento) => documento.id)).toContain(primerId);
    expect(documentos.map((documento) => documento.id)).toContain(segundoId);
    expect(documentos).toHaveLength(2);
    expect((await repositorio.obtener(primerId))?.estado).toBe('en_juego');
    expect((await repositorio.obtener(segundoId))?.estado).toBe('en_juego');
  });

  it('un fallo del repositorio no rompe el store y deja un aviso visible', async () => {
    const repositorio: RepositorioPartidos = {
      persistencia: 'indexeddb',
      guardar: async () => {
        throw new Error('almacenamiento no disponible');
      },
      obtener: async () => null,
      obtenerUltimoEnJuego: async () => null,
      listar: async () => [],
      eliminar: async () => {},
    };
    const tienda = crearTiendaPartido(undefined, undefined, repositorio);
    tienda.getState().iniciarPartido(crearConfiguracionNueva(), 90_000);

    await tienda.getState().guardarAhora(90_300);

    expect(tienda.getState().partidoActivo).toBe(true);
    expect(tienda.getState().persistenciaError).toContain(
      'almacenamiento no disponible',
    );
  });

  it('guarda automáticamente tras el debounce corto', async () => {
    vi.useFakeTimers();
    try {
      const repositorio = new RepositorioPartidosMemoria();
      const tienda = crearTiendaPartido(undefined, undefined, repositorio);
      tienda.getState().iniciarPartido(crearConfiguracionNueva(), 100_000);

      await vi.advanceTimersByTimeAsync(299);
      expect(await repositorio.listar()).toHaveLength(0);

      await vi.advanceTimersByTimeAsync(1);
      expect(await repositorio.listar()).toHaveLength(1);
    } finally {
      vi.useRealTimers();
    }
  });
});
