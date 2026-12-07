import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

const COLOR_MARCA = '#0d3c61';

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
      <div className="d-flex justify-content-between align-items-center flex-wrap gap-3 mb-4">
        <div>
          <span className="badge bg-primary-subtle text-primary mb-1">
            Panel Ejecutivo de Supervisión
          </span>
          <h2 className="h4 fw-bold mb-1" style={{ color: COLOR_MARCA }}>
            Vista de Jefatura — Seguimiento de Selección Psicolaboral
          </h2>
          <p className="text-muted small mb-0">
            Monitoreo gerencial de avance de procesos, cobertura de vacantes y resultados de evaluación por unidad operativa.
          </p>
        </div>

        <div className="d-flex gap-2 flex-wrap">
          <select
            className="form-select form-select-sm"
            style={{ minWidth: '210px' }}
            value={filtroArea}
            onChange={(e) => setFiltroArea(e.target.value)}
          >
            {areas.map((a) => (
              <option key={a} value={a}>
                {a === 'Todas' ? 'Área: Todas las familias' : a}
              </option>
            ))}
          </select>

          <select
            className="form-select form-select-sm"
            style={{ minWidth: '160px' }}
            value={filtroEstado}
            onChange={(e) => setFiltroEstado(e.target.value)}
          >
            <option value="Todos">Estado: Todos</option>
            <option value="Pendiente">Pendiente</option>
            <option value="En proceso">En proceso</option>
            <option value="Finalizada">Finalizada</option>
          </select>
        </div>
      </div>

      {/* KPIs Ejecutivos */}
      <div className="row g-3 mb-4">
        <div className="col-12 col-sm-6 col-xl-3">
          <div className="card border-0 shadow-sm rounded-3 p-3 h-100">
            <div className="small text-muted fw-semibold">Candidatos en Cartera</div>
            <div className="display-6 fw-bold mt-1" style={{ color: COLOR_MARCA }}>
              {total}
            </div>
            <small className="text-muted">{pendientes} pendientes de entrevista</small>
          </div>
        </div>

        <div className="col-12 col-sm-6 col-xl-3">
          <div className="card border-0 shadow-sm rounded-3 p-3 h-100">
            <div className="small text-muted fw-semibold">Evaluaciones en Curso</div>
            <div className="display-6 fw-bold text-primary mt-1">{enProceso}</div>
            <small className="text-muted">Con sesión agendada o en análisis</small>
          </div>
        </div>

        <div className="col-12 col-sm-6 col-xl-3">
          <div className="card border-0 shadow-sm rounded-3 p-3 h-100">
            <div className="small text-muted fw-semibold">Tasa de Cierre</div>
            <div className="display-6 fw-bold text-success mt-1">{tasaFinalizacion}%</div>
            <small className="text-muted">{finalizadas} informes finalizados</small>
          </div>
        </div>

        <div className="col-12 col-sm-6 col-xl-3">
          <div className="card border-0 shadow-sm rounded-3 p-3 h-100">
            <div className="small text-muted fw-semibold">Adecuación IA Promedio</div>
            <div className="display-6 fw-bold text-info mt-1">
              {promedioIA !== null ? `${promedioIA}%` : 'S/D'}
            </div>
            <small className="text-muted">{conPuntajeIA.length} perfiles analizados con IA</small>
          </div>
        </div>
      </div>

      {/* Tabla ejecutiva de supervisión */}
      <div className="card border-0 shadow-sm rounded-3 overflow-hidden">
        <div className="card-header bg-white border-bottom px-4 py-3 d-flex justify-content-between align-items-center">
          <h6 className="mb-0 fw-bold" style={{ color: COLOR_MARCA }}>
            Estado Consolidado de Postulantes ({candidatosFiltrados.length})
          </h6>
          <span className="small text-muted">
            Solicitudes totales registradas: {solicitudes.length}
          </span>
        </div>

        <div className="table-responsive">
          <table className="table table-hover align-middle mb-0">
            <thead className="bg-light small text-uppercase text-muted">
              <tr>
                <th className="px-4 py-3">Postulante</th>
                <th>Cargo / Familia</th>
                <th>Estado Evaluación</th>
                <th>Índice IA</th>
                <th>Síntesis / Observación</th>
                <th className="text-end px-4">Ficha</th>
              </tr>
            </thead>
            <tbody>
              {candidatosFiltrados.length === 0 ? (
                <tr>
                  <td colSpan="6" className="text-center py-4 text-muted">
                    No existen registros para los filtros seleccionados.
                  </td>
                </tr>
              ) : (
                candidatosFiltrados.map((c) => {
                  const estadoNormalizado = c.estado?.toLowerCase();
                  const claseBadge =
                    estadoNormalizado === 'finalizada'
                      ? 'bg-success-subtle text-success'
                      : estadoNormalizado === 'en proceso'
                        ? 'bg-primary-subtle text-primary'
                        : 'bg-warning-subtle text-warning';

                  return (
                    <tr key={c.id}>
                      <td className="px-4 py-3">
                        <div className="fw-bold text-dark">{c.nombre}</div>
                        <small className="text-muted font-monospace">{c.rut}</small>
                      </td>
                      <td>
                        <div className="fw-semibold small text-dark">{c.cargo}</div>
                        <small className="text-muted">{c.familiaCargo}</small>
                      </td>
                      <td>
                        <span className={`badge rounded-pill ${claseBadge}`}>
                          {c.estado}
                        </span>
                      </td>
                      <td>
                        {typeof c.puntajeIA === 'number' ? (
                          <span className="fw-bold text-primary">{c.puntajeIA}%</span>
                        ) : (
                          <span className="text-muted small">—</span>
                        )}
                      </td>
                      <td style={{ maxWidth: '300px' }}>
                        <div className="small text-secondary text-truncate">
                          {c.observaciones || c.notas || c.resumenIA || 'Sin observaciones registradas aún'}
                        </div>
                      </td>
                      <td className="text-end px-4">
                        <button
                          type="button"
                          className="btn btn-sm btn-light border"
                          onClick={() => navigate(`/candidatos/${c.id}`)}
                        >
                          Ver detalle
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}