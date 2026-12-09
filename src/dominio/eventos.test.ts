import { describe, expect, it } from 'vitest';
import {
  calcularCamposFaltantes,
  eventoDetieneReloj,
  obtenerPreguntasAplicables,
} from './configEventos';
import {
  agregarEvento,
  completarEvento,
  crearEvento,
  deshacerUltimoEvento,
  editarEvento,
  eliminarEvento,
  insertarEvento,
} from './eventos';

describe('configEventos y ciclo de vida de eventos', () => {
  it('marca como pendiente una falta sin jugador y pasa a completo al completarse', () => {
    const faltaPendiente = crearEvento({
      id: 'ev1',
      partidoId: 'p1',
      periodo: 1,
      relojMs: 420_000,
      equipoId: 'eqA',
      tipo: 'falta',
      datos: { tipo: 'personal' },
    });

    expect(faltaPendiente.estado).toBe('pendiente');
    expect(faltaPendiente.faltan).toEqual(['jugadorId']);

    const lista = agregarEvento([], faltaPendiente);
    const listaCompletada = completarEvento(lista, 'ev1', {
      jugadorId: 'jA1',
      datos: { sobreTiro: 'tiro2', tirosLibres: 2 },
    });

    expect(lista[0]?.estado).toBe('pendiente');
    expect(listaCompletada[0]?.estado).toBe('completo');
    expect(listaCompletada[0]?.faltan).toEqual([]);
    expect(listaCompletada[0]?.jugadorId).toBe('jA1');
  });

  it('calcula preguntas aplicables en orden según la respuesta previa', () => {
    const preguntasConvertido = obtenerPreguntasAplicables('tiro2', {
      equipoId: 'eqA',
      jugadorId: 'jA1',
      datos: { resultado: 'convertido' },
    }).map((p) => p.campo);

    expect(preguntasConvertido).toEqual([
      'equipoId',
      'jugadorId',
      'datos.resultado',
      'datos.asistencia',
    ]);

    const preguntasBloqueado = obtenerPreguntasAplicables('tiro3', {
      equipoId: 'eqA',
      jugadorId: 'jA1',
      datos: { resultado: 'errado', bloqueado: true },
    }).map((p) => p.campo);

    expect(preguntasBloqueado).toEqual([
      'equipoId',
      'jugadorId',
      'datos.resultado',
      'datos.bloqueado',
      'datos.taponJugadorId',
      'datos.rebote',
    ]);
  });

  it('evalúa correctamente las reglas de detención de reloj', () => {
    const falta = crearEvento({
      partidoId: 'p1',
      periodo: 1,
      relojMs: 300_000,
      equipoId: 'eqA',
      tipo: 'falta',
      datos: { tipo: 'personal' },
    });
    const tiempoMuerto = crearEvento({
      partidoId: 'p1',
      periodo: 1,
      relojMs: 300_000,
      equipoId: 'eqA',
      tipo: 'tiempoMuerto',
    });
    const perdidaPasos = crearEvento({
      partidoId: 'p1',
      periodo: 1,
      relojMs: 300_000,
      equipoId: 'eqA',
      jugadorId: 'jA1',
      tipo: 'perdida',
      datos: { tipo: 'pasos' },
    });
    const perdidaRobo = crearEvento({
      partidoId: 'p1',
      periodo: 1,
      relojMs: 300_000,
      equipoId: 'eqA',
      jugadorId: 'jA1',
      tipo: 'perdida',
      datos: { tipo: 'robo', roboJugadorId: 'jB1' },
    });
    const tiro = crearEvento({
      partidoId: 'p1',
      periodo: 1,
      relojMs: 300_000,
      equipoId: 'eqA',
      jugadorId: 'jA1',
      tipo: 'tiro2',
      datos: { resultado: 'convertido', sinAsistencia: true },
    });

    expect(eventoDetieneReloj(falta)).toBe(true);
    expect(eventoDetieneReloj(tiempoMuerto)).toBe(true);
    expect(eventoDetieneReloj(perdidaPasos)).toBe(true);
    expect(eventoDetieneReloj(perdidaRobo)).toBe(false);
    expect(eventoDetieneReloj(tiro)).toBe(false);
  });

  it('soporta insertar, editar, eliminar y deshacer sin mutar la lista original', () => {
    const ev1 = crearEvento({
      id: 'ev1',
      partidoId: 'p1',
      periodo: 1,
      relojMs: 500_000,
      equipoId: 'eqA',
      jugadorId: 'jA1',
      tipo: 'tiro2',
      datos: { resultado: 'convertido', sinAsistencia: true },
    });
    const ev2 = crearEvento({
      id: 'ev2',
      partidoId: 'p1',
      periodo: 1,
      relojMs: 480_000,
      equipoId: 'eqB',
      jugadorId: 'jB1',
      tipo: 'robo',
    });
    const evMedio = crearEvento({
      id: 'evMedio',
      partidoId: 'p1',
      periodo: 1,
      relojMs: 490_000,
      equipoId: 'eqB',
      tipo: 'tiempoMuerto',
    });

    const base = agregarEvento(agregarEvento([], ev1), ev2);
    const conInsertado = insertarEvento(base, evMedio, 1);
    expect(conInsertado.map((e) => e.id)).toEqual(['ev1', 'evMedio', 'ev2']);

    const editado = editarEvento(conInsertado, 'ev1', {
      tipo: 'tiro3',
    });
    expect(editado[0]?.tipo).toBe('tiro3');
    expect(base[0]?.tipo).toBe('tiro2');

    const sinMedio = eliminarEvento(editado, 'evMedio');
    expect(sinMedio.map((e) => e.id)).toEqual(['ev1', 'ev2']);

    const deshecho = deshacerUltimoEvento(sinMedio);
    expect(deshecho.map((e) => e.id)).toEqual(['ev1']);
    expect(deshacerUltimoEvento([])).toEqual([]);
  });

  it('detecta campos faltantes para pérdida por robo sin jugador que robó', () => {
    const faltantes = calcularCamposFaltantes('perdida', {
      equipoId: 'eqA',
      jugadorId: 'jA1',
      datos: { tipo: 'robo' },
    });

    expect(faltantes).toEqual(['datos.roboJugadorId']);
  });
});
