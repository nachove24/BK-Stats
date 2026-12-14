import { describe, expect, it } from 'vitest';
import {
  EQUIPO_PROPIO_ID,
  EQUIPO_RIVAL_ID,
  PARTIDO_PRUEBA,
} from '../datosPrueba.ts';
import { crearEvento } from '../dominio/eventos.ts';
import { calcularEstadisticas } from '../dominio/estadisticas.ts';
import { calcularMasMenos, calcularMinutos } from '../dominio/pista.ts';
import { crearReloj } from '../dominio/reloj.ts';
import type { DatosEventoPorTipo, Evento, TipoEvento } from '../dominio/tipos.ts';
import { RepositorioPartidosMemoria } from '../persistencia/RepositorioPartidosMemoria.ts';
import type {
  DocumentoPartidoV1,
  RepositorioPartidos,
} from '../persistencia/RepositorioPartidos.ts';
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
} from './sesionEdicion.ts';

function crearDocumento(eventos: Evento[] = []): DocumentoPartidoV1 {
  return {
    version: 1,
    id: PARTIDO_PRUEBA.id,
    creadoEn: 100,
    actualizadoEn: 200,
    estado: 'finalizado',
    partido: PARTIDO_PRUEBA,
    eventos,
    reloj: {
      config: crearReloj().config,
      periodo: 4,
      restanteMs: 0,
      estabaCorriendo: false,
    },
    modoRegistro: 'ambos_equipos',
    metadataInterfaz: {
      coloresEquipos: { [EQUIPO_PROPIO_ID]: '#2563eb' },
      equipoVisibleId: EQUIPO_PROPIO_ID,
    },
  };
}

function evento<T extends TipoEvento>(
  tipo: T,
  opciones: {
    id: string;
    periodo?: number;
    relojMs?: number;
    ordenCreacion?: number;
    equipoId?: string;
    jugadorId?: string;
    datos?: Partial<DatosEventoPorTipo[T]>;
  },
): Evento {
  return crearEvento({
    id: opciones.id,
    partidoId: PARTIDO_PRUEBA.id,
    periodo: opciones.periodo ?? 1,
    relojMs: opciones.relojMs ?? 500_000,
    ordenCreacion: opciones.ordenCreacion ?? 1,
    equipoId: opciones.equipoId,
    jugadorId: opciones.jugadorId,
    tipo,
    datos: opciones.datos,
  }) as Evento;
}

