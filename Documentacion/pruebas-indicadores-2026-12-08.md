# Lote de pruebas de indicadores — 8 de diciembre de 2026

> **Corte inicial.** Sus bloqueos y referencias propuestas describen la primera carga. La [ampliación comprobada](ampliacion-pruebas-indicadores-2026-12-08.md) actualiza el estado a 56 casos QA y siete cálculos operativos; conserva esta evidencia histórica.

Base: **SIIP local, localhost:5432/public**. Autorización del usuario: altas ficticias por los endpoints existentes y prueba técnica con reloj simulado solo para estos datos. Agrupación 99 / Familia F99; nombres marcados PRUEBA y prefijo QA8DIC26.

## Resultado

- 28 fichas nuevas y 51 variables periódicas registradas; las 67 fichas previas permanecen intactas.
- 11 activaciones desde el 1 de enero de 2027; 17 fichas preparadas conservan el rechazo real de activación.
- Cuatro dependencias y seis cuentas nuevas. El intento de segundo Capturista activo de A devolvió CAPTURISTA_YA_ASIGNADO (409).
- 45 pruebas por el endpoint del simulador: 44 respuestas válidas y un rechazo intencional de parte/total con decimales.
- 11 recorridos técnicos; 15 envíos persistidos, 7 resultados ficticios publicados y 31 eventos de auditoría operativa.

La carga usó rutas reales de Fastify mediante peticiones HTTP internas (app.inject), con sesión, Origin, CSRF, validadores y repositorios PostgreSQL reales. No se insertaron fichas, cuentas, asignaciones ni resultados mediante SQL directo. Las consultas SQL técnicas verificaron metadatos, conteos y snapshots del lote.

**El servidor normal conserva sus reglas y reloj real.** Las activaciones no son retroactivas. La prueba avanzó de enero de 2027 al cierre de cada frecuencia únicamente dentro del proceso técnico; dejó los registros ficticios identificados. Hasta que el calendario real lo permita, la UI mostrará preparación y bloqueará esos periodos futuros. Una publicación ficticia futura no convierte en cerrado el corte del servidor normal.

## Acceso y ubicación

En Administración → Indicadores, buscar PRUEBA o QA8DIC26. Los códigos van de SIIP.99.F99.001 a SIIP.99.F99.028. Las dependencias llevan las claves QA8DIC26-A, -B, -C y -SIN. Esta última no tiene asignaciones.

| Cuenta ficticia | Perfil | Dependencia |
|---|---|---|
| qa.siip.a.20261208@example.test | captura | A |
| qa.siip.b.20261208@example.test | captura | B |
| qa.siip.c.20261208@example.test | captura | C |
| qa.siip.sin.20261208@example.test | captura | SIN |
| qa.siip.revision.20261208@example.test | revision | A |
| qa.siip.consulta.20261208@example.test | consulta | Sin dependencia |

Las contraseñas generadas están solo en [accesos-prueba.local.json](../../QA-lote-indicadores-2026-12-08/accesos-prueba.local.json), fuera del repositorio. La credencial del Administrador original no se copia a ese archivo.

## Matriz de los 28 casos

P = entrada periódica; H = antecedente histórico; F = referencia fija. Una variable puede usarse como P y H. La tabla conserva las asignaciones guardadas; H/F no se sustituyen por captura manual operativa.

