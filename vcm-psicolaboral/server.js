import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import multer from 'multer';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { Resend } from 'resend';
import { PDFParse } from 'pdf-parse';
import mammoth from 'mammoth';
import { PrismaClient } from '@prisma/client';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const prisma = new PrismaClient();
const resend = new Resend(process.env.RESEND_API_KEY);
const JWT_SECRET = process.env.JWT_SECRET || 'aquachile_jwt_secret_2026';

app.use(cors());
app.use(express.json());

// ==========================================
// UTILIDADES: CODIFICACIÓN Y EXTRACCIÓN DE TEXTO (PDF / DOCX)
// ==========================================
function decodificarNombreArchivo(nombre) {
  if (!nombre) return 'Archivo';
  try {
    return Buffer.from(nombre, 'latin1').toString('utf8');
  } catch {
    return nombre;
  }
}

async function extraerTextoDesdeBuffer(buffer, nombreArchivo) {
  try {
    const ext = path.extname(nombreArchivo || '').toLowerCase();
    if (ext === '.pdf') {
      const uint8 = new Uint8Array(buffer);
      const parser = new PDFParse({ data: uint8 });
      const result = await parser.getText();
      const rawText = typeof result === 'string' ? result : result?.text || '';
      if (typeof parser.destroy === 'function') {
        await parser.destroy().catch(() => {});
      }
      console.log('PDF extraído correctamente (chars):', rawText.length);
      return rawText.replace(/\s+/g, ' ').trim().slice(0, 8000);
    }
    if (ext === '.docx') {
      const result = await mammoth.extractRawText({ buffer });
      return (result.value || '').replace(/\s+/g, ' ').trim().slice(0, 8000);
    }
    return '';
  } catch (err) {
    console.error('Error extrayendo texto del CV:', err);
    return '';
  }
}

