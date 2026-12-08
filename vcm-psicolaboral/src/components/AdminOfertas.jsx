import { useState, useEffect } from 'react';
import { FAMILIAS_CANDIDATOS, UBICACIONES, UNIDADES } from '../data/catalogos';
import {
  obtenerOfertasAdmin,
  crearOfertaAPI,
  editarOfertaAPI,
  togglePublicarOfertaAPI,
} from '../services/api';

// Color principal de AquaChile: es el único color de acento de la pantalla
const COLOR_PRIMARIO = '#0d3c61';

// Estilo común de las tarjetas: borde fino y sin sombra
const tarjeta = { border: '1px solid #e5e7eb', boxShadow: 'none' };

// Etiqueta pequeña en mayúsculas (se usa en los encabezados de la tabla)
const estiloEtiqueta = { fontSize: '0.7rem', letterSpacing: '0.05em' };

// Cómo se muestra cada modalidad (en la base de datos se guardan en mayúsculas)
const NOMBRE_MODALIDAD = {
  PRESENCIAL: 'Presencial',
  HIBRIDA: 'Híbrida',
  REMOTA: 'Remota',
};

const FORM_INICIAL = {
  cargo: '',
  familiaCargo: '',
  ubicacion: '',
  unidad: '',
  modalidad: 'PRESENCIAL',
  cupos: 1,
  descripcion: '',
  funciones: '',
  requisitos: '',
  beneficios: '',
  rangoSalarial: '',
  publicada: true,
};

// Estado de la oferta: un punto de color + texto (en vez de un badge)
function EstadoOferta({ publicada }) {
  return (
    <span className="d-inline-flex align-items-center gap-2 text-secondary text-nowrap">
      <span
        style={{
          display: 'inline-block',
          width: 8,
          height: 8,
          borderRadius: '50%',
          // Publicada: azul marino. Oculta: gris
          backgroundColor: publicada ? COLOR_PRIMARIO : '#9ca3af',
        }}
      />
      {publicada ? 'Publicada' : 'Oculta'}
    </span>
  );
}

