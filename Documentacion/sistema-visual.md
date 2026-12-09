# Sistema visual de SIIP

Revisión del 30/11/2026 solicitada por el usuario, con Taste Skill. Se conserva
la identidad institucional vino/dorado/azul y Manrope de la aplicación existente.

## Controles compartidos

`siip-frontend/src/style.css` define los colores, tamaños y estados comunes.
Las clases existentes de las vistas reutilizan esas reglas; sus estilos locales
conservan la distribución, las dimensiones especiales y los estados de negocio.

- Acción principal: fondo vino y texto blanco. Acciones secundarias: fondo blanco,
  borde neutro y texto vino. Confirmar una desactivación usa la variante destructiva.
- Botones y campos: altura mínima de 44 px; iconos con un área mínima de 44 × 44 px.
  Los iconos de una fila comparten borde, tamaño y separación, con sus nombres accesibles.
- Radios: 8 px en controles, 12 px en paneles y 16 px en modales. Las etiquetas
  de estado y los elementos circulares conservan su forma propia.
- Espaciado: múltiplos de 4/8 px; interior habitual de paneles de 24 px y de 16 px
  en móvil. El texto y el borde de una etiqueta ocupan su altura real antes del título.
- Estados: foco azul visible, campos bloqueados grises, botones deshabilitados
  reconocibles y movimiento reducido según la preferencia del sistema.
- Los campos de móvil usan 16 px para evitar el zoom automático al escribir.
  Los controles de mostrar contraseña reservan su propio espacio dentro del campo.

Para nuevos formularios, reutilizar `btn-principal` y `btn-secundario` y las reglas
de campos globales. No volver a definir sus colores, relleno o radios por pantalla.
Conservar los nombres accesibles y el significado de los estados deshabilitados.

## Ajustes de uso

Se corrige el filtro de Dependencias para que sus opciones sean Todas, Activas e
Inactivas, coincidentes con los valores del filtro existente. Se añade una prueba
de regresión para comprobar las opciones y los resultados.

Las tablas conservan todas sus columnas mediante desplazamiento interno y permiten
enfocar su contenedor con teclado. Dependencias e Indicadores tienen un ancho mínimo
que evita comprimir nombres y acciones. La tabla de Indicadores ofrece una indicación
de desplazamiento en móvil. Seguimiento muestra su estado vacío fuera de la tabla,
de modo que el mensaje queda visible sin desplazarse horizontalmente.

El enlace «Saltar al contenido» permite omitir la navegación repetida con teclado.
Los textos pequeños en gris y dorado usan tonos con mayor contraste.

## Alcance de la comprobación

Las capturas se obtienen con Chrome headless y los scripts de Taste, en un entorno
local desechable con cuatro cuentas, fichas y repositorios sintéticos. Este entorno
no carga `.env`, no se conecta a PostgreSQL y no permite altas ni modificaciones
reales. Las comprobaciones visuales no acreditan datos ni operaciones de producción.

Las evidencias, manifiestos y resultado del verificador se conservan en
`../QA-visual-siip-2026-11-30/`. Las pantallas de Seguimiento y estadísticas mantienen
su condición y fuentes actuales; el pulido visual no completa sus módulos operativos.

La comprobación en Chrome no sustituye una prueba con dispositivos físicos,
teclados virtuales o lectores de pantalla. No se despliega ni se publica esta revisión.

## Captura con pestañas — 08/12/2026

La vista de Captura separa las tareas disponibles del registro de entregas:

- **Por enviar:** indicadores habilitados para el periodo actual y correcciones
  permitidas. Cada indicador muestra clave, nombre, frecuencia, variables y cierre;
  su formulario se despliega al abrir la fila. Las asignaciones futuras o sin
  activar quedan en un bloque secundario plegado.
- **Envíos anteriores:** entregas propias del periodo actual y de periodos previos,
  con estado, versión, valores, observaciones y fuentes conservadas. Los detalles
  se despliegan por envío. Una observación corregible permite volver al formulario;
  las correcciones vencidas conservan el bloqueo y su motivo.

Las pestañas tienen roles y relaciones accesibles, foco visible y navegación con
flechas, Inicio y Fin. Cambiar de pestaña o cerrar una fila conserva los valores
en memoria mientras la vista está abierta; no añade borradores persistidos ni usa
almacenamiento del navegador. Salir de la vista elimina ese estado temporal.