function anonimizarTextoCV(texto, datosCandidato = {}) {
  if (!texto) return '';
  let limpio = texto;
  limpio = limpio.replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, '[EMAIL_ANONIMIZADO]');
  limpio = limpio.replace(/\b\d{1,2}\.?\d{3}\.?\d{3}-[\dkK]\b/g, '[RUT_ANONIMIZADO]');
  limpio = limpio.replace(/(\+?56\s?)?(\(?0?9\)?\s?)?\d{4}[\s-]?\d{4}/g, '[TELEFONO_ANONIMIZADO]');

  if (datosCandidato.nombre) {
    const partesNombre = datosCandidato.nombre
      .split(/\s+/)
      .filter((p) => p.length >= 3);
    for (const parte of partesNombre) {
      const regex = new RegExp(`\\b${parte.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'gi');
      limpio = limpio.replace(regex, '[CANDIDATO]');
    }
  }
  return limpio;
}

// ==========================================
// CONFIGURACIÓN DE ALMACENAMIENTO PRIVADO DE CVs
// ==========================================
const UPLOADS_ROOT = path.join(__dirname, 'uploads_privados');
if (!fs.existsSync(UPLOADS_ROOT)) {
  fs.mkdirSync(UPLOADS_ROOT, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const nombreLimpio = (req.body.nombre || 'postulante')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]/g, '_')
      .replace(/_+/g, '_');

    const carpetaNombre = `${nombreLimpio}_${Date.now()}`;
    const rutaCarpeta = path.join(UPLOADS_ROOT, carpetaNombre);

    fs.mkdirSync(rutaCarpeta, { recursive: true });
    req.carpetaPostulante = carpetaNombre;
    cb(null, rutaCarpeta);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname);
    cb(null, `CV_${Date.now()}${ext}`);
  },
});

const uploadCV = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const permitidos = [
      'application/pdf',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    ];
    if (permitidos.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Solo se permiten archivos PDF o DOCX (máx. 5MB).'));
    }
  },
});

// ==========================================
// MIDDLEWARE DE AUTENTICACIÓN Y ROLES
// ==========================================
function verificarToken(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Acceso denegado. Token no proporcionado.' });
  }

  const token = authHeader.split(' ')[1];
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.usuario = decoded;
    next();
  } catch {
    return res.status(403).json({ error: 'Token inválido o expirado.' });
  }
}

function permitirRoles(...rolesPermitidos) {
  return (req, res, next) => {
    if (!req.usuario || !rolesPermitidos.includes(req.usuario.rol)) {
      return res.status(403).json({ error: 'No tienes permisos suficientes para realizar esta acción.' });
    }
    next();
  };
}

// ==========================================
// 1. AUTENTICACIÓN INTERNA (LOGIN)
// ==========================================
app.post('/api/auth/login', async (req, res) => {
  const { email, password } = req.body;

  try {
    const usuario = await prisma.usuario.findUnique({ where: { email } });
    if (!usuario || !usuario.activo) {
      return res.status(401).json({ error: 'Credenciales inválidas o usuario inactivo.' });
    }

    const passwordValida = await bcrypt.compare(password, usuario.password);
    if (!passwordValida) {
      return res.status(401).json({ error: 'Credenciales inválidas.' });
    }

    const token = jwt.sign(
      { id: usuario.id, email: usuario.email, nombre: usuario.nombre, rol: usuario.rol },
      JWT_SECRET,
      { expiresIn: '8h' }
    );

    res.json({
      token,
      usuario: {
        id: usuario.id,
        nombre: usuario.nombre,
        email: usuario.email,
        rol: usuario.rol,
      },
    });
  } catch (error) {
    res.status(500).json({ error: 'Error interno al iniciar sesión: ' + error.message });
  }
});

app.get('/api/auth/me', verificarToken, (req, res) => {
  res.json({ usuario: req.usuario });
});

app.get('/api/usuarios/evaluadores', verificarToken, async (req, res) => {
  try {
    const evaluadores = await prisma.usuario.findMany({
      where: { activo: true },
      select: { id: true, nombre: true, email: true, rol: true },
    });
    res.json(evaluadores);
  } catch (error) {
    res.status(500).json({ error: 'Error al obtener evaluadores: ' + error.message });
  }
});

// ==========================================
// 2. GESTIÓN DE OFERTAS LABORALES
// ==========================================
app.get('/api/ofertas/publicas', async (req, res) => {
  const { familiaCargo, busqueda } = req.query;

  try {
    const ofertas = await prisma.oferta.findMany({
      where: {
        publicada: true,
        ...(familiaCargo ? { familiaCargo } : {}),
        ...(busqueda
          ? {
              OR: [
                { cargo: { contains: busqueda, mode: 'insensitive' } },
                { ubicacion: { contains: busqueda, mode: 'insensitive' } },
                { descripcion: { contains: busqueda, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      orderBy: { fechaPublicacion: 'desc' },
    });
    res.json(ofertas);
  } catch (error) {
    res.status(500).json({ error: 'Error al obtener ofertas públicas: ' + error.message });
  }
});

app.get('/api/ofertas', verificarToken, async (req, res) => {
  try {
    const ofertas = await prisma.oferta.findMany({
      include: {
        creador: { select: { nombre: true, email: true } },
        _count: { select: { postulaciones: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
    res.json(ofertas);
  } catch (error) {
    res.status(500).json({ error: 'Error al listar ofertas: ' + error.message });
  }
});

app.post('/api/ofertas', verificarToken, permitirRoles('ANALISTA'), async (req, res) => {
  const {
    cargo,
    familiaCargo,
    ubicacion,
    unidad,
    modalidad,
    cupos,
    descripcion,
    funciones,
    requisitos,
    beneficios,
    rangoSalarial,
    publicada,
  } = req.body;

  try {
    const nuevaOferta = await prisma.oferta.create({
      data: {
        cargo,
        familiaCargo,
        ubicacion,
        unidad: unidad || null,
        modalidad: modalidad || 'PRESENCIAL',
        cupos: Number(cupos) || 1,
        descripcion,
        funciones,
        requisitos,
        beneficios: beneficios || null,
        rangoSalarial: rangoSalarial || null,
        publicada: Boolean(publicada),
        creadorId: req.usuario.id,
      },
    });
    res.status(201).json(nuevaOferta);
  } catch (error) {
    res.status(400).json({ error: 'Error al crear oferta laboral: ' + error.message });
  }
});

app.put('/api/ofertas/:id', verificarToken, permitirRoles('ANALISTA'), async (req, res) => {
  const id = Number(req.params.id);
  const {
    cargo,
    familiaCargo,
    ubicacion,
    unidad,
    modalidad,
    cupos,
    descripcion,
    funciones,
    requisitos,
    beneficios,
    rangoSalarial,
    publicada,
  } = req.body;

  try {
    const ofertaActualizada = await prisma.oferta.update({
      where: { id },
      data: {
        ...(cargo !== undefined && { cargo }),
        ...(familiaCargo !== undefined && { familiaCargo }),
        ...(ubicacion !== undefined && { ubicacion }),
        ...(unidad !== undefined && { unidad }),
        ...(modalidad !== undefined && { modalidad }),
        ...(cupos !== undefined && { cupos: Number(cupos) }),
        ...(descripcion !== undefined && { descripcion }),
        ...(funciones !== undefined && { funciones }),
        ...(requisitos !== undefined && { requisitos }),
        ...(beneficios !== undefined && { beneficios }),
        ...(rangoSalarial !== undefined && { rangoSalarial }),
        ...(publicada !== undefined && { publicada: Boolean(publicada) }),
      },
    });
    res.json(ofertaActualizada);
  } catch (error) {
    res.status(400).json({ error: 'Error al actualizar oferta: ' + error.message });
  }
});

app.delete('/api/ofertas/:id', verificarToken, permitirRoles('ANALISTA'), async (req, res) => {
  const id = Number(req.params.id);
  try {
    await prisma.oferta.delete({ where: { id } });
    res.json({ mensaje: 'Oferta eliminada correctamente.' });
  } catch (error) {
    res.status(400).json({ error: 'No se pudo eliminar la oferta: ' + error.message });
  }
});

// ==========================================
// 3. POSTULACIONES PÚBLICAS Y REPOSITORIO TALENTOS
// ==========================================
app.post('/api/postulaciones', uploadCV.single('cv'), async (req, res) => {
  const {
    ofertaId,
    nombre,
    rut,
    email,
    telefono,
    cargoManual,
    familiaCargoManual,
  } = req.body;

  try {
    if (!req.file) {
      return res.status(400).json({ error: 'Debe adjuntar su currículum en PDF o DOCX.' });
    }

    const postulante = await prisma.postulante.upsert({
      where: { rut: rut.trim() },
      update: { nombre: nombre.trim(), email: email.trim(), telefono: telefono.trim() },
      create: {
        nombre: nombre.trim(),
        rut: rut.trim(),
        email: email.trim(),
        telefono: telefono.trim(),
      },
    });

    let ofertaFinalId = ofertaId ? Number(ofertaId) : null;
    if (!ofertaFinalId) {
      const analistaDefault = await prisma.usuario.findFirst({ where: { rol: 'ANALISTA' } });
      const ofertaCreada = await prisma.oferta.create({
        data: {
          cargo: cargoManual || 'Postulación Espontánea / Ingreso Manual',
          familiaCargo: familiaCargoManual || 'Operaciones y Producción',
          ubicacion: 'Puerto Montt, Los Lagos',
          descripcion: 'Proceso ingresado desde gestión interna de selección.',
          funciones: 'Evaluación de competencias y perfil profesional.',
          requisitos: 'Antecedentes curriculares adjuntos.',
          publicada: false,
          creadorId: analistaDefault.id,
        },
      });
      ofertaFinalId = ofertaCreada.id;
    }

    const nombreOriginalLimpio = decodificarNombreArchivo(req.file.originalname);
    const fileBuffer = fs.readFileSync(req.file.path);
    const textoCV = await extraerTextoDesdeBuffer(fileBuffer, nombreOriginalLimpio);
    const base64CV = fileBuffer.toString('base64');

    const postulacion = await prisma.postulacion.create({
      data: {
        postulanteId: postulante.id,
        ofertaId: ofertaFinalId,
        carpetaNombre: req.carpetaPostulante,
        cvRutaArchivo: req.file.path,
        cvNombreOriginal: nombreOriginalLimpio,
        cvTextoExtraido: textoCV || null,
        cvContenidoBase64: base64CV,
      },
      include: { oferta: true },
    });

    const evaluadorDefault = await prisma.usuario.findFirst({
      where: { rol: 'EVALUADOR', activo: true },
    }) || await prisma.usuario.findFirst({ where: { activo: true } });

    const solicitud = await prisma.solicitudEvaluacion.create({
      data: {
        postulacionId: postulacion.id,
        responsableId: evaluadorDefault.id,
        estado: 'PENDIENTE',
      },
    });

    res.status(201).json({
      mensaje: 'Postulación recibida y almacenada con éxito.',
      postulacion,
      solicitud,
    });
  } catch (error) {
    if (error.code === 'P2002') {
      return res.status(409).json({ error: 'Ya registraste una postulación para esta oferta laboral.' });
    }
    res.status(400).json({ error: 'Error al registrar postulación: ' + error.message });
  }
});

// Consulta pública de estado de postulación por RUT y Email (Vista Postulante)
app.post('/api/postulaciones/consultar-estado', async (req, res) => {
  const { rut, email } = req.body;

  if (!rut || !email) {
    return res.status(400).json({ error: 'Debe ingresar su RUT y correo electrónico registrado.' });
  }

  try {
    const postulante = await prisma.postulante.findFirst({
      where: {
        rut: rut.trim(),
        email: { equals: email.trim(), mode: 'insensitive' },
      },
      include: {
        postulaciones: {
          include: {
            oferta: {
              select: {
                cargo: true,
                familiaCargo: true,
                ubicacion: true,
                modalidad: true,
              },
            },
            evaluacion: {
              select: {
                estado: true,
                fechaEvaluacion: true,
                meetLink: true,
                responsable: { select: { nombre: true } },
              },
            },
          },
          orderBy: { fechaPostulacion: 'desc' },
        },
      },
    });

    if (!postulante) {
      return res.status(404).json({
        error: 'No se encontraron postulaciones asociadas al RUT y correo ingresados.',
      });
    }

    return res.json({
      nombre: postulante.nombre,
      rut: postulante.rut,
      email: postulante.email,
      postulaciones: postulante.postulaciones,
    });
  } catch (error) {
    return res.status(500).json({ error: 'Error al consultar estado: ' + error.message });
  }
});

app.get('/api/postulaciones', verificarToken, async (req, res) => {
  try {
    const postulaciones = await prisma.postulacion.findMany({
      include: {
        postulante: true,
        oferta: true,
        evaluacion: {
          include: {
            responsable: { select: { id: true, nombre: true, email: true } },
          },
        },
      },
      orderBy: { fechaPostulacion: 'desc' },
    });
    res.json(postulaciones);
  } catch (error) {
    res.status(500).json({ error: 'Error al obtener postulaciones: ' + error.message });
  }
});

app.get('/api/postulaciones/:id/cv', verificarToken, async (req, res) => {
  const id = Number(req.params.id);
  try {
    const postulacion = await prisma.postulacion.findUnique({ where: { id } });
    if (!postulacion) {
      return res.status(404).json({ error: 'Postulación no encontrada.' });
    }

    const nombreDescarga = decodificarNombreArchivo(postulacion.cvNombreOriginal || 'CV_Postulante.pdf');

    if (postulacion.cvRutaArchivo && fs.existsSync(path.resolve(postulacion.cvRutaArchivo))) {
      return res.download(path.resolve(postulacion.cvRutaArchivo), nombreDescarga);
    }

    if (postulacion.cvContenidoBase64) {
      const fileBuffer = Buffer.from(postulacion.cvContenidoBase64, 'base64');
      const ext = path.extname(nombreDescarga).toLowerCase();
      const mimeType =
        ext === '.pdf'
          ? 'application/pdf'
          : ext === '.docx'
          ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
          : 'application/octet-stream';

      res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(nombreDescarga)}"`);
      res.setHeader('Content-Type', mimeType);
      return res.send(fileBuffer);
    }

    return res.status(404).json({ error: 'El archivo CV no está disponible en este servidor.' });
  } catch (error) {
    res.status(500).json({ error: 'Error al descargar CV: ' + error.message });
  }
});

