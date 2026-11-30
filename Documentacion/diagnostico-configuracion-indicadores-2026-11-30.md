# Configuración de indicadores: diagnóstico del 30/11/2026

## Verificación realizada

Consulta autorizada de configuración en PostgreSQL **SIIP local,
localhost:5432/public**, en transacción de solo lectura. No se consultaron
contraseñas, sesiones ni datos personales de usuarios; no se escribieron datos.

Hay **67 fichas**, **8 variables**, **4 versiones de metodología** repartidas
entre dos indicadores y **una activación**. Las 63 fichas originales siguen
inactivas, sin variables ni metodologías. Las tres dependencias registradas están
activas: IMPLAN, DIF y Dirección General de Servicios Municipales (DGSM).

Los hashes del anexo vigente, Menús y cuestionario recibido coinciden con los
de la conciliación del 24/11. No se encontró otro cuestionario respondido.
La lectura no sincronizó el catálogo antiguo con el anexo vigente.

## Candidatos y bloqueos

| Indicador | Estado comprobado | Trabajo posible y límite |
| --- | --- | --- |
| Ejemplo ficticio 130, SIIP.05.F35.004, ID 1 | Activo, N/D asignadas a DGSM, metodología v2, inicio 01/12/2026 | Conservar íntegro. No necesita nueva configuración en este lote. |
| Ejemplo ficticio 131, SIIP.07.F49.004, ID 2 | Inactivo, N/D enteras en respuestas, sin responsables ni metodología | Puede guardarse parte/total con amarillo desde 75 % y verde desde 90 %. Responsable documental: Unidad de Transparencia; no existe en el catálogo ni se infiere su asignación por variable. |
| Ejemplo ficticio 132, SIIP.08.F54.004, ID 3 | Inactivo, N/D enteras en bienes, sin responsables ni metodología | Misma regla compatible. Responsable documental: Secretaría del H. Ayuntamiento; no existe en el catálogo ni se infiere su asignación por variable. |
| Ejemplo ficticio 133, SIIP.04.F31.004, ID 4 | Inactivo, N/D asignadas a DGSM y dos metodologías guardadas | La última metodología no contiene el snapshot de ficha que ahora genera el backend; requiere actualizar contexto antes de activar. La ficha menciona Ordenamiento Territorial como responsable. Conservar las asignaciones existentes; no corregirlas automáticamente ni actualizar metodología en este lote. |
| Real SIIP.01.F09.003, ID 18, consecutivo interno 147 | Mensual, ascendente, no acumulable; sin variables ni metodología | Primera candidata real: MA/MP son conteos periódicos de mujeres. Se pueden proponer sus dos definiciones, sin valores ni responsables. La ficha indica **rojo en 75 % exacto**, pero la regla actual da amarillo: no guardar una metodología aproximada. Dirección General de Seguridad figura como unidad integradora/validadora, no como asignación autorizada para ambas entradas. |
| Real SIIP.07.F51.002, ID 63, consecutivo interno 192 | Trimestral, ascendente, no acumulable; sin variables ni metodología | Posponer: además del límite de 75 %, la definición incluye improcedencias y las variables solo solicitudes procedentes. Requiere conciliar universo antes de fijar definiciones inmutables. |

No hay una ficha original lista para configurar y activar de principio a fin
sin trabajo adicional. Menús clasifica numerosas entradas como fijas, pero el
modelo actual solo implementa entradas periódicas. No convertir referencias
fijas/históricas en campos editables para eludir esa limitación. Otros casos
dependen de tendencias, acumulaciones, decimales, consolidación o decisiones
particulares pendientes. Los conteos de preparación no son aprobaciones de ficha.

## Lote mínimo propuesto, todavía no aplicado

1. Guardar la primera metodología de los ejemplos 131 y 132, usando sus IDs de
   variables existentes y `porcentaje_parte_total`: rojo <75 %, amarillo
   75 % ≤ P <90 %, verde ≥90 %. No cambiar sus responsables ni activarlos.
2. Crear en el indicador real ID 18 únicamente estas definiciones periódicas:

   | Código | Descripción | Unidad propuesta | Tipo propuesto | Dependencia |
   | --- | --- | --- | --- | --- |
   | MA | Cantidad de mujeres con reporte 911 clasificado como prioridad alta que recibieron atención municipal especializada | mujeres | entero | Sin asignar |
   | MP | Cantidad total de mujeres con reporte clasificado como prioridad alta | mujeres | entero | Sin asignar |

Las descripciones proceden del anexo vigente y coinciden con la ficha cargada.
Unidad y tipo son la propuesta técnica para estos conteos, no una respuesta
general a G04. La API conserva inmutables las definiciones una vez registradas.
No crear PMA como entrada: es el resultado calculado.

Actor propuesto: Administrador activo ID 1, **por verificar antes de aplicar**.
Revalidar todo el lote y detenerse si cambian fichas, variables, versiones o
estado. Usar repositorios y auditoría existentes; sin migraciones. Cada guardado
tiene su transacción: si falla uno, detener y comunicar qué guardados anteriores
se confirmaron, sin borrarlos. No escribir cuentas, dependencias, datos de
captura, publicaciones, activaciones ni fichas documentales.

El script de preparación local validó los cuerpos con los esquemas del backend
y 14 comprobaciones de simulación/rechazo para los ejemplos: fronteras 75/90,
extremos, divisor cero y parte mayor que total. No es una prueba de escritura en
PostgreSQL ni acredita captura/publicación operativa.

Evidencia local fuera de Git: `QA-configuracion-indicadores-2026-11-30/`, con
inventario de solo lectura, `preparar-lote.mjs` y `lote-propuesto.json`. Estos
archivos no contienen credenciales. Aplicación pendiente de autorización
concreta conforme a [AGENTS.md](../AGENTS.md).

## Siguiente avance recomendado

Resolver técnicamente el límite **exclusivo** de amarillo para F09.003, conservando
el límite inclusivo 75 % de los ejemplos. No cambiar su ficha para acomodarla al
backend ni usar 75.0001 como sustituto de un operador. Después confirmar
responsables de MA/MP y autorización de la ficha. Las referencias fijas y la
conciliación del cuestionario son trabajos separados; este lote no las resuelve.
