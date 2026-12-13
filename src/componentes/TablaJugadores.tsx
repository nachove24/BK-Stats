import { useEffect, useState } from 'react';
import { EQUIPO_PROPIO_ID, EQUIPO_RIVAL_ID } from '../datosPrueba.ts';
import { calcularEstadisticas } from '../dominio/estadisticas.ts';
import { quintetoEnPista } from '../dominio/pista.ts';
import { obtenerRestanteMs } from '../dominio/reloj.ts';
import type { TipoEvento } from '../dominio/tipos.ts';
import { useTiendaPartido } from '../estado/tiendaPartido.ts';

interface BotonAccion {
  tipo: TipoEvento;
  etiqueta: string;
  clase: string;
}

interface TablaJugadoresProps {
  equipoFijoId?: string;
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

export function TablaJugadores({
  equipoFijoId,
}: TablaJugadoresProps = {}) {
  const partido = useTiendaPartido((s) => s.partido);
  const eventos = useTiendaPartido((s) => s.eventos);
  const reloj = useTiendaPartido((s) => s.reloj);
  const equipoSeleccionadoId = useTiendaPartido(
    (s) => s.equipoSeleccionadoId,
  );
  const modoSoloMiEquipo = useTiendaPartido((s) => s.modoSoloMiEquipo);
  const eventoActivoId = useTiendaPartido((s) => s.eventoActivoId);
  const seleccionarEquipo = useTiendaPartido((s) => s.seleccionarEquipo);
  const registrarEventoInmediato = useTiendaPartido(
    (s) => s.registrarEventoInmediato,
  );
  const registrarSustitucion = useTiendaPartido(
    (s) => s.registrarSustitucion,
  );
  const [jugadorQueSaleId, setJugadorQueSaleId] = useState<string | null>(null);

  const equipoSeleccionado =
    partido.equipos.find(
      (equipo) => equipo.id === (equipoFijoId ?? equipoSeleccionadoId),
    ) ??
    partido.equipos[0];
  const equipoId = equipoFijoId ?? equipoSeleccionado?.id ?? EQUIPO_PROPIO_ID;
  const esVistaFija = equipoFijoId !== undefined;
  const esRivalSoloMiEquipo =
    esVistaFija && equipoId === EQUIPO_RIVAL_ID && modoSoloMiEquipo;
  const restanteAhora = obtenerRestanteMs(reloj, Date.now());
  const { quinteto, errores } = quintetoEnPista(
    partido,
    eventos,
    reloj.periodo,
    restanteAhora,
    equipoId,
  );
  const estadisticas = calcularEstadisticas(partido, eventos);

  const jugadoresEnPista = quinteto
    .map((id) => partido.jugadores.find((j) => j.id === id))
    .filter((j): j is NonNullable<typeof j> => Boolean(j));
  const idsEnPista = new Set(jugadoresEnPista.map((jugador) => jugador.id));
  const jugadoresEnBanco = partido.jugadores.filter(
    (jugador) =>
      jugador.equipoId === equipoId && !idsEnPista.has(jugador.id),
  );
  const jugadorQueSale = partido.jugadores.find(
    (jugador) => jugador.id === jugadorQueSaleId,
  );

  useEffect(() => {
    if (!jugadorQueSaleId) return;

    const manejarEscape = (evento: KeyboardEvent) => {
      if (evento.key === 'Escape') {
        setJugadorQueSaleId(null);
      }
    };

    window.addEventListener('keydown', manejarEscape);
    return () => window.removeEventListener('keydown', manejarEscape);
  }, [jugadorQueSaleId]);

  useEffect(() => {
    const manejarTab = (evento: KeyboardEvent) => {
      if (
        evento.key !== 'Tab' ||
        esVistaFija ||
        window.innerWidth >= 1100 ||
        modoSoloMiEquipo ||
        eventoActivoId ||
        jugadorQueSaleId
      ) {
        return;
      }

      evento.preventDefault();
      seleccionarEquipo(
        equipoId === EQUIPO_PROPIO_ID ? EQUIPO_RIVAL_ID : EQUIPO_PROPIO_ID,
      );
    };

    window.addEventListener('keydown', manejarTab);
    return () => window.removeEventListener('keydown', manejarTab);
  }, [
    equipoId,
    esVistaFija,
    eventoActivoId,
    jugadorQueSaleId,
    modoSoloMiEquipo,
    seleccionarEquipo,
  ]);

  const confirmarSustitucion = (entraId: string) => {
    if (!jugadorQueSaleId) return;
    registrarSustitucion(equipoId, jugadorQueSaleId, entraId, Date.now());
    setJugadorQueSaleId(null);
  };

  const botonesRapidosRival = (
    <div className="grupo-rapido grupo-rapido-rival">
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
  );

  return (
    <section
      className={`panel-pista ${
        esVistaFija
          ? `panel-equipo-fijo ${
              equipoId === EQUIPO_RIVAL_ID ? 'equipo-rival' : 'equipo-local'
            }`
          : ''
      } ${esRivalSoloMiEquipo ? 'panel-rival-solo' : ''}`}
    >
      {esVistaFija && (
        <h2 className="encabezado-equipo">
          {equipoSeleccionado?.nombre ?? 'Equipo'}
        </h2>
      )}
      <div className="selector-equipo">
        {!esVistaFija && (
          <div
            className="pestanas-equipo"
            role="tablist"
            aria-label="Equipo visible"
          >
            {partido.equipos.map((equipo, indice) => {
              if (modoSoloMiEquipo && equipo.id !== EQUIPO_PROPIO_ID) return null;
              return (
                <button
                  key={equipo.id}
                  type="button"
                  role="tab"
                  aria-selected={equipo.id === equipoId}
                  className={`pestana-equipo ${
                    equipo.id === equipoId ? 'activa' : ''
                  }`}
                  onClick={() => seleccionarEquipo(equipo.id)}
                >
                  {indice === 0 ? 'Local' : 'Rival'}
                </button>
              );
            })}
          </div>
        )}

        <div className="barra-rapida-equipos">
          <div className="grupo-rapido">
            <span className="etiqueta-equipo-acciones">
              {equipoSeleccionado?.nombre ?? 'Equipo'}:
            </span>
            <button
              type="button"
              className="btn-rapido btn-falta"
              onClick={() =>
                registrarEventoInmediato(
                  { tipo: 'falta', equipoId },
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
                    equipoId,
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
                  { tipo: 'tiempoMuerto', equipoId },
                  Date.now(),
                )
              }
            >
              Tiempo muerto
            </button>
          </div>

          {modoSoloMiEquipo && !esVistaFija && botonesRapidosRival}
        </div>
      </div>

      {esRivalSoloMiEquipo && (
        <div className="atajos-rival-dos-columnas">
          <div className="atajos-rival-cabecera">Acciones rápidas del rival</div>
          <div className="atajos-rival-botones">
            {botonesRapidosRival}
          </div>
        </div>
      )}

      {errores.length > 0 && (
        <div className="aviso-consistencia" role="status">
          {errores.map((error, indice) => (
            <p key={`${error.codigo}-${error.eventoId ?? indice}`}>
              {error.mensaje}
            </p>
          ))}
        </div>
      )}

      <div className="tabla-jugadores">
        {jugadoresEnPista.map((jugador) => (
          <div key={jugador.id} className="fila-jugador">
            <button
              type="button"
              className="jugador-info jugador-cambio"
              onClick={() => setJugadorQueSaleId(jugador.id)}
              aria-label={`Cambiar a ${jugador.nombre}`}
            >
              <span className="jugador-numero">#{jugador.numero}</span>
              <span className="jugador-nombre">{jugador.nombre}</span>
              <span
                className={`contador-faltas ${
                  estadisticas.jugadores[jugador.id]?.faltas >= 5
                    ? 'criticas'
                    : estadisticas.jugadores[jugador.id]?.faltas >= 4
                      ? 'alerta'
                      : ''
                }`}
              >
                F {estadisticas.jugadores[jugador.id]?.faltas ?? 0}
              </span>
            </button>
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
                        equipoId,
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

      <div className="banco-jugadores">
        <span className="banco-titulo">Banco:</span>
        <div className="banco-lista">
          {jugadoresEnBanco.map((jugador) => {
            const faltas = estadisticas.jugadores[jugador.id]?.faltas ?? 0;
            return (
              <span key={jugador.id} className="banco-jugador">
                <span>
                  #{jugador.numero} {jugador.nombre}
                </span>
                <span
                  className={`contador-faltas ${
                    faltas >= 5 ? 'criticas' : faltas >= 4 ? 'alerta' : ''
                  }`}
                >
                  F {faltas}
                </span>
              </span>
            );
          })}
        </div>
      </div>

      {jugadorQueSale && (
        <div
          className="modal-fondo"
          role="presentation"
          onClick={() => setJugadorQueSaleId(null)}
        >
          <div
            className="ventanita ventanita-sustitucion"
            role="dialog"
            aria-modal="true"
            aria-label={`Cambio para ${jugadorQueSale.nombre}`}
            onClick={(evento) => evento.stopPropagation()}
          >
            <div className="ventanita-cabecera">
              <div>
                <span className="ventanita-tipo">Sustitución</span>
                <span className="ventanita-contexto">
                  Sale #{jugadorQueSale.numero} {jugadorQueSale.nombre}
                </span>
              </div>
              <button
                type="button"
                className="btn-cerrar-modal"
                onClick={() => setJugadorQueSaleId(null)}
              >
                Cancelar (Esc)
              </button>
            </div>
            <h2 className="ventanita-pregunta">¿Quién entra?</h2>
            <div className="opciones-grid">
              {jugadoresEnBanco.map((jugador) => (
                <button
                  key={jugador.id}
                  type="button"
                  className="btn-opcion grande"
                  onClick={() => confirmarSustitucion(jugador.id)}
                >
                  #{jugador.numero} {jugador.nombre}
                </button>
              ))}
              {jugadoresEnBanco.length === 0 && (
                <p className="banco-vacio">No hay jugadores disponibles en el banco.</p>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
