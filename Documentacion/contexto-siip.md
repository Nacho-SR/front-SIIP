# Contexto de trabajo — SIIP Salamanca

Actualización posterior del 08/12/2026: implementados los cuatro pendientes solicitados, con decisiones DEC-053–056 confirmadas por el usuario: acumulación por entrada/intervalo, consolidación por suma o rectificación documentada de duplicados, antecedentes iniciales administrativos y cierre gris con justificación PDF. SQL 015 probado en esquemas aislados eliminados y aplicado con autorización expresa solo en SIIP local localhost:5432/public. Se conservaron cuentas, fichas, cifras, metodologías y publicaciones. R2 privado preparado sin bucket ni archivos ficticios en public. Guía y límites en [operación completa](operacion-completa-2026-12-08.md); sustituye esos bloqueos técnicos generales en los cortes anteriores, sin resolver las demás decisiones del cliente.

Actualización técnica 08/12/2026: siete cálculos y cuatro semáforos conectados a Captura/Revisión/publicación, con referencias y antecedentes automáticos conservados por periodo (SQL 014 autorizado y aplicado solo en SIIP local). Lote de 56 casos ficticios, 46 activos y 10 bloqueados; 67 fichas previas intactas. Los pendientes del cliente, acumulación, consolidación y antecedentes iniciales documentados siguen abiertos. Ver [ampliación y evidencia](ampliacion-pruebas-indicadores-2026-12-08.md). Sustituye los bloqueos técnicos antiguos que se describen como antecedentes más abajo.

Avance técnico 30/11/2026: [configuración de cálculo y semáforo](configuracion-calculo-semaforo.md)
con selectores independientes, versiones preparadas y prueba conjunta. Amplía el
selector aritmético anterior; conserva activos y versiones antiguas. SQL 010
aplicado con autorización el 30/11/2026 solo en SIIP local, localhost:5432/public,
tras dos pruebas aisladas aprobadas y esquemas eliminados; sin cargar reglas ni
activar indicadores. Referencias/historia y otras
operaciones permanecen sin activación operativa. La conciliación del 24/11 sigue
vigente y no se aprueban sus pendientes por este avance.

**Corte de contexto:** 24 de noviembre de 2026; cuestionario parcialmente respondido y cotejado, con cambios de alcance pendientes de validación. Bandeja de Captura de solo lectura y avances técnicos del 23/11 conservados.
**Origen:** conversación de requisitos entre equipo desarrollador y ChatGPT, Word del consultor, Excel de fichas técnicas, diagrama ERD de draw.io.  
**Naturaleza:** resumen de trabajo; **no es transcripción literal completa de la conversación** ni evidencia de aprobación formal por parte del cliente.

## Respuestas recibidas y acuerdos en conciliación

La [matriz del cuestionario](conciliacion-respuestas-cuestionario.md) conserva las
103 preguntas: 66 con respuesta sustantiva y 37 sin respuesta de la autoridad.
G01 tiene respuesta en cuatro párrafos aunque su encabezado esté vacío. Las 63
fichas I no están autorizadas; el prellenado de Menús de las secciones 8/9 es
documental. Identidad/fecha de quien responde y autorización final siguen vacías.

Son compatibles con acuerdos anteriores R04 (siguiente periodo completo), R06–R12,
T01–T03/T06/T08 y otras respuestas detalladas en la matriz; compatible no significa
aprobación institucional ni implementación. T04 no aporta colores para secuencias
mixtas y T05 no aclara si basta haber cumplido la meta alguna vez. No dar por
resueltos esos casos ni la precisión de G04/G05.

Los 12 temas CR-01–CR-12 requieren conciliar cifras tardías, edición de metodología,
referencias/recálculo, rangos/redondeo, fechas iniciales, aportante de justificación,
ZIP/límites, acceso a documentos, retención, gris, retiro del semáforo temático e
histórico. E05–E07 descartan expresamente el semáforo temático: P-01/P-10 quedan
condicionados a validar ese retiro, no solo a definir cobertura. R05, G11/H06,
E02/E03/E09 también contradicen acuerdos o respuestas anteriores. No sustituir DEC
por inferencia ni desarrollar los flujos afectados eligiendo una alternativa.

Las secciones operativas siguientes conservan acuerdos previos del equipo; deben
leerse junto con esta conciliación antes de usarlas como especificación. No se
han cambiado backend/frontend, contratos, BD, archivos originales ni permisos.

