import { describe, expect, it } from 'vitest';
import { EQUIPO_PROPIO_ID, PARTIDO_PRUEBA } from '../datosPrueba.ts';
import { crearEvento } from '../dominio/eventos.ts';
import { calcularResumenSegmento } from '../dominio/resumen.ts';
import { crearReloj } from '../dominio/reloj.ts';
import type { Evento } from '../dominio/tipos.ts';
import type { DocumentoPartidoV1 } from '../persistencia/RepositorioPartidos.ts';
import { calcularEstadisticas } from '../dominio/estadisticas.ts';
import {
  describirEventoHistorial,
  describirPendiente,
} from './formato.ts';
import { filtrarEventos } from './filtrosEventos.ts';
import {
  crearCSVResumen,
  crearTextoResumen,
} from './resumen.ts';
import {
  crearCSVEquipos,
  crearFilasComparativasEquipos,
} from './resumenEquipos.ts';
import {
  borrarEvento,
  deshacer,
  editarEvento,
  iniciarSesion,
  insertarEvento,
  rehacer,
} from './sesionEdicion.ts';

function crearPuntos(id: string, puntos: number, periodo = 1): Evento {
  return crearEvento({
    id,
    partidoId: PARTIDO_PRUEBA.id,
    periodo,
    relojMs: 500_000,
    ordenCreacion: Number(id.replace(/\D/g, '')) || 1,
    equipoId: EQUIPO_PROPIO_ID,
    tipo: 'puntosEquipo',
    datos: { puntos },
  });
}

function crearResumen(eventos: readonly Evento[]) {
  return calcularResumenSegmento(
    PARTIDO_PRUEBA,
    eventos,
    { tipo: 'partido' },
    { ...crearReloj(), periodo: 4, restanteBaseMs: 0 },
    0,
  );
}

function crearDocumento(): DocumentoPartidoV1 {
  return {
    version: 1,
    id: PARTIDO_PRUEBA.id,
    creadoEn: 100,
    actualizadoEn: 200,
    estado: 'finalizado',
    partido: PARTIDO_PRUEBA,
    eventos: [],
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

describe('presentación y edición de puntos de equipo', () => {
  it('muestra la descripción en historial/cola y permite filtrar por el tipo', () => {
    const evento = crearPuntos('puntos-3', 3);
    expect(describirEventoHistorial(evento, PARTIDO_PRUEBA)).toBe(
      'Puntos de equipo +3',
    );
    expect(describirPendiente(evento)).toBe('Puntos de equipo +3');
    expect(filtrarEventos([evento], { tipo: 'puntosEquipo' })).toEqual([evento]);
    expect(filtrarEventos([evento], { tipo: 'tiro2' })).toEqual([]);
  });

  it('incluye la fila sin asignar en la tabla, CSV y texto de resumen', () => {
    const resumen = crearResumen([crearPuntos('puntos-8', 8)]);
    const equipo = resumen.equipos.find(
      (actual) => actual.equipoId === EQUIPO_PROPIO_ID,
    )!;
    const csvJugadores = crearCSVResumen(resumen);
    const csvEquipos = crearCSVEquipos(resumen, [], resumen);
    const texto = crearTextoResumen(resumen, [], 'Partido');
    const filaSinAsignar = csvJugadores
      .split('\r\n')
      .find((fila) => fila.includes('Sin asignar (equipo)'))!;

    expect(equipo.puntos).toBe(8);
    expect(equipo.puntosSinAsignar).toBe(8);
    expect(filaSinAsignar).toContain(';8;');
    expect(filaSinAsignar.split(';')).toHaveLength(
      csvJugadores.split('\r\n')[0]!.split(';').length,
    );
    expect(csvEquipos).toContain('Puntos sin asignar;8;0');
    expect(texto).toContain('Sin asignar (equipo): 8');
    expect(
      crearFilasComparativasEquipos(resumen).find(
        (fila) => fila.id === 'puntos-sin-asignar',
      )?.local,
    ).toBe('8');
  });

  it('permite insertar, deshacer/rehacer, editar período, tiempo y nota, y borrar', () => {
    const documento = crearDocumento();
    let sesion = iniciarSesion(documento);
    const evento = crearPuntos('puntos-4', 4);

    sesion = insertarEvento(sesion, evento);
    expect(sesion.eventosOrdenados).toHaveLength(1);
    expect(calcularEstadisticas(PARTIDO_PRUEBA, sesion.eventosOrdenados)
      .marcador[EQUIPO_PROPIO_ID]).toBe(4);

    sesion = deshacer(sesion);
    expect(sesion.eventosOrdenados).toHaveLength(0);
    sesion = rehacer(sesion);
    expect(sesion.eventosOrdenados).toHaveLength(1);

    sesion = editarEvento(sesion, evento.id, {
      periodo: 2,
      relojMs: 300_000,
      datos: { puntos: 7, nota: 'Ajuste registrado' },
    });
    expect(sesion.eventosOrdenados[0]).toMatchObject({
      periodo: 2,
      relojMs: 300_000,
      datos: { puntos: 7, nota: 'Ajuste registrado' },
    });
    expect(calcularEstadisticas(PARTIDO_PRUEBA, sesion.eventosOrdenados)
      .marcador[EQUIPO_PROPIO_ID]).toBe(7);

    sesion = borrarEvento(sesion, evento.id);
    expect(sesion.eventosOrdenados).toHaveLength(0);
  });
});
