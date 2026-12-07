// CanchaYa - API del SaaS
require('express-async-errors'); // errores de rutas async al manejador central
const crypto = require('crypto');
const express = require('express');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const bcrypt = require('bcryptjs');

const { loadConfig } = require('./config');
const { initDb, query } = require('./db');
const { initEvents } = require('./events');
const { initAuth, firmar, requireAuth } = require('./auth');
const { ValidationError, texto } = require('./validate');

async function main() {
  const cfg = await loadConfig();
  initDb(cfg); initEvents(cfg); initAuth(cfg);

  const app = express();
  app.set('trust proxy', 1);           // detras de CloudFront
  app.disable('x-powered-by');
  app.use(helmet());
  app.use(express.json({ limit: '10kb' }));

  // Registro de cada peticion: id, metodo, ruta, estado y duracion. Sin cuerpos ni tokens.
  app.use((req, res, next) => {
    req.id = req.headers['x-amz-cf-id'] || crypto.randomUUID();
    res.setHeader('X-Request-Id', req.id);
    const t0 = Date.now();
    res.on('finish', () => {
      console.log(JSON.stringify({
        ts: new Date().toISOString(), requestId: req.id, metodo: req.method,
        ruta: req.originalUrl.split('?')[0], estado: res.statusCode,
        ms: Date.now() - t0, usuario: req.user?.id ?? null, org: req.orgId ?? null,
      }));
    });
    next();
  });

  app.get('/health', (req, res) => res.json({ status: 'ok' }));

  // Limite de solicitudes: 100 por minuto por IP en la API, 5 intentos de login por minuto.
  app.use('/api', rateLimit({ windowMs: 60_000, limit: 100, standardHeaders: 'draft-7', legacyHeaders: false }));
  const loginLimiter = rateLimit({ windowMs: 60_000, limit: 5, message: { error: 'Demasiados intentos, espera un minuto' } });

  app.post('/api/auth/login', loginLimiter, async (req, res) => {
    const email = texto(req.body.email, 'email', { min: 5, max: 120 }).toLowerCase();
    const password = texto(req.body.password, 'password', { min: 6, max: 100 });
    const r = await query(`SELECT id, password_hash FROM usuarios WHERE email = $1`, [email]);
    const ok = r.rowCount && await bcrypt.compare(password, r.rows[0].password_hash);
    if (!ok) return res.status(401).json({ error: 'Credenciales incorrectas' });
    res.json({ token: firmar(r.rows[0].id) });
  });

  app.use('/api', requireAuth);
  app.get('/api/me', (req, res) => res.json(req.user));
  app.use('/api/canchas', require('./routes/canchas'));
  app.use('/api/reservas', require('./routes/reservas'));
  app.use('/api/miembros', require('./routes/miembros'));

  app.use((req, res) => res.status(404).json({ error: 'Ruta no encontrada' }));

  // Errores controlados: nunca se exponen trazas ni detalles internos.
  app.use((err, req, res, _next) => {
    if (err instanceof ValidationError) return res.status(400).json({ error: err.message });
    if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'JSON invalido' });
    console.error(JSON.stringify({ requestId: req.id, error: err.message }));
    res.status(500).json({ error: 'Error interno', requestId: req.id });
  });

  app.listen(cfg.port, () => console.log(`CanchaYa API escuchando en puerto ${cfg.port}`));
}

main().catch((e) => { console.error('Fallo al iniciar:', e.message); process.exit(1); });