## 1. Objetivo
Sistema Integrado de Indicadores de Planeación de Salamanca, Guanajuato: administrar indicadores municipales y sus fichas, capturar variables/evidencias por periodo, revisar y validar, calcular resultados y semáforos, conservar historia y consultar información publicada.

Punto 2 del 24/11/2026: Administración reúne la preparación en la pantalla de
activación existente. Cada indicador ofrece Ver preparación; muestra variables,
responsables y su disponibilidad, metodología guardada y comienzo registrado o
pendiente de elegir. Reutiliza tres GET protegidos, sin consultar requisitos en
lote ni añadir backend/SQL. Mantiene la decisión de activación en el servidor y
la confirmación explícita existente; no convierte ficha documental en aprobación.
Historial aplicado y versión guardada se distinguen. Pruebas automatizadas y
compilación realizadas; sin BD real ni revisión visual. [Alcance](preparacion-indicadores.md).

Punto 1 del 24/11/2026: Consulta obtiene fichas documentales reales por API y
PostgreSQL, con catálogo global para Consulta/Revisión/Administrador y limitado
a indicadores asignados a la dependencia vigente de Captura. Incluye fichas
inactivas identificadas. Sustituye JSON y resultados locales solo en Consulta;
la ficha amplía base/meta/horizonte y semaforización como textos documentales.
Sin publicaciones operativas, muestra valor/color/versiones vacíos, sin gris
inferido ni índice temático; corte/semáforo están deshabilitados. No sincroniza
anexos ni modifica BD o permisos de documentos. Compilación y pruebas con dobles
e integración aprobadas; pendiente BD real y revisión visual por bloqueo de
acceso local/Computer Use. [Contrato y límites](consulta-indicadores.md).

Avance técnico del 23/11/2026: Captura consulta sus asignaciones persistidas por
`GET /api/v1/captura/indicadores`, con dependencia de la sesión, únicamente sus
variables, frecuencia e inicio de activación vigente. Muestra fichas asignadas
inactivas como preparación; no concede captura por mostrar una asignación.
Sustituye el formulario de ejemplo, sin escrituras ni nuevas tablas. Envíos,
evidencias, calendario operativo y cálculo siguen pendientes. Ver contrato y
límites de comprobación en `siip-backend/src/modules/operacion/README.md`.

Punto 2, 23/11/2026: el servicio compartido calcula inicio/fin inclusivos del
periodo natural mensual, trimestral, semestral o anual. La bandeja recibe la fecha
del servidor en America/Mexico_City y muestra el intervalo de referencia de cada
indicador; el navegador no determina fechas de negocio. Se conserva el siguiente
periodo completo para activar. Esto no implementa exigibilidad, cierres ni grises.

Punto 3, 23/11/2026: funciones matemáticas puras en el backend para cociente con
factor, variación, complemento y crecimiento real con inflación. Entradas decimales
explícitas y resultado numérico o causa matemática; sin semáforo, BD ni resolución
de referencias. El simulador de parte/total reutiliza el cociente y conserva sus
colores/contrato. No amplía las metodologías seleccionables ni la activación.

Punto 4, 23/11/2026: añadida suite de integración cliente/frontend–Fastify para
los cuatro perfiles y el aislamiento de variables de dos dependencias de un
indicador compartido. Incluye URL directa, consultas/escrituras administrativas
denegadas, alteración de rol/dependencia y revocación. Usa sesiones sintéticas y
doble de PostgreSQL; no acredita BD real ni navegador. No requirió modificar los
permisos de producción. Alcance y reproducción en `matriz-permisos.md`.

Limpieza y revisión SQL, 23/11/2026: retirados restos sin referencias de la plantilla
Vite/Vue, tipos/corrección local de Captura y cuatro dependencias no usadas.
Compilación backend comprueba locales/parámetros sin uso. Los 85 módulos TS/Vue/JSON
restantes tienen referencias desde las aplicaciones o sus CLI; esto no descarta
por sí solo ramas o exports preparados aún sin uso operativo. Se conservan
migraciones, herramientas técnicas y prototipos que sí tienen consumidores.
No se hallaron entradas externas interpoladas al SQL en los repositorios revisados;
cinco pruebas nuevas comprueban parámetros y rechazo de IDs SQL. Se usan dobles:
no se consultó la BD real ni se afirma una auditoría de infraestructura desplegada.

