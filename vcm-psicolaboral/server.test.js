// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';

// Mocks de dependencias externas antes de importar server.js
vi.mock('@prisma/client', () => {
  const mockPrisma = {
    usuario: { findUnique: vi.fn(), findFirst: vi.fn(), findMany: vi.fn() },
    oferta: { findMany: vi.fn(), create: vi.fn(), update: vi.fn(), delete: vi.fn() },
    postulante: { upsert: vi.fn(), findFirst: vi.fn(), findMany: vi.fn() },
    postulacion: {
      create: vi.fn(),
      findMany: vi.fn(),
      findUnique: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    },
    solicitudEvaluacion: { create: vi.fn(), update: vi.fn() },
    documentoPostulante: {
      findMany: vi.fn(),
      create: vi.fn(),
      findUnique: vi.fn(),
      delete: vi.fn(),
    },
  };
  return { PrismaClient: vi.fn(() => mockPrisma) };
});

vi.mock('resend', () => ({
  Resend: vi.fn(() => ({
    emails: { send: vi.fn().mockResolvedValue({ id: 'email_test_123' }) },
  })),
}));

vi.mock('pdf-parse', () => ({
  PDFParse: vi.fn(() => ({
    getText: vi.fn().mockResolvedValue({ text: 'Ingeniero en Acuicultura con 7 años en plantas de proceso.' }),
    destroy: vi.fn().mockResolvedValue(undefined),
  })),
}));

vi.mock('mammoth', () => ({
  default: {
    extractRawText: vi.fn().mockResolvedValue({ value: 'Experiencia en control de calidad salmonicultura' }),
  },
}));

import {
  app,
  prisma,
  decodificarNombreArchivo,
  extraerTextoDesdeBuffer,
  anonimizarTextoCV,
} from './server.js';

const JWT_SECRET = process.env.JWT_SECRET || 'aquachile_jwt_secret_2026';
const tokenAnalista = jwt.sign(
  { id: 1, email: 'analista@aquachile.cl', nombre: 'Analista RRHH', rol: 'ANALISTA' },
  JWT_SECRET
);
const tokenEvaluador = jwt.sign(
  { id: 2, email: 'evaluador@aquachile.cl', nombre: 'Psicólogo Eval', rol: 'EVALUADOR' },
  JWT_SECRET
);

describe('Utilidades de Procesamiento Documental y Privacidad IA', () => {
  it('decodifica nombres de archivo UTF-8 correctamente', () => {
    expect(decodificarNombreArchivo('')).toBe('Archivo');
    const latin1Encoded = Buffer.from('Currículum_Sebastián.pdf', 'utf8').toString('latin1');
    expect(decodificarNombreArchivo(latin1Encoded)).toBe('Currículum_Sebastián.pdf');
  });

  it('extrae texto desde PDF y DOCX', async () => {
    const pdfText = await extraerTextoDesdeBuffer(Buffer.from('%PDF-1.4'), 'cv.pdf');
    expect(pdfText).toContain('Ingeniero en Acuicultura');

    const docxText = await extraerTextoDesdeBuffer(Buffer.from('PK'), 'cv.docx');
    expect(docxText).toContain('control de calidad');

    const otherText = await extraerTextoDesdeBuffer(Buffer.from('txt'), 'notas.txt');
    expect(otherText).toBe('');
  });

  it('anonimiza datos sensibles (nombre, RUT, correo, teléfono) antes de enviar a IA', () => {
    const raw =
      'Camila Valenzuela Soto, RUT 18.492.731-4, correo camila@ejemplo.cl, tel +56 9 8412 6390';
    const limpio = anonimizarTextoCV(raw, { nombre: 'Camila Valenzuela Soto' });
    expect(limpio).not.toContain('Camila');
    expect(limpio).not.toContain('18.492.731-4');
    expect(limpio).not.toContain('camila@ejemplo.cl');
    expect(limpio).toContain('[RUT_ANONIMIZADO]');
    expect(limpio).toContain('[EMAIL_ANONIMIZADO]');
    expect(limpio).toContain('[TELEFONO_ANONIMIZADO]');
  });
});

