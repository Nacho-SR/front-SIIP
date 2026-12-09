# Operación

## Bandejas de Captura y filtros — 09/12/2026

GET `/api/v1/operacion/reportes?periodo=bandeja` devuelve, siempre limitados a la
dependencia de sesión, los reportes del periodo actual y todos los observados,
incluidos los de periodos anteriores. Pagina 50 por cursor; Captura completa sus
páginas antes de clasificar registros o habilitar el formulario. `periodo=actual`
conserva su contrato previo.

`periodo=anteriores` devuelve envíos anteriores en estado enviado/aprobado. Admite
`busqueda` (folio, clave o nombre; máximo 200 caracteres), `estado=enviado|aprobado`,
`desde=YYYY-MM` y `hasta=YYYY-MM`, relativos al inicio del periodo e inclusivos por
mes. Los filtros se aplican en SQL antes del límite/cursor; se combinan con los
reportes actuales de la bandeja y los mismos filtros de presentación. Búsqueda sin
acentos; `%`, `_` y barras invertidas son literales. Valores externos parametrizados.
Rangos invertidos o meses inválidos se rechazan antes de consultar el repositorio.

Por enviar incluye observados vigentes y vencidos; Envíos anteriores conserva los
que están en revisión o validados. Esta clasificación no concede captura tardía:
los vencidos/inactivos/sin asignación habilitada muestran motivo, valores e hilo en
solo lectura. Las comprobaciones de fecha, versión y autorización siguen vigentes.

## Observaciones e historial de Revisión — 09/12/2026

`observaciones` pertenece a Captura; `motivo_revision` pertenece a Revisión.
Observar o validar no actualiza el comentario de Captura. Reenviar limpia el motivo
vigente de Revisión, pero sus decisiones anteriores permanecen en la auditoría.

GET `/api/v1/operacion/reportes/:id/revisiones?cursor=ID` proyecta el hilo de
`auditoria_reportes`: enviar/reenviar de Captura y observar/aprobar de Revisión,
comentario de cada acción, fecha, autor y versiones revisada/resultante. Orden
descendente en API, 50 registros y cursor por ID; la interfaz ordena los mensajes
cronológicamente, con Captura a la derecha y Revisión a la izquierda. Captura solo
puede consultar envíos de su dependencia; Revisión tiene lectura global. No permite
Consulta/Administrador ni expone snapshots completos, fuentes o credenciales. El nombre
del autor se obtiene del catálogo actual de usuarios; si no existe, aparece su ID.
No genera decisiones nuevas ni requiere una migración.

Los envíos de Captura muestran sus valores iniciales y los reenvíos muestran los
cambios anterior/actual por variable, con código, descripción y unidad de la
metodología histórica. Las diferencias se calculan desde las dos versiones
auditadas, conservando cadenas decimales y comparando con Decimal: `50` y `50.00`
no se anuncian como cambios distintos. Si faltan snapshots numéricos se indica
comparación no disponible, sin sustituirlos por cifras actuales ni ceros. Un
reenvío solo de comentarios sigue apareciendo, con «Sin cambios en los valores».
La autorización se comprueba antes de leer la auditoría y se limita al reporte
solicitado: no se mezclan aportaciones de otras dependencias.

La bandeja de Seguimiento admite `estado=enviado|observado|aprobado|todos`, con
`enviado` como predeterminado. Permite volver a abrir expedientes resueltos para
consultar su historial sin habilitar nuevamente sus acciones. El cliente muestra
el historial bajo demanda, con paginación de 5/10/15 y reintento; una nueva decisión
actualiza el historial abierto sin mezclarla con el formulario de Captura.

## Cuatro pendientes integrados — 08/12/2026

Acumulación con intervalo/bloque y modo por entrada; consolidación entre dependencias por suma o rectificación de duplicados con evidencia de Revisión; antecedentes iniciales autorizados de variables/resultados; cierres idempotentes y justificación PDF privada versionada que conserva el gris. SQL 015 probado y aplicado con autorización solo en SIIP local/public, sin cambiar cifras ni configuraciones previas. R2 no tiene bucket todavía; la carga real queda deshabilitada, sin respaldo local alternativo. [Guía, reglas, permisos, preparación de R2 y evidencia](../../../../Documentacion/operacion-completa-2026-12-08.md). Este corte sustituye esos bloqueos técnicos en los apartados históricos siguientes.