## 2. Fuentes originales del proyecto
Buscar dentro del repositorio (los archivos pueden estar en distintas subcarpetas):
- `05 Arquitectura del sistema.docx` — consultor, documento funcional de ~80 páginas; no equivale a especificación técnica terminada. Contiene comentarios de revisión del equipo.
- `Anexo 3_4 SIIP Sist.xlsx` — fuente indicada por el usuario el 20/11/2026 para repetir la conciliación: hoja `IPSM`, 63 indicadores y 36 columnas. Su SHA-256 y cambios están en decisiones-siip.md. `(2).xlsx` se conserva como antecedente y origen de la carga de DEC-046; esa BD no se ha actualizado automáticamente con la nueva fuente.
- `Diagrama 2drawio.html` — modelo ERD inicial, editable en diagrams.net, **borrador**, no contrato definitivo.
- `SIIP_01_Alcance_MVP_borrador_v0_2.docx` y `SIIP_Registro_de_Decisiones_v0_2.docx` — versiones actualizadas de acuerdos y pendientes (copias incorporadas en este paquete).
- `alcance-mvp.md` — actualización de trabajo v0.3 del 23/10/2026, con acuerdos posteriores al Word y bitácora de diferencias para revisión.
- `modelo-datos-mvp-borrador.md` — propuesta PostgreSQL v0.1 con 13 entidades, tipos, relaciones y restricciones; todavía no aprobada.
- `arquitectura-tecnologica.md` — referencia técnica del 27/10/2026: stack vigente, entornos, credenciales, migraciones futuras, respaldos, portabilidad y criterios de hosting. Distingue acuerdos de propuestas.

Usa datos y fórmulas reales del Excel al diseñar el esquema. No conviertas automáticamente en MVP todas las capacidades imaginadas en el Word.

## 3. Indicadores y estructura
- 63 indicadores, 8 agrupaciones, 54 familias en Excel. Cada indicador pertenece exactamente a una familia; cada familia a una sola agrupación.
- 6 indicadores mensuales, 35 trimestrales, 16 semestrales, 6 anuales.
- 24 acumulables, 39 no acumulables.
- 55 fichas con desagregación municipal de origen y 8 rotuladas «Colonia». En el MVP todas las capturas finales son **municipales**; el capturista prepara previamente las operaciones por colonia y adjunta el detalle como evidencia cuando aplique.
- 3 indicadores aparecen multidependencia en las columnas auxiliares del Excel. Varias dependencias pueden aportar **variables distintas** del mismo indicador; en MVP **no** habrá varias dependencias aportando a una sola variable.
- Hay 26 denominaciones de responsables, no necesariamente 26 dependencias únicas; requieren normalización.
- Verificado en el anexo local de 63 fichas: 6 metas y 55 líneas base vacías o «Por definir». Sustituye el conteo previo de 8 y 59; los valores cero son datos válidos.
- Algunos algoritmos / semáforos usan tendencias o varios periodos, por lo que hay casos de valor validado publicable **sin color**.
- Revisión repetida de la nueva fuente: 117 entradas; seis grupos de cálculo (incluye crecimiento real con inflación), cuatro familias de semaforización; 25 fichas con tendencia o meta y 29 con antecedentes. Es clasificación documental, sin implementación operativa. Predial ya incluye inflación, presupuesto dice Ascendente, MiPyMEs es Acumulable con tendencia/meta, panteones No acumulable y vida útil se define en años. Detalles por conciliar en pendientes-siip.md.

## 4. Operación confirmada
### Roles
- **Consulta (DEC-038):** múltiples cuentas sin dependencia, lectura global de fichas, resultados publicados y estadísticas. No captura, revisa, valida ni administra; sin acceso automático a insumos/PDF internos o exportaciones. Alta por Administrador.
- **Captura:** un capturista por dependencia previsto para MVP; ingresa datos completos y válidos, responde observaciones y consulta resultados e históricos exclusivamente de indicadores relacionados con su dependencia.
- **Revisión:** pertenece a una dependencia obligatoria y activa (DEC-037, 04/11/2026); revisa, emite observaciones, valida y puede consultar todos los indicadores y generar reportes. La pertenencia no limita su consulta global. Revisar y validar son acciones distintas, aunque del mismo rol.
- **Administrador:** gestiona cuentas, dependencias, familias, indicadores, variables, asignaciones, catálogos delimitados, reaperturas justificadas, historial y supervisión. No reemplaza el flujo ordinario de revisión/validación. No habrá importación (DEC-023).