app.delete('/api/postulaciones/:id', verificarToken, permitirRoles('ANALISTA'), async (req, res) => {
  const id = Number(req.params.id);
  try {
    const postulacion = await prisma.postulacion.findUnique({ where: { id } });
    if (!postulacion) {
      return res.status(404).json({ error: 'Postulación no encontrada.' });
    }

    if (postulacion.cvRutaArchivo && fs.existsSync(path.resolve(postulacion.cvRutaArchivo))) {
      fs.unlinkSync(path.resolve(postulacion.cvRutaArchivo));
    }

    await prisma.postulacion.delete({ where: { id } });
    res.json({ mensaje: 'Postulación eliminada. El perfil base se conserva en el Repositorio de Talentos.' });
  } catch (error) {
    res.status(400).json({ error: 'Error al eliminar postulación: ' + error.message });
  }
});

app.get('/api/talentos', verificarToken, async (req, res) => {
  try {
    const talentos = await prisma.postulante.findMany({
      include: {
        postulaciones: {
          include: {
            oferta: { select: { cargo: true, familiaCargo: true, ubicacion: true } },
            evaluacion: { select: { estado: true, fechaEvaluacion: true, observaciones: true } },
          },
        },
      },
      orderBy: { updatedAt: 'desc' },
    });
    res.json(talentos);
  } catch (error) {
    res.status(500).json({ error: 'Error al consultar repositorio de talentos: ' + error.message });
  }
});

