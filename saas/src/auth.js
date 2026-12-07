// Autenticacion (JWT) + organizacion y rol obtenidos de la membresia en la BD.
const jwt = require('jsonwebtoken');
const { query } = require('./db');

let secret;
const initAuth = (cfg) => { secret = cfg.jwtSecret; };

const firmar = (usuarioId) => jwt.sign({ sub: usuarioId }, secret, { expiresIn: '2h' });

// El token solo dice QUIEN es. La organizacion y el rol se consultan en el servidor,
// asi un usuario no puede "cambiarse" de organizacion editando la peticion.
async function requireAuth(req, res, next) {
  const h = req.headers.authorization || '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'Sesion requerida' });
  try {
    const { sub } = jwt.verify(token, secret);
    const r = await query(
      `SELECT u.id, u.email, u.nombre, m.organizacion_id, m.rol, o.nombre AS organizacion
         FROM usuarios u
         JOIN membresias m ON m.usuario_id = u.id
         JOIN organizaciones o ON o.id = m.organizacion_id
        WHERE u.id = $1`, [sub]);
    if (!r.rowCount) return res.status(401).json({ error: 'Sesion invalida' });
    req.user = r.rows[0];
    req.orgId = r.rows[0].organizacion_id;
    next();
  } catch {
    return res.status(401).json({ error: 'Sesion invalida o expirada' });
  }
}

// RBAC: cada ruta declara que roles la pueden usar.
const requireRole = (...roles) => (req, res, next) =>
  roles.includes(req.user.rol)
    ? next()
    : res.status(403).json({ error: `El rol ${req.user.rol} no tiene permiso para esta operacion` });

module.exports = { initAuth, firmar, requireAuth, requireRole };