### Capturas, revisión, histórico
- No existen borradores: se registra una captura únicamente cuando todos los campos obligatorios están completos y son válidos.
- DEC-032 (30/10/2026): cada dependencia envía sus variables y Revisión valida el conjunto cuando todas las aportaciones requeridas estén revisadas. En reapertura solo se reenvía la parte necesaria; el mecanismo de referencias a lo no modificado es propuesta técnica pendiente de adaptar/aprobar en el modelo.
- DEC-033: periodos calendario naturales, captura desde registro con dependencia asignada y validación/publicación solo al cierre o después. DEC-039 sustituye la captura tardía: cierre al fin del periodo, gris por faltantes/incompletos y reapertura solo para PDF de justificación sin quitar el gris. Envíos completos conservan revisión y validación posterior al cierre.
- Señalización preventiva siete días antes del fin del periodo y gris por incumplimiento al terminar, según DEC-039. Zona America/Mexico_City. Alta trimestral el 10 de febrero: primer corte el 31 de marzo. Se mantienen mensual, trimestral, semestral y anual; bimestral fue solo ejemplo. Falta definir cobertura de datos del primer periodo de alta intermedia y autorización de periodos previos.
- El hilo de observaciones por indicador + periodo + ciclo se cierra al validar, pero se conserva con autor, rol, fecha, acción y comentario. Reapertura crea otro ciclo; no borra anteriores.
- Resultado validado se publica automáticamente. El último publicado continúa visible cuando el administrador lo reabre; al validarse la corrección, se reemplaza la versión publicada y se conserva la anterior para auditoría.
- Vista Consulta siempre autenticada y filtrada por permisos.

### Reglas y metas
- Fórmula original del indicador persistida como dato de ficha técnica, no necesariamente ejecutada como texto arbitrario. Backend solo necesita operaciones comprobadas contra casos reales.
- DEC-052 restringe DEC-030/031: no se permitirá modificar la metodología de un indicador activo; otra alta será independiente, sin relación de sustitución ni traslado automático de historial. Se conservan configuración e historia del anterior y no se recalculan publicaciones. Sigue pendiente el alcance sobre agregados temáticos bajo demanda (P-13).
- DEC-047/048: cultura compara el mismo semestre del año anterior. En las fichas de tendencia se conserva la regla escrita: verde por meta en su propia unidad o dos incrementos consecutivos. No completar secuencias mixtas por aproximación ni saltar periodos faltantes; historia insuficiente conserva la vía por meta si aplica.
- DEC-049/050: Administrador registra y autoriza referencias y antecedentes iniciales documentados. Referencias aplicables al inicio del periodo, en solo lectura para Captura y conservadas con su versión. Valores numéricos validados sin color pueden construir historia. Fuentes/cifras concretas y soporte operativo aún pendientes; sin importador ni publicaciones ficticias.
- DEC-051: reglas nuevas pueden documentarse en fichas inactivas; activar solo combinaciones compatibles implementadas y probadas. Reutilización mediante configuración cuando el contrato lo permita; lógica diferente exige desarrollo y pruebas. No hay motor de expresiones arbitrarias.
- Metas porcentuales del Excel pueden aparecer como `1` en su valor interno aunque Excel renderice `100 %`. Interpretar **formato y unidad** del dato; NO aplicar una conversión global ingenua `si <=1 multiplicar por 100` sin comprobar la ficha.

## 5. Decisión DEC-013: mezcla de periodos por corte mensual
- Usuario elige mes/año; corte = último día del mes.
- Para cada indicador se identifica **su último periodo calendario completo y exigible** según frecuencia y fecha de corte.
- Solo contribuye al semáforo temático la **versión validada/publicada** de ese periodo esperado que tenga color calculable.
- Si falta ese periodo, aunque uno previo esté publicado, **no** se arrastra el anterior.
- Máximo 1 resultado por indicador por corte; no se suman, interpolan ni promedian valores para forzar igualdad entre frecuencias.
- DEC-033 confirma periodos naturales: para corte 30/sept/2026 y periodos exigibles, mensual sep/2026, trimestral jul–sep/2026, semestral ene–jun/2026 y anual ene–dic/2025. El alta determina desde cuándo se captura y el primer corte exigible; no desplaza los trimestres o años naturales.
- No evaluables: sin captura, pendiente, observados, sin valor validado o sin semáforo por falta de antecedente. No se tratan como rojos ni como cero.
- Mostrar cobertura (evaluables / universo aplicable) y periodo fuente individual. **Denominador exacto y umbral mínimo de cobertura no aprobados**.

