import { useEffect, useState } from 'react';
import { obtenerTalentosAPI } from '../services/api';
import CarpetaDigitalPostulante from './CarpetaDigitalPostulante';

// Color principal de AquaChile: es el único color de acento de la pantalla
const COLOR_MARCA = '#0d3c61';

// Estilo común de las tarjetas: borde fino y sin sombra
const tarjeta = { border: '1px solid #e5e7eb', boxShadow: 'none' };

// Etiqueta pequeña en mayúsculas
const estiloEtiqueta = { fontSize: '0.7rem', letterSpacing: '0.05em' };

// Color del punto según el estado de la evaluación
const COLOR_EVALUACION = {
  PENDIENTE: '#b7791f',   // ámbar: falta asignar
  EN_PROCESO: COLOR_MARCA, // azul marino: en curso
  FINALIZADA: '#9ca3af',  // gris: terminada
};

// Convierte "EN_PROCESO" en "En proceso" para mostrarlo
const formatearEstado = (estado = '') => {
  const texto = estado.replace(/_/g, ' ').toLowerCase();
  return texto.charAt(0).toUpperCase() + texto.slice(1);
};

// Estado de la evaluación: un punto de color + texto (en vez de un badge)
function EstadoEvaluacion({ estado }) {
  return (
    <span className="d-inline-flex align-items-center gap-2 text-secondary" style={{ fontSize: '0.75rem' }}>
      <span
        style={{
          display: 'inline-block',
          width: 7,
          height: 7,
          borderRadius: '50%',
          backgroundColor: COLOR_EVALUACION[estado] || '#9ca3af',
        }}
      />
      Evaluación: {formatearEstado(estado)}
    </span>
  );
}

