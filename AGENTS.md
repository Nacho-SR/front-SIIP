# Reglas de trabajo — SIIP Salamanca

## Actualización operativa vigente — 08/12/2026

- Actualización expresa del usuario, 09/12/2026: permitir a Administrador editar código, descripción, unidad y tipo de dato de variables registradas en indicadores inactivos, con ID conservado, auditoría y control de versión. Sustituye la inmutabilidad original de DEC-043 para estas definiciones; los indicadores activos conservan su bloqueo. Volver a guardar cálculo/semáforo antes de activar para actualizar el contexto. Condición de acumulación es un selector Acumulable/No acumulable; vacío significa pendiente y no debe asumirse acumulable. Ver `Documentacion/variables-asignaciones.md`. Esta implementación no autoriza modificar automáticamente registros ni activar fichas.

- DEC-057, confirmada posteriormente por el usuario: Revisión puede validar/publicar un periodo ya iniciado en cuanto estén completas todas sus aportaciones; no espera al cierre. Sustituye las restricciones temporales de validación anteriores de DEC-009/033. Mantener validación conjunta, versiones, evidencia cuando corresponda y cierre de captura. El mecanismo `dev:demo` se retiró por solicitud expresa el 09/12/2026. DEC-058 añade calendario compartido y reversible solo por ficha marcada de prueba, con alta fija, fecha mínima y auditoría real; ver `Documentacion/calendario-indicadores-prueba.md` y el inventario `Documentacion/temporales-pruebas-produccion.md`. SQL 016 probado y aplicado con autorización solo en SIIP local/public; 123 fichas existentes permanecen sin marcar. Producción bloquea estas altas/calendarios y no arranca si hay fichas marcadas; limpiar también los datos QA heredados.

- El usuario solicitó implementar acumulación, consolidación, antecedentes iniciales y gris/PDF, y confirmó DEC-053–056 en este chat. Leer `Documentacion/operacion-completa-2026-12-08.md`: modo por entrada, intervalo separado de captura y bloque explícito; acumulado progresivo, sin saltar ausencias; suma sin solapamiento o duplicados descontados por Revisión con explicación/PDF, conservando originales; antecedentes iniciales de variables/resultados con prioridad del valor real; justificación propia de hasta 20 MiB, recepción administrativa, historial, sin cifras tardías ni quitar gris. Consulta no recibe PDF.
- SQL 015 probado en esquemas aislados eliminados y aplicado con autorización expresa únicamente en SIIP local localhost:5432/public. Conservadas las 12 cuentas, 123 fichas, 143 variables, 63 metodologías, 47 activaciones, 84 aportaciones, 65 publicaciones y auditorías 456/169. No se cargaron PDF ficticios en public. Los cierres automáticos usan la fecha normal de México y agregan únicamente metadatos de cumplimiento.
- No hay bucket R2 todavía. Cuatro campos opcionales vacíos en `.env.example`; sin almacenamiento local de reemplazo. No crear recursos ni subir PDF reales sin configurar el bucket privado. La rectificación requiere R2 configurado antes de activarse. Pruebas con almacenamiento simulado solo en esquemas aislados. Los apartados históricos que dicen que estos cuatro módulos no existen quedan sustituidos por esta actualización; las demás decisiones del cliente y las autorizaciones de otras bases siguen pendientes.

Este repositorio corresponde al **Sistema Integrado de Indicadores de Planeación (SIIP), Salamanca, Guanajuato**.

## Antes de actuar
- Conciliación del 24/11/2026: leer `Documentacion/conciliacion-respuestas-cuestionario.md` antes de cambiar requisitos de operación. El cuestionario recibido contiene 66 respuestas sustantivas, 37 preguntas sin responder y 63 fichas sin autorización individual. Autoría/fecha y autorización final siguen sin completar. Hay propuestas explícitas que contradicen acuerdos previos: cifras tardías (R05), actualización automática de antecedentes (G11/H06), ZIP/120 mb (E01), acceso de Consulta a documentos (E02), retención hasta siguiente periodo (E03), gris genérico (E09) y retiro del semáforo temático (E05–E07). No presentarlas como aprobadas ni ignorarlas al proponer trabajo; los flujos afectados requieren conciliación. Los complementos de Menús no son respuestas del cliente. El cotejo documental no autoriza por sí solo implementar esos cambios; los avances independientes solicitados expresamente conservan su propio alcance.
- Cuando la tarea sea el modelo de datos, lee `documentacion/contexto-siip.md`, `documentacion/decisiones-siip.md` y `documentacion/pendientes-siip.md`; consulta los documentos originales del cliente y el ERD del repositorio.
- Inspecciona primero la estructura real del repositorio; no supongas tecnologías, rutas ni tablas que no existan.
- Distingue en cada propuesta: **confirmado por el equipo**, **pendiente de cliente**, **recomendación técnica**, **fuera de MVP**. Una propuesta no equivale a una aprobación del cliente.
- No cambies decisiones confirmadas sin explicitar su impacto y obtener aprobación.

