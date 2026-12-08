import { useState } from 'react';
import { Link } from 'react-router-dom';
import { consultarEstadoPostulacionAPI } from '../services/api';

const COLOR_MARCA = '#0d3c61';

const ETIQUETA_ESTADO = {
  PENDIENTE: { texto: 'Postulación Recibida / En Revisión', badge: 'bg-warning-subtle text-warning-emphasis' },
  EN_PROCESO: { texto: 'En Evaluación Psicolaboral', badge: 'bg-primary-subtle text-primary' },
  FINALIZADA: { texto: 'Evaluación Finalizada', badge: 'bg-success-subtle text-success' },
};

export default function SeguimientoPostulante() {
  const [rut, setRut] = useState('');
  const [email, setEmail] = useState('');
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState(null);
  const [resultado, setResultado] = useState(null);

  const handleConsultar = async (e) => {
    e.preventDefault();
    setCargando(true);
    setError(null);
    setResultado(null);
    try {
      const data = await consultarEstadoPostulacionAPI({ rut, email });
      setResultado(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setCargando(false);
    }
  };

  return (
    <div className="min-vh-100 bg-light py-5">
      <div className="container" style={{ maxWidth: '760px' }}>
        <div className="d-flex justify-content-between align-items-center mb-4">
          <Link to="/empleos" className="btn btn-sm btn-outline-secondary">
            <i className="bi bi-arrow-left me-1"></i> Volver al Portal de Empleos
          </Link>
          <span className="small text-muted fw-semibold">AquaChile • Portal del Candidato</span>
        </div>

        <div className="card border-0 shadow-sm rounded-4 p-4 p-md-5 mb-4">
          <div className="text-center mb-4">
            <span className="badge bg-primary-subtle text-primary mb-2 px-3 py-2 rounded-pill">
              Autoconsulta en Línea
            </span>
            <h1 className="h3 fw-bold" style={{ color: COLOR_MARCA }}>
              Seguimiento de mi Postulación
            </h1>
            <p className="text-muted small mb-0">
              Ingresa tu RUT y el correo electrónico con el que postulaste para revisar el estado actual de tus procesos en AquaChile.
            </p>
          </div>

          <form onSubmit={handleConsultar} className="row g-3">
            <div className="col-12 col-md-5">
              <label className="form-label small fw-semibold">RUT</label>
              <input
                type="text"
                className="form-control"
                placeholder="Ej: 18.456.789-0"
                value={rut}
                onChange={(e) => setRut(e.target.value)}
                required
              />
            </div>
            <div className="col-12 col-md-7">
              <label className="form-label small fw-semibold">Correo Electrónico</label>
              <input
                type="email"
                className="form-control"
                placeholder="correo@ejemplo.cl"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>
            <div className="col-12 d-grid mt-3">
              <button
                type="submit"
                className="btn text-white fw-bold py-2"
                style={{ backgroundColor: COLOR_MARCA }}
                disabled={cargando}
              >
                {cargando ? 'Consultando estado...' : 'Consultar Estado de Postulación'}
              </button>
            </div>
          </form>

          {error && <div className="alert alert-danger mt-4 mb-0 small">{error}</div>}
        </div>

        {resultado && (
          <div className="card border-0 shadow-sm rounded-4 p-4">
            <div className="border-bottom pb-3 mb-3">
              <h5 className="fw-bold mb-0 text-dark">{resultado.nombre}</h5>
              <small className="text-muted font-monospace">
                RUT: {resultado.rut} • {resultado.email}
              </small>
            </div>

            {resultado.postulaciones.length === 0 ? (
              <p className="text-muted small mb-0">Aún no tienes postulaciones activas registradas.</p>
            ) : (
              <div className="d-flex flex-column gap-3">
                {resultado.postulaciones.map((p) => {
                  const estadoRaw = p.evaluacion?.estado || 'PENDIENTE';
                  const info = ETIQUETA_ESTADO[estadoRaw] || ETIQUETA_ESTADO.PENDIENTE;
                  return (
                    <div key={p.id} className="border rounded-3 p-3 bg-white">
                      <div className="d-flex justify-content-between align-items-start flex-wrap gap-2 mb-2">
                        <div>
                          <h6 className="fw-bold mb-1" style={{ color: COLOR_MARCA }}>
                            {p.oferta?.cargo}
                          </h6>
                          <small className="text-muted">
                            {p.oferta?.familiaCargo} • {p.oferta?.ubicacion}
                          </small>
                        </div>
                        <span className={`badge rounded-pill px-3 py-2 ${info.badge}`}>
                          {info.texto}
                        </span>
                      </div>

                      <div className="small text-secondary mt-2">
                        <div>
                          <strong>Fecha de postulación:</strong>{' '}
                          {new Date(p.fechaPostulacion).toLocaleDateString('es-CL')}
                        </div>
                        {p.evaluacion?.responsable?.nombre && (
                          <div>
                            <strong>Profesional asignado:</strong> {p.evaluacion.responsable.nombre}
                          </div>
                        )}
                        {p.evaluacion?.fechaEvaluacion && (
                          <div>
                            <strong>Fecha entrevista / evaluación:</strong>{' '}
                            {new Date(p.evaluacion.fechaEvaluacion).toLocaleString('es-CL', {
                              dateStyle: 'medium',
                              timeStyle: 'short',
                            })}
                          </div>
                        )}
                        {p.evaluacion?.meetLink && (
                          <div className="mt-2">
                            <a
                              href={p.evaluacion.meetLink}
                              target="_blank"
                              rel="noreferrer"
                              className="btn btn-sm btn-outline-primary"
                            >
                              <i className="bi bi-camera-video me-1"></i> Ingresar a Videollamada
                            </a>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}