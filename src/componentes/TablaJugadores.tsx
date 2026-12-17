import { useEffect, useState, type FormEvent } from 'react';
import { EQUIPO_PROPIO_ID, EQUIPO_RIVAL_ID } from '../datosPrueba.ts';
import { esPuntosEquipoValido } from '../dominio/configEventos.ts';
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
  const coloresEquipos = useTiendaPartido((s) => s.coloresEquipos);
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
  const [mostrarOtroPuntos, setMostrarOtroPuntos] = useState(false);
  const [puntosOtro, setPuntosOtro] = useState('');
  const [errorPuntosOtro, setErrorPuntosOtro] = useState<string | null>(null);

  const equipoSeleccionado =
    partido.equipos.find(
      (equipo) => equipo.id === (equipoFijoId ?? equipoSeleccionadoId),
    ) ??
    partido.equipos[0];
  const equipoId = equipoFijoId ?? equipoSeleccionado?.id ?? EQUIPO_PROPIO_ID;
  const colorEquipo = coloresEquipos[equipoId] ?? '#64748b';
  const equipoRival = partido.equipos.find(
    (equipo) => equipo.id === EQUIPO_RIVAL_ID,
  );
  const nombreRival = equipoRival?.nombre ?? partido.equipos[1].nombre;
  const colorRival = coloresEquipos[EQUIPO_RIVAL_ID] ?? '#dc2626';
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
        (evento.target instanceof HTMLElement &&
          (evento.target.isContentEditable ||
            ['INPUT', 'TEXTAREA', 'SELECT'].includes(
              evento.target.tagName,
            ))) ||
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

  const registrarPuntosEquipo = (puntos: number) => {
    registrarEventoInmediato(
      { tipo: 'puntosEquipo', equipoId, datos: { puntos } },
      Date.now(),
    );
    setMostrarOtroPuntos(false);
    setPuntosOtro('');
    setErrorPuntosOtro(null);
  };

  const confirmarOtroPuntos = (evento: FormEvent<HTMLFormElement>) => {
    evento.preventDefault();
    if (!/^\d+$/.test(puntosOtro)) {
      setErrorPuntosOtro('Ingresá un entero entre 1 y 99.');
      return;
    }
    const puntos = Number(puntosOtro);
    if (!esPuntosEquipoValido(puntos)) {
      setErrorPuntosOtro('Ingresá un entero entre 1 y 99.');
      return;
    }
    registrarPuntosEquipo(puntos);
  };

  const botonesRapidosRival = (
    <div className="grupo-rapido grupo-rapido-rival">
      <span className="grupo-label">{nombreRival}:</span>
      <button
        type="button"
        className="btn-rapido btn-rival"
        style={{ backgroundColor: colorRival, borderColor: colorRival }}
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
        {nombreRival} +2
      </button>
      <button
        type="button"
        className="btn-rapido btn-rival"
        style={{ backgroundColor: colorRival, borderColor: colorRival }}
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
        {nombreRival} +3
      </button>
      <button
        type="button"
        className="btn-rapido btn-rival"
        style={{ backgroundColor: colorRival, borderColor: colorRival }}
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
        {nombreRival} +1 TL
      </button>
      <button
        type="button"
        className="btn-rapido btn-rival"
        style={{ backgroundColor: colorRival, borderColor: colorRival }}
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
        {nombreRival} Falta
      </button>
      <button
        type="button"
        className="btn-rapido btn-rival"
        style={{ backgroundColor: colorRival, borderColor: colorRival }}
        onClick={() =>
          registrarEventoInmediato(
            { tipo: 'tiempoMuerto', equipoId: EQUIPO_RIVAL_ID },
            Date.now(),
          )
        }
      >
        {nombreRival} TM
      </button>
    </div>
  );

  return (
    <section
      style={{ borderTopColor: esVistaFija ? colorEquipo : undefined }}
      className={`panel-pista ${
        esVistaFija
          ? `panel-equipo-fijo ${
              equipoId === EQUIPO_RIVAL_ID ? 'equipo-rival' : 'equipo-local'
            }`
          : ''
      } ${esRivalSoloMiEquipo ? 'panel-rival-solo' : ''}`}
    >
      {esVistaFija && (
        <h2 className="encabezado-equipo" style={{ color: colorEquipo }}>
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
            {partido.equipos.map((equipo) => {
              if (modoSoloMiEquipo && equipo.id !== EQUIPO_PROPIO_ID) return null;
              const color = coloresEquipos[equipo.id] ?? '#64748b';
              const activo = equipo.id === equipoId;
              return (
                <button
                  key={equipo.id}
                  type="button"
                  role="tab"
                  aria-selected={equipo.id === equipoId}
                  className={`pestana-equipo ${
                    activo ? 'activa' : ''
                  }`}
                  style={{
                    color: activo ? '#fff' : color,
                    borderColor: color,
                    backgroundColor: activo ? color : undefined,
                  }}
                  onClick={() => seleccionarEquipo(equipo.id)}
                >
                  {equipo.nombre}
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
            {[1, 2, 3].map((puntos) => (
              <button
                key={puntos}
                type="button"
                className="btn-rapido btn-puntos-equipo"
                onClick={() => registrarPuntosEquipo(puntos)}
              >
                Equipo +{puntos}
              </button>
            ))}
            {mostrarOtroPuntos ? (
              <form className="form-puntos-equipo" onSubmit={confirmarOtroPuntos}>
                <input
                  autoFocus
                  aria-label="Otros puntos de equipo"
                  inputMode="numeric"
                  type="text"
                  value={puntosOtro}
                  onChange={(evento) => {
                    setPuntosOtro(evento.currentTarget.value);
                    setErrorPuntosOtro(null);
                  }}
                  placeholder="1–99"
                />
                <button type="submit" className="btn-rapido btn-puntos-equipo">
                  Confirmar
                </button>
                <button
                  type="button"
                  className="btn-rapido btn-cancelar-puntos"
                  onClick={() => {
                    setMostrarOtroPuntos(false);
                    setErrorPuntosOtro(null);
                  }}
                >
                  Cancelar
                </button>
                {errorPuntosOtro && (
                  <span className="error-puntos-equipo" role="alert">
                    {errorPuntosOtro}
                  </span>
                )}
              </form>
            ) : (
              <button
                type="button"
                className="btn-rapido btn-puntos-equipo"
                onClick={() => {
                  setMostrarOtroPuntos(true);
                  setErrorPuntosOtro(null);
                }}
              >
                Otro...
              </button>
            )}
          </div>

          {modoSoloMiEquipo && !esVistaFija && botonesRapidosRival}
        </div>
      </div>

      {esRivalSoloMiEquipo && (
        <div className="atajos-rival-dos-columnas">
          <div
            className="atajos-rival-cabecera"
            style={{ color: colorRival }}
          >
            Acciones rápidas de {nombreRival}
          </div>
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