## Alcance y criterios
- MVP inicial: 63 indicadores, 8 agrupaciones temáticas, familias y PostgreSQL. Captura territorial **solo municipal**.
- Equipo: una persona de backend y una de frontend, nivel junior. Privilegia arquitectura y tablas mínimas, relaciones/constraints claras, migraciones comprensibles y código mantenible.
- Evita microservicios, event sourcing, CQRS, abstracciones innecesarias y motores de fórmulas arbitrarias salvo necesidad demostrada y aprobación.
- DEC-038 (06/11/2026): los roles exclusivos son **Captura**, **Revisión**, **Administrador** y **Consulta**; un usuario tiene un solo rol. Consulta permite varias cuentas sin dependencia para lectura global de fichas, resultados publicados y estadísticas. No concede captura, revisión, validación, administración ni acceso automático a expedientes/PDF internos. Revisar y validar siguen como acciones de Revisión.
- DEC-037 (04/11/2026): Captura y Revisión requieren una dependencia activa. La pertenencia de Revisión no restringe su consulta global ni concede captura; Administrador no hereda sus acciones. Las altas desde UI/API solo las realiza Administrador. SQL 003 preparado, no aplicado automáticamente; no inventar dependencia para cuentas existentes.
- La fórmula textual se conserva para la ficha técnica; la implementación del cálculo puede limitarse a los tipos reales soportados por los 63 indicadores.
- DEC-030/031: cambios de regla no recalculan publicaciones; una captura en revisión conserva su regla y atrasos/reaperturas usan la del periodo. No usar la regla actual como sustituto de una versión histórica faltante. Precisar la vigencia de cambios a mitad de periodo.
- DEC-032: envío por dependencia y validación conjunta; en reapertura solo se reenvía la aportación necesaria. DEC-054 precisa la consolidación: método por variable antes de activar, suma sin solapamiento o duplicados descontados por Revisión con evidencia. Renombrar entradas no resuelve solapamientos.
- DEC-033: periodos calendario naturales (mensual, trimestral, semestral y anual), captura desde alta con asignación, validación/publicación solo al cierre o después y zona America/Mexico_City. Alta trimestral el 10 de febrero: primer corte el 31 de marzo. No se añade bimestral. Cobertura de datos del primer periodo parcial y periodos previos siguen por definir.
- DEC-040 y DEC-041 (06/11/2026): frontend compilado, API Node.js y PostgreSQL en el mismo Hostinger VPS **KVM 1**; archivos/evidencias/justificaciones PDF en **Cloudflare R2**. Sustituye la propuesta de Neon y la dirección Supabase Storage de DEC-034. El usuario escribió «mvk1»; el nombre comercial comprobado es KVM 1. Costos y fuentes vigentes en Documentacion/infraestructura-hostinger-r2.md. Selección confirmada, sin contratación/despliegue acreditados. No crear recursos, aplicar SQL ni desplegar por este acuerdo documental.
- DEC-035: hay esqueleto modular y código de autenticación con SQL mínimo propuesto. Al 04/11/2026 el equipo tiene una BD vacía; DEC-036 añade script de administrador inicial y altas de Captura/Revisión/dependencias con auditoría. La conexión y aplicación explícita del SQL siguen pendientes; no se ejecuta SQL automáticamente. No afirmar pruebas de PostgreSQL real; no ejecutar el SQL ni migraciones sin nueva autorización.
- La evaluación temática usa **cortes mensuales con periodicidades mixtas**, decisión DEC-013.
- DEC-039 (06/11/2026, acuerdo con el director comunicado por el usuario) sustituye la captura tardía sin bloqueo de DEC-009/017: cierre al fin del periodo natural en America/Mexico_City, último día incluido. Faltantes/incompletos quedan en gris; envíos completos conservan revisión y pueden validarse después. Administrador reabre solo para adjuntar justificación PDF, sin completar datos ni quitar el gris. No hay borradores ni gris equivalente a rojo/cero. Distinguir de corregir publicaciones validadas (DEC-012/016). Correcciones de observaciones después del cierre requieren precisión del cliente.
- Consulta está implementado en auth/altas/UI. SQL 004 se aplicó con autorización expresa el 09/11/2026 únicamente en la base local `SIIP` de `localhost:5432`; se verificaron los cuatro valores de `rol_usuario`, sin modificar cuentas. No asumirlo aplicado en otros entornos. Cierre automático y justificación PDF son requisitos confirmados pero el módulo operativo aún no existe. No afirmar su funcionamiento ni ejecutar SQL sin autorización de la base concreta.
- Solo se publican resultados validados; reaperturas administrativas mantienen visible la última versión validada hasta sustituirla por otra validada.
- Deben existir reportes y notificaciones; sus detalles aún se definen. No habrá importación ni chat (ajuste de alcance confirmado por el equipo el 22/10/2026).

