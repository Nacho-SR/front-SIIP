# Backend SIIP

Consulta documental real (24/11/2026): `GET /api/v1/consulta/indicadores`, con
sesión y proyección propia de fichas. Consulta/Revisión/Administrador leen el
catálogo global; Captura solo indicadores asignados a su dependencia activa.
Incluye fichas inactivas identificadas, sin insumos internos, archivos ni
resultados del prototipo. Usa tablas existentes, sin migraciones nuevas.
[Contrato, pruebas y límites de comprobación](../Documentacion/consulta-indicadores.md).

Variables y dependencias (10/11/2026): GET/PUT
`/api/v1/administracion/indicadores/{id}/variables`, solo Administrador. Requiere SQL
006 en la base autorizada. Carga técnica local de cuatro ejemplos:
`npm run indicadores:cargar-prueba` (vista previa), con `-- --aplicar --actor=ID`
para confirmar la escritura. [Contrato y pruebas](../Documentacion/variables-asignaciones.md).

Alta persistente de indicadores (09/11/2026): POST/GET `/api/v1/administracion/indicadores`
y GET `/api/v1/administracion/indicadores/{id}` para Administrador. SQL 005 crea
las tres tablas del alcance documental y catálogos, sin ejecutarse al arrancar.
[Alcance, contrato y preparación de base](../Documentacion/alta-indicadores.md).

Estado de la integración visual, límites operativos y verificación del 09/11/2026: [informe](../Documentacion/verificacion-integracion-visual-2026-11-09.md).

Node.js 22, TypeScript y Fastify 5. Ejecuta los comandos desde `siip-backend`.

```powershell
npm ci
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
npm run dev
```

Si ya existe `.env`, consérvalo. No lo subas a Git.

La configuración valida `NODE_ENV`, `HOST`, `PORT`, `FRONTEND_ORIGIN`,
`DATABASE_URL` y `SESSION_SECRET`.
El origen debe ser HTTP(S) sin ruta ni barra final, por ejemplo `http://localhost:5173`.
Las variables del proceso tienen prioridad sobre `.env`.

`GET http://127.0.0.1:3000/api/v1/salud` devuelve `{"estado":"ok"}`.
La ruta solo comprueba que la API responde; no verifica PostgreSQL ni autenticación.

```powershell
npm run typecheck
npm test
npm run build
npm start
```

`src/app.ts` construye la aplicación y permite probarla sin abrir un puerto.
`src/server.ts` carga el entorno, abre el puerto y cierra la API con SIGINT/SIGTERM.
`src/env.ts` define la validación. En módulos NodeNext, los imports locales usan
extensión `.js` para que también funcionen después de compilar.

La base registra Helmet, CORS con credenciales para el origen configurado y un
límite inicial de 100 peticiones por IP por minuto. CORS no sustituye permisos ni
CSRF. El límite vive en memoria por proceso; habrá que coordinarlo si se despliegan
varias instancias y revisar `trustProxy` cuando se elija el proxy/hosting.

## Organización

```text
src/
  app.ts                  composición de módulos y manejo de errores
  server.ts               entorno, pool, arranque y cierre
  env.ts                  validación de configuración
  database/pool.ts        conexión PostgreSQL
  shared/http-error.ts    errores de aplicación
  modules/
    auth/
      auth.routes.ts      rutas y registro de seguridad en el ámbito API
      controllers/        traducción HTTP y gestión de la sesión
      services/           autenticación y consulta de cuenta vigente
      repositories/       consultas de usuarios y almacén PostgreSQL de sesiones
      schemas/            validación, tipos y respuestas públicas
      guards/             permisos por rol
    administracion/       altas auditadas de usuarios y dependencias
    indicadores/          responsabilidad documentada; implementación pendiente
    operacion/            responsabilidad documentada; implementación pendiente
    evaluacion/           responsabilidad documentada; implementación pendiente
sql/001_auth_propuesta.sql SQL de autenticación preparado, NO ejecutado
sql/002_auditoria_configuracion.sql bitácora transaccional de altas
sql/003_dependencia_revision.sql dependencia obligatoria para Revisión
sql/004_rol_consulta.sql añade el rol Consulta, preparado sin ejecutar
src/scripts/create-admin.ts bootstrap del primer administrador
docs/SIIP-auth.postman_collection.json recorrido importable en Postman
```

