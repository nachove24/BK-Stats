import { EQUIPO_PROPIO_ID, EQUIPO_RIVAL_ID } from '../datosPrueba.ts';
import { quintetoEnPista } from '../dominio/pista.ts';
import { obtenerRestanteMs } from '../dominio/reloj.ts';
import type { TipoEvento } from '../dominio/tipos.ts';
import { useTiendaPartido } from '../estado/tiendaPartido.ts';

interface BotonAccion {
  tipo: TipoEvento;
  etiqueta: string;
  clase: string;
}

const ACCIONES_JUGADOR: readonly BotonAccion[] = [
  { tipo: 'tiro2', etiqueta: '2PT', clase: 'btn-tiro2' },
  { tipo: 'tiro3', etiqueta: '3PT', clase: 'btn-tiro3' },
  { tipo: 'tiroLibre', etiqueta: 'TL', clase: 'btn-tl' },
  { tipo: 'rebote', etiqueta: 'REB', clase: 'btn-reb' },
  { tipo: 'falta', etiqueta: 'FALTA', clase: 'btn-falta' },
  { tipo: 'robo', etiqueta: 'ROB', clase: 'btn-rob' },
  { tipo: 'perdida', etiqueta: 'PER', clase: 'btn-per' },
  { tipo: 'tapon', etiqueta: 'TAP', clase: 'btn-tap' },
];

export function TablaJugadores() {
  const partido = useTiendaPartido((s) => s.partido);
  const eventos = useTiendaPartido((s) => s.eventos);
  const reloj = useTiendaPartido((s) => s.reloj);
  const registrarEventoInmediato = useTiendaPartido(
    (s) => s.registrarEventoInmediato,
  );

  const restanteAhora = obtenerRestanteMs(reloj, Date.now());
  const { quinteto } = quintetoEnPista(
    partido,
    eventos,
    reloj.periodo,
    restanteAhora,
    EQUIPO_PROPIO_ID,
  );

  const jugadoresEnPista = quinteto
    .map((id) => partido.jugadores.find((j) => j.id === id))
    .filter((j): j is NonNullable<typeof j> => Boolean(j));

  return (
    <section className="panel-pista">
      <div className="barra-rapida-equipos">
        <div className="grupo-rapido">
          <span className="grupo-label">Equipo propio:</span>
          <button
            type="button"
            className="btn-rapido btn-falta"
            onClick={() =>
              registrarEventoInmediato(
                { tipo: 'falta', equipoId: EQUIPO_PROPIO_ID },
                Date.now(),
              )
            }
          >
            Falta (¿quién?)
          </button>
          <button
            type="button"
            className="btn-rapido btn-reb"
            onClick={() =>
              registrarEventoInmediato(
                {
                  tipo: 'rebote',
                  equipoId: EQUIPO_PROPIO_ID,
                  datos: { reboteDeEquipo: true },
                },
                Date.now(),
              )
            }
          >
            Rebote equipo
          </button>
          <button
            type="button"
            className="btn-rapido btn-tm"
            onClick={() =>
              registrarEventoInmediato(
                { tipo: 'tiempoMuerto', equipoId: EQUIPO_PROPIO_ID },
                Date.now(),
              )
            }
          >
            Tiempo muerto
          </button>
        </div>

        <div className="grupo-rapido">
          <span className="grupo-label">Rival:</span>
          <button
            type="button"
            className="btn-rapido btn-rival"
            onClick={() =>
              registrarEventoInmediato(
                {
                  tipo: 'tiro2',
                  equipoId: EQUIPO_RIVAL_ID,
                  datos: {
                    soloEquipo: true,
                    resultado: 'convertido',
                    sinAsistencia: true,
                  },
                },
                Date.now(),
              )
            }
          >
            Rival +2
          </button>
          <button
            type="button"
            className="btn-rapido btn-rival"
            onClick={() =>
              registrarEventoInmediato(
                {
                  tipo: 'tiro3',
                  equipoId: EQUIPO_RIVAL_ID,
                  datos: {
                    soloEquipo: true,
                    resultado: 'convertido',
                    sinAsistencia: true,
                  },
                },
                Date.now(),
              )
            }
          >
            Rival +3
          </button>
          <button
            type="button"
            className="btn-rapido btn-rival"
            onClick={() =>
              registrarEventoInmediato(
                {
                  tipo: 'tiroLibre',
                  equipoId: EQUIPO_RIVAL_ID,
                  datos: { soloEquipo: true, resultado: 'convertido' },
                },
                Date.now(),
              )
            }
          >
            Rival +1 TL
          </button>
          <button
            type="button"
            className="btn-rapido btn-rival"
            onClick={() =>
              registrarEventoInmediato(
                {
                  tipo: 'falta',
                  equipoId: EQUIPO_RIVAL_ID,
                  datos: { soloEquipo: true, tipo: 'personal' },
                },
                Date.now(),
              )
            }
          >
            Rival Falta
          </button>
          <button
            type="button"
            className="btn-rapido btn-rival"
            onClick={() =>
              registrarEventoInmediato(
                { tipo: 'tiempoMuerto', equipoId: EQUIPO_RIVAL_ID },
                Date.now(),
              )
            }
          >
            Rival TM
          </button>
        </div>
      </div>

      <div className="tabla-jugadores">
        {jugadoresEnPista.map((jugador) => (
          <div key={jugador.id} className="fila-jugador">
            <div className="jugador-info">
              <span className="jugador-numero">#{jugador.numero}</span>
              <span className="jugador-nombre">{jugador.nombre}</span>
            </div>
            <div className="jugador-acciones">
              {ACCIONES_JUGADOR.map((accion) => (
                <button
                  key={accion.tipo}
                  type="button"
                  className={`btn-accion ${accion.clase}`}
                  onClick={() =>
                    registrarEventoInmediato(
                      {
                        tipo: accion.tipo,
                        equipoId: EQUIPO_PROPIO_ID,
                        jugadorId: jugador.id,
                      },
                      Date.now(),
                    )
                  }
                >
                  {accion.etiqueta}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
