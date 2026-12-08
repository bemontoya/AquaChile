import { useState, useEffect } from 'react'
import { Routes, Route, useNavigate, Navigate } from 'react-router-dom'
import Navbar from './components/Navbar'
import Dashboard from './components/Dashboard'
import KanbanSolicitudes from './components/KanbanSolicitudes'
import SubHeader from './components/SubHeader'
import CandidatosTabla from './components/CandidatosTabla'
import RegistroCandidato from './components/RegistroCandidato'
import SolicitudesTabla from './components/SolicitudesTabla'
import { solicitudesIniciales } from './data/solicitudesData'
import { candidatosIniciales } from './data/candidatosData'
import { crearSolicitudDesdeCandidato } from './utils/solicitudes'
import DetalleCandidato from './components/DetalleCandidato'
import Login from './components/Login'
import PortalEmpleos from './components/PortalEmpleos'
import AdminOfertas from './components/AdminOfertas'
import RepositorioTalentos from './components/RepositorioTalentos'
import VistaJefatura from './components/VistaJefatura'
import SeguimientoPostulante from './components/SeguimientoPostulante';
import {
  cargarDatosDesdeBD,
  sincronizarEstadoEvaluacion,
  getUsuarioActual,
  cerrarSesion,
} from './services/api'

function RutaProtegida({ usuario, children }) {
  if (!usuario) return <Navigate to="/login" replace />
  return children
}