## 6. Semáforo temático aprobado por el equipo (DEC-021)
Confirmado por el equipo el 22/10/2026: verdes=1, amarillos=0.5, rojos=0; índice=sumatoria de pesos/N evaluables. Umbrales: verde >=0.80; amarillo >=0.50 y <0.80; rojo <0.50. Si N=0, no existe índice ni color. Siguen pendientes el denominador de cobertura y las condiciones para mostrar color con cobertura parcial o N pequeño; la aprobación de pesos y umbrales no resuelve esos puntos.

### Acuerdos posteriores a la revisión inicial
- DEC-022: los cortes históricos consultan las publicaciones actuales de los periodos esperados, sin reconstrucción de lo conocido entonces y sin arrastre de otros periodos.
- DEC-023: no habrá importación; reportes y notificaciones siguen en alcance.
- DEC-024 y DEC-041: evidencias en PDF en Cloudflare R2; sustituye Supabase Storage de DEC-034. Límites, conservación y mecanismo final de descarga siguen por definir; se recomienda bucket privado y acceso por API SIIP.
- DEC-025: conservar valores utilizados y configuración aplicada. Variables fijas y sus vigencias aún por definir; no asumir reutilización automática. DEC-030 descarta recalcular publicaciones por cambios de regla, sin resolver la selección de vigencias de variables fijas.
- El cliente entregará responsables por variable. Se puede modelar la estructura antes de contar con esas asignaciones.
- Conflicto pendiente con DEC-002: el auxiliar consolida las mismas variables entre dependencias en `SIIP.02.F13.002` y `SIIP.02.F16.002`. DEC-032 confirma envío por dependencia/validación conjunta; descomponer aportaciones como variables distintas sigue como propuesta y exige verificar solapamientos y universos. No habilitar sumas automáticas sin esa definición.
- Preparar calendario conforme a DEC-033, sin fijar fechas de alta ficticias ni decidir unilateralmente las precisiones abiertas.

## 7. Lineamientos técnicos
- Stack confirmado por el equipo: frontend Vue + TypeScript y backend Node.js + TypeScript (DEC-027), sustituyendo Laravel de DEC-026. Actualización del 30/10/2026, DEC-029: el backend ya tiene base Node.js 22/Fastify 5, `pg`/Drizzle instalados, validación de entorno y ruta de salud. DEC-035 añade módulos y código de autenticación Argon2id con cookie/CSRF y adaptador de sesiones PostgreSQL. El SQL mínimo de autenticación no se ha ejecutado desde este chat. Al 04/11/2026 el equipo confirma una BD vacía; DEC-036 añade script de administrador inicial, altas administrativas y SQL de auditoría. La conexión y aplicación de SQL siguen pendientes. Se verificó con dobles sintéticos, no con PostgreSQL real. No se ha conectado la BD ni aprobado o migrado el esquema. El frontend ya contiene Vue/TypeScript/Vite/Pinia.
- PostgreSQL se mantiene como motor propuesto (DEC-028); el esquema de 13 tablas no está aprobado. DEC-040 selecciona Hostinger VPS KVM 1 para frontend/API/PostgreSQL y sustituye la propuesta de Neon. No se han creado recursos ni se ha probado el VPS desde esta actualización.
- Solo la API necesita credenciales de BD durante la operación; migraciones y respaldos usan accesos técnicos separados. El antecedente Web Premium queda diferenciado del VPS KVM 1 seleccionado en DEC-040. Compatibilidad documental comprobada; contratación, región, configuración y despliegue pendientes. [Costos vigentes](infraestructura-hostinger-r2.md).
- [Arquitectura tecnológica](arquitectura-tecnologica.md): propone tres entornos, bases separadas, desarrollo remoto como modalidad de desarrollo, secretos protegidos, migraciones tras aprobación y recuperación comprobada. Detalles operativos, RPO/RTO y proveedor son propuestas, no decisiones funcionales del cliente.
- Modelo de datos mínimo: preferir ENUM simples frente a catálogos separados cuando no se necesite operar sobre registros de catálogo.
- Separar entidades indispensables de funciones accesorias. Incluye integridad, historial operacional, publicación y auditoría sin sobreingeniería.
- Las tablas que existían en el borrador al revisarlo: `usuarios`, `agrupacion_tematica`, `familias`, `indicadores`, `capturas`, `variables_indicadores`, `catalogo_variables`, `dependencia`, `indicador_dependencia`, `valores_variables_captura`. **Verificar contra la última versión local del ERD.**