## Forma de colaborar
- Para análisis del esquema, primero produce diagnóstico y alternativas mínimas con pros/contras; **no modifiques código ni esquemas** hasta que la persona usuaria lo solicite explícitamente.
- Prioriza las tablas realmente necesarias para operación, relaciones, auditoría, versiones de resultados y restricciones de integridad; justifica cada tabla nueva.
- Si un cambio modifica requisitos o reglas, actualiza la documentación después de recibir aprobación.
- Nunca inventes respuestas del cliente ni presentes el documento del consultor como especificación definitiva.
- No ejecutes migraciones destructivas, no hagas deploy, no envíes cambios al remoto y no modifiques datos productivos sin autorización.
- Mantén secretos, contraseñas, tokens y archivos `.env` fuera del control de versiones.
- SQL: pasa valores externos mediante parámetros de `pg` (`$1`, `$2`, etc.). Los identificadores dinámicos solo pueden proceder de constantes/listas cerradas del backend; nunca de claves, nombres o fragmentos enviados por HTTP. Mantener `test/sql-seguridad.test.mjs` sin conectarlo a una BD real.

## Lote ficticio de pruebas — 08/12/2026

- Ampliación posterior solicitada y autorizada por el usuario: siete cálculos y
  cuatro semáforos operativos, referencias vigentes al inicio, antecedentes de
  entradas aprobadas e historia de resultados contigua, con fuentes conservadas
  desde el primer envío hasta la publicación. Captura solo recibe entradas
  periódicas usadas por la regla; no sustituye referencias ni antecedentes.
  Permanecen bloqueados acumulación/consolidación, fuentes históricas sin entrada
  periódica ni antecedente inicial soportado y evaluación sin aportaciones.
  SQL 014 probado en esquemas aislados eliminados y aplicado con autorización
  expresa solo en SIIP local localhost:5432/public, sin modificar datos previos.
  Después se amplió el lote por API: 56 casos QA (46 activos, 10 bloqueados), seis
  referencias/nueve versiones, 58 publicaciones nuevas y 69 aportaciones nuevas.
  Totales: 123 fichas, 143 variables, 63 metodologías, 47 activaciones, 84 reportes,
  65 publicaciones, 456 auditorías de configuración y 169 operativas. Las 67 fichas
  ajenas al lote, sus variables/metodologías/activaciones y las 12 cuentas se
  conservaron. El reloj simulado se limitó a procesos técnicos sin escucha; el
  servidor normal conserva fecha/cierre y bloquea cifras/cortes futuros o tardíos.
  Leer `Documentacion/ampliacion-pruebas-indicadores-2026-12-08.md`. No asumir otra
  base autorizada, datos oficiales, migración a otros entornos o deploy.

### Carga inicial (conservada como antecedente)

- A petición del usuario se crearon por los endpoints existentes, únicamente en
  SIIP local localhost:5432/public, 28 fichas SIIP.99.F99.001–028, 51 variables,
  cuatro dependencias QA8DIC26 y seis cuentas ficticias. Once indicadores activos
  desde enero de 2027; 17 conservan bloqueos de configuración/compatibilidad.
  Las 67 fichas previas quedaron intactas. No se añadió un importador ni código
  operativo para eludir restricciones.
