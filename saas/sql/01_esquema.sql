-- CanchaYa: esquema relacional. Lo ejecuta la cuenta de MIGRACIONES (canchaya_admin).
CREATE TABLE organizaciones (
  id      SERIAL PRIMARY KEY,
  nombre  VARCHAR(80) NOT NULL UNIQUE
);

CREATE TABLE usuarios (
  id             SERIAL PRIMARY KEY,
  email          VARCHAR(120) NOT NULL UNIQUE,
  nombre         VARCHAR(80)  NOT NULL,
  password_hash  VARCHAR(100) NOT NULL
);

-- Membresia: a que organizacion pertenece cada usuario y con que rol.
CREATE TABLE membresias (
  usuario_id       INT PRIMARY KEY REFERENCES usuarios(id),
  organizacion_id  INT NOT NULL REFERENCES organizaciones(id),
  rol              VARCHAR(20) NOT NULL CHECK (rol IN ('admin','capturista','lector'))
);

CREATE TABLE canchas (
  id               SERIAL PRIMARY KEY,
  organizacion_id  INT NOT NULL REFERENCES organizaciones(id),
  nombre           VARCHAR(60) NOT NULL,
  deporte          VARCHAR(20) NOT NULL CHECK (deporte IN ('futbol','basquetbol','voleibol','tenis','padel')),
  tarifa_hora      NUMERIC(8,2) NOT NULL CHECK (tarifa_hora > 0),
  activa           BOOLEAN NOT NULL DEFAULT true,
  UNIQUE (organizacion_id, nombre),
  UNIQUE (id, organizacion_id)
);

-- La llave foranea compuesta impide que una reserva apunte a una cancha de OTRA organizacion.
CREATE TABLE reservas (
  id               SERIAL PRIMARY KEY,
  organizacion_id  INT NOT NULL,
  cancha_id        INT NOT NULL,
  cliente          VARCHAR(80) NOT NULL,
  inicio           TIMESTAMPTZ NOT NULL,
  fin              TIMESTAMPTZ NOT NULL CHECK (fin > inicio),
  estado           VARCHAR(20) NOT NULL DEFAULT 'confirmada' CHECK (estado IN ('confirmada','cancelada')),
  creado_por       INT NOT NULL REFERENCES usuarios(id),
  FOREIGN KEY (cancha_id, organizacion_id) REFERENCES canchas(id, organizacion_id)
);

CREATE INDEX idx_canchas_org  ON canchas(organizacion_id);
CREATE INDEX idx_reservas_org ON reservas(organizacion_id, inicio);