Los módulos nuevos se registran dentro del ámbito `/api/v1` en `app.ts`, después
de `registerAuth`. Ahí comparten sesión, control de Origin/CSRF para escrituras y
`api.requireSession`. Las rutas privadas
usan ese guard; para una acción de Revisión se añade `requireRoles('revision')`.
Administrador no hereda permisos de Captura/Revisión. Estos guards no sustituyen
los filtros y permisos por objeto/dependencia que deberá implementar cada módulo.
Salud queda fuera de ese ámbito: no consulta sesiones ni usuarios.

## Autenticación

| Método | Ruta | Resultado |
|---|---|---|
| GET | `/api/v1/auth/sesion` | Usuario actual o `null`, más `csrf_token`. |
| POST | `/api/v1/auth/sesion` | Verifica `{ "correo": "...", "password": "..." }`, rota sesión/CSRF y devuelve usuario. |
| DELETE | `/api/v1/auth/sesion` | Revoca sesión, expira cookie y devuelve 204. |

Antes del login hay que ejecutar GET, conservar su cookie y enviar su token en
`X-CSRF-Token`. POST y DELETE exigen también `Origin` igual a `FRONTEND_ORIGIN`.
El navegador usa `credentials: 'include'` o Axios `withCredentials: true`.
En desarrollo usa el mismo hostname para frontend/API (por ejemplo localhost),
evitando mezclar localhost con 127.0.0.1 al trabajar con cookies SameSite.

Se usa Argon2id y cookie `siip_session`, HttpOnly, SameSite=Lax, Path=/api/v1 y
Secure en producción/HTTPS. Identificadores bigint se devuelven como cadenas.
El rol/dependencia se releen de la cuenta: desactivar usuario/dependencia impide
el acceso. Un cambio de hash de contraseña invalida las sesiones anteriores por
huella HMAC; no se guardan contraseñas ni hashes Argon2 en la sesión.

Al cambiar el correo desde administración se invalidan todos los enlaces de
recuperación pendientes de esa cuenta, dentro de la misma transacción. Editar sin
cambiar el correo los conserva. El cambio de correo requiere la tabla preparada
por `sql/009_password_recovery.sql`; si falla la revocación, se revierte la edición.
El SQL no se aplica automáticamente y requiere autorización de la base concreta.
El alta, el administrador inicial y el restablecimiento comparten la política de
contraseñas de 15 a 1024 caracteres, sin recortar espacios.

Valor técnico inicial: vencimiento absoluto de 30 minutos, sin renovación por
consultas; `SESSION_TTL_MS` lo define. El login admite 5 intentos/IP/minuto, además
del límite global. Son valores iniciales para revisar antes de operación. Los
límites viven en memoria por proceso y requieren coordinación si hay varias
instancias. Antes de desplegar se debe configurar HTTPS y el proxy confiable.

Los errores usan `application/problem+json` y `Cache-Control: no-store`.
Credenciales inválidas/cuenta inactiva tienen respuesta genérica; 401 requiere
autenticación, 403 indica origen/CSRF/permiso y no significa cerrar una sesión válida.

## PostgreSQL y puesta en operación pendiente

Con `DATABASE_URL` vacío se puede arrancar y consultar salud; autenticación devuelve
503 `AUTENTICACION_NO_CONFIGURADA`. No existe fallback a sesiones en memoria. En
producción se requieren BD, secreto de al menos 32 caracteres y origen HTTPS.
Las conexiones remotas verifican certificados TLS; solo localhost permite conexión
sin TLS. No mezclar opciones SSL adicionales en la URL; `sslmode` se retira para
aplicar la política TLS del backend. Una CA privada requeriría configurar su
certificado explícitamente antes de usar ese proveedor.

Al 04/11/2026 el equipo dispone de una base PostgreSQL vacía; todavía falta configurar
la conexión local. **No se ejecutó SQL desde este chat**. Aplicar explícitamente y en
orden `sql/001_auth_propuesta.sql`, `sql/002_auditoria_configuracion.sql` y
`sql/003_dependencia_revision.sql` y `sql/004_rol_consulta.sql` en la base
de desarrollo autorizada (por ejemplo, desde el editor SQL de PostgreSQL).
El primero crea dependencias, usuarios y sesiones; el segundo, auditoría administrativa.
El tercero exige dependencia para Captura y Revisión (DEC-037). Si ya existen
revisores sin dependencia, asignarles la correcta antes de aplicar SQL 003; la
validación falla sin inventar asignaciones ni cambiar cuentas. El backend rechaza
el acceso de cuentas de Revisión sin dependencia o con dependencia inactiva.
La tabla técnica de sesiones guarda JSON, generación para actualización
atómica y vencimiento; evita recrear sesiones revocadas desde solicitudes obsoletas.
Las consultas iniciales usan `pg` parametrizado, incluido el compare-and-set; Drizzle
queda instalado para el esquema que se apruebe. No hay sincronización automática,
migración al arrancar, registros o contraseñas predeterminadas.