describe('sesión de edición de eventos', () => {
  it('cambiar el jugador de un evento reasigna sus estadísticas', () => {
    const inicial = evento('robo', {
      id: 'robo-1',
      equipoId: EQUIPO_PROPIO_ID,
      jugadorId: 'p4',
    });
    const sesion = editarEvento(
      iniciarSesion(crearDocumento([inicial])),
      'robo-1',
      { jugadorId: 'p5' },
    );
    const stats = calcularEstadisticas(
      PARTIDO_PRUEBA,
      sesion.eventosOrdenados,
    );

    expect(stats.jugadores.p4?.rob).toBe(0);
    expect(stats.jugadores.p5?.rob).toBe(1);
    expect(sesion.cambiosSinGuardar).toBe(true);
  });

  it('editar período y reloj reordena eventos y actualiza el box score', () => {
    const primero = evento('tiro2', {
      id: 'tiro-1',
      relojMs: 490_000,
      ordenCreacion: 1,
      equipoId: EQUIPO_PROPIO_ID,
      jugadorId: 'p4',
      datos: { resultado: 'convertido', sinAsistencia: true },
    });
    const segundo = evento('tiro2', {
      id: 'tiro-2',
      relojMs: 480_000,
      ordenCreacion: 2,
      equipoId: EQUIPO_PROPIO_ID,
      jugadorId: 'p5',
      datos: { resultado: 'convertido', sinAsistencia: true },
    });
    const sesion = editarEvento(
      iniciarSesion(crearDocumento([primero, segundo])),
      'tiro-1',
      { periodo: 2, relojMs: 300_000 },
    );
    const stats = calcularEstadisticas(
      PARTIDO_PRUEBA,
      sesion.eventosOrdenados,
    );

    expect(sesion.eventosOrdenados.map((item) => item.id)).toEqual([
      'tiro-2',
      'tiro-1',
    ]);
    expect(stats.jugadores.p4?.pts).toBe(2);
  });

  it('editar el instante de una sustitución recalcula minutos y +/- de ambos jugadores', () => {
    const sustitucion = evento('sustitucion', {
      id: 'sub-tiempo',
      relojMs: 500_000,
      ordenCreacion: 1,
      equipoId: EQUIPO_PROPIO_ID,
      datos: { sale: 'p4', entra: 'p12' },
    });
    const anotacion = evento('tiro2', {
      id: 'anotacion',
      relojMs: 450_000,
      ordenCreacion: 2,
      equipoId: EQUIPO_PROPIO_ID,
      jugadorId: 'p12',
      datos: { resultado: 'convertido', sinAsistencia: true },
    });
    const documento = crearDocumento([sustitucion, anotacion]);
    const antes = iniciarSesion(documento);
    const despues = editarEvento(antes, 'sub-tiempo', { relojMs: 440_000 });
    const instante = {
      periodo: 1,
      relojMs: 0,
      configReloj: documento.reloj.config,
    };
    const minutosAntes = calcularMinutos(
      PARTIDO_PRUEBA,
      antes.eventosOrdenados,
      instante,
    ).minutos;
    const minutosDespues = calcularMinutos(
      PARTIDO_PRUEBA,
      despues.eventosOrdenados,
      instante,
    ).minutos;
    const masMenosAntes = calcularMasMenos(
      PARTIDO_PRUEBA,
      antes.eventosOrdenados,
    ).masMenos;
    const masMenosDespues = calcularMasMenos(
      PARTIDO_PRUEBA,
      despues.eventosOrdenados,
    ).masMenos;

    expect(minutosAntes.p4).toBe(100_000);
    expect(minutosAntes.p12).toBe(500_000);
    expect(minutosDespues.p4).toBe(160_000);
    expect(minutosDespues.p12).toBe(440_000);
    expect(masMenosAntes.p12).toBe(2);
    expect(masMenosAntes.p4).toBe(0);
    expect(masMenosDespues.p4).toBe(2);
    expect(masMenosDespues.p12).toBe(0);
  });

  it('borrar una sustitución no bloquea la edición y expone inconsistencias posteriores', () => {
    const primera = evento('sustitucion', {
      id: 'sub-1',
      relojMs: 500_000,
      equipoId: EQUIPO_PROPIO_ID,
      datos: { sale: 'p4', entra: 'p12' },
    });
    const segunda = evento('sustitucion', {
      id: 'sub-2',
      relojMs: 400_000,
      ordenCreacion: 2,
      equipoId: EQUIPO_PROPIO_ID,
      datos: { sale: 'p12', entra: 'p4' },
    });
    const sesion = borrarEvento(
      iniciarSesion(crearDocumento([primera, segunda])),
      'sub-1',
    );

    expect(sesion.eventosOrdenados.map((item) => item.id)).toEqual(['sub-2']);
    expect(sesion.erroresConsistencia.map((error) => error.codigo)).toContain(
      'SUSTITUCION_NO_EN_PISTA',
    );
  });

  it('inserta un evento anterior en su posición cronológica con orden nuevo', () => {
    const posterior = evento('tiro2', {
      id: 'posterior',
      relojMs: 400_000,
      ordenCreacion: 8,
      equipoId: EQUIPO_PROPIO_ID,
      jugadorId: 'p4',
      datos: { resultado: 'convertido', sinAsistencia: true },
    });
    const olvidado = evento('tiro3', {
      id: 'olvidado',
      relojMs: 500_000,
      ordenCreacion: 1,
      equipoId: EQUIPO_PROPIO_ID,
      jugadorId: 'p5',
      datos: { resultado: 'convertido', sinAsistencia: true },
    });
    const sesion = insertarEvento(
      iniciarSesion(crearDocumento([posterior])),
      olvidado,
    );
    const stats = calcularEstadisticas(
      PARTIDO_PRUEBA,
      sesion.eventosOrdenados,
    );

    expect(sesion.eventosOrdenados.map((item) => item.id)).toEqual([
      'olvidado',
      'posterior',
    ]);
    expect(sesion.eventosOrdenados[0]?.ordenCreacion).toBe(9);
    expect(stats.jugadores.p5?.pts).toBe(3);
  });

  it('completar un pendiente recalcula faltantes y estadísticas', () => {
    const falta = evento('falta', {
      id: 'falta-1',
      equipoId: EQUIPO_PROPIO_ID,
    });
    const inicial = iniciarSesion(crearDocumento([falta]));
    const sesion = completarPendiente(inicial, 'falta-1', {
      jugadorId: 'p5',
      datos: { tipo: 'personal' },
    });

    expect(inicial.cantidadPendientes).toBe(1);
    expect(sesion.cantidadPendientes).toBe(0);
    expect(
      calcularEstadisticas(PARTIDO_PRUEBA, sesion.eventosOrdenados).jugadores
        .p5?.faltas,
    ).toBe(1);
  });

  it('permite completar en una operación las preguntas que se activan con la respuesta', () => {
    const tiro = evento('tiro2', {
      id: 'tiro-pendiente',
      equipoId: EQUIPO_PROPIO_ID,
      jugadorId: 'p4',
    });
    const sesion = completarPendiente(
      iniciarSesion(crearDocumento([tiro])),
      'tiro-pendiente',
      {
        datos: {
          resultado: 'errado',
          rebote: {
            tipo: 'defensivo',
            equipoId: EQUIPO_RIVAL_ID,
            jugadorId: 'r4',
          },
        },
      },
    );
    const stats = calcularEstadisticas(
      PARTIDO_PRUEBA,
      sesion.eventosOrdenados,
    );

    expect(sesion.cantidadPendientes).toBe(0);
    expect(stats.jugadores.r4?.reb.total).toBe(1);
  });

  it('rechaza tiempos, períodos, jugadores ajenos, tipos y sustituciones inválidas', () => {
    const tiro = evento('tiro2', {
      id: 'tiro',
      equipoId: EQUIPO_PROPIO_ID,
      jugadorId: 'p4',
      datos: { resultado: 'convertido', sinAsistencia: true },
    });
    const sesion = iniciarSesion(crearDocumento([tiro]));

    expect(() =>
      editarEvento(sesion, 'tiro', { relojMs: -1 }),
    ).toThrow('El tiempo debe estar');
    expect(() =>
      editarEvento(sesion, 'tiro', { periodo: 6 }),
    ).toThrow('El período 6 no existe');
    expect(() =>
      editarEvento(sesion, 'tiro', { jugadorId: 'r4' }),
    ).toThrow('equipo permitido');
    expect(() =>
      editarEvento(sesion, 'tiro', { tipo: 'tiro3' }),
    ).toThrow('bórrelo e inserte');

    const sub = evento('sustitucion', {
      id: 'sub',
      equipoId: EQUIPO_PROPIO_ID,
      datos: { sale: 'p4', entra: 'p12' },
    });
    const sesionSub = iniciarSesion(crearDocumento([sub]));
    expect(() =>
      editarEvento(sesionSub, 'sub', {
        datos: { entra: 'p4' },
      }),
    ).toThrow('deben ser distintos');
    expect(() =>
      editarEvento(sesionSub, 'sub', {
        datos: { entra: 'r4' },
      }),
    ).toThrow('pertenecer al equipo');
    const pendiente = evento('tiro2', {
      id: 'pendiente',
      equipoId: EQUIPO_PROPIO_ID,
      jugadorId: 'p4',
    });
    expect(() =>
      completarPendiente(
        iniciarSesion(crearDocumento([pendiente])),
        'pendiente',
        { datos: { tipo: 'personal' } },
      ),
    ).toThrow('no corresponde a un campo pendiente');
  });

  it('deshacer y rehacer varias operaciones; una operación nueva descarta rehacer', () => {
    const uno = evento('robo', {
      id: 'uno',
      equipoId: EQUIPO_PROPIO_ID,
      jugadorId: 'p4',
    });
    const dos = evento('rebote', {
      id: 'dos',
      relojMs: 450_000,
      ordenCreacion: 2,
      equipoId: EQUIPO_PROPIO_ID,
      jugadorId: 'p5',
      datos: { tipo: 'ofensivo' },
    });
    const base = iniciarSesion(crearDocumento([uno, dos]));
    const editada = editarEvento(base, 'uno', { jugadorId: 'p7' });
    const borrada = borrarEvento(editada, 'dos');
    const insertada = insertarEvento(borrada, evento('robo', {
      id: 'tres',
      equipoId: EQUIPO_PROPIO_ID,
      jugadorId: 'p9',
    }));

    const pasoAtras = deshacer(insertada);
    const pasoAdelante = rehacer(pasoAtras);
    const dosAtras = deshacer(pasoAtras);
    const tresAtras = deshacer(dosAtras);
    const cambioNuevo = editarEvento(pasoAtras, 'uno', { jugadorId: 'p11' });

    expect(pasoAtras.actual.map((item) => item.id)).toEqual(['uno']);
    expect(pasoAdelante.actual.map((item) => item.id)).toContain('tres');
    expect(dosAtras.actual.map((item) => item.id)).toEqual(['uno', 'dos']);
    expect(tresAtras.actual.find((item) => item.id === 'uno')?.jugadorId).toBe(
      'p4',
    );
    expect(cambioNuevo.historialRehacer).toEqual([]);
    expect(deshacer(cambioNuevo).actual[0]?.jugadorId).toBe('p7');
  });

  it('descartar restaura el documento y vacía ambos historiales', () => {
    const tiro = evento('tiro2', {
      id: 'tiro',
      equipoId: EQUIPO_PROPIO_ID,
      jugadorId: 'p4',
      datos: { resultado: 'convertido', sinAsistencia: true },
    });
    const documento = crearDocumento([tiro]);
    const cambiada = editarEvento(
      iniciarSesion(documento),
      'tiro',
      { jugadorId: 'p5' },
    );
    const resultado = descartar(cambiada);

    expect(resultado.actual).toEqual(documento.eventos);
    expect(resultado.cambiosSinGuardar).toBe(false);
    expect(resultado.historialDeshacer).toEqual([]);
    expect(resultado.historialRehacer).toEqual([]);
  });

  it('guarda eventos preservando estado y metadatos; reporta el fallo sin mutar sesión', async () => {
    const tiro = evento('tiro2', {
      id: 'tiro',
      equipoId: EQUIPO_PROPIO_ID,
      jugadorId: 'p4',
      datos: { resultado: 'convertido', sinAsistencia: true },
    });
    const inicial = iniciarSesion(crearDocumento([tiro]));
    const editada = editarEvento(inicial, 'tiro', { jugadorId: 'p5' });
    const repo = new RepositorioPartidosMemoria();
    const guardado = await guardarSesion(editada, repo, { ahora: 500 });

    expect(guardado.ok).toBe(true);
    if (!guardado.ok) throw guardado.error;
    const documentoGuardado = await repo.obtener(PARTIDO_PRUEBA.id);
    expect(documentoGuardado).toMatchObject({
      actualizadoEn: 500,
      estado: 'finalizado',
      creadoEn: 100,
      partido: PARTIDO_PRUEBA,
      modoRegistro: 'ambos_equipos',
    });
    expect(guardado.sesion.cambiosSinGuardar).toBe(false);
    expect(guardado.sesion.historialDeshacer).toEqual([]);

    const repoFallido: RepositorioPartidos = {
      guardar: async () => {
        throw new Error('falló el almacenamiento');
      },
      obtener: async () => null,
      obtenerUltimoEnJuego: async () => null,
      listar: async () => [],
      eliminar: async () => {},
    };
    const fallo = await guardarSesion(editada, repoFallido, { ahora: 600 });
    expect(fallo.ok).toBe(false);
    expect(fallo.sesion).toBe(editada);
    expect(editada.cambiosSinGuardar).toBe(true);
  });
});
