# Acumulación, consolidación, antecedentes y justificaciones

Acuerdos del usuario del 08/12/2026 e implementación solicitada expresamente. Estas precisiones resuelven únicamente los puntos descritos; las respuestas contradictorias del cuestionario y las autorizaciones particulares de las fichas siguen pendientes de conciliación. No se configura automáticamente ninguna de las 63 fichas oficiales.

## Uso de las pantallas

- **Administrador → Indicadores → Variables y dependencias**: cada entrada utilizada en un acumulable elige «Dato del periodo» o «Total ya acumulado». Una variable consolidada elige al menos dos dependencias y «Sumar partes sin solapamiento» o «Rectificar solapamiento con evidencia».
- **Cálculo y semáforo**: configura un intervalo de acumulación independiente de la captura: 2 meses, trimestre, semestre o X años (1–100). Elige expresamente el inicio del primer bloque natural. La frecuencia de captura conserva Mensual/Trimestral/Semestral/Anual; no se añade captura bimestral. El intervalo debe contener periodos completos de captura.
- **Antecedentes iniciales**, desde la misma preparación del indicador: Administrador registra y autoriza un valor de variable o de resultado, periodo concluido, unidad y fuente documental. Se conserva cada versión y su autor. Las metodologías guardadas identifican a qué configuración pertenece el antecedente.
- **Captura**: aporta solamente sus entradas, y el PDF de cada variable con rectificación. Primero se carga el PDF privado y se selecciona su versión; después se envían las cifras. Ese envío conserva el vínculo al documento exacto. Se mantienen el cierre y las correcciones observadas solo dentro de plazo.
- **Revisión → detalle → Rectificar solapamiento**: consulta los aportes y PDF, introduce duplicados a descontar, explicación y PDF de conciliación; «Calcular y guardar conciliación» obtiene el total en el servidor. Comprueba luego el cálculo y valida el conjunto. Administrador no hereda esta acción.
- **Administrador → Cierres y justificaciones**: abre/cierra recepción documental para cada dependencia con faltantes, con motivo e historial. **Captura/Revisión → Justificaciones**: Captura adjunta el PDF propio cuando la recepción está abierta; Revisión lee los expedientes. Consulta solo ve si existe justificación, mediante el estado gris de Consulta.

## Acumulación

Se publica el avance al cierre de cada captura, sin esperar a que termine todo el bloque. En un trimestre mensual, datos de 10, 15 y 15 dan 10, 25 y 40; el bloque siguiente empieza de nuevo. Si la entrada ya contiene el total acumulado, sus valores 10, 25 y 40 se usan directamente: nunca se suman entre sí. Una referencia fija no se suma con los periodos.

Primero se consolida la entrada del periodo entre sus dependencias; después se acumulan los valores de periodos y finalmente se calcula el indicador. Por ejemplo, un numerador puede sumar aportes mensuales mientras el denominador se reporta como total ya acumulado. No se suman porcentajes publicados para reconstruir una variable.

Los bloques de 2/3/6 meses comienzan en bimestres/trimestres/semestres naturales; los de X años, el 1 de enero del año elegido. La activación no puede anteceder al bloque inicial ni al siguiente periodo completo. Si hacen falta datos previos ya concluidos anteriores a la activación, se exigen antecedentes al activar. Los periodos que todavía no concluyen al programar la activación se documentan cuando cierren, antes del primer envío. No se admite un antecedente de un periodo que aún no terminó.

Para «Dato del periodo» no se salta un periodo ausente ni se asume cero: la historia insuficiente produce valor/color nulos y una causa explícita. Un «Total ya acumulado» utiliza el total actual declarado para el bloque y no necesita sumar antecedentes del mismo bloque. Un resultado validado sin color puede aportar valores numéricos a la historia. Las publicaciones conservan por separado las entradas del periodo y las entradas evaluadas; la acumulación usa las primeras y la comparación histórica de una variable usa las segundas.

