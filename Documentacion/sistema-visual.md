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