// ==========================================
// 3.2 CARPETA DIGITAL DURADERA DEL POSTULANTE
// ==========================================
const uploadDocumento = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 8 * 1024 * 1024 },
});

app.get('/api/postulantes/:postulanteId/documentos', verificarToken, async (req, res) => {
  const postulanteId = Number(req.params.postulanteId);
  try {
    const docs = await prisma.documentoPostulante.findMany({
      where: { postulanteId },
      select: {
        id: true,
        postulanteId: true,
        nombreOriginal: true,
        categoria: true,
        mimeType: true,
        subidoPor: true,
        createdAt: true,
      },
      orderBy: { createdAt: 'desc' },
    });
    res.json(docs);
  } catch (error) {
    res.status(500).json({ error: 'Error al listar documentos: ' + error.message });
  }
});

app.post(
  '/api/postulantes/:postulanteId/documentos',
  verificarToken,
  uploadDocumento.single('archivo'),
  async (req, res) => {
    const postulanteId = Number(req.params.postulanteId);
    const categoria = (req.body.categoria || 'Informe Psicolaboral').trim();

    if (!req.file) {
      return res.status(400).json({ error: 'Debe seleccionar un archivo válido (máx. 8 MB).' });
    }

    try {
      const nuevoDoc = await prisma.documentoPostulante.create({
        data: {
          postulanteId,
          nombreOriginal: decodificarNombreArchivo(req.file.originalname),
          categoria,
          mimeType: req.file.mimetype,
          contenidoBase64: req.file.buffer.toString('base64'),
          subidoPor: req.usuario?.nombre || req.usuario?.email || 'Equipo RRHH',
        },
        select: {
          id: true,
          postulanteId: true,
          nombreOriginal: true,
          categoria: true,
          mimeType: true,
          subidoPor: true,
          createdAt: true,
        },
      });

      res.status(201).json(nuevoDoc);
    } catch (error) {
      res.status(500).json({ error: 'Error al guardar el documento: ' + error.message });
    }
  }
);

