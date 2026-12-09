import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

import PortalEmpleos from './components/PortalEmpleos';
import SeguimientoPostulante from './components/SeguimientoPostulante';
import CarpetaDigitalPostulante from './components/CarpetaDigitalPostulante';
import RepositorioTalentos from './components/RepositorioTalentos';
import VistaJefatura from './components/VistaJefatura';
import Login from './components/Login';
import AdminOfertas from './components/AdminOfertas';
import KanbanSolicitudes from './components/KanbanSolicitudes';

describe('Suite Integral Frontend AquaChile', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  it('renderiza PortalEmpleos y muestra vacantes públicas', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => [
        {
          id: 1,
          cargo: 'Jefe de Planta',
          familiaCargo: 'Operaciones y Producción',
          ubicacion: 'Puerto Montt',
          modalidad: 'PRESENCIAL',
          descripcion: 'Gestión integral de planta de proceso.',
        },
      ],
    });

    render(
      <MemoryRouter>
        <PortalEmpleos />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/Jefe de Planta/i)).toBeInTheDocument();
    });
  });

  it('permite consultar el estado de postulación en SeguimientoPostulante', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        nombre: 'Camila Valenzuela',
        rut: '18.492.731-4',
        email: 'camila@ejemplo.cl',
        postulaciones: [
          {
            id: 10,
            fechaPostulacion: new Date().toISOString(),
            oferta: { cargo: 'Jefa de Centro', ubicacion: 'Hornopirén', modalidad: 'PRESENCIAL' },
            evaluacion: { estado: 'EN_PROCESO', responsable: { nombre: 'Psic. Laura' } },
          },
        ],
      }),
    });

    render(
      <MemoryRouter>
        <SeguimientoPostulante />
      </MemoryRouter>
    );

    const rutInput = screen.getByPlaceholderText(/18\.456\.789-0/i);
    const emailInput = screen.getByPlaceholderText(/correo@ejemplo\.cl/i);
    fireEvent.change(rutInput, { target: { value: '18.492.731-4' } });
    fireEvent.change(emailInput, { target: { value: 'camila@ejemplo.cl' } });

    const submitBtn = screen.getByRole('button', { name: /Consultar Estado de Postulación/i });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(screen.getByText(/Camila Valenzuela/i)).toBeInTheDocument();
    });
  });

  it('gestiona archivos en CarpetaDigitalPostulante', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => [
        {
          id: 1,
          nombreOriginal: 'Informe_Psicolaboral_Camila.pdf',
          categoria: 'Informe Psicolaboral',
          subidoPor: 'Evaluador',
          createdAt: new Date().toISOString(),
        },
      ],
    });

    render(<CarpetaDigitalPostulante postulanteId={5} nombrePostulante="Camila Valenzuela" />);

    await waitFor(() => {
      expect(screen.getByText(/Informe_Psicolaboral_Camila\.pdf/i)).toBeInTheDocument();
    });
  });

  it('renderiza RepositorioTalentos y VistaJefatura con candidatos', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => [
        {
          id: 5,
          nombre: 'Camila Valenzuela',
          rut: '18.492.731-4',
          email: 'camila@ejemplo.cl',
          telefono: '+56984126390',
          postulaciones: [
            {
              id: 10,
              oferta: { cargo: 'Jefa de Centro', familiaCargo: 'Operaciones', ubicacion: 'Puerto Montt' },
              evaluacion: { estado: 'FINALIZADA', observaciones: 'Candidata recomendada' },
            },
          ],
        },
      ],
    });

    render(
      <MemoryRouter>
        <RepositorioTalentos />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/Camila Valenzuela/i)).toBeInTheDocument();
    });

    const candidatosMock = [
      {
        id: 10,
        nombre: 'Camila Valenzuela',
        cargo: 'Jefa de Centro',
        familiaCargo: 'Operaciones',
        estadoEvaluacion: 'Finalizada',
        puntajeIA: 91,
      },
    ];

    render(
      <MemoryRouter>
        <VistaJefatura candidatos={candidatosMock} />
      </MemoryRouter>
    );

    expect(screen.getAllByText(/Camila Valenzuela/i).length).toBeGreaterThan(0);
  });

  it('ejecuta flujo de Login interno con correo corporativo', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        token: 'jwt_demo',
        usuario: { id: 1, nombre: 'Analista RRHH', email: 'analista@aquachile.cl', rol: 'ANALISTA' },
      }),
    });

    const onLoginMock = vi.fn();
    render(
      <MemoryRouter>
        <Login onLogin={onLoginMock} onLoginSuccess={onLoginMock} />
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole('button', { name: /Analista RRHH/i }));
    fireEvent.click(screen.getByRole('button', { name: /Iniciar sesión/i }));

    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalled();
    });
  });

  it('renderiza AdminOfertas y KanbanSolicitudes', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => [],
    });

    render(
      <MemoryRouter>
        <AdminOfertas usuario={{ rol: 'ANALISTA', nombre: 'Analista' }} />
      </MemoryRouter>
    );

    const solicitudesMock = [
      {
        id: 1,
        candidato: 'Sebastián Morales',
        postulante: 'Sebastián Morales',
        cargo: 'Supervisor de Planta',
        estado: 'Pendiente',
        fechaSolicitud: '2026-12-09',
        evaluador: 'Psic. Laura',
      },
    ];

    render(
      <MemoryRouter>
        <KanbanSolicitudes solicitudes={solicitudesMock} onCambiarEstado={vi.fn()} />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/Supervisor de Planta/i)).toBeInTheDocument();
    });
  });
});