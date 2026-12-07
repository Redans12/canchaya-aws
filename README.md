# CanchaYa — SaaS seguro y aplicación PaaS en AWS

Práctica integradora de Infraestructura de Servicios (TecNM Morelia).

Este repositorio contiene dos aplicaciones independientes:

| Carpeta | Aplicación | Modelo de servicio |
|---|---|---|
| `saas/` | **CanchaYa**: reservas de canchas deportivas para varias organizaciones desde una misma URL | SaaS sobre IaaS (EC2) + S3, CloudFront, RDS y DynamoDB |
| `tarifa-eb/` | **Calculadora de tarifa** de renta de cancha (v1 y v2) | PaaS (AWS Elastic Beanstalk) |
| `infra/` | Comandos de AWS CLI para reproducir toda la infraestructura | — |

> No hay secretos en este repositorio. La contraseña maestra de RDS la administra Secrets Manager; la contraseña de la cuenta de ejecución y la llave de sesiones se generan al vuelo y se guardan en SSM Parameter Store como `SecureString`.

---

## 1. Propuesta del SaaS

- **Problema:** complejos deportivos que llevan sus canchas y reservas en libretas o mensajes, sin historial ni control de quién modifica qué.
- **Organizaciones de prueba:** *Complejo Deportivo Norte* (A) y *Club Deportivo Sur* (B).
- **Flujo principal:** el capturista registra canchas y reservas; el sistema evita choques de horario y guarda cada acción en el historial de la cancha; el lector consulta; el administrador gestiona miembros y roles.

### Roles (RBAC)

| Rol | Operaciones permitidas |
|---|---|
| `admin` | Gestiona miembros y roles de su organización; consulta y modifica sus registros |
| `capturista` | Crea y modifica canchas y reservas de su organización |
| `lector` | Solo consulta los registros de su organización |

### Usuarios de prueba (datos ficticios)

Contraseña de todos: `Demo2026!`

| Organización | Admin | Capturista | Lector |
|---|---|---|---|
| Complejo Deportivo Norte | admin@norte.test | capturista@norte.test | lector@norte.test |
| Club Deportivo Sur | admin@sur.test | capturista@sur.test | lector@sur.test |

---

## 2. Modelo de datos

### PostgreSQL (RDS) — datos transaccionales

```
organizaciones (id PK, nombre)
usuarios       (id PK, email UNIQUE, nombre, password_hash)
membresias     (usuario_id PK → usuarios, organizacion_id → organizaciones, rol)
canchas        (id PK, organizacion_id → organizaciones, nombre, deporte, tarifa_hora, activa)
reservas       (id PK, organizacion_id, cancha_id, cliente, inicio, fin, estado, creado_por → usuarios)
               FK (cancha_id, organizacion_id) → canchas(id, organizacion_id)
```

La llave foránea compuesta de `reservas` impide, a nivel de base de datos, que una reserva apunte a una cancha de otra organización. Esquema completo: [`saas/sql/01_esquema.sql`](saas/sql/01_esquema.sql).

### DynamoDB — historial de eventos

| Atributo | Tipo | Valor |
|---|---|---|
| `pk` (partición) | S | `ORG#<organizacion_id>#CANCHA#<cancha_id>` |
| `sk` (ordenamiento) | S | `<fecha ISO 8601>#<uuid>` |
| `tipo`, `usuarioId`, `fecha`, `detalle` | — | Datos del evento |

**Consulta que resuelve:** "historial de una cancha dentro de mi organización, del más reciente al más antiguo" → `Query pk = :pk` con `ScanIndexForward=false`. El servidor construye la clave con la organización del usuario autenticado; el cliente nunca la envía.

---

## 3. Arquitectura

```
                 HTTPS                      ┌──────────────────────────┐
 Usuario ───────────────► CloudFront ──────►│ S3 privado (estáticos)   │  OAC (SigV4)
                          (d...cloudfront)  └──────────────────────────┘
                               │ /api/*  (solo IPs de CloudFront, puerto 3000)
                               ▼
                    ┌─────────────────────┐   TLS verify-full   ┌──────────────────┐
                    │ EC2 Amazon Linux    │────────────────────►│ RDS PostgreSQL   │
                    │ usuario canchaya    │                     │ privada, cifrada │
                    │ systemd + journald  │                     └──────────────────┘
                    │ rol IAM mínimo      │──── PutItem/Query ──►  DynamoDB (KMS)
                    └─────────────────────┘──── GetParameter ──►  SSM Parameter Store

 Usuario (IP autorizada) ── HTTP ──► Elastic Beanstalk (instancia única) — calculadora v1/v2
```

---

## 4. Despliegue (AWS CloudShell, región us-east-2)

```bash
git clone https://github.com/Redans12/canchaya-aws.git && cd canchaya-aws

bash infra/01_red_datos_iam.sh        # SG, RDS, DynamoDB, rol IAM
aws rds wait db-instance-available --db-instance-identifier canchaya-db
bash infra/02_ec2_app.sh              # secretos SSM, bucket de artefactos, EC2
```