- Prueba técnica con reloj simulado expresamente autorizada, solo para estos
  datos y dentro de un proceso aislado de la aplicación normal: 11 recorridos,
  15 envíos, siete publicaciones y 31 eventos de auditoría. No cambia el reloj
  del servidor normal ni habilita cifras tardías. Las dos referencias fijas
  ficticias son hipótesis del simulador; no existe su catálogo operativo.
  Leer Documentacion/pruebas-indicadores-2026-12-08.md para IDs, cuentas,
  asignaciones, fuentes, casos pendientes y límites de la prueba.

## Correcciones de compatibilidad en tona-front — 04/12/2026

- 08/12/2026: integración de `tona-front` conserva clasificación de variables y
  redacción institucional. Administración → Variables fijas registra referencias
  compartidas con valor decimal, fuente, vigencia, autorización de Administrador e
  historial inmutable por API; nuevas versiones con vigencia posterior, bloqueo y
  auditoría atómicos. No resuelve fuentes concretas del cliente ni integra aún su
  recuperación en cálculos: referencias/historia y tipos fija/calculada/consolidada
  conservan bloqueo operativo y nunca son captura manual. Metadatos de metas y
  umbral verde publicados salen de la metodología histórica; se conservan cierre,
  permisos, validación conjunta, snapshots y campos documentales de Consulta.
  SQL 013 probado en esquema aislado eliminado y aplicado con autorización expresa
  solo en SIIP local, localhost:5432/public. Datos existentes conservados: 95 fichas,
  61 variables, 33 metodologías, 12 activaciones, 8 dependencias, 15 reportes, 7
  resultados, 227 auditorías y total de 12 cuentas. Sin valores fijos cargados ni
  otras escrituras autorizadas. Leer `Documentacion/variables-fijas.md`.

- Se conserva DEC-045: activación desde siguiente periodo completo. Captura y
  correcciones solo dentro del periodo, último día incluido; validación después.
  El usuario confirmó mantener bloqueadas cifras observadas después del cierre
  hasta definir autorización/plazo. Motivo y envío original permanecen visibles.
- Reportes nuevos fijan metodología; aprobación conjunta transaccional con versiones
  de todas las aportaciones; auditoría conserva snapshots anterior/nuevo. Captura
  lee únicamente sus envíos y variables; resultados propios por asignación.
  Consulta/Estadísticas/Análisis usan catálogo autorizado. Listados paginados y
  resultados por corte cerrado, sin respaldo JSON/sessionStorage.
- SQL 011 y 012 probados y aplicados el 04/12/2026 con autorización del usuario
  solo en SIIP local, localhost:5432/public. Tablas operativas vacías; seis cuentas,
  67 indicadores, 10 variables, cinco metodologías, una activación y 97 eventos
  de configuración conservados. Esquema temporal eliminado. No inferir
  metodologías históricas ni aplicar en otros entornos sin autorización concreta. Registros anteriores sin vínculo requieren conciliación.
  Esto no implementa gris persistido, justificación PDF, reglas aún incompatibles
  ni corrección de publicaciones. Revisión en navegador con datos sintéticos
  de Captura, Revisión, Consulta y Administrador a 1440/390 px, sin envíos reales:
  valores conservados al actualizar, revisión conjunta, catálogos API y tabla móvil
  comprobados. Ver README de Operación y pruebas de reportes.

## Integración visual en develop — 09/11/2026

- Revisión visual 30/11/2026 con Taste solicitada por el usuario: controles y
  estados comunes en `siip-frontend/src/style.css`, conservando identidad,
  rutas y permisos. Espaciado, contraste, foco, campos bloqueados y tablas
  adaptados; filtro de Dependencias corregido a Todos/Activos/Inactivos y estado
  vacío de Seguimiento fuera de la tabla. Ver `Documentacion/sistema-visual.md`.
  Capturas con Chrome y cuatro perfiles sintéticos, sin PostgreSQL ni escrituras
  reales. El gate no obtuvo PASS: OPEN 13 por criterios de landing comercial,
  con cinco excepciones documentadas en `../QA-visual-siip-2026-11-30/`.