| Caso / ID | Frecuencia | Cálculo / semáforo | Variables / responsables | Estado de preparación | Recorrido comprobado |
|---|---|---|---|---|---|
| 001 / 68 | Mensual | Parte/total / bandas legado | N→A (entero); D→A (entero) | Activo: 2027-01-01 | aprobado y publicado |
| 002 / 69 | Mensual | Parte/total / bandas | N→A (entero); D→B (entero) | Activo: 2027-01-01 | aprobado y publicado |
| 003 / 70 | Trimestral | Parte/total / bandas | N→B (entero); D→A (entero) | Activo: 2027-01-01 | aprobado y publicado |
| 004 / 71 | Semestral | Parte/total / bandas | N→A (entero); D→A (entero) | Activo: 2027-01-01 | aprobado y publicado |
| 005 / 72 | Anual | Parte/total / bandas | N→A (entero); D→C (entero) | Activo: 2027-01-01 | aprobado y publicado |
| 006 / 73 | Mensual | Parte/total / bandas | N→A (entero); D→A (entero) | Activo: 2027-01-01 | aprobado y publicado |
| 007 / 74 | Mensual | Parte/total / bandas | N→A (entero); D→B (entero) | Activo: 2027-01-01 | enviado; falta otra dependencia, sin publicación |
| 008 / 75 | Mensual | Parte/total / bandas | N→A (entero); D→A (entero) | Activo: 2027-01-01 | observado; corrección tardía rechazada |
| 009 / 76 | Mensual | Parte/total / bandas | N→A (entero); D→B (entero) | Activo: 2027-01-01 | aprobado y publicado |
| 010 / 77 | Mensual | Parte/total / bandas | N→A (entero); D→B (entero) | Activo: 2027-01-01 | completo y pendiente de validación al cierre |
| 011 / 78 | Mensual | Parte/total / bandas | N→A (entero); D→A (entero) | Activo: 2027-01-01 | sin envío; gris persistido todavía no implementado |
| 012 / 79 | Mensual | Parte/total / bandas | N→A (entero); D→sin asignar (entero) | Inactivo: bloqueo comprobado | Guardado y simulación; activación rechazada |
| 013 / 80 | Mensual | Cociente / bandas | N→A (decimal); D→B (decimal) | Inactivo: bloqueo comprobado | Guardado y simulación; activación rechazada |
| 014 / 81 | Mensual | Variación / bandas | ACT→A (decimal) | Inactivo: bloqueo comprobado | Guardado y simulación; activación rechazada |
| 015 / 82 | Semestral | Variación / bandas | ACT→A (entero); ANT→B (entero) | Inactivo: bloqueo comprobado | Guardado y simulación; activación rechazada |
| 016 / 83 | Mensual | Complemento / bandas | BASE→A (entero); PARTE→B (entero) | Inactivo: bloqueo comprobado | Guardado y simulación; activación rechazada |
| 017 / 84 | Mensual | Crecimiento real / bandas | ACT→A (decimal); ANT→B (decimal) | Inactivo: bloqueo comprobado | Guardado y simulación; activación rechazada |
| 018 / 85 | Mensual | Valor directo / bandas | V→B (decimal) | Inactivo: bloqueo comprobado | Guardado y simulación; activación rechazada |
| 019 / 86 | Mensual | Suma / bandas | A→A (entero); B→B (entero); C→C (entero) | Inactivo: bloqueo comprobado | Guardado y simulación; activación rechazada |
| 020 / 87 | Mensual | Parte/total / porcentaje_meta | N→A (entero); D→B (entero) | Inactivo: bloqueo comprobado | Guardado y simulación; activación rechazada |
| 021 / 88 | Mensual | Valor directo / tendencia_meta | V→A (entero) | Inactivo: bloqueo comprobado | Guardado y simulación; activación rechazada |
| 022 / 89 | Mensual | Valor directo / comparacion_anterior | V→C (entero) | Inactivo: bloqueo comprobado | Guardado y simulación; activación rechazada |
| 023 / 90 | Mensual | Cociente / bandas | N→A (entero) | Inactivo: bloqueo comprobado | Guardado y simulación; activación rechazada |
| 024 / 91 | Mensual | Suma / bandas | A→A (decimal); B→A (decimal); C→A (decimal) | Inactivo: bloqueo comprobado | Guardado y simulación; activación rechazada |
| 025 / 92 | Mensual | Valor directo / tendencia_meta | V→B (entero) | Inactivo: bloqueo comprobado | Guardado y simulación; activación rechazada |
| 026 / 93 | Mensual | Valor directo / bandas | V→C (decimal) | Inactivo: bloqueo comprobado | Guardado y simulación; activación rechazada |
| 027 / 94 | Mensual | Parte/total / bandas | N→A (entero); D→B (entero) | Inactivo: bloqueo comprobado | Guardado y simulación; activación rechazada |
| 028 / 95 | Mensual | Parte/total / bandas | N→A (decimal); D→B (decimal) | Inactivo: bloqueo comprobado | Guardado y simulación; activación rechazada |

## Rechazos de activación conservados

El caso 012 está completo salvo la dependencia de D: es un bloqueo de configuración intencional. Los casos 013–028 muestran los límites actuales de operación. Los errores no se eludieron ni se cambiaron las reglas para forzar las activaciones.

