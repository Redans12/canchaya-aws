// Gestion de miembros: solo el administrador, y solo de SU organizacion.
const router = require('express').Router();
const { query } = require('../db');
const { requireRole } = require('../auth');
const v = require('../validate');

router.use(requireRole('admin'));

router.get('/', async (req, res) => {
  const r = await query(
    `SELECT u.id, u.nombre, u.email, m.rol FROM membresias m
       JOIN usuarios u ON u.id = m.usuario_id
      WHERE m.organizacion_id = $1 ORDER BY u.id`, [req.orgId]);
  res.json(r.rows);
});

router.put('/:usuarioId/rol', async (req, res) => {
  const usuarioId = v.entero(req.params.usuarioId, 'usuarioId');
  const rol = v.opcion(req.body.rol, 'rol', ['admin', 'capturista', 'lector']);
  if (usuarioId === req.user.id) throw new v.ValidationError('No puedes cambiar tu propio rol');
  const r = await query(
    `UPDATE membresias SET rol = $1 WHERE usuario_id = $2 AND organizacion_id = $3
     RETURNING usuario_id, rol`, [rol, usuarioId, req.orgId]);
  if (!r.rowCount) return res.status(404).json({ error: 'Miembro no encontrado' });
  res.json(r.rows[0]);
});

module.exports = router;
