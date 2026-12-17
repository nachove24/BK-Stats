import type { ResumenSegmento } from '../dominio/resumen.ts';
import type { ParcialResumen } from '../util/resumen.ts';
import {
  crearDestacadosEquipo,
  crearFilasComparativasEquipos,
  crearCSVEquipos,
} from '../util/resumenEquipos.ts';

interface ResumenEquiposProps {
  resumen: ResumenSegmento;
  resumenCompleto: ResumenSegmento;
  parciales: readonly ParcialResumen[];
  colores: Record<string, string>;
  nombreArchivo: string;
}

function descargarCSV(nombre: string, contenido: string): void {
  const archivo = new Blob([contenido], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(archivo);
  const enlace = document.createElement('a');
  enlace.href = url;
  enlace.download = nombre;
  document.body.appendChild(enlace);
  enlace.click();
  enlace.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1_000);
}

export function ResumenEquipos({
  resumen,
  resumenCompleto,
  parciales,
  colores,
  nombreArchivo,
}: ResumenEquiposProps) {
  const filas = crearFilasComparativasEquipos(resumen);
  const [local, rival] = resumen.equipos;

  return (
    <section className="resumen-seccion resumen-equipos-comparativa">
      <div className="resumen-seccion-titulo">
        <h2>Comparativa de equipos</h2>
        <button
          type="button"
          className="resumen-btn resumen-controles"
          onClick={() =>
            descargarCSV(
              nombreArchivo,
              crearCSVEquipos(resumen, parciales, resumenCompleto),
            )
          }
        >
          Exportar CSV
        </button>
      </div>
      <div className="resumen-tabla-scroll">
        <table className="resumen-tabla resumen-tabla-equipos">
          <thead>
            <tr>
              <th scope="col">Estadística</th>
              {[local, rival].map((equipo) => (
                <th scope="col" key={equipo.equipoId}>
                  <span
                    className="resumen-color-equipo"
                    style={{ backgroundColor: colores[equipo.equipoId] ?? '#64748b' }}
                  />
                  {equipo.nombre}
                </th>
              ))}
              <th scope="col">Diferencia</th>
            </tr>
          </thead>
          <tbody>
            {filas.map((actual) => (
              <tr key={actual.id}>
                <th scope="row">{actual.etiqueta}</th>
                {(['local', 'rival'] as const).map((lado) => {
                  const esMejor = actual.mejor === lado;
                  return (
                    <td
                      key={lado}
                      className={esMejor ? 'resumen-equipo-mejor' : undefined}
                    >
                      {actual[lado]}
                      {(esMejor || actual.mejor === 'empate') && (
                        <span className="resumen-marca-mejor">
                          {actual.mejor === 'empate' ? ' = empate' : ' ★ mejor'}
                        </span>
                      )}
                    </td>
                  );
                })}
                <td>{actual.diferencia}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="resumen-nota-rebotes-comparativa">
        REB incluye los rebotes de equipo sin jugador:{' '}
        {local.nombre} {local.rebotesEquipo.total} (
        {local.rebotesEquipo.ofensivos} ofensivos, {local.rebotesEquipo.defensivos} defensivos) ·{' '}
        {rival.nombre} {rival.rebotesEquipo.total} (
        {rival.rebotesEquipo.ofensivos} ofensivos, {rival.rebotesEquipo.defensivos} defensivos).
      </p>
      {(local.puntosSinAsignar > 0 || rival.puntosSinAsignar > 0) && (
        <p className="resumen-nota-puntos-sin-asignar">
          Incluye {local.puntosSinAsignar} puntos sin asignar de {local.nombre} y{' '}
          {rival.puntosSinAsignar} de {rival.nombre}.
        </p>
      )}

      <h2>Parciales por período</h2>
      <div className="resumen-tabla-scroll">
        <table className="resumen-tabla resumen-parciales-tabla">
          <thead>
            <tr>
              <th scope="col">Período</th>
              <th scope="col">{local.nombre}</th>
              <th scope="col">{rival.nombre}</th>
            </tr>
          </thead>
          <tbody>
            {parciales.map((parcial) => (
              <tr key={parcial.etiqueta}>
                <th scope="row">
                  {parcial.etiqueta}
                </th>
                <td>{parcial.marcador[local.equipoId] ?? 0}</td>
                <td>{parcial.marcador[rival.equipoId] ?? 0}</td>
              </tr>
            ))}
            <tr className="resumen-fila-total">
              <th scope="row">Total</th>
              <td>{resumenCompleto.marcador[local.equipoId] ?? 0}</td>
              <td>{resumenCompleto.marcador[rival.equipoId] ?? 0}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <h2>Destacados</h2>
      <div className="resumen-destacados">
        {resumen.equipos.map((equipo) => (
          <article
            className="resumen-destacado-equipo"
            key={equipo.equipoId}
            style={{ borderTopColor: colores[equipo.equipoId] ?? '#64748b' }}
          >
            <h3>{equipo.nombre}</h3>
            <dl>
              {crearDestacadosEquipo(resumen.jugadores, equipo.equipoId).map(
                (destacado) => (
                  <div key={destacado.categoria}>
                    <dt>{destacado.categoria}</dt>
                    <dd>
                      {destacado.jugador
                        ? `#${destacado.jugador.numero} ${destacado.jugador.nombre} (${destacado.valor})`
                        : '—'}
                    </dd>
                  </div>
                ),
              )}
            </dl>
          </article>
        ))}
      </div>
    </section>
  );
}