- **012**: Preparación con denominador sin responsable. Asigna una dependencia responsable a todas las variables.
- **013**: Cociente decimal por mil y dos dependencias. La configuración está preparada. Su activación requiere integrar y validar los rangos, unidades y operación de este tipo de cálculo/semáforo.
- **014**: Variación con el periodo anterior de la misma variable. Falta integrar la recuperación automática de antecedentes o referencias; no se solicitarán como captura manual. La configuración está preparada. Su activación requiere integrar y validar los rangos, unidades y operación de este tipo de cálculo/semáforo.
- **015**: Variación contra el mismo semestre del año anterior. Falta integrar la recuperación automática de antecedentes o referencias; no se solicitarán como captura manual. La configuración está preparada. Su activación requiere integrar y validar los rangos, unidades y operación de este tipo de cálculo/semáforo.
- **016**: Complemento base menos parte, dos dependencias. La configuración está preparada. Su activación requiere integrar y validar los rangos, unidades y operación de este tipo de cálculo/semáforo.
- **017**: Crecimiento real con antecedente e inflación fija. Falta integrar la recuperación automática de antecedentes o referencias; no se solicitarán como captura manual. La configuración está preparada. Su activación requiere integrar y validar los rangos, unidades y operación de este tipo de cálculo/semáforo.
- **018**: Valor directo decimal con bandas descendentes. La configuración está preparada. Su activación requiere integrar y validar los rangos, unidades y operación de este tipo de cálculo/semáforo.
- **019**: Suma de tres variables de tres dependencias. La configuración está preparada. Su activación requiere integrar y validar los rangos, unidades y operación de este tipo de cálculo/semáforo.
- **020**: Parte/total semaforizado por porcentaje de meta. La configuración está preparada. Su activación requiere integrar y validar los rangos, unidades y operación de este tipo de cálculo/semáforo.
- **021**: Tendencia con meta y secuencias contiguas. Falta integrar el historial validado y contiguo para este semáforo. Las secuencias mixtas siguen pendientes de conciliación. La configuración está preparada. Su activación requiere integrar y validar los rangos, unidades y operación de este tipo de cálculo/semáforo.
- **022**: Comparación anterior: bajar, cero e incrementos. Falta integrar el historial validado y contiguo para este semáforo. Las secuencias mixtas siguen pendientes de conciliación. La configuración está preparada. Su activación requiere integrar y validar los rangos, unidades y operación de este tipo de cálculo/semáforo.
- **023**: Tasa por mil con población fija ficticia. Falta integrar la recuperación automática de antecedentes o referencias; no se solicitarán como captura manual. La configuración está preparada. Su activación requiere integrar y validar los rangos, unidades y operación de este tipo de cálculo/semáforo.
- **024**: Suma decimal de tres variables de una dependencia. La configuración está preparada. Su activación requiere integrar y validar los rangos, unidades y operación de este tipo de cálculo/semáforo.
- **025**: Tendencia sin meta: no inventar color con historia faltante. Falta integrar el historial validado y contiguo para este semáforo. Las secuencias mixtas siguen pendientes de conciliación. La configuración está preparada. Su activación requiere integrar y validar los rangos, unidades y operación de este tipo de cálculo/semáforo.
- **026**: Bandas descendentes con límite verde exclusivo. La configuración está preparada. Su activación requiere integrar y validar los rangos, unidades y operación de este tipo de cálculo/semáforo.
- **027**: Acumulable preparado: operación todavía no integrada. La configuración está preparada. Su activación requiere integrar y validar los rangos, unidades y operación de este tipo de cálculo/semáforo.
- **028**: Parte/total decimal: no confundir con conteos enteros. La configuración está preparada. Su activación requiere integrar y validar los rangos, unidades y operación de este tipo de cálculo/semáforo.

## Referencias fijas ficticias propuestas

El sistema no tiene un endpoint ni catálogo persistente de valores fijos con fuente y vigencia. Por eso estos valores se usaron **solo como hipótesis del simulador** y sus claves se conservaron en las reglas preparadas. No se afirma que estén dadas de alta como referencias consumibles; esa función es precisamente una de las faltantes.

| Clave | Valor / unidad | Inicio propuesto | Fuente |
|---|---|---|---|
| QA8DIC26_POBLACION_2027 | 100000 personas | 2027-01-01 | Población ficticia QA, sin validez oficial |
| QA8DIC26_INFLACION_2027 | 5 % | 2027-01-01 | Inflación ficticia QA, sin validez oficial |

## Recorridos operativos

- **001**: aprobado y publicado. Resultado 90.0000, semáforo verde.
- **002**: aprobado y publicado. Resultado 75, semáforo rojo.
- **003**: aprobado y publicado. Resultado 40, semáforo rojo.
- **004**: aprobado y publicado. Resultado sin valor, semáforo sin color (DENOMINADOR_CERO).
- **005**: aprobado y publicado. Resultado 100, semáforo verde.
- **006**: aprobado y publicado. Resultado 95, semáforo verde. Autor/fecha originales y versión conservados.
- **007**: enviado; falta otra dependencia, sin publicación.
- **008**: observado; corrección tardía rechazada.
- **009**: aprobado y publicado. Resultado 80, semáforo amarillo. Solo N observado/corregido; D permanece enviado e intacto.
- **010**: completo y pendiente de validación al cierre.
- **011**: sin envío; gris persistido todavía no implementado.