Rutas nuevas: `/administracion/indicadores/:id/antecedentes`; `/operacion/cierres`, `/cierres/:id/recepcion`, `/recepciones/:id/documentos`, `/documentos/:id`; `/operacion/indicadores/:indicadorId/periodos/:periodoInicio/variables/:variableId/evidencias` y `/conciliacion`; `/operacion/evidencias/:id/archivo`. Los prefijos completos son `/api/v1`; todos requieren sesión, escrituras exigen Origin/CSRF, y cada ruta restringe roles/objetos. Consulta solo recibe existencia de justificación en la proyección de gris de `/operacion/resultados`.

## Ampliación operativa — 08/12/2026

Siete cálculos y cuatro semáforos conectados a aportaciones y publicación conjunta. SQL 014 conserva las fuentes automáticas en cada envío y resultado; SQL 013 aporta las referencias. Resolver referencias vigentes al inicio y antecedentes aprobados/historia contigua antes del primer envío, conservarlos para las demás aportaciones/reenvíos y no recalcular publicaciones. GET `/api/v1/operacion/indicadores/:indicadorId/periodos/:periodoInicio/fuentes` permite a Captura consultar fuentes en solo lectura de periodos ya iniciados y con asignación propia; las entradas históricas ajenas se reservan para Revisión. La previsualización de Revisión incluye las fuentes completas. Solo se piden las entradas periódicas que utiliza el cálculo. Sin historia: causa explícita o vía de meta si aplica; no gris inferido. Fuentes históricas antiguas faltantes no se rellenan con valores actuales.

SQL 014 probado en esquemas aislados eliminados y aplicado con autorización solo en SIIP local/public; no tocó datos existentes. El lote posterior, cargado por API, sí añadió datos ficticios auditados. La integración no incluye acumulación, consolidación, antecedentes iniciales administrativos ni evaluación sin aportaciones. Detalle y escenarios: `Documentacion/ampliacion-pruebas-indicadores-2026-12-08.md`.

Los apartados fechados siguientes conservan el corte anterior de compatibilidad.

## Corrección de compatibilidad de tona-front — 04/12/2026

SQL 011 y 012 probados y aplicados con autorización expresa el 04/12/2026 solo
en SIIP local, localhost:5432/public. Tablas nuevas vacías; cuentas y configuración
conservadas, esquema temporal eliminado. Otros entornos requieren su propia
comprobación y autorización; una rama de Git no aísla la base.

| Ruta bajo `/api/v1` | Perfil | Contrato |
|---|---|---|
| GET `/captura/indicadores` | Captura | Asignaciones propias, incluidas fichas en preparación; calendario del servidor. |
| POST `/operacion/reportes` | Captura | `indicadorId`, `periodoInicio`, `version` (0 para nuevo), `valores` por ID y `observaciones`. Exactamente las variables propias del contexto congelado. |
| GET `/operacion/reportes` | Captura | `periodo=actual` (predeterminado) o `anteriores`; anteriores usa `cursor`, 50 filas y `siguienteCursor`. Solo envíos de su dependencia. |
| GET `/operacion/seguimiento/reportes` | Revisión | Pendientes enviados, cursor descendente por ID, 50 filas y `siguienteCursor`. |
| GET `/operacion/seguimiento/reportes/:id` | Revisión | Envío, versión, observaciones y permisos de acción calculados por el servidor. |
| GET `/operacion/seguimiento/reportes/:id/previsualizacion` | Revisión | Cálculo conjunto sin publicación, todas las aportaciones y `versionesConjunto` (`id: versión`). |
| POST `/operacion/seguimiento/reportes/:id/revision` | Revisión | `version`, `decision` aprobar/observar, `motivo`; aprobar exige `versionesConjunto` de la previsualización. |
| GET `/operacion/resultados?corte=YYYY-MM` | Los cuatro | Último periodo natural completo de cada frecuencia al corte cerrado. Captura solo indicadores asignados; otros perfiles, global. Sin insumos internos. |

Las escrituras mantienen sesión, Origin/CSRF y límites de tamaño del servidor.
Identificadores y filtros se validan; los valores externos usan parámetros SQL.
No existe endpoint de semáforo con acceso separado: la previsualización autorizada
y la publicación reutilizan el mismo cálculo y la misma metodología.