Después configurar `DATABASE_URL` en `.env` y crear la cuenta inicial con el script
de abajo. Aplicar SQL con credenciales de migración; el usuario de ejecución necesita
SELECT/INSERT en usuarios y dependencias, SELECT/INSERT/UPDATE/DELETE en sesiones,
INSERT en auditoria_configuracion y USAGE en las secuencias de altas. No necesita
crear esquema. El bootstrap usa un bloqueo asesor transaccional para serializar
intentos simultáneos mientras comprueba que no existe otro administrador.

El formato de `DATABASE_URL` es una URI PostgreSQL, por ejemplo:

```dotenv
DATABASE_URL="postgresql://USUARIO:CONTRASENA@localhost:5432/NOMBRE_BD"
```

Reemplaza los valores por el usuario de PostgreSQL, su contraseña y el nombre real
de la base; no son las credenciales del administrador de SIIP. No uses la dirección
HTTP de pgAdmin, Supabase o la API. Si la contraseña contiene caracteres reservados,
codifícalos dentro de la URI: por ejemplo `@` como `%40` y `#` como `%23`.
No usar credenciales de producción ni las del propietario como usuario diario.

shortcut: la limpieza de filas expiradas está documentada en el SQL pero aún no
programada; configurar la tarea antes de un despliegue persistente. Las sesiones
expiradas se rechazan aunque su fila todavía no se haya eliminado.

Las pruebas habituales usan cuentas y almacén en memoria solo como dobles de prueba. Cubren
HTTP, CSRF, rotación/revocación, expiración, permisos, validación, errores y contrato
del adaptador de persistencia. No verifican ejecución SQL ni conectividad PostgreSQL
real salvo que se configure explícitamente la prueba de integración de abajo.
No se implementaron subida PDF, registro público o recuperación de contraseña.

## Primer administrador

`npm run admin:create` crea únicamente el primer Administrador, sin dependencia,
con Argon2id y auditoría en la misma transacción. Si ya hay cualquier cuenta de
Administrador (incluso inactiva), falla sin cambiarla. No es un reset de contraseña.

Desde PowerShell, en `siip-backend`, con `.env` configurado y los cuatro SQL aplicados:

```powershell
$env:ADMIN_NOMBRE = Read-Host 'Nombre del administrador'
$env:ADMIN_CORREO = Read-Host 'Correo del administrador'
$siipPassword = Read-Host 'Contraseña (mínimo 15 caracteres)' -AsSecureString
try {
    $env:ADMIN_PASSWORD = [System.Net.NetworkCredential]::new('', $siipPassword).Password
    npm run admin:create
} finally {
    Remove-Item Env:ADMIN_PASSWORD -ErrorAction SilentlyContinue
    Remove-Item Env:ADMIN_NOMBRE -ErrorAction SilentlyContinue
    Remove-Item Env:ADMIN_CORREO -ErrorAction SilentlyContinue
    Remove-Variable siipPassword -ErrorAction SilentlyContinue
}
```

La contraseña se pide sin mostrarla y no queda escrita en el comando. El script
solo imprime el ID creado o un error sanitizado; no aplica SQL ni sobrescribe cuentas.

## Altas desde la API

Tras GET de bootstrap y POST de login del administrador, conservar cookie y usar
el CSRF NUEVO del login. Todas las altas exigen Origin autorizado, cookie, CSRF y
rol administrador vigente. Devuelven 201 con datos públicos, sin contraseña/hash.

`POST /api/v1/administracion/dependencias`:

```json
{ "clave": "CLAVE_REAL", "nombre": "Nombre de la dependencia" }
```

`POST /api/v1/administracion/usuarios` para Captura:

```json
{
  "nombre": "Nombre del capturista",
  "correo": "captura@example.test",
  "password": "ReemplazarPorUnaClavePrivada!",
  "rol": "captura",
  "dependencia_id": "ID_DEVUELTO_POR_EL_ALTA"
}
```

Para Revisión se usa el mismo endpoint, `rol: "revision"`, con `dependencia_id`
obligatoria, correspondiente a una dependencia activa, igual que para Captura.
La pertenencia de Revisión no limita su consulta global ni concede captura. La cuenta de Captura requiere dependencia activa
y solo puede existir una cuenta de Captura activa por dependencia. Los correos se
normalizan a minúsculas; duplicados responden 409. La contraseña inicial requiere
15–1024 caracteres; no se exige composición arbitraria. No se admite crear un
Administrador por HTTP ni imponer campos como `activo`, `creado_por` o hashes.