app.get('/api/documentos/:docId/descargar', verificarToken, async (req, res) => {
  const docId = Number(req.params.docId);
  try {
    const doc = await prisma.documentoPostulante.findUnique({
      where: { id: docId },
    });

    if (!doc || !doc.contenidoBase64) {
      return res.status(404).json({ error: 'Documento no encontrado.' });
    }

    const nombreDescarga = decodificarNombreArchivo(doc.nombreOriginal);
    const buffer = Buffer.from(doc.contenidoBase64, 'base64');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${encodeURIComponent(nombreDescarga)}"`
    );
    res.setHeader('Content-Type', doc.mimeType || 'application/octet-stream');
    return res.send(buffer);
  } catch (error) {
    res.status(500).json({ error: 'Error al descargar documento: ' + error.message });
  }
});

app.delete('/api/documentos/:docId', verificarToken, async (req, res) => {
  const docId = Number(req.params.docId);
  try {
    await prisma.documentoPostulante.delete({ where: { id: docId } });
    res.json({ mensaje: 'Documento eliminado de la carpeta digital.' });
  } catch (error) {
    res.status(500).json({ error: 'Error al eliminar documento: ' + error.message });
  }
});

// ==========================================
// 4. GESTIÓN DE EVALUACIONES PSICOLABORALES (KANBAN + DETALLE)
// ==========================================
app.patch('/api/evaluaciones/:id', verificarToken, async (req, res) => {
  const id = Number(req.params.id);
  const { estado, responsableId, fechaEvaluacion, observaciones, googleEventId, meetLink } = req.body;

  const mapaEstados = {
    Pendiente: 'PENDIENTE',
    'En Proceso': 'EN_PROCESO',
    Finalizada: 'FINALIZADA',
    PENDIENTE: 'PENDIENTE',
    EN_PROCESO: 'EN_PROCESO',
    FINALIZADA: 'FINALIZADA',
  };

  try {
    const evaluacionActualizada = await prisma.solicitudEvaluacion.update({
      where: { id },
      data: {
        ...(estado && { estado: mapaEstados[estado] || estado }),
        ...(responsableId && { responsableId: Number(responsableId) }),
        ...(fechaEvaluacion && { fechaEvaluacion: new Date(fechaEvaluacion) }),
        ...(observaciones !== undefined && { observaciones }),
        ...(googleEventId && { googleEventId }),
        ...(meetLink && { meetLink }),
      },
      include: {
        postulacion: { include: { postulante: true, oferta: true } },
        responsable: { select: { id: true, nombre: true, email: true } },
      },
    });

    if (estado) {
      const estadoNorm = mapaEstados[estado] || estado;
      const estadoPost =
        estadoNorm === 'FINALIZADA'
          ? 'SELECCIONADO'
          : estadoNorm === 'EN_PROCESO'
          ? 'EN_EVALUACION'
          : 'RECIBIDA';

      await prisma.postulacion.update({
        where: { id: evaluacionActualizada.postulacionId },
        data: { estado: estadoPost },
      });
    }

    res.json(evaluacionActualizada);
  } catch (error) {
    res.status(400).json({ error: 'Error al actualizar evaluación: ' + error.message });
  }
});