### Calendario y decisiones

- Activación: siguiente periodo natural completo, DEC-045; nunca el actual.
- Captura y corrección de observados: desde el inicio hasta el último día
  incluido, fecha de PostgreSQL en America/Mexico_City. No captura futura/tardía.
- Validación/publicación: desde el inicio del periodo, al completar todas las aportaciones (DEC-057). Se permite observar
  un envío después del cierre, conservando cifras y motivo; su corrección queda
  bloqueada. El usuario confirmó este bloqueo el 04/12/2026 hasta definir
  autorización y plazo; no equivale a resolver las propuestas del cuestionario.
- Aprobación conjunta: todas las aportaciones requeridas deben estar enviadas,
  ser compatibles y conservar las versiones vistas por Revisión. Una transacción
  bloquea el indicador, comprueba, aprueba el conjunto, audita y publica una vez.
  No se aprueba primero una dependencia que después resulte imposible corregir.
- Observación: afecta solo la aportación indicada. Reenvío dentro de plazo con
  versión comprobada, conservando autor/fecha originales y la aportación ajena.
- Cada envío nuevo fija `metodologia_id`. Revisar un periodo no usa la activación
  vigente ni sustituye su metodología por la última guardada. SQL 012 no infiere
  contexto para registros anteriores: los que carezcan de vínculo quedan
  bloqueados para cálculo/validación hasta conciliación técnica documentada.
- Auditoría conserva snapshots completos anterior/nuevo de valores,
  observaciones, metodología, estado, versión, creación y revisión. Las rutas
  operativas no modifican ni borran esos eventos. No reconstruye historia perdida
  antes de estas correcciones ni implementa corrección de publicaciones.

### Alcance compatible y pendientes

Se opera la vía ya activable: porcentaje parte/total, dos conteos enteros de la
misma unidad, resultado %, ascendente y no acumulable; regla heredada o bandas
configurables compatibles, incluidos límites abiertos/cerrados. Se reutilizan las
validaciones y simuladores existentes; denominador cero conserva valor/color null
y su motivo. Otras reglas se configuran/simulan pero no operan sin integración.

Siguen pendientes cierre persistido en gris, justificación PDF, antecedentes y
referencias automáticas, cálculos no compatibles y corrección de publicaciones.
Ausencia de publicación no se presenta como gris, rojo ni cero. No se habilitan
cifras tardías, importación ni acceso de Consulta a expedientes internos.

Captura recupera sus cifras enviadas, observaciones, versión y motivo de revisión;
conserva texto sin enviar al actualizar y aísla los formularios por indicador y
periodo. No usa almacenamiento local. Los listados históricos se paginan; los
resultados consultan el corte solicitado, sin límite histórico arbitrario de 200.
Estadísticas y Análisis leen el mismo catálogo autorizado que Consulta.

### Preparación y verificación

`sql/012_versiones_reportes.sql` añade vínculo y versión sobre SQL 011, sin cargar
configuraciones ni modificar cuentas. Aplicar una sola vez, únicamente con
aprobación de la base concreta y después de la prueba aislada. No ejecutar
migraciones automáticamente al arrancar.

`test/reportes.test.mjs`: cálculo conjunto, calendarios, propiedad de variables,
configuración y contratos de entrada. `test/reportes.integration.test.mjs` usa
TEST_DATABASE_URL solo con autorización: esquema temporal aleatorio, migraciones,
cuentas e indicadores sintéticos, API real, concurrencia, rollback y eliminación
del esquema en finally. No modifica public. Las pruebas de frontend y de los
cuatro perfiles usan transporte inyectado y sesiones ficticias; no acreditan por
sí solas un despliegue ni una base real.

## Antecedente de la bandeja y calendario — 23/11/2026

Descripción histórica de solo lectura, sustituida por el alcance anterior.

## Bandeja propia de Captura — 23/11/2026

`GET /api/v1/captura/indicadores` requiere sesión y exclusivamente rol Captura.
La dependencia se obtiene de la cuenta vigente; no se aceptan parámetros de
consulta para elegir otra. Devuelve la dependencia activa y los indicadores con
al menos una variable asignada a ella, incluyendo únicamente sus propias variables.
Administrador, Revisión y Consulta no heredan este acceso.