Las fuentes se conservan desde el primer envío. Una aprobación o un antecedente registrado después no reemplaza las fuentes congeladas de ese conjunto ni recalcula publicaciones anteriores. Si faltan fuentes en un envío antiguo, se informa que requiere conciliación en lugar de sustituirlas por datos actuales.

## Validación sin espera al cierre — DEC-057

Regla general confirmada por el usuario: desde que inicia el periodo, Revisión
puede validar y publicar cuando estén completas todas las aportaciones necesarias.
Se conservan versiones, observaciones, fuentes y evidencias requeridas. La
conciliación con PDF también puede realizarse antes del cierre. No se habilitan
cifras tardías, periodos futuros ni modificaciones de publicaciones validadas.
Los cortes mensuales de Consulta conservan su calendario normal; el arranque
de demostración muestra expresamente el periodo simulado para presentar el flujo.

## Consolidación y duplicados

La suma solo se configura cuando las partes no se solapan. La segunda opción exige PDF por aporte y conciliación de Revisión, con valores no negativos. El total real es **suma − duplicados** y debe quedar entre el mayor aporte y la suma. Para conteos, duplicados y aportes son enteros. A=10, B=15 y duplicados=5 dan 20; no se puede descontar 11, porque dejaría un total menor que el aporte de B. Una persona en tres aportes genera dos repeticiones que descontar.

No se deduplican listas automáticamente ni se altera el valor de un aporte. Las versiones del conjunto quedan vinculadas a la conciliación; si cambia una aportación, la conciliación anterior no habilita aprobar el nuevo conjunto. El resultado publicado conserva el total, la versión de conciliación y el documento utilizado. Cambiar los métodos/responsables sigue bloqueado mientras el indicador esté activo.

Se conservan límites operativos: hasta 50 variables y hasta 50 dependencias participantes en la validación conjunta. La activación comprueba asignaciones activas y configuración compatible. La rectificación requiere almacenamiento R2 configurado antes de activarse; el método de suma no requiere PDF de conciliación.

## Antecedentes iniciales

Solo cubren periodos anteriores a la primera activación del indicador. Se admiten valores de variables para comparaciones/acumulación y resultados para tendencias. Se prioriza un valor real validado y se utiliza el antecedente inicial cuando no existe ese valor. El tipo numérico y la unidad deben coincidir. No crean resultados históricos publicados, capturas ficticias ni una vía para llenar cifras vencidas.

Una nueva autorización agrega una versión; no edita la anterior. La versión usada queda en las fuentes del primer envío. Una metodología preparada distinta requiere antecedentes autorizados para esa metodología; no se trasladan de otro indicador ni se relacionan como sustituciones.

## Cierre, gris y PDF

El servidor comprueba cierres al iniciar y cada minuto, usando America/Mexico_City y el último día incluido. Si estuvo detenido, recupera los periodos concluidos exigibles desde la activación. El trabajo es idempotente y no se inicia al construir instancias técnicas de prueba. Se conservan cierres históricos; un periodo que termina durante/después del día de desactivación no se genera como periodo completo exigible de esa activación.

Un cero explícito cuenta como aportación. Los envíos completos enviados, observados o aprobados conservan cumplimiento de recepción y su estado de revisión; no se vuelven grises por esperar validación, carecer de historia, tener una causa matemática o quedar sin color. Un indicador con una dependencia faltante queda gris; las dependencias que sí entregaron conservan sus cifras.

El cierre gris es un registro de incumplimiento separado de las publicaciones numéricas. Consulta lo muestra sin valor ni versión de publicación, y con una indicación de si existe justificación. No obtiene nombres de archivo, documentos privados, identificadores de objeto R2 ni expedientes. La justificación conserva el gris y nunca habilita cifras tardías. Administrador abre/cierra recepción y Captura adjunta una nueva versión de PDF; las versiones anteriores permanecen accesibles a los perfiles autorizados.