## 8. Artefactos de desarrollo planeados
1) Alcance/MVP; 2) SRS con historias, RF/RNF y reglas; 3) flujos y matriz de permisos; 4) arquitectura/stack/Git/CI-CD; 5) ERD+diccionario SQL; 6) API OpenAPI; 7) UI/UX; 8) pruebas y aceptación; 9) despliegue/operación. Mantener registro de decisiones; no duplicar información innecesaria.

## 9. Trabajo actual

Actualización DEC-046 (20/11/2026): carga técnica del anexo solicitada y autorizada.
Se añadieron 63 fichas documentales inactivas en SIIP local, localhost:5432/public,
con auditoría del Administrador ID 1; total 67, conservando los cuatro ejemplos.
Prueba real aislada aprobada y esquema eliminado; repetición sin duplicados y
rollback completo verificados. Sin configuración/activación automática ni importación
UI/API. [Procedencia, formatos y comprobaciones](carga-anexo-indicadores.md).

DEC-046 (20/11/2026): preparada carga técnica de las 63 fichas originales del anexo,
inactivas, conservando fuente y datos anteriores. Prueba real y aplicación pendientes
de autorización concreta. No se configura ni activa el catálogo automáticamente.
[Estado](carga-anexo-indicadores.md).

Actualización DEC-045 (17/11/2026): el usuario solicita activación controlada y confirma
inicio como mínimo en el siguiente periodo natural completo. Se integra DEC-044
en develop y se prepara registro de activaciones, validaciones y bloqueo de la
activación genérica. SQL 008 aplicado con autorización expresa solo en SIIP local,
localhost:5432/public, tras dos integraciones reales aisladas aprobadas y esquemas
eliminados. Ejemplo 130 activado desde 01/12/2026 con metodología v2, 75/90 % y DGSM,
sin cambiar cuentas/responsables ni crear capturas/publicaciones.
[Estado y límites](activacion-indicadores.md).
Actualización 10/11/2026, DEC-043: vista administrativa de entradas y dependencias,
GET/PUT con versión y auditoría, solo para fichas inactivas. SQL 006 aplicado con
autorización expresa en SIIP local, localhost:5432/public; cuatro ejemplos ficticios
130–133 y ocho entradas N/D sin asignar. No implementa Captura ni el cálculo.
Integración real aislada aprobada. [Alcance y estado](variables-asignaciones.md).

Actualización 09/11/2026, DEC-042: alta/listado/consulta de fichas persistidas para
Administrador, siempre inactivas; sustituye la ficha demostrativa en localStorage.
SQL 005 aplicado con autorización expresa únicamente en SIIP local, localhost:5432/public,
con catálogos 8/54 y ninguna ficha ficticia en las tablas de trabajo. No implementa
variables operativas, periodos, cálculos ni publicación. Véase [alta-indicadores.md](alta-indicadores.md).

La revisión inicial del ERD y las fuentes está realizada. Se entrega el borrador PostgreSQL solicitado en `modelo-datos-mvp-borrador.md`, con 13 entidades, tipos, relaciones, restricciones y pendientes. `alcance-mvp.md` actualiza el MVP en Markdown y `decisiones-siip.md` registra PROP-BD-001..009 como recomendaciones por revisar. La propuesta de tablas, campos y flujo no está aprobada todavía; no se han modificado el ERD HTML, los Word ni el código, ni generado migraciones.

Detalle vigente de DEC-039: [cierre y justificación en flujos de negocio](flujos-negocio.md#cierre-y-justificación--dec-039-06112026). Cierre al terminar el periodo, gris por faltantes, continuidad de revisión de envíos completos y reapertura exclusivamente documental. Implementación operativa pendiente.