export default function App() {
  const [usuario, setUsuario] = useState(() => getUsuarioActual())
  const [solicitudes, setSolicitudes] = useState(solicitudesIniciales)
  const [candidatos, setCandidatos] = useState(candidatosIniciales)
  const [filtroActual, setFiltroActual] = useState('Todos')
  const [busqueda, setBusqueda] = useState('')
  const [modoSolicitudes, setModoSolicitudes] = useState('kanban')
  const [cargandoBD, setCargandoBD] = useState(Boolean(usuario))
  const [errorBD, setErrorBD] = useState(false) 
  const navigate = useNavigate()

  useEffect(() => {
    if (!usuario) return
    let activo = true
    
    setCargandoBD(true)
    setErrorBD(false)

    cargarDatosDesdeBD()
      .then((datos) => {
        if (!activo) return 
        if (!datos) { setErrorBD(true); return}
        if (datos.solicitudesBD.length > 0){
          setSolicitudes([...datos.solicitudesBD, ...solicitudesIniciales])
          setCandidatos([...datos.candidatosBD, ...candidatosIniciales])
        }
      })
      .catch(() => { if (activo) setErrorBD(true) })
      .finally(() => {if (activo) setCargandoBD(false)})
      return () => { activo = false }
  }, [usuario])

  const handleLogout = () => {
    cerrarSesion()
    setUsuario(null)
    navigate('/login')
  }

  const handleActualizarSolicitudes = (updater) => {
    setSolicitudes((prev) => {
      const siguiente = typeof updater === 'function' ? updater(prev) : updater
      siguiente.forEach((itemNuevo) => {
        const itemAnterior = prev.find((p) => p.id === itemNuevo.id)
        if (itemAnterior && itemAnterior.estado !== itemNuevo.estado && itemNuevo.evaluacionId) {
          sincronizarEstadoEvaluacion(itemNuevo.evaluacionId, itemNuevo.estado).catch(() => {})
        }
      })
      return siguiente
    })
  }

  const solicitudesBuscadas = solicitudes.filter((s) => {
    const texto = busqueda.toLowerCase()
    return (
      s.candidato.toLowerCase().includes(texto) ||
      s.rut.toLowerCase().includes(texto) ||
      s.cargo.toLowerCase().includes(texto)
    )
  })

  const solicitudesFiltradas = solicitudesBuscadas.filter(
    (s) => filtroActual === 'Todos' || s.estado === filtroActual
  )

  const handleGuardarCandidato = (nuevoCandidato) => {
    setCandidatos((prev) => [nuevoCandidato, ...prev])
    setSolicitudes((prev) => [crearSolicitudDesdeCandidato(nuevoCandidato, prev), ...prev])
    navigate('/candidatos')
  }

  return (
    <div className="min-vh-100 bg-light">
      <Navbar usuario={usuario} onLogout={handleLogout} />

      <main className="container-fluid px-4 py-4">

        {cargandoBD && (
          <div className="alert alert-info py-2 small d-flex align-items-center gap-2" role="status">
            <span className="spinner-border spinner-border-sm" aria-hidden="true"></span>
            Sincronizando datos con la base de datos…
          </div>
        )}
        {!cargandoBD && errorBD && (
          <div className="alert alert-warning py-2 small" role="alert">
            No se pudo cargar la información remota. Se muestran los datos de demostración.
          </div>
        )}

        <Routes>
          {/* Rutas Públicas (Sin Login) */}
          <Route path="/empleos" element={<PortalEmpleos />} />
          <Route path="/seguimiento" element={<SeguimientoPostulante />} />
          <Route path="/login" element={<Login onLoginExitoso={(u) => setUsuario(u)} />} />

          {/* Rutas Protegidas con JWT */}
          <Route
            path="/repositorio-talentos"
            element={
              <RutaProtegida usuario={usuario}>
                <RepositorioTalentos />
              </RutaProtegida>
            }
          />
          <Route
            path="/jefatura"
            element={
              <RutaProtegida usuario={usuario}>
                <VistaJefatura solicitudes={solicitudes} candidatos={candidatos} />
              </RutaProtegida>
            }
          />
          <Route
            path="/"
            element={
              usuario ? (
                <Dashboard solicitudes={solicitudes} candidatos={candidatos} />
              ) : (
                <Navigate to="/empleos" replace />
              )
            }
          />
          <Route
            path="/dashboard"
            element={
              <RutaProtegida usuario={usuario}>
                <Dashboard solicitudes={solicitudes} candidatos={candidatos} />
              </RutaProtegida>
            }
          />
          <Route
            path="/ofertas-admin"
            element={
              <RutaProtegida usuario={usuario}>
                <AdminOfertas />
              </RutaProtegida>
            }
          />
          <Route
            path="/solicitudes"
            element={
              <RutaProtegida usuario={usuario}>
                <SubHeader
                  filtroActual={filtroActual}
                  setFiltroActual={setFiltroActual}
                  busqueda={busqueda}
                  setBusqueda={setBusqueda}
                  solicitudes={solicitudes}
                  mostrarFiltroEstado={modoSolicitudes === 'tabla'}
                />
                <div className="d-flex justify-content-end align-items-center gap-2 mb-3">
                  <div className="btn-group btn-group-sm shadow-sm" role="group">
                    <button
                      type="button"
                      className={`btn ${modoSolicitudes === 'tabla' ? 'btn-primary text-white' : 'btn-light border'}`}
                      onClick={() => setModoSolicitudes('tabla')}
                    >
                      <i className="bi bi-table me-1"></i> Tabla
                    </button>
                    <button
                      type="button"
                      className={`btn ${modoSolicitudes === 'kanban' ? 'btn-primary text-white' : 'btn-light border'}`}
                      onClick={() => setModoSolicitudes('kanban')}
                    >
                      <i className="bi bi-kanban me-1"></i> Kanban
                    </button>
                  </div>
                </div>

                {modoSolicitudes === 'tabla' ? (
                  <SolicitudesTabla 
                    solicitudes={solicitudesFiltradas}
                    candidatos={candidatos}
                    onActualizar={handleActualizarSolicitudes}
                  />
                ) : (
                  <KanbanSolicitudes
                    solicitudes={solicitudesBuscadas}
                    setSolicitudes={handleActualizarSolicitudes}
                  />
                )}
              </RutaProtegida>
            }
          />
          <Route
            path="/candidatos"
            element={
              <RutaProtegida usuario={usuario}>
                <CandidatosTabla candidatos={candidatos} />
              </RutaProtegida>
            }
          />
          <Route
            path="/candidatos/:id"
            element={
              <RutaProtegida usuario={usuario}>
                <DetalleCandidato candidatos={candidatos} />
              </RutaProtegida>
            }
          />
          <Route
            path="/registro-candidato"
            element={
              <RutaProtegida usuario={usuario}>
                <RegistroCandidato
                  onAgregar={handleGuardarCandidato}
                  onCancelar={() => navigate('/candidatos')}
                />
              </RutaProtegida>
            }
          />
        </Routes>
      </main>
    </div>
  )
}

const URL_API = import.meta.env.VITE_API_URL || 'https://aquachile-backend-ljb0.onrender.com';

export async function obtenerTalentosAPI() {
  const token = localStorage.getItem('token');
  const response = await fetch(`${URL_API}/api/talentos`, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(err.error || 'Error al obtener el Repositorio de Talentos.');
  }
  return response.json();
}