// ==========================================
// 5. APOYO DE INTELIGENCIA ARTIFICIAL (CON PRIVACIDAD Y SUPERVISIÓN HUMANA)
// ==========================================
app.post('/api/ia/analizar-candidato', verificarToken, async (req, res) => {
  const { postulacionId, nombrePostulante, cargo, familiaCargo, observacionesPrevias } = req.body;

  try {
    const apiKey = process.env.GROQ_API_KEY;
    if (!apiKey) {
      return res.status(503).json({
        error: 'El servicio de IA no tiene configurada la clave GROQ_API_KEY en el servidor.',
      });
    }

    let postulacionDB = null;
    if (postulacionId) {
      postulacionDB = await prisma.postulacion.findUnique({
        where: { id: Number(postulacionId) },
        include: { oferta: true, postulante: true },
      });
    }

    let textoCV = postulacionDB?.cvTextoExtraido || '';
    if (!textoCV && postulacionDB?.cvRutaArchivo && fs.existsSync(path.resolve(postulacionDB.cvRutaArchivo))) {
      const diskBuffer = fs.readFileSync(path.resolve(postulacionDB.cvRutaArchivo));
      textoCV = await extraerTextoDesdeBuffer(diskBuffer, postulacionDB.cvNombreOriginal);
    } else if (!textoCV && postulacionDB?.cvContenidoBase64) {
      const dbBuffer = Buffer.from(postulacionDB.cvContenidoBase64, 'base64');
      textoCV = await extraerTextoDesdeBuffer(dbBuffer, postulacionDB.cvNombreOriginal);
    }

    if (textoCV && postulacionDB && !postulacionDB.cvTextoExtraido) {
      await prisma.postulacion.update({
        where: { id: postulacionDB.id },
        data: { cvTextoExtraido: textoCV },
      }).catch(() => {});
    }

    const textoCVAnonimizado = anonimizarTextoCV(textoCV, {
      nombre: postulacionDB?.postulante?.nombre || nombrePostulante,
    });

    const cargoFinal = postulacionDB?.oferta?.cargo || cargo || 'Cargo operativo/técnico';
    const familiaFinal = postulacionDB?.oferta?.familiaCargo || familiaCargo || 'Acuicultura';
    const descripcionOferta = postulacionDB?.oferta?.descripcion || '';
    const funcionesOferta = postulacionDB?.oferta?.funciones || '';
    const requisitosOferta = postulacionDB?.oferta?.requisitos || '';

    const promptUsuario = `Analiza de forma objetiva y transparente la adecuación de un candidato (datos personales anonimizados por privacidad) para la siguiente vacante en AquaChile:

VACANTE:
- Cargo: ${cargoFinal}
- Familia ocupacional: ${familiaFinal}
- Descripción: ${descripcionOferta || 'No especificada'}
- Funciones principales: ${funcionesOferta || 'No especificadas'}
- Requisitos del cargo: ${requisitosOferta || 'No especificados'}

ANTECEDENTES DEL CANDIDATO (CV ANONIMIZADO):
${textoCVAnonimizado || 'No se pudo extraer texto legible del archivo CV.'}

OBSERVACIONES PREVIAS DEL EVALUADOR:
${observacionesPrevias || 'Sin observaciones previas.'}

INSTRUCCIONES DE EVALUACIÓN:
1. Evalúa exclusivamente competencias técnicas, experiencia laboral, formación y alineación con los requisitos del cargo.
2. Si el CV no contiene información legible o evidencia insuficiente para el cargo, asigna un puntaje bajo (ej. 35-55) y explicítalo en el resumen.
3. Si el CV demuestra experiencia directa y sólida en funciones y requisitos del cargo, asigna un puntaje proporcionalmente alto (ej. 80-95).
4. Responde ÚNICAMENTE con un JSON válido con esta estructura exacta:
{
  "puntajeOrientativo": <número entero entre 0 y 100>,
  "resumen": "<síntesis objetiva de 2 a 3 oraciones sobre fortalezas y brechas respecto al cargo>",
  "criteriosEvaluados": [
    "<criterio 1 evaluado>",
    "<criterio 2 evaluado>",
    "<criterio 3 evaluado>"
  ],
  "preguntasSugeridas": [
    "<pregunta conductual STAR 1>",
    "<pregunta conductual STAR 2>",
    "<pregunta conductual STAR 3>"
  ]
}`;

    // Detectar un modelo activo disponible en la cuenta de Groq
    let modeloIA = 'llama-3.1-8b-instant';
    try {
      const modelsRes = await fetch('https://api.groq.com/openai/v1/models', {
        headers: { Authorization: `Bearer ${apiKey}` },
      });
      if (modelsRes.ok) {
        const modelsData = await modelsRes.json();
        const idsDisponibles = (modelsData.data || []).map((m) => m.id);
        const preferidos = [
          'llama-3.3-70b-versatile',
          'openai/gpt-oss-120b',
          'meta-llama/llama-4-scout-17b-16e-instruct',
          'qwen/qwen3-32b',
          'llama-3.1-8b-instant',
        ];
        const encontrado = preferidos.find((p) => idsDisponibles.includes(p));
        if (encontrado) {
          modeloIA = encontrado;
        } else if (idsDisponibles.length > 0) {
          modeloIA =
            idsDisponibles.find((id) => !id.includes('whisper') && !id.includes('guard')) ||
            idsDisponibles[0];
        }
      }
    } catch {
      // Usa el modelo fallback si falla el listado
    }

    const groqResponse = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: modeloIA,
        temperature: 0.2,
        response_format: { type: 'json_object' },
        messages: [
          {
            role: 'system',
            content:
              'Eres un psicólogo organizacional experto en reclutamiento y selección para la industria acuícola en Chile. Entregas análisis objetivos, libres de sesgos, basados estrictamente en evidencia documental del CV y requisitos del cargo. Siempre respondes en formato JSON válido.',
          },
          { role: 'user', content: promptUsuario },
        ],
      }),
    });

    if (!groqResponse.ok) {
      const errBody = await groqResponse.text();
      throw new Error(`Error en API de IA (${groqResponse.status}): ${errBody}`);
    }

    const groqData = await groqResponse.json();
    const contenidoRaw = groqData.choices?.[0]?.message?.content || '{}';
    const analisis = JSON.parse(contenidoRaw);

    const puntajeFinal = Math.max(0, Math.min(100, Number(analisis.puntajeOrientativo) || 50));
    const resumenFinal = analisis.resumen || 'Análisis generado sin observaciones adicionales.';
    const criteriosFinales = Array.isArray(analisis.criteriosEvaluados)
      ? analisis.criteriosEvaluados
      : ['Alineación con requisitos del cargo', 'Experiencia laboral declarada'];
    const preguntasFinales = Array.isArray(analisis.preguntasSugeridas)
      ? analisis.preguntasSugeridas
      : ['Cuéntame sobre una experiencia relevante asociada a este cargo.'];

    if (postulacionId) {
      await prisma.postulacion.update({
        where: { id: Number(postulacionId) },
        data: {
          puntajeIA: puntajeFinal,
          resumenIA: resumenFinal,
          preguntasIA: preguntasFinales.join('\n'),
        },
      });
    }

    res.json({
      puntajeOrientativo: puntajeFinal,
      resumen: resumenFinal,
      criteriosEvaluados: criteriosFinales,
      preguntasSugeridas: preguntasFinales,
      avisoEtico:
        'Resultado generado por IA como apoyo orientativo al evaluador. No constituye una decisión automatizada y requiere validación profesional.',
    });
  } catch (error) {
    res.status(500).json({ error: 'Error en módulo de IA: ' + error.message });
  }
});

