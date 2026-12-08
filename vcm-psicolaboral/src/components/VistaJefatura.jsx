import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

// Color principal de AquaChile: es el único color de acento de la pantalla
const COLOR_MARCA = '#0d3c61';

// Estilo común de las tarjetas: borde fino y sin sombra
const tarjeta = { border: '1px solid #e5e7eb', boxShadow: 'none' };

// Etiqueta pequeña en mayúsculas
const estiloEtiqueta = { fontSize: '0.7rem', letterSpacing: '0.05em' };

// Color del punto según el estado (se compara en minúsculas)
const COLOR_ESTADO = {
  pendiente: '#b7791f',    // ámbar: falta avanzar
  'en proceso': COLOR_MARCA, // azul marino: en curso
  finalizada: '#9ca3af',   // gris: terminada
};

// Estado: un punto de color + texto (en vez de un badge)
function Estado({ estado }) {
  const clave = estado?.toLowerCase();
  return (
    <span className="d-inline-flex align-items-center gap-2 small text-secondary text-nowrap">
      <span
        style={{
          display: 'inline-block',
          width: 8,
          height: 8,
          borderRadius: '50%',
          backgroundColor: COLOR_ESTADO[clave] || '#d1d5db',
        }}
      />
      {estado || 'Sin estado'}
    </span>
  );
}

// Tarjeta de indicador: título, número grande y una nota
function Indicador({ titulo, valor, nota }) {
  return (
    <div className="col-12 col-sm-6 col-xl-3">
      <div className="card rounded-3 p-3 h-100" style={tarjeta}>
        <div className="text-muted text-uppercase mb-2" style={estiloEtiqueta}>
          {titulo}
        </div>
        <div className="fs-2 fw-semibold text-dark lh-1 mb-2">{valor}</div>
        <small className="text-muted">{nota}</small>
      </div>
    </div>
  );
}

