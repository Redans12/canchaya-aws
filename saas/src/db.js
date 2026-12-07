// Conexion a PostgreSQL con TLS verificado (certificado de la CA de RDS).
const fs = require('fs');
const { Pool } = require('pg');

let pool;

function initDb(cfg) {
  pool = new Pool({
    host: cfg.dbHost,
    database: cfg.dbName,
    user: cfg.dbUser,
    password: cfg.dbPassword,
    port: 5432,
    max: 10,
    ssl: {
      rejectUnauthorized: true,                  // valida el certificado
      ca: fs.readFileSync(cfg.caFile).toString() // CA oficial de RDS
    },
  });
  return pool;
}

// Todas las consultas son parametrizadas ($1, $2...): nunca se concatena texto del usuario.
function query(text, params) {
  return pool.query(text, params);
}

module.exports = { initDb, query };