export default function AdminOfertas() {
  const [ofertas, setOfertas] = useState([]);
  const [mostrarFormulario, setMostrarFormulario] = useState(false);
  const [ofertaEditandoId, setOfertaEditandoId] = useState(null);
  const [formData, setFormData] = useState(FORM_INICIAL);
  const [error, setError] = useState('');
  const [guardando, setGuardando] = useState(false);

  const cargarOfertas = async () => {
    try {
      const data = await obtenerOfertasAdmin();
      setOfertas(data);
    } catch (err) {
      setError(err.message);
    }
  };

  useEffect(() => {
    cargarOfertas();
  }, []);

  const abrirNueva = () => {
    setOfertaEditandoId(null);
    setFormData(FORM_INICIAL);
    setError('');
    setMostrarFormulario(true);
  };

  const abrirEditar = (oferta) => {
    setOfertaEditandoId(oferta.id);
    setFormData({
      cargo: oferta.cargo,
      familiaCargo: oferta.familiaCargo,
      ubicacion: oferta.ubicacion,
      unidad: oferta.unidad || '',
      modalidad: oferta.modalidad,
      cupos: oferta.cupos,
      descripcion: oferta.descripcion,
      funciones: oferta.funciones,
      requisitos: oferta.requisitos,
      beneficios: oferta.beneficios || '',
      rangoSalarial: oferta.rangoSalarial || '',
      publicada: oferta.publicada,
    });
    setError('');
    setMostrarFormulario(true);
  };

  const handleGuardar = async (e) => {
    e.preventDefault();
    setError('');
    setGuardando(true);
    try {
      if (ofertaEditandoId) {
        await editarOfertaAPI(ofertaEditandoId, formData);
      } else {
        await crearOfertaAPI(formData);
      }
      setMostrarFormulario(false);
      cargarOfertas();
    } catch (err) {
      setError(err.message);
    } finally {
      setGuardando(false);
    }
  };

  const handleTogglePublicar = async (oferta) => {
    try {
      await togglePublicarOfertaAPI(oferta.id, !oferta.publicada);
      cargarOfertas();
    } catch (err) {
      setError(err.message);
    }
  };

  // Actualiza un campo del formulario (evita repetir código en cada input)
  const cambiarCampo = (campo) => (e) =>
    setFormData({ ...formData, [campo]: e.target.value });

  return (
    <div className="w-100">
      {/* Estilos: foco azul marino en los campos, interruptor y efectos al pasar el mouse */}
      <style>{`
        .admin-input:focus {
          border-color: ${COLOR_PRIMARIO};
          box-shadow: 0 0 0 0.2rem rgba(13, 60, 97, 0.12);
        }
        .form-check-input:checked {
          background-color: ${COLOR_PRIMARIO};
          border-color: ${COLOR_PRIMARIO};
        }
        .form-check-input:focus {
          border-color: ${COLOR_PRIMARIO};
          box-shadow: 0 0 0 0.2rem rgba(13, 60, 97, 0.12);
        }
        .btn-principal:hover:not(:disabled) { background-color: #0a2f4d !important; }
      `}</style>

      {/* Encabezado */}
      <div className="d-flex flex-column flex-md-row justify-content-between align-items-start align-items-md-center mb-4 gap-3">
        <div>
          <h1 className="h4 fw-semibold text-dark mb-1">Administración de ofertas laborales</h1>
          <p className="text-muted small mb-0">
            Crea, edita y controla las vacantes visibles en el Portal Público de Empleos
          </p>
        </div>
        <button
          type="button"
          className="btn btn-principal text-white fw-semibold d-flex align-items-center gap-2"
          style={{ backgroundColor: COLOR_PRIMARIO }}
          onClick={abrirNueva}
        >
          <i className="bi bi-plus-lg"></i> Nueva oferta laboral
        </button>
      </div>

      {error && <div className="alert alert-danger py-2 small">{error}</div>}

      {/* Formulario de creación / edición */}
      {mostrarFormulario && (
        <div className="card rounded-3 mb-4" style={tarjeta}>
          <div className="card-body p-4">
            <h5 className="fs-6 fw-semibold text-dark mb-4">
              {ofertaEditandoId ? 'Editar oferta laboral' : 'Publicar nueva oferta laboral'}
            </h5>

            <form onSubmit={handleGuardar} className="row g-3">
              <div className="col-md-6">
                <label className="form-label small fw-medium text-secondary">Cargo *</label>
                <input
                  type="text"
                  className="form-control admin-input"
                  value={formData.cargo}
                  onChange={cambiarCampo('cargo')}
                  required
                />
              </div>

              <div className="col-md-6">
                <label className="form-label small fw-medium text-secondary">Categoría / Familia *</label>
                <select
                  className="form-select admin-input"
                  value={formData.familiaCargo}
                  onChange={cambiarCampo('familiaCargo')}
                  required
                >
                  <option value="">Seleccione familia</option>
                  {FAMILIAS_CANDIDATOS.map((f) => (
                    <option key={f} value={f}>{f}</option>
                  ))}
                </select>
              </div>

              <div className="col-md-4">
                <label className="form-label small fw-medium text-secondary">Ubicación *</label>
                <select
                  className="form-select admin-input"
                  value={formData.ubicacion}
                  onChange={cambiarCampo('ubicacion')}
                  required
                >
                  <option value="">Seleccione ubicación</option>
                  {UBICACIONES.map((u) => (
                    <option key={u} value={u}>{u}</option>
                  ))}
                </select>
              </div>

              <div className="col-md-3">
                <label className="form-label small fw-medium text-secondary">Unidad</label>
                <select
                  className="form-select admin-input"
                  value={formData.unidad}
                  onChange={cambiarCampo('unidad')}
                >
                  <option value="">Seleccione unidad</option>
                  {UNIDADES.map((u) => (
                    <option key={u} value={u}>{u}</option>
                  ))}
                </select>
              </div>

              <div className="col-md-3">
                <label className="form-label small fw-medium text-secondary">Modalidad *</label>
                <select
                  className="form-select admin-input"
                  value={formData.modalidad}
                  onChange={cambiarCampo('modalidad')}
                >
                  <option value="PRESENCIAL">Presencial</option>
                  <option value="HIBRIDA">Híbrida</option>
                  <option value="REMOTA">Remota</option>
                </select>
              </div>

              <div className="col-md-2">
                <label className="form-label small fw-medium text-secondary">Cupos *</label>
                <input
                  type="number"
                  min="1"
                  className="form-control admin-input"
                  value={formData.cupos}
                  onChange={cambiarCampo('cupos')}
                  required
                />
              </div>

              <div className="col-md-6">
                <label className="form-label small fw-medium text-secondary">Rango salarial</label>
                <input
                  type="text"
                  className="form-control admin-input"
                  placeholder="Ej: $1.600.000 - $1.900.000 líquido"
                  value={formData.rangoSalarial}
                  onChange={cambiarCampo('rangoSalarial')}
                />
              </div>

              <div className="col-md-6 d-flex align-items-end">
                <div className="form-check form-switch mb-2">
                  <input
                    className="form-check-input"
                    type="checkbox"
                    id="checkPublicada"
                    checked={formData.publicada}
                    onChange={(e) => setFormData({ ...formData, publicada: e.target.checked })}
                  />
                  <label className="form-check-label small text-secondary" htmlFor="checkPublicada">
                    Publicar inmediatamente en el Portal Público
                  </label>
                </div>
              </div>

              <div className="col-12">
                <label className="form-label small fw-medium text-secondary">Descripción del cargo *</label>
                <textarea
                  className="form-control admin-input"
                  rows="2"
                  value={formData.descripcion}
                  onChange={cambiarCampo('descripcion')}
                  required
                />
              </div>

              <div className="col-md-6">
                <label className="form-label small fw-medium text-secondary">Funciones principales *</label>
                <textarea
                  className="form-control admin-input"
                  rows="3"
                  value={formData.funciones}
                  onChange={cambiarCampo('funciones')}
                  required
                />
              </div>

              <div className="col-md-6">
                <label className="form-label small fw-medium text-secondary">Requisitos *</label>
                <textarea
                  className="form-control admin-input"
                  rows="3"
                  value={formData.requisitos}
                  onChange={cambiarCampo('requisitos')}
                  required
                />
              </div>

              <div className="col-12">
                <label className="form-label small fw-medium text-secondary">Beneficios</label>
                <textarea
                  className="form-control admin-input"
                  rows="2"
                  placeholder="Ej: Seguro complementario de salud, bono de alimentación, buses de acercamiento"
                  value={formData.beneficios}
                  onChange={cambiarCampo('beneficios')}
                />
              </div>

              {/* Botones del formulario, separados por una línea */}
              <div className="col-12 d-flex justify-content-end gap-2 pt-3 border-top">
                <button
                  type="button"
                  className="btn btn-light border text-secondary"
                  onClick={() => setMostrarFormulario(false)}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="btn btn-principal text-white fw-semibold"
                  style={{ backgroundColor: COLOR_PRIMARIO }}
                  disabled={guardando}
                >
                  {guardando ? 'Guardando...' : 'Guardar oferta'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Tabla de ofertas registradas */}
      <div className="card rounded-3 overflow-hidden" style={tarjeta}>
        <div className="table-responsive">
          <table className="table table-hover align-middle mb-0 small">
            <thead
              className="table-light text-muted text-uppercase"
              style={estiloEtiqueta}
            >
              <tr>
                <th scope="col" className="ps-4 py-3 fw-medium">Cargo</th>
                <th scope="col" className="py-3 fw-medium">Categoría</th>
                <th scope="col" className="py-3 fw-medium">Ubicación / Modalidad</th>
                <th scope="col" className="py-3 fw-medium">Cupos</th>
                <th scope="col" className="py-3 fw-medium">Postulantes</th>
                <th scope="col" className="py-3 fw-medium">Estado</th>
                <th scope="col" className="text-end pe-4 py-3 fw-medium">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {/* Mensaje cuando todavía no hay ofertas */}
              {ofertas.length === 0 && (
                <tr>
                  <td colSpan={7} className="text-center text-muted py-5">
                    Aún no hay ofertas registradas. Crea la primera con "Nueva oferta laboral".
                  </td>
                </tr>
              )}

              {/* key = id + posición, por si llegan ofertas con el mismo id */}
              {ofertas.map((o, indice) => (
                <tr key={`${o.id}-${indice}`}>
                  <td className="ps-4 py-3 fw-medium text-dark">{o.cargo}</td>
                  <td className="text-secondary">{o.familiaCargo}</td>

                  {/* Ubicación arriba y modalidad abajo (en vez de un badge al lado) */}
                  <td>
                    <div className="text-dark">{o.ubicacion}</div>
                    <div className="text-muted" style={{ fontSize: '0.75rem' }}>
                      {NOMBRE_MODALIDAD[o.modalidad] || o.modalidad}
                    </div>
                  </td>

                  <td className="text-secondary">{o.cupos}</td>
                  <td className="text-secondary">{o._count?.postulaciones ?? 0}</td>
                  <td>
                    <EstadoOferta publicada={o.publicada} />
                  </td>

                  {/* Acciones: botones grises y discretos */}
                  <td className="text-end pe-4 text-nowrap">
                    <button
                      type="button"
                      className="btn btn-sm btn-light border text-secondary me-2"
                      onClick={() => abrirEditar(o)}
                    >
                      Editar
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm btn-light border text-secondary"
                      onClick={() => handleTogglePublicar(o)}
                    >
                      {o.publicada ? 'Despublicar' : 'Publicar'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}