# Calendario temporal por indicador de prueba

Solicitud y decisiones expresas del usuario, 09/12/2026 — DEC-058.

## Uso

1. Iniciar backend y frontend con sus comandos habituales `npm run dev`. Se retiró `dev:demo`; no hace falta cambiar `.env` ni el reloj del equipo.
2. Administrador → Indicadores → Nuevo: marcar **Indicador de prueba · temporal** y elegir **Fecha de alta de prueba**. Guardar la ficha. La marca y el alta no se pueden cambiar posteriormente desde la API ni la interfaz.
3. Configurar variables, responsables, cálculo y semáforo; activar desde el siguiente periodo natural completo respecto a la fecha simulada. Ejemplo mensual: alta 15/01/2020, primer periodo permitido 01/02/2020. Se mantienen los requisitos de fuentes, antecedentes y evidencia.
4. Captura, con una dependencia asignada y el indicador activo: abrir **Calendarios de prueba**, elegir la ficha y aplicar la fecha. También está disponible el control dentro del modal del indicador. Continúa accesible antes del primer periodo, después de enviar y después del cierre. Administrador puede cambiar la fecha desde la ficha guardada.
5. La fecha se comparte entre todas las dependencias y Revisión para esa ficha. Actualizar la pantalla en las otras sesiones para consultar el cambio. Una edición con una versión anterior del calendario se rechaza y exige recargar.
6. Capturar, observar, corregir y validar con las cuentas habituales. Revisión puede publicar cuando están completas todas las aportaciones. Para consultar resultados, elegir un corte mensual cerrado respecto al calendario de esa ficha: por ejemplo, avanzar a marzo para consultar febrero.

## Alcance y límites

- Solo las fichas creadas expresamente con la marca usan la fecha simulada. Las otras usan México/fecha del servidor; no hay un reloj global alternativo ni una excepción por nombre de cuenta o prefijo de clave.
- El calendario acepta avance y retroceso desde la fecha de alta, inclusive. No acepta fechas inválidas o anteriores al alta. Tampoco permite capturas operativas anteriores a esa alta. Los antecedentes documentados conservan sus periodos históricos explícitos.
- Al avanzar después del fin de un periodo se comprueba su cierre: capturas faltantes/incompletas quedan en gris; lo enviado completo conserva revisión. El cambio no habilita cifras tardías.
- Retroceder no reinicia la ficha ni elimina o recalcula envíos, versiones, cierres, fuentes o publicaciones guardadas. Para una prueba sin datos anteriores, crear otra ficha ficticia.
- Una desactivación conserva su fecha efectiva simulada para evitar cierres posteriores a esa desactivación. La auditoría y las sesiones siempre conservan fecha/hora reales.
- Saltos extensos procesan hasta 60 cierres nuevos por ejecución; los lotes pendientes continúan con el trabajo automático. Si falla la actualización de cierres después de guardar el calendario, se informa que la fecha sí cambió y el trabajo automático reintentará.
- Las fechas compartidas no se notifican en tiempo real. Si otra dependencia mueve el calendario durante una captura, el servidor comprueba nuevamente el periodo al guardar.
- No se omiten PDF obligatorios. R2 aún debe configurarse para rectificación y justificaciones; el selector temporal de PDF del formulario general no guarda evidencia.

## API y seguridad

Alta/edición: `esPrueba` y `fechaAltaPrueba` son campos superiores, separados de los textos documentales. Una ficha normal puede omitir ambos. Una ficha de prueba devuelve `calendarioPrueba: {fechaAlta, fechaActual, version}`.

`PATCH /api/v1/operacion/indicadores/:indicadorId/calendario-prueba`

```json
{"fecha":"2020-02-10","version":0}
```

Requiere sesión, Origin y CSRF. Solo Administrador o Captura asignado a una ficha activa. Revisión y Consulta no modifican el calendario. Usa bloqueo de fila, versión optimista y auditoría; una ficha normal rechaza este endpoint. Los valores enviados se parametrizan, sin aceptar fragmentos SQL.

En producción, la API bloquea altas de prueba y cambios del calendario. El arranque normal de `server.ts` además se detiene si encuentra fichas marcadas. Este control no identifica por sí solo datos QA heredados sin marca: ver el inventario de retiro.

## Migración y comprobación local

SQL 016 probado en esquema temporal aislado y aplicado con autorización expresa a **SIIP / localhost:5432 / public** el 09/12/2026. Se comprobó su repetición y el flujo de dos dependencias: alta, configuración, activación, calendario compartido, observación/corrección, publicación anticipada, cierre en gris y retroceso. El esquema de prueba fue eliminado.

La aplicación a `public` conservó las 21 tablas de configuración/operación comprobadas, incluidas las 123 fichas. Todas las fichas existentes quedaron sin marca ni fechas simuladas; no se cargaron nuevas cuentas, capturas o publicaciones. Las sesiones y secretos no se incluyeron en el informe de huellas. La prueba adicional del flujo normal, sin calendario de prueba, también pasó en un esquema temporal eliminado.

La migración no está aplicada por este trabajo en otros entornos. Inventario y retiro obligatorio: [temporales-pruebas-produccion.md](temporales-pruebas-produccion.md).

Comprobaciones: backend compilado y 166 pruebas aprobadas sin fallos (9 pruebas de PostgreSQL omitidas en esa ejecución sin URL de pruebas); ejecutados por separado y aprobados los recorridos PostgreSQL de calendario y de operación normal en esquemas eliminados. El calendario también comprueba el límite de 60 cierres por lote y la fecha efectiva de desactivación. Frontend compilado; suite base de 114 pruebas aprobada y, tras los ajustes finales, aprobadas las 21 pruebas de Captura y 19 de Consulta. Revisión de alta/calendario en Chrome a 390 y 1440 píxeles: 20 comprobaciones, incluidas fecha mínima, acceso después de enviar, actualización y ausencia de desbordamiento. Las pantallas usan datos sintéticos, sin PostgreSQL.