El historial se consulta al abrir su pestaña y conserva la paginación y el reintento.
Los envíos actuales se consultan completos, incluidas sus páginas adicionales, antes
de clasificar pendientes. Se eliminan duplicados entre ambas listas. La confirmación
de un envío sigue visible cuando su formulario pasa al historial.

Se reutilizan botones, colores y bordes compartidos. Los formularios pasan a una
columna en móvil; las fuentes automáticas quedan en un desplegable secundario.
Se conservan las validaciones de dependencia, sesión, periodo, versión y cierre,
así como los componentes existentes de evidencias y fuentes automáticas.

Validación: compilación y 104 pruebas del frontend aprobadas; 13 pruebas de permisos
frontend/API aprobadas. Chrome comprobó navegación, carga diferida y conservación
de cifras con datos sintéticos. Se inspeccionaron capturas de 1440, 1024, 820, 768,
390 y 320 px, sin desbordamiento horizontal detectado por el script de capturas.
No se consultó ni modificó PostgreSQL ni se hicieron envíos reales.

Taste terminó en **GATE: OPEN 12**, con cinco excepciones documentadas: conserva
observaciones sobre estructura de página comercial que no se aplicaron a esta
pantalla operativa. Su comprobador independiente de layout falló internamente;
no se declara PASS. Informe, resultados y capturas en
`../QA-captura-tabs-2026-12-08/reporte.md`.

## Paginación y captura en modal — 09/12/2026

Por petición del usuario se añade paginación de **5, 10 o 15 registros** en todas
las tablas existentes, incluidas las de Administración, Consulta, Revisión,
preparación de activaciones, antecedentes, referencias fijas y justificaciones.
`ListaPaginada.vue` comparte selección de tamaño, rango visible y navegación
Anterior/Siguiente. Filtrar o actualizar la colección vuelve a la primera página;
cambiar de página no altera datos ni permisos. En listados con cursor se paginan
los registros descargados; se conserva la acción existente de cargar más desde API.
Captura aplica el mismo control en pendientes, historial y preparación.

Al pulsar un indicador disponible se abre un modal con su ficha documental y el
formulario de las variables propias. La ficha procede de la API autorizada de
Consulta; muestra definición, objetivo, unidad, fuente, desagregación, meta y periodo
de cumplimiento cuando existen. No muestra algoritmo ni método de cálculo.
La carga documental puede reintentarse sin perder lo escrito. Se reutiliza el
control compartido de foco: Escape, recorrido con Tab, bloqueo del desplazamiento
de fondo y retorno al elemento que abrió el modal. El encabezado conserva el botón
de cierre al desplazarse; durante el envío no permite cerrar el modal.

La bandeja incorpora únicamente el booleano `tieneReferenciasFijas`, derivado de
los operandos de la regla activa. No expone la regla ni variables ajenas. El bloque
«Consultar fuentes automáticas» se muestra si hay referencias fijas; sus valores
permanecen en solo lectura. La API de fuentes mantiene sus controles habituales.

El usuario confirmó que el PDF será **temporal y sin almacenamiento** por ahora:
se puede seleccionar un archivo PDF con contenido de hasta 20 MiB, se comprueba
su cabecera y se muestra el nombre, con opción de retirarlo. El archivo se conserva
en memoria al cerrar/reabrir el formulario y se descarta al salir, cambiar de sesión
o completar el envío. No forma parte del cuerpo HTTP del reporte, no se guarda en
BD/R2 y no afecta al cálculo, al botón de enviar ni a la validación. La interfaz
advierte esta condición. Esto no sustituye los PDF de rectificación o justificación
que ya tienen sus propios requisitos; no se han eliminado esos controles.

Comprobación: 108 pruebas del frontend y 8 de bandeja backend aprobadas, compilación
y tipos comprobados. Chrome con datos sintéticos verificó 5/10/15, cambio de página,
reinicio por filtro, ficha sin método, fuentes condicionales, foco/Escape, conservación
de cifras/archivo y ausencia de subida. Inspección a 390 y 1440 px reales, sin
desbordamiento horizontal. Evidencias: `../QA-captura-modal-2026-12-09/`.
No se consultó PostgreSQL, no se modificaron datos ni se configuró R2.

## Comentarios separados e historial de revisiones — 09/12/2026