El alta y su evento en `auditoria_configuracion` son atómicos. Si falla la bitácora,
se revierte el alta. El bootstrap se registra con el ID del nuevo administrador
como actor inicial. Los valores de auditoría no incluyen contraseñas o hashes.

`GET /api/v1/administracion/dependencias` devuelve el catálogo completo de dependencias
activas como array, ordenado por nombre e ID, sin paginación. Exige sesión de
Administrador y permite poblar el selector de ambas altas. El frontend en
`/front-SIIP/administrador` permite crear dependencias y usuarios de Captura/Revisión/Consulta;
una dependencia recién creada queda seleccionada para el alta de usuario.

`GET /api/v1/administracion/usuarios` lista todas las cuentas persistidas, incluidas
las inactivas, solo para Administrador con sesión vigente. Responde un array sin
paginación, ordenado por nombre e ID, con los campos públicos del usuario más
`activo` y `dependencia_nombre` (nullable). Conserva el nombre de dependencias
inactivas. No incluye contraseñas, hashes ni datos de sesión; `Cache-Control: no-store`.
No habilita edición ni desactivación de cuentas.

Si el alta de Consulta devuelve `500`, comprueba que el tipo PostgreSQL `rol_usuario`
incluya `consulta`: el código actualizado no aplica migraciones automáticamente.
El archivo `sql/004_rol_consulta.sql` debe aplicarse y confirmarse en la base concreta
autorizada antes del alta. Un `409 CORREO_YA_REGISTRADO` es distinto: el correo ya
pertenece a una cuenta, incluso de otro rol o inactiva; no se sobrescribe.

## Probar el recorrido

Importa `docs/SIIP-auth.postman_collection.json`. Completa las variables locales
`adminCorreo`, `adminPassword`, `capturaPassword`, `revisionPassword` y `consultaPassword`; ajusta
`baseUrl`/`origin` al entorno. Las contraseñas están vacías en el archivo del repo.
Con la API arrancada, ejecuta las 18 solicitudes en orden: bootstrap, login admin,
alta de dependencia, altas de Captura/Revisión/Consulta y login/logout de los cuatro roles.
El cookie jar debe estar habilitado; la colección conserva CSRF y el ID de dependencia. Incluye el alta y la sesión de Consulta sin dependencia.
La dependencia DEMO es sintética y solo sirve para desarrollo. Para repetir el alta,
usa claves/correos nuevos; las cuentas existentes nunca se sobrescriben.

Para verificar también SQL y persistencia real, configura `TEST_DATABASE_URL` para
una base de pruebas separada y ejecuta `npm run test:integration`. La prueba crea
un esquema temporal con prefijo `siip_test_`, verifica su aislamiento, aplica los cuatro
SQL (dependencia para Revisión y rol Consulta incluidos), recorre las altas y auth,
comprueba auditoría y elimina únicamente ese esquema.
Necesita permisos técnicos de crear esquemas en esa base. Sin `TEST_DATABASE_URL`
se omite; nunca reutiliza automáticamente `DATABASE_URL` para escribir pruebas.

## Rol Consulta — DEC-038, 06/11/2026

Administrador puede crear múltiples cuentas `consulta`. No requieren dependencia ni una dependencia previa en el catálogo. Ejemplo de `POST /api/v1/administracion/usuarios`, con sesión administrativa, Origin y CSRF:

```json
{
  "nombre": "Usuario de Consulta",
  "correo": "consulta@example.test",
  "password": "ReemplazarPorUnaClavePrivada!",
  "rol": "consulta",
  "dependencia_id": null
}
```

Para Consulta, `dependencia_id` puede omitirse o ser null; un ID se rechaza. El alta conserva Argon2id, auditoría y validación de correo único. Auth acepta el rol sin dependencia. Los guards de Captura/Revisión/Administrador no lo incluyen. En la interfaz solo accede a Consulta y Estadísticas, actualmente prototipos. Las futuras consultas de negocio serán globales de lectura de fichas, resultados publicados y cumplimiento, sin expedientes o PDF internos por defecto.

SQL 004 extiende el ENUM existente y debe confirmarse antes de usar el rol. **No se aplica al arrancar.** Con autorización expresa se aplicó el 09/11/2026 únicamente en la base local `SIIP` de `localhost:5432` y se verificaron los cuatro valores del ENUM. No se crearon cuentas ni se cambiaron roles de cuentas existentes. Los SQL anteriores se conservan sin cambios. En otros entornos que ya aplicaron 001–003, comprobar y aplicar 004 solo en la base autorizada.

