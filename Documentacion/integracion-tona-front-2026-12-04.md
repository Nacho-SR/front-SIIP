# Integración de tona-front en develop — 04/12/2026

El usuario solicitó completar las comprobaciones y hacer el merge. Se conserva
el diseño de tona-front y se corrige su integración con los acuerdos del sistema.
No se modifica main, no se despliega y no se envían cambios al remoto.

## Comportamiento integrado

- Activación desde el siguiente periodo natural completo. Captura y corrección
  de observados hasta el último día incluido, fecha America/Mexico_City;
  validación/publicación después del cierre. Las cifras tardías siguen bloqueadas
  por decisión expresa del usuario; se conservan el envío y su motivo.
- Captura solo accede a sus asignaciones, variables, envíos y resultados.
  Actualizar conserva el formulario; cambios de sesión o contexto no habilitan
  escrituras con versiones anteriores. Consulta/Estadísticas/Análisis leen la API.
- Aprobación conjunta con versiones de todas las aportaciones, bloqueo del
  indicador y publicación/auditoría en una transacción. Observación individual.
- Envíos vinculados a su metodología histórica; reenvíos preservan autor/fecha
  originales y auditoría con snapshots completos. No se infiere contexto perdido.
- Histórico y pendientes paginados; resultados del periodo completo del corte
  solicitado, sin recorte arbitrario de 200 filas. Sin semáforo duplicado.
- Corregidos compilación, pérdida de formulario al actualizar y redirecciones
  concurrentes por sesión expirada. Contratos OpenAPI y documentación actualizados.

## PostgreSQL local

Autorización: petición del usuario «Ejecuta lo que falte y haz el merge», después
de comunicar la prueba pendiente y SQL 012, con permisos de ejecución concedidos.
Solo base SIIP de localhost:5432/public. La comprobación inicial confirmó ausencia
de SQL 011 y 012; no había reportes operativos históricos que conciliar.

La prueba real aislada ejercitó cierre, cuatro roles, aportaciones compartidas,
versiones, reenvío, auditoría, concurrencia, rollback, paginación y cortes de las
cuatro frecuencias. El esquema temporal se eliminó. Luego se aplicaron 011 y 012
en una sola transacción, comprobando que los registros existentes no cambiaran.

| Registros conservados | Cantidad |
|---|---:|
| Usuarios | 6 |
| Dependencias | 4 |
| Agrupaciones / familias | 8 / 54 |
| Indicadores / variables | 67 / 10 |
| Metodologías / activaciones | 5 / 1 |
| Auditoría de configuración | 97 |

Reportes, resultados y auditoría operativa quedaron vacíos. No se cargaron datos
ficticios en public. La aplicación no ejecuta migraciones al arrancar; otros
entornos requieren su propia autorización y preparación.

## Verificación

- Compilaciones de backend y frontend aprobadas.
- 136 pruebas de backend sin BD y 90 de frontend aprobadas.
- 13 recorridos integrados de los cuatro perfiles con transporte inyectado.
- Seis pruebas de integración de PostgreSQL real en esquemas aislados aprobadas.
- OpenAPI parseado sin anclas/claves duplicadas ni referencias locales rotas.
- Navegador: Captura, Revisión, Consulta y Administración a 1440 y 390 px con API
  y sesiones ficticias. Se comprobó conservación del formulario tras actualizar,
  motivo/versión persistidos, conjunto para validar y catálogo compartido con
  Análisis. Sin desbordamiento horizontal de página; la tabla administrativa
  conserva desplazamiento dentro de su región. Sin escrituras desde el navegador.

El bloqueo inicial del navegador se resolvió al iniciar el servidor sintético
fuera del aislamiento de red. Estas pruebas no equivalen a un despliegue con
cuentas reales ni a una auditoría de seguridad independiente.

## Pendientes de producto que no habilita este merge

Gris persistido por cierre, justificación PDF, referencias/antecedentes automáticos,
reglas fuera de la vía compatible y corrección de publicaciones. Se mantienen
pendientes las decisiones del cuestionario y las autorizaciones de fichas.

Contratos y límites: [Operación](../siip-backend/src/modules/operacion/README.md).