Captura conserva un campo propio llamado «Observaciones de Captura». El comentario
que escribe Revisión se envía como motivo, aparece en «Observaciones de Revisión»
y nunca se copia al campo editable de Captura. Después de enviarlo se limpia el
formulario del revisor y se muestra la resolución guardada.

El bloque «Historial de revisiones» aparece en el expediente de Revisión, en el
modal de Captura para envíos existentes y en el detalle de sus entregas anteriores.
Se consulta al desplegarlo, muestra autor, fecha de México, motivo, decisión y
versiones, y utiliza paginación de 5/10/15. Las observaciones anteriores siguen
visibles después de corregir y reenviar, porque proceden de la auditoría existente.
Los estados Pendientes, Con observaciones, Validados y Todos permiten encontrar
expedientes resueltos en Seguimiento; «Ver revisiones» abre su detalle de lectura.

Verificación: 110 pruebas frontend aprobadas; 14 comprobaciones backend entre
historial HTTP, permisos, reportes, demo y seguridad SQL aprobadas; tipos y
compilación comprobados. Recorrido en Chrome con datos sintéticos: Revisión envía
una segunda observación, se conservan ambas decisiones y Captura las consulta
sin alterar su comentario original, a 390 y 1440 px. Evidencias fuera del repositorio
en `../QA-revisiones-2026-12-09/`. No se ejecutó SQL ni se consultó PostgreSQL real.

## Hilo de comentarios y cambios — 09/12/2026

El usuario amplió el historial para mostrar una conversación visual de las acciones
ya registradas. «Hilo de Captura y Revisión» incluye el envío inicial, las solicitudes
de corrección, los reenvíos y la validación. Captura aparece a la derecha y Revisión
a la izquierda, con etiquetas de perfil, autor, fecha y versiones. Se conserva la
paginación 5/10/15 y el botón para cargar mensajes anteriores. Los identificadores
se ordenan sin pasar por Number, conservando la precisión de bigint.

El comentario de Captura procede de cada envío auditado y el del revisor de cada
decisión. No se sobrescriben campos ni se implementa mensajería libre. Cada reenvío
muestra las variables modificadas con su nombre/unidad y **Anterior → Actual**.
El envío inicial distingue «Sin registro» de un cero explícito; un reenvío sin
cambios numéricos se identifica como tal. Si falta información histórica se avisa
que no hay comparación disponible, sin inventar cifras. Los valores conservan sus
32 dígitos y no se recalculan fuentes ni publicaciones.

Pruebas: 112 frontend y 14 backend aprobadas; tipos y compilación comprobados.
Chrome verificó el hilo, ambos perfiles y 50 → 75 a 390/1440 px, sin desbordamiento.
Evidencias sintéticas: `../QA-hilo-2026-12-09/`. Sin migraciones, consultas o
modificaciones de PostgreSQL real.

## Observados pendientes y búsqueda del historial — 09/12/2026

Los reportes con observaciones quedan en **Por enviar**, incluidos los de periodos
anteriores. Los del periodo actual abren su modal habitual; los de otro periodo o
sin asignación actual habilitada muestran sus cifras, motivo e hilo en consulta.
Un registro vencido conserva «Corrección bloqueada»: moverlo de bandeja no cambia
el plazo ni permite reenviar cifras tardías. Al corregir y reenviar, pasa a
**Envíos anteriores** como En revisión.

Envíos anteriores excluye observados y ofrece búsqueda por folio/clave/nombre del
indicador, estado En revisión/Validado y rango Desde/Hasta del mes de inicio del
periodo, con botón Limpiar filtros. La búsqueda ignora acentos. Los filtros se
aplican también desde el servidor, antes de paginar, para encontrar registros aún
no descargados. La pantalla indica coincidencias cargadas y conserva Cargar más.
Las nuevas búsquedas cancelan o descartan respuestas anteriores y reinician la
paginación, sin alterar valores o PDF temporales de una captura abierta.

Comprobación: 115 pruebas frontend, 14 backend de HTTP, permisos, filtros, reportes,
demo y SQL aprobadas; tipos/compilación comprobados. Chrome verificó nueve casos
por vista y anchura a 390/1440 px: observados actuales/anteriores, lectura de
vencidos, historial sin observados, búsqueda de un envío ausente de la página
inicial, filtros combinados, limpieza y ausencia de desbordamiento. Evidencia
sintética en `../QA-bandejas-2026-12-09/`. No se consultó ni modificó PostgreSQL real.
