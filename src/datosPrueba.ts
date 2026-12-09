import type { Partido } from './dominio/tipos.ts';

export const EQUIPO_PROPIO_ID = 'propio';
export const EQUIPO_RIVAL_ID = 'rival';

export const PARTIDO_PRUEBA: Partido = {
  id: 'partido-demo-1',
  periodos: 4,
  equipos: [
    { id: EQUIPO_PROPIO_ID, nombre: 'Club Local' },
    { id: EQUIPO_RIVAL_ID, nombre: 'Rival' },
  ],
  jugadores: [
    { id: 'p4', numero: 4, nombre: 'Martín Gómez', equipoId: EQUIPO_PROPIO_ID },
    { id: 'p5', numero: 5, nombre: 'Lucas Pérez', equipoId: EQUIPO_PROPIO_ID },
    { id: 'p7', numero: 7, nombre: 'Mateo Díaz', equipoId: EQUIPO_PROPIO_ID },
    { id: 'p9', numero: 9, nombre: 'Tomás Sosa', equipoId: EQUIPO_PROPIO_ID },
    { id: 'p11', numero: 11, nombre: 'Nicolás Ruiz', equipoId: EQUIPO_PROPIO_ID },
    { id: 'p12', numero: 12, nombre: 'Franco Vega', equipoId: EQUIPO_PROPIO_ID },
    { id: 'p15', numero: 15, nombre: 'Julián Luna', equipoId: EQUIPO_PROPIO_ID },
    { id: 'r4', numero: 4, nombre: 'Rival 4', equipoId: EQUIPO_RIVAL_ID },
    { id: 'r6', numero: 6, nombre: 'Rival 6', equipoId: EQUIPO_RIVAL_ID },
    { id: 'r8', numero: 8, nombre: 'Rival 8', equipoId: EQUIPO_RIVAL_ID },
    { id: 'r10', numero: 10, nombre: 'Rival 10', equipoId: EQUIPO_RIVAL_ID },
    { id: 'r13', numero: 13, nombre: 'Rival 13', equipoId: EQUIPO_RIVAL_ID },
    { id: 'r14', numero: 14, nombre: 'Rival 14', equipoId: EQUIPO_RIVAL_ID },
    { id: 'r21', numero: 21, nombre: 'Rival 21', equipoId: EQUIPO_RIVAL_ID },
  ],
  quintetosIniciales: {
    [EQUIPO_PROPIO_ID]: ['p4', 'p5', 'p7', 'p9', 'p11'],
    [EQUIPO_RIVAL_ID]: ['r4', 'r6', 'r8', 'r10', 'r13'],
  },
};