export default function VistaJefatura({ solicitudes = [], candidatos = [] }) {
  const navigate = useNavigate();
  const [filtroArea, setFiltroArea] = useState('Todas');
  const [filtroEstado, setFiltroEstado] = useState('Todos');

  const areas = [
    'Todas',
    ...Array.from(new Set(candidatos.map((c) => c.familiaCargo).filter(Boolean))),
  ];

  const candidatosFiltrados = candidatos.filter((c) => {
    const okArea = filtroArea === 'Todas' || c.familiaCargo === filtroArea;
    const okEstado =
      filtroEstado === 'Todos' ||
      c.estado?.toLowerCase() === filtroEstado.toLowerCase();
    return okArea && okEstado;
  });

  const total = candidatosFiltrados.length;
  const pendientes = candidatosFiltrados.filter(
    (c) => c.estado?.toLowerCase() === 'pendiente'
  ).length;
  const enProceso = candidatosFiltrados.filter(
    (c) => c.estado?.toLowerCase() === 'en proceso'
  ).length;
  const finalizadas = candidatosFiltrados.filter(
    (c) => c.estado?.toLowerCase() === 'finalizada'
  ).length;
  const tasaFinalizacion = total > 0 ? Math.round((finalizadas / total) * 100) : 0;

  const conPuntajeIA = candidatosFiltrados.filter((c) => typeof c.puntajeIA === 'number');
  const promedioIA =
    conPuntajeIA.length > 0
      ? Math.round(conPuntajeIA.reduce((acc, c) => acc + c.puntajeIA, 0) / conPuntajeIA.length)
      : null;

  return (
    <div className="w-100">
      {/* Estilos: foco azul marino en los selectores */}
      <style>{`
        .jefatura-select:focus {
          border-color: ${COLOR_MARCA};
          box-shadow: 0 0 0 0.2rem rgba(13, 60, 97, 0.12);
        }
      `}</style>

      {/* Encabezado */}
      <div className="d-flex justify-content-between align-items-center flex-wrap gap-3 mb-4">
        <div>
          <div className="text-muted text-uppercase mb-1" style={estiloEtiqueta}>
            Panel ejecutivo de supervisión
          </div>
          <h1 className="h4 fw-semibold text-dark mb-1">
            Vista de jefatura — seguimiento de selección psicolaboral
          </h1>
          <p className="text-muted small mb-0">
            Monitoreo gerencial de avance de procesos, cobertura de vacantes y resultados de evaluación por unidad operativa.
          </p>
        </div>

        {/* Filtros */}
        <div className="d-flex gap-2 flex-wrap">
          <select
            className="form-select form-select-sm jefatura-select"
            style={{ minWidth: '210px' }}
            value={filtroArea}
            onChange={(e) => setFiltroArea(e.target.value)}
          >
            {areas.map((a) => (
              <option key={a} value={a}>
                {a === 'Todas' ? 'Área: todas las familias' : a}
              </option>
            ))}
          </select>

          <select
            className="form-select form-select-sm jefatura-select"
            style={{ minWidth: '160px' }}
            value={filtroEstado}
            onChange={(e) => setFiltroEstado(e.target.value)}
          >
            <option value="Todos">Estado: todos</option>
            <option value="Pendiente">Pendiente</option>
            <option value="En proceso">En proceso</option>
            <option value="Finalizada">Finalizada</option>
          </select>
        </div>
      </div>

      {/* Indicadores ejecutivos: todos los números en el mismo color */}
      <div className="row g-3 mb-4">
        <Indicador
          titulo="Candidatos en cartera"
          valor={total}
          nota={`${pendientes} pendientes de entrevista`}
        />
        <Indicador
          titulo="Evaluaciones en curso"
          valor={enProceso}
          nota="Con sesión agendada o en análisis"
        />
        <Indicador
          titulo="Tasa de cierre"
          valor={`${tasaFinalizacion}%`}
          nota={`${finalizadas} informes finalizados`}
        />
        <Indicador
          titulo="Adecuación IA promedio"
          valor={promedioIA !== null ? `${promedioIA}%` : 'S/D'}
          nota={`${conPuntajeIA.length} perfiles analizados con IA`}
        />
      </div>

      {/* Tabla ejecutiva de supervisión */}
      <div className="card rounded-3 overflow-hidden" style={tarjeta}>
        <div className="bg-white border-bottom px-4 py-3 d-flex justify-content-between align-items-center flex-wrap gap-2">
          <h5 className="fs-6 fw-semibold text-dark mb-0">
            Estado consolidado de postulantes ({candidatosFiltrados.length})
          </h5>
          <span className="small text-muted">
            Solicitudes totales registradas: {solicitudes.length}
          </span>
        </div>

        <div className="table-responsive">
          <table className="table table-hover align-middle mb-0">
            <thead className="table-light text-muted text-uppercase" style={estiloEtiqueta}>
              <tr>
                <th className="ps-4 py-3 fw-medium">Postulante</th>
                <th className="py-3 fw-medium">Cargo / Familia</th>
                <th className="py-3 fw-medium">Estado evaluación</th>
                <th className="py-3 fw-medium">Índice IA</th>
                <th className="py-3 fw-medium">Síntesis / Observación</th>
                <th className="text-end pe-4 py-3 fw-medium">Ficha</th>
              </tr>
            </thead>
            <tbody>
              {candidatosFiltrados.length === 0 ? (
                <tr>
                  <td colSpan="6" className="text-center py-5 text-muted small">
                    No existen registros para los filtros seleccionados.
                  </td>
                </tr>
              ) : (
                /* key = id + posición, por si llegan candidatos con el mismo id */
                candidatosFiltrados.map((c, indice) => (
                  <tr key={`${c.id}-${indice}`}>
                    <td className="ps-4 py-3">
                      <div className="fw-medium text-dark">{c.nombre}</div>
                      <small className="text-muted font-monospace">{c.rut}</small>
                    </td>

                    <td>
                      <div className="small fw-medium text-dark">{c.cargo}</div>
                      <small className="text-muted">{c.familiaCargo}</small>
                    </td>

                    <td>
                      <Estado estado={c.estado} />
                    </td>

                    {/* Índice IA: texto simple, sin color */}
                    <td className="small">
                      {typeof c.puntajeIA === 'number' ? (
                        <span className="fw-medium text-dark">{c.puntajeIA}%</span>
                      ) : (
                        <span className="text-muted">—</span>
                      )}
                    </td>

                    <td style={{ maxWidth: '300px' }}>
                      <div className="small text-secondary text-truncate">
                        {c.observaciones || c.notas || c.resumenIA || 'Sin observaciones registradas aún'}
                      </div>
                    </td>

                    <td className="text-end pe-4">
                      <button
                        type="button"
                        className="btn btn-sm btn-light border text-secondary text-nowrap"
                        onClick={() => navigate(`/candidatos/${c.id}`)}
                      >
                        Ver detalle
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}