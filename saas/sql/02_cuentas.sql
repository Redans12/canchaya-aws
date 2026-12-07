-- Cuentas separadas: canchaya_admin (migraciones, ya existe) y canchaya_app (ejecucion).
-- Uso en psql:  \set app_pass 'LA_CONTRASENA'   y luego   \i 02_cuentas.sql
CREATE ROLE canchaya_app LOGIN PASSWORD :'app_pass';

-- La cuenta de ejecucion puede conectarse y operar datos...
GRANT CONNECT ON DATABASE canchaya TO canchaya_app;
GRANT USAGE ON SCHEMA public TO canchaya_app;
GRANT SELECT ON organizaciones, usuarios TO canchaya_app;
GRANT SELECT, INSERT, UPDATE ON membresias, canchas, reservas TO canchaya_app;
GRANT USAGE ON ALL SEQUENCES IN SCHEMA public TO canchaya_app;

-- ...pero NO puede crear tablas ni borrar registros.
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
REVOKE CREATE ON SCHEMA public FROM canchaya_app;