DEC-039 confirma cierre de captura, gris por faltantes y justificación exclusivamente PDF. Los módulos `indicadores`, `operacion` y `evaluacion` todavía no implementan ese flujo. Véase `../Documentacion/flujos-negocio.md` y los pendientes P-15/16.

## Bandeja propia de Captura (23/11/2026)

`GET /api/v1/captura/indicadores` requiere Captura y una dependencia activa.
Solo lee las asignaciones de la dependencia de la sesión, sus variables y el
inicio de activación vigente. No admite seleccionar otra dependencia ni escribir
capturas. Reutiliza las tablas existentes de SQL 001–008; no hay migración nueva.
Contrato, estados y límites de verificación en [Operación](src/modules/operacion/README.md).

## Funciones matemáticas separadas del semáforo (23/11/2026)

Punto 3 (23/11/2026): se prepararon funciones puras de cociente con factor,
variación, complemento y crecimiento real, sin semáforo ni acceso a BD. El
simulador de porcentaje reutiliza el cociente conservando su API y colores.
No habilita metodologías nuevas ni requiere SQL. Ver
[contratos y precisión técnica](src/modules/evaluacion/README.md).

## Limpieza y revisión SQL — 23/11/2026

Limpieza y revisión SQL del 23/11/2026: se retiraron `@fastify/multipart`,
`drizzle-orm` y `drizzle-kit`, sin uso en código/configuración/comandos. No cambia
el acceso PostgreSQL mediante `pg`. Los scripts SQL históricos y la carga técnica
de ejemplos se conservan porque siguen siendo herramientas de preparación.
Se activa `noUnusedLocals`/`noUnusedParameters` en TypeScript y se retira un import
sin uso. Los mensajes de bloqueo de variables/metodología activa ya no sugieren
un flujo de cambio que no está implementado; conservan código y estado HTTP.

No se encontraron entradas externas concatenadas al SQL en los repositorios
revisados. Autenticación, sesiones, recuperación, cuentas/dependencias,
clasificaciones, indicadores, variables, metodologías, activaciones y bandeja usan
valores parametrizados. Las columnas dinámicas de indicadores proceden únicamente
de `indicatorColumns`; las otras interpolaciones SQL son consultas constantes o
cláusulas de bloqueo elegidas por el backend, no nombres/campos enviados por HTTP.

`test/sql-seguridad.test.mjs` añade cinco pruebas: correo/ID/token, sesiones,
cuentas/dependencias/auditoría, alta/edición de indicadores y rechazo de IDs SQL
en la API. Usan valores con comillas, comentarios y sentencias SQL con repositorios
reales y dobles de `pg`: comprueban que viajen como parámetros y que campos de texto
legítimos con comillas no se alteren. No se ejecutan esas cadenas contra una BD.

Resultado: 116 pruebas de backend sin PostgreSQL, 70 de frontend y cuatro del
recorrido integrado aprobadas; ambas compilaciones aprobadas. La revisión de código
y los dobles no sustituyen una prueba de penetración o la verificación de permisos,
extensiones/procedimientos y configuración de una base desplegada. No se conectó
a la BD real, no se ejecutaron migraciones ni se actualizaron versiones de paquetes.

## Alojamiento seleccionado — 06/11/2026

DEC-040: frontend compilado, API Node.js y PostgreSQL en el mismo Hostinger VPS KVM 1. DEC-041: evidencias y justificaciones PDF en Cloudflare R2, sustituyendo Supabase Storage. Se conserva autenticación SIIP. [Arquitectura, costos y fuentes vigentes](../Documentacion/infraestructura-hostinger-r2.md). Selección documental, sin despliegue ni integración R2 realizados.

## Activación de indicadores (17/11/2026)

Desde Administración → Indicadores → Activar: comprobación de metodología y
asignaciones, fecha explícita desde el siguiente periodo completo y registro
histórico auditado. Se integran las rutas de metodología/variables de DEC-044
sin cambiar los CRUD actuales. Requiere SQL 007 y SQL 008 autorizado; no habilita
Captura ni publicaciones. Ver Documentacion/activacion-indicadores.md.

## Correcciones de Operación en tona-front (04/12/2026)

Captura propia, revisión y publicación conjunta usan SQL 011/012 y las versiones
conservadas por periodo; no se aplican automáticamente. Contratos, pruebas y
pendientes en [Operación](src/modules/operacion/README.md). El bloqueo del plazo
y las escrituras implementadas sustituyen las descripciones anteriores de vista
previa; gris persistido y justificación PDF siguen pendientes.
