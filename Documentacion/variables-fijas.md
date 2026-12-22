# Variables fijas — integración del 08/12/2026

## Alcance confirmado y funcionamiento

Administrador registra y autoriza las referencias externas (DEC-049). La fuente,
la edición o año y la vigencia deben sustentarse documentalmente; implementar el
catálogo no autoriza cifras concretas ni resuelve las fichas pendientes del cliente.

En **Administración → Variables fijas**, el catálogo permite buscar por clave o nombre.
**Nueva variable fija** abre el formulario de clave única, nombre, unidad,
valor decimal, fuente y fecha «Vigente desde». Guardar registra la autorización con
el ID de Administrador y la fecha del servidor. La clave se normaliza a mayúsculas.
Los valores viajan como cadenas decimales, sin redondearlos mediante `Number`.

**Registrar versión** abre el formulario de la referencia, con su definición en
solo lectura y una vigencia que debe ser posterior a la última registrada. **Ver
historial** abre directamente la lista de versiones. Ambos listados permiten
mostrar 5, 10 o 15 registros por página.
No hay edición ni eliminación del historial por API. Se muestran las últimas 100
versiones y el total; las anteriores permanecen en la base. «Última versión
registrada» puede referirse a una fecha futura y no equivale al valor aplicable hoy.
Las escrituras usan bloqueo de la referencia, versión esperada y auditoría en la
misma transacción. Un conflicto concurrente pide recargar; un error conserva el
formulario y no crea autorizaciones parciales.

Se mantienen separados tres conceptos:

- **Entrada periódica del indicador:** definición y dependencia responsable.
- **Referencia fija compartida:** un valor externo con fuente y vigencia, como
  población municipal; se identifica por su clave en el origen `referencia` del cálculo.
- **Antecedente histórico:** valor de un periodo previo; no se registra como una
  referencia fija para eludir la integración del historial.

La clasificación del compañero se conserva: `calculado`, `fija`,
`actualizacion_periodica`, `consolidada`. Es metadato, no un permiso de captura.
Las entradas existentes sin clasificación mantienen su compatibilidad. Clasificar
o reasignar una variable modifica la versión de configuración y requiere revisar
la metodología antes de activar. Las definiciones y metodologías activas siguen
inmutables. No se autoriza con este cambio consolidar una misma variable entre
dependencias.

## Límite operativo explícito

La ampliación posterior solicitada el mismo día integra las referencias y los
antecedentes en los siete cálculos operativos. Se elige la referencia vigente al
**inicio del periodo** y se conserva ID/versión/valor/fuente desde el primer envío
del conjunto hasta su publicación mediante SQL 014. No se recalculan publicaciones.
Un cambio durante un periodo se aplica al siguiente periodo completo según su
frecuencia. Captura consulta estos datos en solo lectura; el origen automático no
se convierte en un campo manual. Ver [prueba completa y límites vigentes](ampliacion-pruebas-indicadores-2026-12-08.md).
El catálogo permite documentar una primera vigencia histórica; esto no crea
capturas ni publicaciones históricas. Las siguientes versiones se añaden en orden
de vigencia y no sobrescriben fechas previas.

## API y base de datos

Todas las rutas están bajo `/api/v1/administracion`, exigen sesión Administrador y
no almacenan respuestas en caché. POST exige Origin y CSRF válidos.

| Método y ruta | Resultado |
| --- | --- |
| GET `/variables-fijas` | Catálogo con última versión registrada |
| GET `/variables-fijas/:id` | Definición e historial de hasta 100 versiones |
| POST `/variables-fijas` | Crea y autoriza la primera versión; HTTP 201 |
| POST `/variables-fijas/:id/valores` | Añade y autoriza una versión; HTTP 201 |

SQL `013_variables_fijas.sql` añade una clasificación nullable a
`variables_indicador`, `referencias_fijas`, `valores_referencia_fija` y la entidad
correspondiente de auditoría. Sustituye el archivo entrante `NNN_tipo_variable.sql`;
no utiliza un enum anclado a `public`. Usa el `search_path` del entorno autorizado.
Si ya se aplicó manualmente aquel archivo NNN, su columna existente se conserva.

Con autorización expresa del usuario se probó SQL 013 y la API/repositorio reales
en un esquema temporal aislado de SIIP local, que se eliminó al terminar. Pasaron
precisión decimal, clave repetida, concurrencia, vigencia estrictamente posterior,
historial, autorización y rollback ante fallo de auditoría.

Después se aplicó únicamente SQL 013 en `localhost:5432/SIIP`, esquema `public`.
La comparación antes/después conservó los datos de indicadores (95), variables
(61), metodologías (33), activaciones (12), dependencias (8), reportes (15),
resultados (7) y auditoría (227); el total de usuarios se mantuvo en 12. No se
consultaron contraseñas ni sesiones. Ambas tablas nuevas quedaron vacías. No
asumir autorización o aplicación en otros entornos.

## Integración de ramas y verificación

Se resolvió el pull de `tona-front` conservando clasificación y redacción útiles,
y restaurando las garantías de la operación conciliada: validación conjunta,
metodología fijada, versiones, cierre, permisos y consulta por cortes cerrados.
Las metas/umbrales numéricos publicados se leen de la metodología histórica,
con su unidad; la meta documental, línea base, acumulación y semaforización
textual siguen visibles y no se sustituyen entre sí.

Se integró `develop` dentro de `tona-front`, conservando también sus cambios de
login, menú lateral y documentación de pruebas. `develop` permanece sin cambios;
es ancestro de la rama resultante y la simulación de merge terminó sin conflictos.
Sin push al remoto. Compilaciones y suites automáticas aprobadas, incluidas las
13 pruebas de integración frontend/API/permisos y la prueba real aislada de SQL 013.
La revisión visual en navegador quedó pendiente por fallo de Computer Use; no se
presenta como comprobada en escritorio o móvil.
