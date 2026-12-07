-- P07 / DAC: el propietario (canchaya_admin) concede y revoca acceso a una tabla de prueba.
-- Ejecutar como canchaya_admin, paso por paso, y probar con canchaya_app entre cada paso.
CREATE TABLE prueba_dac (id INT, nota TEXT);
INSERT INTO prueba_dac VALUES (1, 'dato de prueba DAC');

-- Paso 1: conceder
GRANT SELECT ON prueba_dac TO canchaya_app;
--   como canchaya_app:  SELECT * FROM prueba_dac;      -> funciona

-- Paso 2: revocar
-- REVOKE SELECT ON prueba_dac FROM canchaya_app;
--   como canchaya_app:  SELECT * FROM prueba_dac;      -> permission denied

-- Comprobacion extra: la cuenta de ejecucion no puede crear tablas
--   como canchaya_app:  CREATE TABLE intruso (x int);  -> permission denied for schema public
