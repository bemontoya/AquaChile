import { useEffect, useState } from 'react';
import { obtenerTalentosAPI, descargarCVPrivado } from '../services/api';

const COLOR_MARCA = '#0d3c61';

export default function RepositorioTalentos() {
  const [talentos, setTalentos] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState(null);
  const [busqueda, setBusqueda] = useState('');
  const [filtroArea, setFiltroArea] = useState('Todas');
  const [descargandoId, setDescargandoId] = useState(null);

  useEffect(() => {
    let activo = true;
    setCargando(true);
    obtenerTalentosAPI()
      .then((data) => {
        if (activo) setTalentos(Array.isArray(data) ? data : []);
      })
      .catch((err) => {
        if (activo) setError(err.message);
      })
      .finally(() => {
        if (activo) setCargando(false);
      });
    return () => {
      activo = false;
    };
  }, []);

  const areasDisponibles = [
    'Todas',
    ...Array.from(
      new Set(
        talentos
          .flatMap((t) => (t.postulaciones || []).map((p) => p.oferta?.familiaCargo))
          .filter(Boolean)
      )
    ),
  ];

  const talentosFiltrados = talentos.filter((t) => {
    const texto = busqueda.toLowerCase();
    const cargosPrevios = (t.postulaciones || []).map((p) => p.oferta?.cargo || '').join(' ').toLowerCase();
    const coincideTexto =
      t.nombre?.toLowerCase().includes(texto) ||
      t.rut?.toLowerCase().includes(texto) ||
      t.email?.toLowerCase().includes(texto) ||
      cargosPrevios.includes(texto);

    const coincideArea =
      filtroArea === 'Todas' ||
      (t.postulaciones || []).some((p) => p.oferta?.familiaCargo === filtroArea);

    return coincideTexto && coincideArea;
  });

  const handleDescargarUltimoCV = async (talento) => {
    const postConCV = (talento.postulaciones || []).find((p) => p.cvNombreOriginal || p.cvRutaArchivo);
    if (!postConCV) return;
    setDescargandoId(talento.id);
    try {
      await descargarCVPrivado(postConCV.id, postConCV.cvNombreOriginal || `CV_${talento.rut}.pdf`);
    } catch (err) {
      alert(err.message);
    } finally {
      setDescargandoId(null);
    }
  };

  return (
    <div className="w-100">
      <div className="d-flex justify-content-between align-items-center flex-wrap gap-3 mb-4">
        <div>
          <h2 className="h4 fw-bold mb-1" style={{ color: COLOR_MARCA }}>
            <i className="bi bi-archive-fill me-2"></i>Repositorio Histórico de Talentos
          </h2>
          <p className="text-muted small mb-0">
            Base centralizada de candidatos evaluados en AquaChile para reconsideración en futuros procesos de selección.
          </p>
        </div>
        <span className="badge bg-primary-subtle text-primary fs-6 px-3 py-2 rounded-pill">
          {talentosFiltrados.length} perfiles disponibles
        </span>
      </div>

      {/* Filtros */}
      <div className="card border-0 shadow-sm rounded-3 p-3 mb-4">
        <div className="row g-3">
          <div className="col-12 col-md-7">
            <div className="input-group">
              <span className="input-group-text bg-white">
                <i className="bi bi-search text-muted"></i>
              </span>
              <input
                type="text"
                className="form-control"
                placeholder="Buscar por nombre, RUT, correo o cargo postulado..."
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
              />
            </div>
          </div>
          <div className="col-12 col-md-5">
            <select
              className="form-select"
              value={filtroArea}
              onChange={(e) => setFiltroArea(e.target.value)}
            >
              {areasDisponibles.map((area) => (
                <option key={area} value={area}>
                  {area === 'Todas' ? 'Todas las familias de cargo' : area}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {cargando && (
        <div className="text-center py-5 text-muted">
          <span className="spinner-border spinner-border-sm me-2"></span>
          Cargando repositorio de talentos...
        </div>
      )}

      {error && (
        <div className="alert alert-danger small" role="alert">
          {error}
        </div>
      )}

      {!cargando && !error && (
        <div className="card border-0 shadow-sm rounded-3 overflow-hidden">
          <div className="table-responsive">
            <table className="table table-hover align-middle mb-0">
              <thead className="bg-light small text-uppercase text-muted">
                <tr>
                  <th className="px-4 py-3">Candidato</th>
                  <th>Contacto</th>
                  <th>Historial de Postulaciones</th>
                  <th>Último Estado</th>
                  <th className="text-end px-4">Expediente / CV</th>
                </tr>
              </thead>
              <tbody>
                {talentosFiltrados.length === 0 ? (
                  <tr>
                    <td colSpan="5" className="text-center py-4 text-muted">
                      No se encontraron candidatos en el repositorio con los filtros aplicados.
                    </td>
                  </tr>
                ) : (
                  talentosFiltrados.map((t) => {
                    const postulaciones = t.postulaciones || [];
                    const ultima = postulaciones[0];
                    const tieneCV = postulaciones.some((p) => p.cvNombreOriginal || p.cvRutaArchivo);

                    return (
                      <tr key={t.id}>
                        <td className="px-4 py-3">
                          <div className="fw-bold text-dark">{t.nombre}</div>
                          <small className="text-muted font-monospace">RUT: {t.rut}</small>
                        </td>
                        <td>
                          <div className="small">{t.email}</div>
                          <small className="text-muted">{t.telefono || 'Sin teléfono'}</small>
                        </td>
                        <td>
                          {postulaciones.length === 0 ? (
                            <span className="badge bg-secondary-subtle text-secondary">
                              Perfil histórico (sin postulación activa)
                            </span>
                          ) : (
                            <div className="d-flex flex-column gap-1">
                              {postulaciones.map((p) => (
                                <div key={p.id} className="small">
                                  <span className="fw-semibold text-dark">{p.oferta?.cargo || 'Cargo general'}</span>
                                  {p.puntajeIA != null && (
                                    <span className="badge bg-info-subtle text-info ms-2">
                                      IA: {p.puntajeIA}%
                                    </span>
                                  )}
                                </div>
                              ))}
                            </div>
                          )}
                        </td>
                        <td>
                          {ultima?.evaluacion?.estado ? (
                            <span
                              className={`badge rounded-pill ${
                                ultima.evaluacion.estado === 'Finalizada'
                                  ? 'bg-success-subtle text-success'
                                  : ultima.evaluacion.estado === 'En Proceso'
                                    ? 'bg-primary-subtle text-primary'
                                    : 'bg-warning-subtle text-warning'
                              }`}
                            >
                              {ultima.evaluacion.estado}
                            </span>
                          ) : (
                            <span className="badge bg-light text-muted border">Disponible</span>
                          )}
                        </td>
                        <td className="text-end px-4">
                          {tieneCV ? (
                            <button
                              type="button"
                              className="btn btn-sm btn-outline-primary"
                              disabled={descargandoId === t.id}
                              onClick={() => handleDescargarUltimoCV(t)}
                            >
                              <i className="bi bi-file-earmark-arrow-down me-1"></i>
                              {descargandoId === t.id ? 'Descargando...' : 'Descargar CV'}
                            </button>
                          ) : (
                            <span className="text-muted small">Sin archivo adjunto</span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}