export default function RepositorioTalentos() {
  const [talentos, setTalentos] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState(null);
  const [busqueda, setBusqueda] = useState('');
  const [filtroFamilia, setFiltroFamilia] = useState('Todas');
  const [talentoSeleccionado, setTalentoSeleccionado] = useState(null);

  useEffect(() => {
    obtenerTalentosAPI()
      .then((data) => setTalentos(Array.isArray(data) ? data : []))
      .catch((err) => setError(err.message))
      .finally(() => setCargando(false));
  }, []);

  const familias = [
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
    const q = busqueda.toLowerCase().trim();
    const coincideTexto =
      !q ||
      t.nombre?.toLowerCase().includes(q) ||
      t.rut?.toLowerCase().includes(q) ||
      t.email?.toLowerCase().includes(q) ||
      (t.postulaciones || []).some((p) => p.oferta?.cargo?.toLowerCase().includes(q));

    const coincideFamilia =
      filtroFamilia === 'Todas' ||
      (t.postulaciones || []).some((p) => p.oferta?.familiaCargo === filtroFamilia);

    return coincideTexto && coincideFamilia;
  });

  const ultimaPostulacion = talentoSeleccionado?.postulaciones?.[0] || null;

  return (
    <div className="w-100">
      {/* Estilos: foco azul marino en los campos y efecto al pasar el mouse */}
      <style>{`
        .talento-input:focus {
          border-color: ${COLOR_MARCA};
          box-shadow: 0 0 0 0.2rem rgba(13, 60, 97, 0.12);
        }
        .talento:hover { border-color: #cbd5e1 !important; }
      `}</style>

      {/* Encabezado */}
      <div className="d-flex justify-content-between align-items-center flex-wrap gap-3 mb-4">
        <div>
          <h1 className="h4 fw-semibold text-dark mb-1">Repositorio histórico de talentos</h1>
          <p className="text-muted small mb-0">
            Base centralizada de candidatos evaluados en AquaChile con acceso directo a su carpeta digital histórica.
          </p>
        </div>

        {/* Total de perfiles: texto simple, sin píldora azul */}
        <div className="text-md-end">
          <div className="fs-3 fw-semibold text-dark lh-1">{talentosFiltrados.length}</div>
          <div className="text-muted small">
            {talentosFiltrados.length === 1 ? 'perfil disponible' : 'perfiles disponibles'}
          </div>
        </div>
      </div>

      {/* Filtros */}
      <div className="card rounded-3 p-3 mb-4" style={tarjeta}>
        <div className="row g-3">
          <div className="col-12 col-md-8">
            <div className="input-group">
              <span className="input-group-text bg-white text-muted border-end-0">
                <i className="bi bi-search"></i>
              </span>
              <input
                type="text"
                className="form-control talento-input border-start-0 ps-1"
                placeholder="Buscar por nombre, RUT, correo o cargo postulado..."
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
              />
            </div>
          </div>
          <div className="col-12 col-md-4">
            <select
              className="form-select talento-input"
              value={filtroFamilia}
              onChange={(e) => setFiltroFamilia(e.target.value)}
            >
              {familias.map((f) => (
                <option key={f} value={f}>
                  {f === 'Todas' ? 'Todas las familias de cargo' : f}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Panel de Carpeta Digital del talento seleccionado */}
      {talentoSeleccionado && (
        <div className="mb-4">
          <div className="d-flex justify-content-between align-items-center mb-2">
            <span className="small text-secondary">
              Expediente abierto:{' '}
              <strong className="text-dark fw-medium">
                {talentoSeleccionado.nombre} ({talentoSeleccionado.rut})
              </strong>
            </span>
            <button
              type="button"
              className="btn btn-sm btn-light border text-secondary"
              onClick={() => setTalentoSeleccionado(null)}
            >
              Cerrar carpeta
            </button>
          </div>
          <CarpetaDigitalPostulante
            postulanteId={talentoSeleccionado.id}
            nombrePostulante={talentoSeleccionado.nombre}
            carpetaNombre={ultimaPostulacion?.carpetaNombre}
            postulacionIdCV={ultimaPostulacion?.id}
            cvNombreOriginal={ultimaPostulacion?.cvNombreOriginal}
          />
        </div>
      )}

      {cargando ? (
        <div className="text-center py-5 text-muted small">Cargando repositorio histórico...</div>
      ) : error ? (
        <div className="alert alert-danger small">{error}</div>
      ) : talentosFiltrados.length === 0 ? (
        <div className="card rounded-3 p-5 text-center text-muted small" style={tarjeta}>
          No se encontraron candidatos históricos con los filtros aplicados.
        </div>
      ) : (
        <div className="row g-3">
          {/* key = id + posición, por si llegan talentos con el mismo id */}
          {talentosFiltrados.map((t, indice) => (
            <div key={`${t.id}-${indice}`} className="col-12 col-md-6 col-xl-4">
              <div className="card talento rounded-3 h-100 p-4 d-flex flex-column justify-content-between" style={tarjeta}>
                <div>
                  {/* Nombre, RUT y cantidad de procesos */}
                  <div className="d-flex justify-content-between align-items-start mb-3 gap-2">
                    <div>
                      <h5 className="fs-6 fw-semibold text-dark mb-0">{t.nombre}</h5>
                      <small className="text-muted font-monospace">{t.rut}</small>
                    </div>
                    <span className="text-muted small text-nowrap">
                      {t.postulaciones?.length || 0}{' '}
                      {(t.postulaciones?.length || 0) === 1 ? 'proceso' : 'procesos'}
                    </span>
                  </div>

                  {/* Contacto */}
                  <div className="small text-secondary mb-3">
                    <div>
                      <i className="bi bi-envelope me-2 text-muted"></i>
                      {t.email}
                    </div>
                    {t.telefono && (
                      <div>
                        <i className="bi bi-telephone me-2 text-muted"></i>
                        {t.telefono}
                      </div>
                    )}
                  </div>

                  {/* Historial: filas separadas por línea (en vez de cajas grises) */}
                  <div className="border-top pt-3 mb-3">
                    <div className="text-muted text-uppercase mb-2" style={estiloEtiqueta}>
                      Historial de postulaciones
                    </div>

                    {t.postulaciones && t.postulaciones.length > 0 ? (
                      t.postulaciones.map((p, i) => (
                        <div
                          key={`${p.id}-${i}`}
                          className={`small ${i > 0 ? 'border-top pt-2 mt-2' : ''}`}
                        >
                          <div className="fw-medium text-dark">{p.oferta?.cargo || 'Cargo registrado'}</div>
                          <div className="text-muted" style={{ fontSize: '0.75rem' }}>
                            {p.oferta?.familiaCargo} · {p.oferta?.ubicacion}
                          </div>
                          {p.evaluacion?.estado && (
                            <div className="mt-1">
                              <EstadoEvaluacion estado={p.evaluacion.estado} />
                            </div>
                          )}
                        </div>
                      ))
                    ) : (
                      <div className="small text-muted fst-italic">
                        Perfil preservado en base histórica (sin postulación activa).
                      </div>
                    )}
                  </div>
                </div>

                <div className="d-grid pt-3 border-top">
                  <button
                    type="button"
                    className="btn btn-sm btn-light border text-dark fw-medium"
                    onClick={() => setTalentoSeleccionado(t)}
                  >
                    <i className="bi bi-folder2-open me-1"></i>
                    Abrir carpeta digital
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}