// ==========================================
// 6. NOTIFICACIONES POR CORREO (RESEND)
// ==========================================
app.post('/api/enviar-confirmacion', async (req, res) => {
  const { nombre, email, cargo, fecha, hora, notas, meetLink, estadoCita } = req.body;

  if (!email) {
    return res.status(400).json({ error: 'El correo del destinatario es obligatorio.' });
  }

  const esAgendamiento = Boolean(fecha && hora);
  const tieneMeetReal = Boolean(meetLink && /^https?:\/\/.+/i.test(meetLink));

  const asunto = esAgendamiento
    ? tieneMeetReal
      ? `Citación Entrevista Psicolaboral (Google Meet) - ${cargo} | AquaChile`
      : `Reserva de Horario Entrevista Psicolaboral - ${cargo} | AquaChile`
    : `Confirmación de Postulación - ${cargo} | AquaChile`;

  const bloqueMeetHtml = tieneMeetReal
    ? `
      <div style="margin: 18px 0; padding: 14px; background: #eff6ff; border: 1px solid #bfdbfe; border-radius: 6px;">
        <p style="margin: 0 0 8px 0; color: #0d3c61; font-weight: bold;">Enlace de Videollamada (Google Meet):</p>
        <a href="${meetLink}" style="display: inline-block; background: #0d3c61; color: #ffffff; padding: 10px 16px; text-decoration: none; border-radius: 6px; font-weight: bold;">
          Unirse a la reunión
        </a>
        <p style="margin: 8px 0 0 0; font-size: 12px; color: #475569;">${meetLink}</p>
      </div>`
    : esAgendamiento
    ? `
      <div style="margin: 18px 0; padding: 14px; background: #fffbeb; border: 1px solid #fde68a; border-radius: 6px;">
        <p style="margin: 0; color: #92400e; font-size: 13px;">
          <strong>Estado de sala virtual (${estadoCita || 'AGENDADA_SIN_ENLACE'}):</strong> Tu bloque horario ha quedado reservado. El enlace de videollamada o modalidad presencial te será confirmado directamente por el evaluador antes de la sesión.
        </p>
      </div>`
    : '';

  const html = esAgendamiento
    ? `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 8px; overflow: hidden;">
        <div style="background-color: #0d3c61; color: white; padding: 20px; text-align: center;">
          <h2 style="margin: 0;">AquaChile - Selección y Desarrollo</h2>
        </div>
        <div style="padding: 24px; color: #334155;">
          <p>Hola <strong>${nombre}</strong>,</p>
          <p>Te informamos que se ha registrado una sesión en tu proceso de evaluación psicolaboral para el cargo de <strong>${cargo}</strong>.</p>
          <div style="background-color: #f8fafc; border-left: 4px solid #0d3c61; padding: 16px; margin: 16px 0;">
            <p style="margin: 4px 0;"><strong>Fecha:</strong> ${fecha}</p>
            <p style="margin: 4px 0;"><strong>Horario:</strong> ${hora}</p>
            ${notas ? `<p style="margin: 4px 0;"><strong>Detalle:</strong> ${notas}</p>` : ''}
          </div>
          ${bloqueMeetHtml}
          <p style="font-size: 12px; color: #64748b; margin-top: 24px;">Mensaje enviado por el Sistema de Gestión de Evaluaciones Psicolaborales AquaChile.</p>
        </div>
      </div>`
    : `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 8px; overflow: hidden;">
        <div style="background-color: #0d3c61; color: white; padding: 20px; text-align: center;">
          <h2 style="margin: 0;">AquaChile - Portal de Empleos</h2>
        </div>
        <div style="padding: 24px; color: #334155;">
          <p>Hola <strong>${nombre}</strong>,</p>
          <p>Hemos recibido correctamente tu postulación y currículum vitae para la vacante <strong>${cargo}</strong>.</p>
          <p>Nuestro equipo de Reclutamiento y Selección revisará tus antecedentes y te contactará en caso de avanzar a la etapa de evaluación psicolaboral.</p>
          <p style="font-size: 12px; color: #64748b; margin-top: 24px;">AquaChile - Selección y Talento.</p>
        </div>
      </div>`;

  try {
    const data = await resend.emails.send({
      from: 'AquaChile Selección <onboarding@resend.dev>',
      to: [email],
      subject: asunto,
      html,
    });
    res.json({ success: true, data });
  } catch (error) {
    res.status(500).json({ error: 'Error al enviar correo: ' + error.message });
  }
});

// ==========================================
// EXPORTACIÓN PARA TESTING Y ARRANQUE DEL SERVIDOR
// ==========================================
export { app, prisma, decodificarNombreArchivo, extraerTextoDesdeBuffer, anonimizarTextoCV };

const PORT = process.env.PORT || 3001;
if (process.env.NODE_ENV !== 'test') {
  app.listen(PORT, () => {
    console.log(`Servidor Backend AquaChile activo en http://localhost:${PORT}`);
  });
}