Se comprobaron también bandejas/variables propias por dependencia, dependencia sin asignaciones, acceso exclusivo a Captura, rechazo de escritura de Admin/Consulta, reenvío versionado, conservación de creación, aprobación conjunta y auditoría con snapshots. El último día se incluyó para capturar y se rechazó validar hasta el día siguiente. El envío completo pendiente siguió enviado; observar tras el cierre conservó el motivo y rechazó la cifra tardía.

## Lo que falta y orden propuesto

1. **Operación de cálculos con entradas periódicas.** Conectar la configuración guardada con captura, revisión y publicación de cociente, complemento, directo y suma, incluidas tres dependencias. La aritmética y el simulador ya existen, pero pendientesMetodologia solo deja activar la vía parte/total con dos conteos enteros, misma unidad, %, ascendente y no acumulable. Revisar validaciones por tipo, rangos/unidades, formulario y semáforo por bandas o porcentaje de meta antes de ampliar ese permiso. Casos 013, 016, 018–020, 024 y 026. **Es el siguiente paso recomendado.**
2. **Valores fijos con fuente y vigencia.** Alta/autorización por Administrador, consulta de solo lectura para Captura, valor vigente al inicio del periodo y snapshot del valor aplicado. Población e inflación del lote no se resuelven automáticamente. Casos 017 y 023. No crear una entrada periódica editable para aparentar una fija.
3. **Antecedentes automáticos.** Recuperar el periodo anterior o el mismo periodo del año anterior, distinguiendo variable de entrada y resultado, sin saltar huecos. Integrar antecedentes iniciales documentados y autorizados; conservar el valor utilizado sin recalcular publicaciones. Casos 014, 015 y 017. La fuente temporal ya se configura, pero no se obtiene de la BD para operar.
4. **Semáforos con historia validada.** Conectar tendencia y comparación anterior con antecedentes contiguos; usar valores validados aunque no tengan color. Mantener verde por meta cuando corresponda y separar historia insuficiente/secuencia pendiente de incumplimiento gris. Casos 021, 022 y 025. El simulador pasa estas ramas; la operación está bloqueada.
5. **Acumulación.** Definir e implementar ventana y consolidación de periodos, tratamiento de faltantes y cantidades ya acumuladas. Caso 027. Marcar Acumulable en la ficha no implementa esa operación.
6. **Cumplimiento al cierre y gris.** Falta representar el faltante/incompleto por indicador/periodo; los casos 007 y 011 siguen sin publicación, pero hoy no producen por sí mismos un registro gris. Mantener separado el completo pendiente de validación (010) y el denominador cero (004).
7. **Reapertura de justificación y documentos.** Falta el circuito de PDF, permisos, almacenamiento R2 y auditoría de la justificación, conservando el gris y sin permitir cifras tardías. La corrección observada vencida (008) permanece bloqueada, conforme a lo confirmado; no se habilita mientras falten autorización/plazo.
8. **Consulta histórica y avisos de seguimiento.** Revisar el recorrido de Revisión para consultar observados/aprobados y las notificaciones de envío, observación y validación. La bandeja actual de Revisión lista solo enviados. El historial propio y los detalles existen, pero esto no equivale a contar con todas las vistas y avisos del ciclo.

**No son cambios metodológicos autorizados por este lote.** Siguen por conciliar las respuestas pendientes del cuestionario, rangos/precisión por ficha y excepciones; no se da por aprobado admitir decimales en parte/total (028), corregir publicaciones, saltar periodos o recalcular historia. La asignación de una misma variable a varias dependencias no se introduce: cada variable tiene un responsable, y la multidependencia se prueba mediante variables distintas.

## Evidencia local

- [Manifest del lote](../../QA-lote-indicadores-2026-12-08/lote.json): IDs, fichas, variables, reglas, responsables, simulaciones y bloqueos.
- [Resultado de los recorridos](../../QA-lote-indicadores-2026-12-08/flujo.json): periodos simulados, envíos y publicaciones.
- Scripts técnicos: casos.mjs, cargar.mjs, comprobar-carga.mjs y flujo.mjs en la carpeta QA-lote-indicadores-2026-12-08 del espacio de trabajo. Son artefactos de esta carga, no un importador del producto.

El lote no cubre combinaciones infinitas ni acredita los métodos que la API rechaza activar. Cubre los siete tipos de cálculo y cuatro tipos de semáforo actuales, con escenarios positivos, fronteras y rechazos. No se modificó código de negocio ni el reloj del servidor normal; no se borró la base.

Comprobación final sin reloj simulado: la API devolvió fecha 2026-12-08, rechazó
captura de enero con CAPTURA_FUERA_DE_PLAZO y corte enero de 2027 con CORTE_ABIERTO.
El lote terminó con 11 aportaciones aprobadas, tres enviadas y una observada.