**Paso 3: migraciones.** Entrar a la EC2 con *Session Manager* (sin SSH) y ejecutar como root:

```bash
source /etc/canchaya.env
export PGSSLMODE=verify-full PGSSLROOTCERT=/opt/canchaya/certs/global-bundle.pem
APP_PASS=$(aws ssm get-parameter --name /canchaya/db_password --with-decryption \
  --query Parameter.Value --output text --region $AWS_REGION)
cd /opt/canchaya/app/sql
# Pide la contraseña maestra (obtenerla de Secrets Manager desde CloudShell)
psql "host=$DB_HOST dbname=canchaya user=canchaya_admin" -v app_pass="$APP_PASS" \
  -f 01_esquema.sql -f 02_cuentas.sql -f 03_datos_prueba.sql
systemctl start canchaya && curl -s localhost:3000/health
```

```bash
bash infra/03_s3_cloudfront.sh                 # estáticos + CloudFront con OAC
bash infra/04_elastic_beanstalk.sh <TU_IP>     # PaaS v1, acceso restringido a tu IP
bash infra/05_restaurar_v1_medir.sh v2         # publicar v2
bash infra/05_restaurar_v1_medir.sh v1         # restaurar v1 y medir el tiempo
```

**Limpieza al terminar:** `bash infra/99_limpieza.sh`

---

## 5. Controles de seguridad implementados

| Amenaza | Control | Dónde |
|---|---|---|
| Lectura cruzada entre organizaciones | Organización obtenida de la membresía en el servidor; todo `WHERE organizacion_id = $n`; 404 si el registro es ajeno | `saas/src/auth.js`, `saas/src/routes/*` |
| Escalamiento de rol | RBAC por ruta (`requireRole`) | `saas/src/auth.js` |
| Inyección SQL | Consultas parametrizadas + validación del lado servidor | `saas/src/db.js`, `saas/src/validate.js` |
| Fuerza bruta / abuso | Límite de 100 req/min por IP en la API y 5 intentos de login/min | `saas/src/server.js` |
| Exposición de PostgreSQL | Instancia privada; SG solo desde el SG de la app | `infra/01_red_datos_iam.sh` |
| Cuentas privilegiadas | `canchaya_admin` (migraciones) separada de `canchaya_app` (ejecución, sin CREATE ni DELETE) | `saas/sql/02_cuentas.sql` |
| Intercepción | TLS `verify-full` con la CA de RDS; HTTPS en CloudFront | `saas/src/db.js`, `infra/03_s3_cloudfront.sh` |
| Datos en reposo | RDS cifrada, DynamoDB con KMS, S3 con SSE | `infra/` |
| Permisos excesivos en DynamoDB | Política IAM solo `PutItem` y `Query` sobre la tabla | `infra/01_red_datos_iam.sh` |
| Acceso directo a S3 | Bloqueo de acceso público + política limitada a la distribución (OAC) | `infra/03_s3_cloudfront.sh` |
| Acceso administrativo a la VM | Sin puerto 22; Session Manager; IMDSv2 obligatorio | `infra/02_ec2_app.sh` |
| Privilegios del proceso | Servicio con usuario `canchaya` sin shell, `NoNewPrivileges`, `ProtectSystem=strict` | `saas/deploy/canchaya.service` |
| Secretos en el código | SSM Parameter Store (`SecureString`) y Secrets Manager | `saas/src/config.js` |
| Pérdida de datos | Respaldos automáticos de RDS + snapshot restaurado y verificado | — |
| Trazabilidad | Log JSON por petición (id, ruta, estado, sin secretos) + CloudTrail | `saas/src/server.js` |

---

## 6. API

| Método | Ruta | Roles |
|---|---|---|
| POST | `/api/auth/login` | público (con límite) |
| GET | `/api/me` | todos |
| GET | `/api/canchas`, `/api/canchas/:id`, `/api/canchas/:id/historial` | todos |
| POST / PUT / DELETE | `/api/canchas`, `/api/canchas/:id` | admin, capturista |
| GET | `/api/reservas` | todos |
| POST | `/api/reservas` · PUT `/api/reservas/:id/cancelar` | admin, capturista |
| GET / PUT | `/api/miembros`, `/api/miembros/:id/rol` | admin |

**Convención de errores:** `401` sin sesión, `403` rol sin permiso, `404` recurso inexistente **o de otra organización** (no se revela su existencia), `400` entrada inválida, `409` choque de horario.

---

## 7. Aplicación PaaS (Elastic Beanstalk)

- **v1:** total = horas × tarifa.
- **v2:** agrega un recargo nocturno del 20 % si la reserva inicia a las 19:00 o después.
- `/health` responde `200 {"status":"ok"}` sin revelar configuración.
- Caso de prueba: 2 h × $400 iniciando a las 20:00 → **v1 = $800.00**, **v2 = $960.00**.