- Ampliación posterior 30/11/2026 solicitada por el usuario: el formulario fijo
  cede a cálculo y semáforo independientes que se configuran, prueban y guardan
  juntos. Siete cálculos, bandas con dos sentidos, porcentaje de meta, tendencia
  y comparación anterior. SQL 010 aplicado con autorización expresa el 30/11/2026
  solo en SIIP local, localhost:5432/public: dos pruebas reales aisladas aprobadas,
  esquemas eliminados, cinco versiones conservadas; 67 indicadores, 10 variables,
  una activación y 97 eventos de auditoría sin cambios. No se cargaron reglas ni
  activaron indicadores; no asumir autorización de otras escrituras/entornos.
  Amplía la tabla 007. Leer `Documentacion/configuracion-calculo-semaforo.md`.
  La API valida fuentes propias, decimales, operadores y snapshots; no ejecuta
  fórmulas textuales. Otros tipos pueden prepararse pero no activarse sin su
  integración operativa; referencias/historia nunca se vuelven captura manual.
  Secuencias mixtas sin color y pendientes, sin gris inferido. Sin modificación de
  fichas/valores ni autorización automática de indicadores o migraciones.

- 30/11/2026: Editar indicador habilita el PATCH existente para fichas inactivas;
  activas se consultan en solo lectura. La propia clave base puede conservarse,
  no ocupar otra. Las clasificaciones proceden de la API; errores preservan el
  formulario y una ficha no comprobada no habilita guardar. Se distingue ficha
  documental de variables/metodología. Con alcance elegido expresamente por el
  usuario, selector y simulador aritmético de cuatro tipos reutilizan el módulo
  decimal en POST `/administracion/indicadores/calculos/simular`, solo Admin con
  sesión/Origin/CSRF, sin BD, color, escritura o activación. Antecedentes manuales
  únicamente de prueba. Guardar metodología conserva solo parte/total compatible.
  Sin SQL ni datos reales modificados; ver `alta-indicadores.md`,
  `metodologia-indicadores.md` y README de Evaluación. Revisión visual pendiente.

- Preparación administrativa, punto 2 del 24/11/2026: la pantalla existente de activación incorpora variables registradas, responsables activos/faltantes/inactivos, metodología guardada y fecha de inicio. Acceso Ver preparación desde filas activas/inactivas, sin consultas en lote. Reutiliza GET ficha/activación/variables y sus guards de Administrador; sin backend/SQL nuevos. Pendientes y puedeActivar proceden del servidor; inicio/metodología aplicados salen de la única activación abierta del historial, sin sustituirlos por la última metodología guardada. Carga parcial, IDs/estado discordantes, cambios de indicador o sesión y respuestas atrasadas no habilitan un panel comprobado. No equivale a autorización de ficha ni crea capturas/publicaciones. Ver `Documentacion/preparacion-indicadores.md`; revisión visual/BD real pendientes.

- Consulta real, punto 1 del 24/11/2026: `GET /api/v1/consulta/indicadores` y `ConsultaView` leen fichas persistidas con proyección documental propia. Consulta/Revisión/Administrador: catálogo global; Captura: solo vínculo de variables con dependencia activa de sesión, incluidas fichas inactivas identificadas. Sin escrituras, PDF, variables/valores internos, auditoría ni publicación. Esta pantalla ya no usa JSON/sessionStorage; otras vistas conservan consumidores del prototipo. Sin resultados operativos: valor/color/versiones null, corte/semáforo deshabilitados y calendario solo orientativo. No infiere gris ni decide retiro temático. Sin SQL nuevo ni BD real consultada; pruebas con dobles e integración de cuatro perfiles. Revisión visual pendiente por bloqueo del navegador/Computer Use. Ver `Documentacion/consulta-indicadores.md`.

- DEC-046 (20/11/2026): el usuario solicita cargar las 63 fichas del anexo Excel como catálogo documental inactivo mediante tarea técnica, sin importación UI/API. Se prepara carga atómica auditada, claves idénticas conservadas y conflictos bloqueantes; no sobrescribir ejemplos ni configurar/activar indicadores. Carga y prueba real aislada autorizadas/aplicadas el 20/11/2026 solo en SIIP local, localhost:5432/public, con Administrador ID 1. Se añadieron 63 fichas inactivas (IDs 5–67, consecutivos internos 134–196); total 67 con los cuatro ejemplos intactos. Prueba aislada eliminada; rollback total y repetición sin duplicados aprobados. No asumir autorización para más escrituras ni aplicación en otras bases. El alta HTTP sigue reservando las claves base; la edición de una ficha base persistida permite conservar su propia clave. Estado y procedencia en Documentacion/carga-anexo-indicadores.md.

