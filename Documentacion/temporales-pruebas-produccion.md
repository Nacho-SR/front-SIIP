# Elementos temporales que retirar antes de producción

Registro solicitado por el usuario el 09/12/2026. Mantener esta lista actualizada;
ningún elemento de prueba equivale a una ficha o publicación oficial.

## Retiro del mecanismo anterior

Se retira el comando `dev:demo`, su argumento `--demo`, el reloj global fijo de
2028, las excepciones por claves SIIP.99.F99 y las cuentas permitidas de ese
arranque. Se eliminan `src/shared/demo.ts`, `test/demo.test.mjs` y las excepciones
de presentación de Consulta/Revisión. Las evidencias históricas externas al
repositorio se conservan como antecedentes; no son instrucciones de uso vigente.

## Inventario de datos ficticios existente

- Lote QA8DIC26: fichas SIIP.99.F99.001–056; dependencias QA8DIC26-A/B/C/SIN;
  seis cuentas `qa.siip.{a,b,c,sin,revision,consulta}.20261208@example.test`.
- Referencias QA8DIC26 y sus versiones, metodologías, asignaciones, reportes,
  resultados y auditorías vinculadas. Ver `pruebas-indicadores-2026-12-08.md` y
  `ampliacion-pruebas-indicadores-2026-12-08.md` para el alcance exacto del lote.
- Ejemplos ficticios 130–133 del Excel de prueba, registrados antes del lote.
  No confundirlos con las 63 fichas documentales oficiales del anexo.
- Las credenciales técnicas permanecen en archivos locales fuera de Git y `.env`;
  no copiarlas a documentación, repositorio ni despliegue.

## Retiro antes del despliegue

Inventario de implementación TEMP-PRUEBA-001:

- SQL 016: cuatro columnas de `indicadores`, constraint `ck_indicador_calendario_prueba` y `activaciones_indicador.fecha_desactivacion_prueba`.
- Backend: `src/shared/indicadores-prueba.ts`, `src/modules/operacion/calendario-prueba.routes.ts`, registro en `app.ts`, guard de arranque en `server.ts` y campos de alta/DTO. Buscar los usos de `fechaOperacion`, `fechaPruebaSQL`, `columnasPruebaSQL`, `calendarioPrueba`, `esPrueba` y `fecha_desactivacion_prueba` en repositorios de fichas, metodología, activación, bandeja, reportes, cierres, evidencias y antecedentes.
- Frontend: `CalendarioIndicadorPrueba.vue`, selector/alta en `NuevoIndicadorView`, acceso permanente a calendarios en `CaptureView`, marcas de prueba de Administración/Captura, referencia de fecha en Revisión y máximo de corte de Consulta. Restablecer únicamente fechas reales al retirar el mecanismo.
- Pruebas: `calendario-prueba.test.mjs`, `calendario-prueba.integration.test.mjs` y casos asociados de Captura. Actualizar las pruebas al retirar el mecanismo; no dejar excepciones sin comprobación.
- Guía vigente: [calendario-indicadores-prueba.md](calendario-indicadores-prueba.md). Retirar primero datos ficticios y rutas/controles temporales de forma coordinada; después preparar, revisar y autorizar por separado cualquier retiro de columnas. No quitar antes el guard de producción para eludir la limpieza.

1. Inventariar por marca y por prefijos heredados; los datos previos no adquieren
   automáticamente una nueva marca de prueba.
2. Preparar una base limpia o una eliminación revisable con respaldo y autorización
   específica. No borrar automáticamente datos ni aplicar SQL destructivo.
3. Retirar el selector Indicador de prueba, el calendario temporal, sus rutas y
   cualquier excepción operativa asociada; revisar los marcadores TEMP-PRUEBA-001.
4. Retirar el selector de PDF temporal que no persiste archivos y completar la
   integración real de R2 antes de presentar una carga como evidencia guardada.
5. Verificar roles, fechas reales, cierre, validación conjunta, auditoría y rechazo
   de fechas arbitrarias con el flujo normal. Confirmar que no existen datos QA.

Este registro no autoriza limpieza de ninguna base. No se ejecutó ninguna
eliminación con la preparación de estas funciones.
