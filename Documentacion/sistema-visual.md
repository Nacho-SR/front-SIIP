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
