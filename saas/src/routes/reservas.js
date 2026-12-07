// Reservas de canchas, siempre dentro de la organizacion del usuario.
const router = require('express').Router();
const { query } = require('../db');
const { requireRole } = require('../auth');
const { registrarEvento } = require('../events');
const v = require('../validate');

const ESCRITURA = requireRole('admin', 'capturista');

router.get('/', async (req, res) => {
  const r = await query(
    `SELECT r.id, r.cancha_id, c.nombre AS cancha, r.cliente, r.inicio, r.fin, r.estado
       FROM reservas r JOIN canchas c ON c.id = r.cancha_id
      WHERE r.organizacion_id = $1 ORDER BY r.inicio DESC LIMIT 100`, [req.orgId]);
  res.json(r.rows);
});

router.post('/', ESCRITURA, async (req, res) => {
  const canchaId = v.entero(req.body.cancha_id, 'cancha_id');
  const cliente = v.texto(req.body.cliente, 'cliente', { min: 3, max: 80 });
  const inicio = v.fecha(req.body.inicio, 'inicio');
  const fin = v.fecha(req.body.fin, 'fin');
  if (fin <= inicio) throw new v.ValidationError('fin debe ser posterior a inicio');
  if ((fin - inicio) / 36e5 > 4) throw new v.ValidationError('una reserva dura maximo 4 horas');

  const c = await query(`SELECT 1 FROM canchas WHERE id = $1 AND organizacion_id = $2 AND activa`, [canchaId, req.orgId]);
  if (!c.rowCount) return res.status(404).json({ error: 'Cancha no encontrada' });

  const choque = await query(
    `SELECT 1 FROM reservas WHERE cancha_id = $1 AND estado = 'confirmada'
        AND inicio < $3 AND fin > $2`, [canchaId, inicio, fin]);
  if (choque.rowCount) return res.status(409).json({ error: 'La cancha ya esta reservada en ese horario' });

  const r = await query(
    `INSERT INTO reservas (organizacion_id, cancha_id, cliente, inicio, fin, creado_por)
     VALUES ($1, $2, $3, $4, $5, $6) RETURNING id, cancha_id, cliente, inicio, fin, estado`,
    [req.orgId, canchaId, cliente, inicio, fin, req.user.id]);
  await registrarEvento({ orgId: req.orgId, canchaId, tipo: 'RESERVA_CREADA', usuarioId: req.user.id, detalle: r.rows[0] });
  res.status(201).json(r.rows[0]);
});

router.put('/:id/cancelar', ESCRITURA, async (req, res) => {
  const id = v.entero(req.params.id, 'id');
  const r = await query(
    `UPDATE reservas SET estado = 'cancelada'
      WHERE id = $1 AND organizacion_id = $2 AND estado = 'confirmada'
      RETURNING id, cancha_id, estado`, [id, req.orgId]);
  if (!r.rowCount) return res.status(404).json({ error: 'Reserva no encontrada' });
  await registrarEvento({ orgId: req.orgId, canchaId: r.rows[0].cancha_id, tipo: 'RESERVA_CANCELADA', usuarioId: req.user.id, detalle: { reservaId: id } });
  res.json(r.rows[0]);
});

module.exports = router;