Cada PDF admite hasta **20 MiB (20 971 520 bytes)**. Se comprueba cabecera, estructura, páginas, ausencia de contraseña, JavaScript y archivos incrustados; la validación se ejecuta en un hilo de trabajo con límites de tiempo/memoria. Esto no constituye un servicio antivirus. Se conserva el archivo original y su SHA-256; la descarga comprueba su integridad y fuerza adjunto privado. Las cargas/versiones/auditoría se confirman en transacciones; si fallan antes de confirmar, se intenta retirar el objeto nuevo. Si la confirmación queda incierta, se conserva y registra la clave para conciliación técnica.

## Recorrido de demostración sin documentos

Por solicitud posterior del usuario, `npm run dev:demo` en `siip-backend` inicia
un recorrido local separado del arranque normal. Detener antes el backend con
Ctrl+C; el frontend se inicia como siempre. No requiere migraciones ni editar `.env`.

Este arranque simula **15 de enero de 2028** para Captura/Reportes y permite presentar las fichas **SIIP.99.F99.001–999**. Solo acepta las
cuentas QA8DIC26 (`qa.siip.a/b/c/sin/revision/consulta.20261208@example.test`, con un
único nombre entre las barras); conserva sus contraseñas actuales. No permite
modificar fichas de otras claves, ni operar con cuentas reales. Exige development,
escucha local y base SIIP en localhost:5432. Las cifras y publicaciones de prueba
se guardan realmente en esa base, conservando auditoría y versiones.

Para presentar: Captura A/B/C registra las variables de un indicador PRUEBA activo
no acumulable y sin rectificación; Revisión abre el envío, consulta el cálculo y
valida conjuntamente; Consulta ve la publicación en el corte simulado. Usar, por
ejemplo, los casos 001–010 o 013 (cociente). No cambiar las claves para eludir
restricciones. La vista de Revisión y Consulta advierte que es una demostración.

No se exigen PDF donde la metodología ya permite operar sin ellos; no se falsifican
evidencias ni conciliaciones. La rectificación de solapamientos sigue requiriendo
PDF y R2; antecedentes ausentes y aportaciones incompletas conservan sus controles.
No se ejecuta el trabajo automático de cierres durante este arranque. El reloj del
sistema, las sesiones y las marcas de auditoría conservan la hora real.

Para volver a operación normal: Ctrl+C y `npm run dev`. Este arranque usa la fecha
real. Por DEC-057, Revisión valida al completar las aportaciones, sin esperar al cierre. Las publicaciones ficticias persisten, pero
no aparecen en los cortes reales anteriores a su periodo. No usar la demostración
con información oficial. Se comprueba con pruebas sin conexión a PostgreSQL; no se
ejecutó un nuevo recorrido persistido ni se configuró R2 con este cambio.

## Qué falta para Cloudflare R2

Todavía no existe un bucket. No se ha creado ningún recurso remoto ni se guardan archivos en un respaldo local alternativo.

1. Crear un bucket **privado** de R2 para SIIP; mantener deshabilitados el acceso público y la URL pública de desarrollo. No configurar eliminación automática de versiones/documentos.
2. Generar credenciales S3 con permiso de lectura/escritura de objetos limitado a ese bucket; se necesita eliminar exclusivamente objetos nuevos de cargas fallidas. Conservar el Account ID de Cloudflare.
3. Completar en `siip-backend/.env` los campos vacíos `R2_ACCOUNT_ID`, `R2_BUCKET`, `R2_ACCESS_KEY_ID` y `R2_SECRET_ACCESS_KEY`. No compartirlos por chat ni subir `.env` a Git. Los cuatro deben estar completos o vacíos.
4. Reiniciar el backend. Antes de usar datos reales, cargar/descargar un PDF ficticio por Captura y Revisión, comprobar denegación para Consulta/otra dependencia, cierre de recepción e historial. El backend media todas las descargas; no se necesita habilitar CORS del bucket para que el navegador acceda directamente a él.
5. En el proxy del VPS, permitir cuerpos de hasta 20 MiB y tiempos de transferencia compatibles; conservar HTTPS, control de acceso y respaldos de PostgreSQL y objetos. No se ha hecho un despliegue con esta tarea.