La respuesta contiene clave/nombre, agrupación, familia, frecuencia, estado de
activación, inicio de la activación vigente y código/descripción/unidad/tipo de
cada variable propia. Las fichas inactivas asignadas se muestran en preparación;
una fecha futura de inicio no se interpreta como permiso de captura. Los datos
proceden de las tablas existentes, sin migraciones, importación ni escrituras.
Una dependencia sin asignaciones recibe una lista vacía. La respuesta no se cachea.

El frontend sustituye el formulario de ejemplo por esta bandeja de solo lectura,
con búsqueda, filtro temático, actualización y estados de carga/error/vacío.
No usa expedientes de sessionStorage ni el catálogo JSON como respaldo.

## Calendario natural de referencia — 23/11/2026

La misma respuesta añade `fechaServidor` (fecha local `YYYY-MM-DD`),
`zonaHoraria: 'America/Mexico_City'` y `periodoActual: {inicio, fin}` en cada
indicador. Los extremos son fechas inclusivas, sin hora. Una sola lectura del
reloj del servidor determina toda la respuesta; el navegador solo presenta las
fechas y no puede elegir el reloj ni la zona mediante parámetros.

`periodoNatural(fecha, frecuencia)` amplía el servicio existente de periodos.
Calcula el intervalo que contiene una fecha válida entre 1900 y 9999:

| Frecuencia | Intervalos naturales |
|---|---|
| Mensual | Primer día al último día del mismo mes. |
| Trimestral | Enero–marzo, abril–junio, julio–septiembre, octubre–diciembre. |
| Semestral | Enero–junio y julio–diciembre. |
| Anual | 1 de enero a 31 de diciembre. |

`siguientePeriodo` reutiliza ese cálculo, conservando la activación desde el
siguiente periodo completo. Febrero respeta años bisiestos, incluidos los siglos.
El fin incluye todo el último día local; los intervalos se calculan con fechas
UTC internas para no depender de la zona del proceso, después de obtener la
fecha local de México. No se fija un desplazamiento horario UTC constante.

La UI muestra fecha/zona de la consulta y el intervalo de cada indicador como
referencia. Se actualizan al cargar, recuperar foco o pulsar Actualizar asignaciones.
El periodo natural actual puede anteceder al inicio de aplicación: no es por sí
mismo un periodo exigible. No genera historia, atrasos, permisos de envío,
estados abiertos/cerrados ni semáforos, y no resuelve las preguntas metodológicas.

Envíos, observaciones, revisión, validación, publicación, calendario operativo y
reapertura siguen pendientes. Las operaciones que publican o corrigen resultados
deberán usar transacciones y conservar versiones anteriores. La consulta actual
de asignaciones no sustituye la autorización por indicador/periodo de esos flujos.

Verificación: pruebas de límites de las cuatro frecuencias, medianoche de México,
febrero/bisiestos, continuidad, rango y entradas inválidas; pruebas HTTP con sesiones
en memoria, dobles del repositorio y renderizado SSR del frontend. Se conserva
la comprobación de activación y permisos existentes. No se consultó PostgreSQL real. La revisión visual
en escritorio/móvil quedó pendiente porque el navegador integrado no alcanzó
localhost y Computer Use detuvo el acceso a Chrome al no poder verificar su URL.

Punto 4 (23/11/2026): `npm run test:integration` desde `siip-frontend` conecta el
cliente y la vista reales con Fastify/guards/repositorio reales mediante transporte
inyectado. Comprueba aislamiento de variables en un indicador compartido, cuatro
perfiles, intentos de imponer dependencia/rol, logout y cuenta/dependencia inactiva.
Sesiones y cuentas sintéticas; PostgreSQL sigue como doble. No amplía permisos ni
habilita API operativas. Ver alcance completo en `Documentacion/matriz-permisos.md`.

Verificación visual 04/12/2026: Captura, Revisión, Consulta y Administrador
a 1440/390 px con API y sesiones sintéticas. Sin desbordamiento de página; la
tabla administrativa conserva desplazamiento propio. Actualizar preservó cifras
y observaciones. Estadísticas/Análisis coinciden con el catálogo recibido.
Sin envíos, observaciones ni publicaciones reales desde el navegador.