describe('API Backend AquaChile - Endpoints y Roles', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('POST /api/auth/login valida credenciales y retorna JWT', async () => {
    const hash = await bcrypt.hash('123456', 10);
    prisma.usuario.findUnique.mockResolvedValue({
      id: 1,
      nombre: 'Analista',
      email: 'analista@aquachile.cl',
      password: hash,
      rol: 'ANALISTA',
      activo: true,
    });

    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'analista@aquachile.cl', password: '123456' });

    expect(res.status).toBe(200);
    expect(res.body.token).toBeDefined();

    const failRes = await request(app)
      .post('/api/auth/login')
      .send({ email: 'analista@aquachile.cl', password: 'wrong' });
    expect(failRes.status).toBe(401);
  });

  it('GET /api/auth/me y /api/usuarios/evaluadores requieren token válido', async () => {
    const unauth = await request(app).get('/api/auth/me');
    expect(unauth.status).toBe(401);

    const invalid = await request(app)
      .get('/api/auth/me')
      .set('Authorization', 'Bearer token_falso');
    expect(invalid.status).toBe(403);

    prisma.usuario.findMany.mockResolvedValue([{ id: 2, nombre: 'Evaluador', rol: 'EVALUADOR' }]);
    const ok = await request(app)
      .get('/api/usuarios/evaluadores')
      .set('Authorization', `Bearer ${tokenEvaluador}`);
    expect(ok.status).toBe(200);
  });

  it('CRUD de Ofertas Laborales y control de roles (solo ANALISTA)', async () => {
    prisma.oferta.findMany.mockResolvedValue([{ id: 1, cargo: 'Jefe de Planta', publicada: true }]);
    const pub = await request(app).get('/api/ofertas/publicas?busqueda=Planta&familiaCargo=Operaciones');
    expect(pub.status).toBe(200);

    const forbiddenCreate = await request(app)
      .post('/api/ofertas')
      .set('Authorization', `Bearer ${tokenEvaluador}`)
      .send({ cargo: 'Operario' });
    expect(forbiddenCreate.status).toBe(403);

    prisma.oferta.create.mockResolvedValue({ id: 10, cargo: 'Jefe de Centro' });
    const created = await request(app)
      .post('/api/ofertas')
      .set('Authorization', `Bearer ${tokenAnalista}`)
      .send({
        cargo: 'Jefe de Centro',
        familiaCargo: 'Operaciones',
        ubicacion: 'Puerto Montt',
        descripcion: 'Desc',
        funciones: 'Func',
        requisitos: 'Req',
        publicada: true,
      });
    expect(created.status).toBe(201);

    prisma.oferta.update.mockResolvedValue({ id: 10, publicada: false });
    const updated = await request(app)
      .put('/api/ofertas/10')
      .set('Authorization', `Bearer ${tokenAnalista}`)
      .send({ publicada: false });
    expect(updated.status).toBe(200);

    prisma.oferta.delete.mockResolvedValue({ id: 10 });
    const deleted = await request(app)
      .delete('/api/ofertas/10')
      .set('Authorization', `Bearer ${tokenAnalista}`);
    expect(deleted.status).toBe(200);
  });

  it('Postulación pública con PDF, consulta de estado y descarga de CV', async () => {
    prisma.postulante.upsert.mockResolvedValue({ id: 5, nombre: 'Camila', rut: '18.492.731-4' });
    prisma.postulacion.create.mockResolvedValue({ id: 20, postulanteId: 5, oferta: { cargo: 'Jefa' } });
    prisma.usuario.findFirst.mockResolvedValue({ id: 2, rol: 'EVALUADOR' });
    prisma.solicitudEvaluacion.create.mockResolvedValue({ id: 30, estado: 'PENDIENTE' });

    const postRes = await request(app)
      .post('/api/postulaciones')
      .field('ofertaId', '1')
      .field('nombre', 'Camila Valenzuela')
      .field('rut', '18.492.731-4')
      .field('email', 'camila@ejemplo.cl')
      .field('telefono', '+56984126390')
      .attach('cv', Buffer.from('%PDF-1.4 contenido'), {
        filename: 'cv_camila.pdf',
        contentType: 'application/pdf',
      });
    expect(postRes.status).toBe(201);

    prisma.postulante.findFirst.mockResolvedValue({
      nombre: 'Camila',
      rut: '18.492.731-4',
      email: 'camila@ejemplo.cl',
      postulaciones: [],
    });
    const estadoRes = await request(app)
      .post('/api/postulaciones/consultar-estado')
      .send({ rut: '18.492.731-4', email: 'camila@ejemplo.cl' });
    expect(estadoRes.status).toBe(200);

    prisma.postulacion.findUnique.mockResolvedValue({
      id: 20,
      cvNombreOriginal: 'cv_camila.pdf',
      cvContenidoBase64: Buffer.from('PDF_DATA').toString('base64'),
    });
    const dlRes = await request(app)
      .get('/api/postulaciones/20/cv')
      .set('Authorization', `Bearer ${tokenAnalista}`);
    expect(dlRes.status).toBe(200);
  });

  it('Carpeta Digital Duradera, Repositorio de Talentos y Evaluaciones', async () => {
    prisma.documentoPostulante.findMany.mockResolvedValue([{ id: 1, nombreOriginal: 'Informe.pdf' }]);
    const listDocs = await request(app)
      .get('/api/postulantes/5/documentos')
      .set('Authorization', `Bearer ${tokenEvaluador}`);
    expect(listDocs.status).toBe(200);

    prisma.documentoPostulante.create.mockResolvedValue({ id: 2, nombreOriginal: 'Test.pdf' });
    const uploadDoc = await request(app)
      .post('/api/postulantes/5/documentos')
      .set('Authorization', `Bearer ${tokenEvaluador}`)
      .field('categoria', 'Informe Psicolaboral')
      .attach('archivo', Buffer.from('%PDF'), { filename: 'Test.pdf', contentType: 'application/pdf' });
    expect(uploadDoc.status).toBe(201);

    prisma.documentoPostulante.findUnique.mockResolvedValue({
      id: 2,
      nombreOriginal: 'Test.pdf',
      mimeType: 'application/pdf',
      contenidoBase64: Buffer.from('DATA').toString('base64'),
    });
    const dlDoc = await request(app)
      .get('/api/documentos/2/descargar')
      .set('Authorization', `Bearer ${tokenEvaluador}`);
    expect(dlDoc.status).toBe(200);

    prisma.solicitudEvaluacion.update.mockResolvedValue({ id: 30, postulacionId: 20, estado: 'FINALIZADA' });
    prisma.postulacion.update.mockResolvedValue({ id: 20, estado: 'SELECCIONADO' });
    const patchEval = await request(app)
      .patch('/api/evaluaciones/30')
      .set('Authorization', `Bearer ${tokenEvaluador}`)
      .send({ estado: 'Finalizada', observaciones: 'Apto para el cargo' });
    expect(patchEval.status).toBe(200);

    prisma.postulante.findMany.mockResolvedValue([{ id: 5, nombre: 'Camila' }]);
    const talentos = await request(app)
      .get('/api/talentos')
      .set('Authorization', `Bearer ${tokenAnalista}`);
    expect(talentos.status).toBe(200);
  });

  it('POST /api/ia/analizar-candidato y POST /api/enviar-confirmacion', async () => {
    process.env.GROQ_API_KEY = 'gsk_test_key';
    prisma.postulacion.findUnique.mockResolvedValue({
      id: 20,
      cvTextoExtraido: 'Ingeniera en Acuicultura con 7 años en plantas',
      postulante: { nombre: 'Camila Valenzuela' },
      oferta: { cargo: 'Jefa de Planta', familiaCargo: 'Operaciones' },
    });
    prisma.postulacion.update.mockResolvedValue({ id: 20 });

    global.fetch = vi.fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ data: [{ id: 'llama-3.1-8b-instant' }] }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  puntajeOrientativo: 91,
                  resumen: 'Excelente ajuste técnico para el cargo.',
                  criteriosEvaluados: ['Experiencia acuícola'],
                  preguntasSugeridas: ['Describa su liderazgo en planta (STAR)'],
                }),
              },
            },
          ],
        }),
      });

    const iaRes = await request(app)
      .post('/api/ia/analizar-candidato')
      .set('Authorization', `Bearer ${tokenEvaluador}`)
      .send({ postulacionId: 20 });
    expect(iaRes.status).toBe(200);
    expect(iaRes.body.puntajeOrientativo).toBe(91);

    const mailRes = await request(app)
      .post('/api/enviar-confirmacion')
      .send({
        nombre: 'Camila',
        email: 'camila@ejemplo.cl',
        cargo: 'Jefa de Planta',
        fecha: '2026-12-15',
        hora: '10:00',
        meetLink: 'https://meet.google.com/abc-defg-hij',
      });
    expect(mailRes.status).toBe(200);
  });

  it('cubre rutas adicionales de ofertas, postulaciones, eliminaciones y errores', async () => {
    prisma.oferta.findMany.mockResolvedValue([{ id: 1, cargo: 'Jefa' }]);
    expect(
      (await request(app).get('/api/ofertas').set('Authorization', `Bearer ${tokenAnalista}`)).status
    ).toBe(200);

    prisma.postulacion.findMany.mockResolvedValue([
      {
        id: 20,
        estado: 'EN_PROCESO',
        cvNombreOriginal: 'cv.pdf',
        postulante: { id: 5, nombre: 'Camila', rut: '18.492.731-4', email: 'c@c.cl', telefono: '123' },
        oferta: { id: 1, cargo: 'Jefa', familiaCargo: 'Operaciones', ubicacion: 'Puerto Montt' },
        evaluacion: { id: 30, estado: 'EN_PROCESO', responsable: { id: 2, nombre: 'Eval' } },
      },
    ]);
    expect(
      (await request(app).get('/api/postulaciones').set('Authorization', `Bearer ${tokenAnalista}`)).status
    ).toBe(200);

    prisma.postulacion.findUnique.mockResolvedValueOnce(null);
    expect(
      (await request(app).get('/api/postulaciones/999/cv').set('Authorization', `Bearer ${tokenAnalista}`)).status
    ).toBe(404);

    expect(
      (await request(app).post('/api/postulantes/5/documentos').set('Authorization', `Bearer ${tokenAnalista}`)).status
    ).toBe(500);

    prisma.postulacion.delete.mockResolvedValue({ id: 21 });
    expect(
      (await request(app).delete('/api/postulaciones/21').set('Authorization', `Bearer ${tokenAnalista}`)).status
    ).toBe(200);

    prisma.documentoPostulante.delete.mockResolvedValue({ id: 2 });
    expect(
      (await request(app).delete('/api/documentos/2').set('Authorization', `Bearer ${tokenAnalista}`)).status
    ).toBe(200);

    prisma.postulante.findFirst.mockResolvedValue(null);
    expect(
      (
        await request(app)
          .post('/api/postulaciones/consultar-estado')
          .send({ rut: '99.999.999-9', email: 'no@ejemplo.cl' })
      ).status
    ).toBe(404);

    expect((await request(app).post('/api/auth/login').send({})).status).toBe(500);
  });
});