Integración mediante [AWS SDK v3 para R2](https://developers.cloudflare.com/r2/examples/aws/aws-sdk-js-v3/) y [compatibilidad S3 de R2](https://developers.cloudflare.com/r2/api/s3/api/). Los objetos usan claves aleatorias y escritura condicional, nunca nombres de archivo como rutas.

## Migración y comprobación

`siip-backend/sql/015_operacion_completa.sql` añade siete tablas, la configuración opcional por variable y el vínculo de evidencias en reportes. Se probó en esquemas temporales eliminados y se aplicó con autorización expresa en `SIIP`, `localhost:5432/public`. No autoriza otros entornos ni modificaciones de cuentas, cifras, metodologías o publicaciones existentes. El almacenamiento simulado y los PDF ficticios se limitaron a los esquemas aislados.

Las pruebas cubren reinicios/intervalos, modos por entrada, historia faltante/cero, antecedentes iniciales y fuentes congeladas, suma, rectificación con evidencia y originales intactos, roles, versiones obsoletas, cierre completo/incompleto, apertura/cierre documental, PDF/integridad y rollback de auditoría. Los bloques extensos consultan periodos en lote, con dos consultas por entrada que necesita datos anteriores; la prueba de 100 años conserva las 1199 ausencias sin ejecutar una consulta por mes. Se verificó también el validador PDF compilado para producción. No se acredita conexión real a R2 ni revisión visual en navegador.

Aplicación local: cotejo de cantidades y huellas antes/después dentro de la transacción. Se conservaron íntegros **123 indicadores, 143 variables, 63 metodologías, 47 activaciones, 84 reportes, 65 publicaciones, seis referencias/nueve valores, ocho dependencias y 12 cuentas**, además de **456 auditorías de configuración y 169 operativas**. Las siete tablas nuevas estaban vacías al confirmar la migración. Los cierres automáticos posteriores solo agregan metadatos de cumplimiento.

Comprobación HTTP local, con reloj normal: respuestas 200 para variables, metodologías, antecedentes, cierres y resultados; R2 se informa deshabilitado. La verificación del corte cerrado mantuvo 30 publicaciones y no arrastró el gris de un periodo anterior al corte actual. Las huellas de los datos previos permanecieron iguales; no hay PDF ficticios registrados en public. Evidencia técnica, sin credenciales: `../QA-operacion-completa-2026-12-08/verificacion-sql-015.json` y `verificacion-api.json`, fuera del repositorio.

Resultado de las comprobaciones finales:

| Comprobación | Resultado |
|---|---|
| Compilación de backend y frontend | Aprobadas; también validador PDF compilado |
| Backend | 159 pruebas aprobadas; ocho integraciones omitidas en el comando unitario, que exige autorización/base separada |
| PostgreSQL real aislado | Cinco suites pertinentes aprobadas: variables, metodología, activación, reportes y recorrido de cálculos/los cuatro pendientes. La última se repitió con las correcciones finales: aprobada, esquema eliminado |
| Frontend | 98 pruebas aprobadas, incluidos permisos de rutas, conciliación y gris sin publicación |
| Integración de permisos frontend/API | 13 pruebas aprobadas |
| Auditoría de dependencias de producción del backend | Cero vulnerabilidades reportadas por npm al ejecutar la comprobación |
| Datos previos y archivos públicos de prueba | Huellas conservadas; cero PDF ficticios en public |

Una ejecución simultánea de compilaciones/suites agotó los diez segundos de validación de un PDF sintético por carga del equipo. Se conservó el límite de producción, se difirió la carga del SDK de R2 hasta usar almacenamiento configurado y `npm test` del backend limita a dos archivos de prueba simultáneos. La suite y el recorrido real repitieron correctamente con esa concurrencia controlada. La corrección de `cross-spawn` registrada en el lockfile elimina el aviso que apareció al instalar las dependencias documentales; no se aplicó una actualización forzada general.
