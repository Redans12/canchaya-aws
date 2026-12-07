-- Datos ficticios. Contrasena de TODOS los usuarios de prueba: Demo2026!
INSERT INTO organizaciones (nombre) VALUES
  ('Complejo Deportivo Norte'),   -- id 1 (organizacion A)
  ('Club Deportivo Sur');         -- id 2 (organizacion B)

INSERT INTO usuarios (email, nombre, password_hash) VALUES
  ('admin@norte.test',      'Admin Norte',      '$2a$10$0NAgkgivxWBtr1AZ3TdPB.Oiv23c68zOtm2PZVInGX0IbGrb/Zn5i'),
  ('capturista@norte.test', 'Capturista Norte', '$2a$10$0NAgkgivxWBtr1AZ3TdPB.Oiv23c68zOtm2PZVInGX0IbGrb/Zn5i'),
  ('lector@norte.test',     'Lector Norte',     '$2a$10$0NAgkgivxWBtr1AZ3TdPB.Oiv23c68zOtm2PZVInGX0IbGrb/Zn5i'),
  ('admin@sur.test',        'Admin Sur',        '$2a$10$0NAgkgivxWBtr1AZ3TdPB.Oiv23c68zOtm2PZVInGX0IbGrb/Zn5i'),
  ('capturista@sur.test',   'Capturista Sur',   '$2a$10$0NAgkgivxWBtr1AZ3TdPB.Oiv23c68zOtm2PZVInGX0IbGrb/Zn5i'),
  ('lector@sur.test',       'Lector Sur',       '$2a$10$0NAgkgivxWBtr1AZ3TdPB.Oiv23c68zOtm2PZVInGX0IbGrb/Zn5i');

INSERT INTO membresias (usuario_id, organizacion_id, rol) VALUES
  (1, 1, 'admin'), (2, 1, 'capturista'), (3, 1, 'lector'),
  (4, 2, 'admin'), (5, 2, 'capturista'), (6, 2, 'lector');

INSERT INTO canchas (organizacion_id, nombre, deporte, tarifa_hora) VALUES
  (1, 'Cancha Futbol 7 Norte', 'futbol', 450),
  (1, 'Duela Basquet Norte',   'basquetbol', 300),
  (2, 'Cancha Padel Sur 1',    'padel', 380),
  (2, 'Cancha Tenis Sur',      'tenis', 250);
