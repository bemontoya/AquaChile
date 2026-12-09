import { useEffect, useState } from 'react';
import {
  obtenerDocumentosPostulanteAPI,
  subirDocumentoPostulanteAPI,
  descargarDocumentoPostulanteAPI,
  eliminarDocumentoPostulanteAPI,
  descargarCVPrivado,
} from '../services/api';

const COLOR_MARCA = '#0d3c61';

const CATEGORIAS = [
  'Informe Psicolaboral',
  'Resultados Tests / Pruebas',
  'Certificados y Títulos',
  'Referencias Laborales',
  'Otro Documento',
];

function limpiarNombreArchivo(nombre, fallback = 'Archivo') {
  if (!nombre) return fallback;
  try {
    return decodeURIComponent(escape(nombre));
  } catch {
    return nombre;
  }
}

export default function CarpetaDigitalPostulante({
  postulanteId,
  nombrePostulante,
  carpetaNombre,
  postulacionIdCV,
  cvNombreOriginal,
}) {
  const [documentos, setDocumentos] = useState([]);
  const [cargando, setCargando] = useState(false);
  const [subiendo, setSubiendo] = useState(false);
  const [categoria, setCategoria] = useState(CATEGORIAS[0]);
  const [archivoSeleccionado, setArchivoSeleccionado] = useState(null);
  const [mensaje, setMensaje] = useState(null);

  const esPostulanteBD =
    typeof postulanteId === 'number' || /^\d+$/.test(String(postulanteId));

  const cargarDocumentos = async () => {
    if (!esPostulanteBD) return;
    setCargando(true);
    try {
      const lista = await obtenerDocumentosPostulanteAPI(postulanteId);
      setDocumentos(lista);
    } catch {
      // Silencioso si aún no hay conexión remota
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    cargarDocumentos();
  }, [postulanteId]);

  const handleSubir = async (e) => {
    e.preventDefault();
    if (!archivoSeleccionado || !esPostulanteBD) return;
    setSubiendo(true);
    setMensaje(null);
    try {
      const nuevo = await subirDocumentoPostulanteAPI(
        postulanteId,
        archivoSeleccionado,
        categoria
      );
      setDocumentos((prev) => [nuevo, ...prev]);
      setArchivoSeleccionado(null);
      e.target.reset();
      setMensaje({
        tipo: 'success',
        texto: 'Documento archivado en la carpeta digital.',
      });
    } catch (err) {
      setMensaje({ tipo: 'danger', texto: err.message });
    } finally {
      setSubiendo(false);
    }
  };

  const handleEliminar = async (docId) => {
    if (
      !window.confirm(
        '¿Eliminar este documento de la carpeta digital del postulante?'
      )
    )
      return;
    try {
      await eliminarDocumentoPostulanteAPI(docId);
      setDocumentos((prev) => prev.filter((d) => d.id !== docId));
    } catch (err) {
      setMensaje({ tipo: 'danger', texto: err.message });
    }
  };

  const nombreCVLimpio = limpiarNombreArchivo(
    cvNombreOriginal,
    'CV_Postulante.pdf'
  );

  return (
    <div className="card border-0 shadow-sm rounded-3 mb-4">
      <div className="card-header bg-white border-bottom px-4 py-3 d-flex justify-content-between align-items-center flex-wrap gap-2">
        <div>
          <h6 className="mb-0 fw-bold" style={{ color: COLOR_MARCA }}>
            <i className="bi bi-folder2-open me-2"></i>
            Carpeta Digital Duradera — {nombrePostulante}
          </h6>
          {carpetaNombre && (
            <small className="text-muted font-monospace">
              Directorio: {carpetaNombre}
            </small>
          )}
        </div>
        <span className="badge bg-primary-subtle text-primary">
          {(postulacionIdCV ? 1 : 0) + documentos.length} archivo(s)
        </span>
      </div>

      <div className="card-body p-4">
        {!esPostulanteBD ? (
          <div className="alert alert-light border small text-muted mb-0">
            Registro de demostración local. Los postulantes ingresados en base de
            datos cuentan con carpeta digital persistente.
          </div>
        ) : (
          <>
            {mensaje && (
              <div className={`alert alert-${mensaje.tipo} py-2 small`}>
                {mensaje.texto}
              </div>
            )}

            {/* Formulario para adjuntar nuevo documento */}
            <form
              onSubmit={handleSubir}
              className="row g-2 align-items-end mb-4 bg-light p-3 rounded-3 border"
            >
              <div className="col-12 col-md-4">
                <label className="form-label small fw-semibold mb-1">
                  Tipo de documento
                </label>
                <select
                  className="form-select form-select-sm"
                  value={categoria}
                  onChange={(e) => setCategoria(e.target.value)}
                >
                  {CATEGORIAS.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div className="col-12 col-md-5">
                <label className="form-label small fw-semibold mb-1">
                  Archivo (PDF, DOCX, XLSX, IMG)
                </label>
                <input
                  type="file"
                  className="form-control form-control-sm"
                  accept=".pdf,.doc,.docx,.xlsx,.xls,.png,.jpg,.jpeg"
                  onChange={(e) =>
                    setArchivoSeleccionado(e.target.files?.[0] || null)
                  }
                  required
                />
              </div>

              <div className="col-12 col-md-3 d-grid">
                <button
                  type="submit"
                  className="btn btn-sm text-white fw-semibold"
                  style={{ backgroundColor: COLOR_MARCA }}
                  disabled={subiendo || !archivoSeleccionado}
                >
                  {subiendo ? 'Subiendo...' : 'Adjuntar a carpeta'}
                </button>
              </div>
            </form>

            {/* Listado unificado de documentos */}
            <div className="list-group list-group-flush border rounded-3">
              {postulacionIdCV && (
                <div className="list-group-item d-flex justify-content-between align-items-center flex-wrap gap-2 py-2.5">
                  <div>
                    <span className="badge bg-secondary-subtle text-dark me-2">
                      Currículum Vitae
                    </span>
                    <span className="fw-semibold small">{nombreCVLimpio}</span>
                  </div>
                  <button
                    type="button"
                    className="btn btn-sm btn-outline-primary"
                    onClick={() =>
                      descargarCVPrivado(postulacionIdCV, nombreCVLimpio)
                    }
                  >
                    <i className="bi bi-download me-1"></i> Descargar CV
                  </button>
                </div>
              )}

              {cargando ? (
                <div className="list-group-item text-center py-3 text-muted small">
                  Cargando documentos adicionales...
                </div>
              ) : documentos.length === 0 ? (
                <div className="list-group-item text-center py-3 text-muted small">
                  No hay documentos adicionales adjuntos aún (informes,
                  certificados o referencias).
                </div>
              ) : (
                documentos.map((doc) => {
                  const nombreDocLimpio = limpiarNombreArchivo(
                    doc.nombreOriginal,
                    'Documento'
                  );
                  return (
                    <div
                      key={doc.id}
                      className="list-group-item d-flex justify-content-between align-items-center flex-wrap gap-2 py-2.5"
                    >
                      <div>
                        <span className="badge bg-info-subtle text-info-emphasis me-2">
                          {doc.categoria}
                        </span>
                        <span className="fw-semibold small text-dark">
                          {nombreDocLimpio}
                        </span>
                        <div
                          className="text-muted"
                          style={{ fontSize: '0.75rem' }}
                        >
                          Subido por {doc.subidoPor || 'RRHH'} •{' '}
                          {new Date(doc.createdAt).toLocaleDateString('es-CL')}
                        </div>
                      </div>

                      <div className="d-flex gap-2">
                        <button
                          type="button"
                          className="btn btn-sm btn-outline-primary"
                          onClick={() =>
                            descargarDocumentoPostulanteAPI(
                              doc.id,
                              nombreDocLimpio
                            )
                          }
                        >
                          <i className="bi bi-download me-1"></i> Descargar
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm btn-outline-danger"
                          onClick={() => handleEliminar(doc.id)}
                          title="Eliminar documento"
                        >
                          <i className="bi bi-trash"></i>
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}