- DEC-044/045 (integración 17/11/2026): se recupera la metodología preparada del punto 1 desde 45df06e sin sustituir los cambios actuales de develop. DEC-045 confirma inicio desde el siguiente periodo natural completo, nunca actual ni retroactivo. Activación por Administrador, con metodología/asignaciones/clasificación comprobadas y registro histórico auditado. SQL 008 aplicado con autorización expresa el 17/11/2026 solo en SIIP local, localhost:5432/public, tras dos integraciones aisladas aprobadas y esquemas ya eliminados. El usuario autorizó activar el ejemplo 130 desde 01/12/2026: activación ID 1, metodología ID 4/v2, mismos umbrales 75/90 % y responsables DGSM. Versión anterior conservada, sin cambios de cuentas/asignaciones ni capturas/publicaciones. No asumir otros entornos ni escrituras adicionales autorizadas. PATCH estado no debe permitir activar por booleano ni editar metodología activa. Captura/calendario operativo/publicación siguen pendientes. Ver Documentacion/activacion-indicadores.md.

- En `develop`, Captura tiene bandeja propia de solo lectura conectada a `GET /api/v1/captura/indicadores` (23/11/2026): dependencia de la sesión, solo variables propias, frecuencia e inicio de activación; incluye asignaciones inactivas como preparación. No habilita envíos, cierre ni semáforo. Seguimiento sigue como vista previa sin escrituras. No reactivar el guardado local como sustituto de la API de negocio: faltan calendario del servidor, metodología conciliada, versiones inmutables y autorización por objeto/periodo para escritura. Actualización DEC-042: alta persistente de fichas de indicadores, siempre inactivas. SQL 005 aplicado con autorización expresa el 09/11/2026 solo en SIIP local, localhost:5432/public: tres tablas, ocho agrupaciones, 54 familias y ningún indicador de prueba en las tablas de trabajo. Prueba real de seis fichas en esquema temporal aislado, ya eliminado. No asumir aplicación en otros entornos. Véase Documentacion/alta-indicadores.md. Auth y altas de usuarios/dependencias conservan su integración con el backend.
- No inferir incumplimiento gris sin exigibilidad y estado de cierre confirmados. La falta de publicación y el envío completo aún en revisión se muestran por separado.
- Punto 2 (23/11/2026): `periodoNatural` amplía el servicio compartido; la bandeja devuelve fecha local del servidor, zona America/Mexico_City e inicio/fin inclusivos del periodo natural por frecuencia. Solo referencia de calendario, independiente de activación/exigibilidad; no habilita envíos, cierres ni grises. Sin migraciones ni comprobación de BD real.
- Punto 3 (23/11/2026): `evaluacion/services/calculo.service.ts` implementa aritmética pura de cociente, variación, complemento y crecimiento real. Entradas decimales explícitas como cadenas y causas matemáticas, sin color/orígenes automáticos. El simulador de parte/total reutiliza el cociente conservando restricciones, umbrales y contrato. No amplía reglas seleccionables/activables, ni decide precisión de captura, acumulación o fuentes. Sin SQL ni consultas a BD real; ver README de Evaluación.
- Punto 4 (23/11/2026): suite `siip-frontend/integration/permisos-flujo.mjs` y `npm run test:integration` desde frontend verifican cliente/guards/Fastify/repositorio juntos, dos dependencias con variables propias de un indicador compartido y cuatro roles. Solo transporte inyectado, cuentas/sesiones sintéticas y doble de PostgreSQL; requiere dependencias de ambas aplicaciones. No acredita BD, navegador ni API operativas pendientes; no cambió permisos de producción. Detalle en Documentacion/matriz-permisos.md.
- DEC-043 (10/11/2026): se implementó definición de entradas periódicas y asignación de una dependencia activa o ninguna por variable, solo para Administrador y fichas inactivas. SQL 006 aplicado con autorización expresa solo en SIIP local, localhost:5432/public. Se cargaron los cuatro ejemplos ficticios 130–133, con ocho entradas N/D sin asignación, auditoría del Administrador ID 1 e indicadores inactivos. Prueba real aprobada en esquema aislado ya eliminado. Definiciones persistidas inmutables en esta API; sin eliminación, activación, valores, variables fijas ni cálculo operativo. Ver Documentacion/variables-asignaciones.md. No asumir aplicación en otros entornos ni que una rama de Git aísla la base.
