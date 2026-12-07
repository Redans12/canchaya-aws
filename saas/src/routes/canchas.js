// CRUD de canchas. TODA consulta filtra por organizacion_id = organizacion del usuario.
// Si el registro existe pero es de otra organizacion se responde 404 (convencion documentada:
// no se revela la existencia de datos ajenos).
const router = require('express').Router();
const { query } = require('../db');
const { requireRole } = require('../auth');
const { registrarEvento, historial } = require('../events');
const v = require('../validate');

const DEPORTES = ['futbol', 'basquetbol', 'voleibol', 'tenis', 'padel'];
const ESCRITURA = requireRole('admin', 'capturista');

router.get('/', async (req, res) => {
  const r = await query(
    `SELECT id, nombre, deporte, tarifa_hora, activa FROM canchas
      WHERE organizacion_id = $1 ORDER BY id`, [req.orgId]);
  res.json(r.rows);
});

router.get('/:id', async (req, res) => {
  const id = v.entero(req.params.id, 'id');
  const r = await query(
    `SELECT id, nombre, deporte, tarifa_hora, activa FROM canchas
      WHERE id = $1 AND organizacion_id = $2`, [id, req.orgId]);
  if (!r.rowCount) return res.status(404).json({ error: 'Cancha no encontrada' });
  res.json(r.rows[0]);
});

router.post('/', ESCRITURA, async (req, res) => {
  const nombre = v.texto(req.body.nombre, 'nombre', { min: 3, max: 60 });
  const deporte = v.opcion(req.body.deporte, 'deporte', DEPORTES);
  const tarifa = v.numero(req.body.tarifa_hora, 'tarifa_hora', { min: 1, max: 5000 });
  const r = await query(
    `INSERT INTO canchas (organizacion_id, nombre, deporte, tarifa_hora)
     VALUES ($1, $2, $3, $4) RETURNING id, nombre, deporte, tarifa_hora, activa`,
    [req.orgId, nombre, deporte, tarifa]);
  const cancha = r.rows[0];
  await registrarEvento({ orgId: req.orgId, canchaId: cancha.id, tipo: 'CANCHA_CREADA', usuarioId: req.user.id, detalle: cancha });
  res.status(201).json(cancha);
});

router.put('/:id', ESCRITURA, async (req, res) => {
  const id = v.entero(req.params.id, 'id');
  const nombre = v.texto(req.body.nombre, 'nombre', { min: 3, max: 60 });
  const deporte = v.opcion(req.body.deporte, 'deporte', DEPORTES);
  const tarifa = v.numero(req.body.tarifa_hora, 'tarifa_hora', { min: 1, max: 5000 });
  const r = await query(
    `UPDATE canchas SET nombre = $1, deporte = $2, tarifa_hora = $3
      WHERE id = $4 AND organizacion_id = $5
      RETURNING id, nombre, deporte, tarifa_hora, activa`,
    [nombre, deporte, tarifa, id, req.orgId]);
  if (!r.rowCount) return res.status(404).json({ error: 'Cancha no encontrada' });
  await registrarEvento({ orgId: req.orgId, canchaId: id, tipo: 'CANCHA_MODIFICADA', usuarioId: req.user.id, detalle: r.rows[0] });
  res.json(r.rows[0]);
});

// Baja logica: se conserva el registro y su historial.
router.delete('/:id', ESCRITURA, async (req, res) => {
  const id = v.entero(req.params.id, 'id');
  const r = await query(
    `UPDATE canchas SET activa = false WHERE id = $1 AND organizacion_id = $2 RETURNING id`,
    [id, req.orgId]);
  if (!r.rowCount) return res.status(404).json({ error: 'Cancha no encontrada' });
  await registrarEvento({ orgId: req.orgId, canchaId: id, tipo: 'CANCHA_BAJA', usuarioId: req.user.id });
  res.status(204).end();
});

// Historial en DynamoDB: primero se confirma en PostgreSQL que la cancha es de la organizacion.
router.get('/:id/historial', async (req, res) => {
  const id = v.entero(req.params.id, 'id');
  const r = await query(`SELECT 1 FROM canchas WHERE id = $1 AND organizacion_id = $2`, [id, req.orgId]);
  if (!r.rowCount) return res.status(404).json({ error: 'Cancha no encontrada' });
  res.json(await historial(req.orgId, id));
});

module.exports = router;
