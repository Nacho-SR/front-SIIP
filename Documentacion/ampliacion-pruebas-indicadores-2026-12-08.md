# Ampliación y pruebas completas de indicadores — 08/12/2026

Estado comprobado solo en PostgreSQL **SIIP local, localhost:5432/public**. Datos
ficticios QA8DIC26; no constituyen información municipal ni autorización de las
fichas del cliente. Este documento actualiza el alcance del lote inicial.

## Resultado

- 123 fichas en total: las 67 anteriores se conservaron y hay 56 de laboratorio.
- 46 casos QA activos y 10 con bloqueos esperados. Se crearon 28 fichas nuevas
  (029–056) y se activaron 14 ejemplos anteriores que ya tienen operación compatible.
- Seis referencias fijas con nueve versiones autorizadas por Administrador.
- 58 periodos nuevos publicados mediante 69 aportaciones y validación conjunta;
  totales en la base: 84 aportaciones y 65 publicaciones, incluidas las anteriores.
- Se conservaron las 12 cuentas y ocho dependencias existentes. Se reutilizaron
  las cuentas QA de Captura A/B/C, Revisión y Consulta, sin cambiar contraseñas.
- SQL 014 se probó con datos aislados y se aplicó con autorización expresa. Solo
  añade las copias de fuentes a reportes y resultados; su aplicación conservó los
  registros existentes. Las cargas posteriores sí añadieron los datos ficticios
  descritos aquí, con auditoría por los endpoints del sistema.

Los siete cálculos operables son parte/total, cociente, variación, complemento,
crecimiento real, valor directo y suma. Se probaron bandas en ambos sentidos y
límites inclusivos/exclusivos, porcentaje de meta, tendencia/meta y comparación
anterior. La cobertura representa clases de casos y fronteras del contrato actual;
no pretende enumerar combinaciones infinitas ni resolver metodologías pendientes.

## Cómo probar desde la interfaz normal

1. Iniciar sesión con las mismas cuentas QA existentes. En Captura, buscar el
   número o nombre del ejemplo; en Administración/Consulta, filtrar por PRUEBA.
2. Administrador: abrir **Administración → Variables fijas** para revisar las seis
   referencias, sus fuentes, vigencias e historial.
3. Captura A: empezar con **029**, periodo diciembre de 2026, N = `3300`.
   «Consultar fuentes automáticas» mostrará población `110000`, versión 2. El
   resultado esperado es `30 servicios por mil personas`, verde.
4. Captura A/B/C: probar **019** con A = `5`, B = `7`, C = `9`; resultado `21`,
   verde. Cada dependencia aporta su propia variable. Revisión ve el conjunto.
5. Captura A: probar **047** con ACT = `1334.025` en diciembre. Recuperará ACT de
   noviembre = `1155` e inflación = `5 %`; resultado esperado `10 %`, verde.
6. Probar **030** con V = `20`: sus antecedentes 10 → 12 → 15 permiten verde por
   dos incrementos. En **033** falta octubre: no se salta ese hueco para completar
   una tendencia. El sistema informa historial insuficiente si no cumple meta.
7. **051/052/053** permiten comprobar trimestre, semestre y año con una referencia
   que cambió en noviembre: el periodo que empezó antes del cambio usa `100000`,
   aunque una captura mensual de diciembre use `110000`.
8. **055** tiene 50 entradas: A ve 17, B ve 17 y C ve 16. **056** conserva un
   resultado decimal de 32 dígitos; Consulta y la ficha lo presentan sin convertir
   su texto exacto a Number.
9. En Consulta, elegir el corte cerrado **noviembre de 2026**: hay 30 resultados
   ficticios visibles. Los demás se consultan en su corte natural correspondiente.

En el servidor normal no se puede validar diciembre hasta el 1 de enero de 2027.
Se puede enviar y previsualizar el conjunto; las publicaciones previas permiten
inspeccionar el ciclo completo ya probado. Los ejemplos 015/017/023/035/038
incluyen cortes futuros que siguen ocultos en Consulta hasta que cierren.
No mover el reloj del equipo ni relajar el cierre para continuar la prueba manual.

Los ejercicios históricos/futuros se ejecutaron únicamente con reloj inyectado
al proceso técnico sin puerto de escucha; la aplicación normal conservó fecha
2026-12-08. Se activó por el endpoint desde el siguiente periodo completo respecto
al reloj de ese proceso. No se añadió al producto una opción para retroactividad,
un importador o un bypass de activación/cierre.

## Referencias autorizadas de laboratorio

| Clave | Versión | Valor / unidad | Vigente desde |
| --- | --- | --- | --- |
| QA8DIC26_BASE_CERO | 1 | 0 personas | 2027-01-01 |
| QA8DIC26_INFLACION_2026 | 1 | 5 % | 2026-01-01 |
| QA8DIC26_INFLACION_2027 | 1 | 5 % | 2027-01-01 |
| QA8DIC26_INFLACION_MENOS100 | 1 | -100 % | 2027-01-01 |
| QA8DIC26_POBLACION_2026 | 1 | 100000 personas | 2026-01-01 |
| QA8DIC26_POBLACION_2026 | 2 | 110000 personas | 2026-11-15 |
| QA8DIC26_POBLACION_2027 | 1 | 100000 personas | 2027-01-01 |
| QA8DIC26_POBLACION_2027 | 2 | 110000 personas | 2027-02-15 |
| QA8DIC26_POBLACION_2027 | 3 | 120000 personas | 2028-01-01 |

Todas las fuentes indican su naturaleza ficticia y quedaron auditadas con
Administrador. Para QA23, enero y febrero de 2027 utilizan `100000`; marzo utiliza
`110000`, porque la segunda vigencia comienza el 15 de febrero. El primer envío
fija el valor/versión del conjunto y sus reenvíos o aportaciones adicionales no
los sustituyen por lo que después indique el catálogo.

## Matriz de casos

A/B/C son las tres dependencias QA existentes. «Automática» identifica una fuente
que no se solicita como un campo editable. Una publicación sin color conserva su
motivo y no se convierte en incumplimiento gris, rojo ni cero. Los ejemplos 015 y
017 ahora comparan ACT con su propio antecedente; ANT queda como definición previa
sin uso operativo, y no se solicita a su antigua dependencia en Captura.

| Caso / ID | Cálculo / semáforo | Periodicidad e inicio | Entradas periódicas | Estado y último ejercicio |
| --- | --- | --- | --- | --- |
| 001 / 68 | porcentaje_parte_total / bandas heredadas | Mensual; 2027-01-01 | N→A, D→A | Activo; conservar recorrido inicial |
| 002 / 69 | porcentaje_parte_total / bandas | Mensual; 2027-01-01 | N→A, D→B | Activo; conservar recorrido inicial |
| 003 / 70 | porcentaje_parte_total / bandas | Trimestral; 2027-01-01 | N→B, D→A | Activo; conservar recorrido inicial |
| 004 / 71 | porcentaje_parte_total / bandas | Semestral; 2027-01-01 | N→A, D→A | Activo; conservar recorrido inicial |
| 005 / 72 | porcentaje_parte_total / bandas | Anual; 2027-01-01 | N→A, D→C | Activo; conservar recorrido inicial |
| 006 / 73 | porcentaje_parte_total / bandas | Mensual; 2027-01-01 | N→A, D→A | Activo; conservar recorrido inicial |
| 007 / 74 | porcentaje_parte_total / bandas | Mensual; 2027-01-01 | N→A, D→B | Activo; conservar recorrido inicial |
| 008 / 75 | porcentaje_parte_total / bandas | Mensual; 2027-01-01 | N→A, D→A | Activo; conservar recorrido inicial |
| 009 / 76 | porcentaje_parte_total / bandas | Mensual; 2027-01-01 | N→A, D→B | Activo; conservar recorrido inicial |
| 010 / 77 | porcentaje_parte_total / bandas | Mensual; 2027-01-01 | N→A, D→B | Activo; conservar recorrido inicial |
| 011 / 78 | porcentaje_parte_total / bandas | Mensual; 2027-01-01 | N→A, D→A | Activo; conservar recorrido inicial |
| 012 / 79 | porcentaje_parte_total / bandas | Mensual; 2026-11-01 | N→A, D→sin asignar | Bloqueo esperado; Asigna una dependencia responsable a todas las variables periódicas utilizadas. |
| 013 / 80 | cociente / bandas | Mensual; 2026-11-01 | N→A, D→B | Activo; 2026-11-01: 375 / amarillo |
| 014 / 81 | variacion / bandas | Mensual; 2026-09-01 | ACT→A | Activo; 2026-11-01: -100 / rojo |
| 015 / 82 | variacion / bandas | Semestral; 2026-01-01 | ACT→A | Activo; 2027-01-01: -20 / rojo |
| 016 / 83 | complemento / bandas | Mensual; 2026-11-01 | BASE→A, PARTE→B | Activo; 2026-11-01: 70 / rojo |
| 017 / 84 | crecimiento_real / bandas | Mensual; 2027-01-01 | ACT→A | Activo; 2027-02-01: 10 / verde |
| 018 / 85 | directo / bandas | Mensual; 2026-11-01 | V→B | Activo; 2026-11-01: 12.5 / rojo |
| 019 / 86 | suma / bandas | Mensual; 2026-11-01 | A→A, B→B, C→C | Activo; 2026-11-01: 21 / verde |
| 020 / 87 | porcentaje_parte_total / porcentaje_meta | Mensual; 2026-11-01 | N→A, D→B | Activo; 2026-11-01: 75 / verde |
| 021 / 88 | directo / tendencia_meta | Mensual; 2026-08-01 | V→A | Activo; 2026-11-01: 5 / rojo |
| 022 / 89 | directo / comparacion_anterior | Mensual; 2026-08-01 | V→C | Activo; 2026-11-01: 4 / verde |
| 023 / 90 | cociente / bandas | Mensual; 2027-01-01 | N→A | Activo; 2027-03-01: 30 / verde |
| 024 / 91 | suma / bandas | Mensual; 2026-11-01 | A→A, B→A, C→A | Activo; 2026-11-01: 0.6 / rojo |
| 025 / 92 | directo / tendencia_meta | Mensual; 2026-11-01 | V→B | Activo; 2026-11-01: 200 / HISTORIAL_INSUFICIENTE |
| 026 / 93 | directo / bandas | Mensual; 2026-11-01 | V→C | Activo; 2026-11-01: 5 / amarillo |
| 027 / 94 | porcentaje_parte_total / bandas | Mensual; 2026-11-01 | N→A, D→B | Bloqueo esperado; La acumulación sigue pendiente de definición e integración. |
| 028 / 95 | porcentaje_parte_total / bandas | Mensual; 2026-11-01 | N→A, D→B | Bloqueo esperado; Parte/total requiere resultado en %, conteos enteros y entradas de la misma unidad. |
| 029 / 96 | cociente / bandas | Mensual; 2026-11-01 | N→A | Activo; 2026-11-01: 25 / verde |
| 030 / 97 | directo / tendencia_meta | Mensual; 2026-09-01 | V→A | Activo; 2026-11-01: 15 / verde |
| 031 / 98 | directo / tendencia_meta | Mensual; 2026-11-01 | V→A | Activo; 2026-11-01: 100 / verde |
| 032 / 99 | directo / tendencia_meta | Mensual; 2026-09-01 | V→B | Activo; 2026-11-01: 6 / REGLA_PENDIENTE |
| 033 / 100 | directo / tendencia_meta | Mensual; 2026-09-01 | V→C | Activo; 2026-11-01: 6 / HISTORIAL_INSUFICIENTE |
| 034 / 101 | cociente / bandas | Mensual; 2026-11-01 | N→A, D→B | Activo; 2026-11-01: sin valor / DENOMINADOR_CERO |
| 035 / 102 | cociente / bandas | Mensual; 2027-01-01 | N→A | Activo; 2027-01-01: sin valor / DENOMINADOR_CERO |
| 036 / 103 | complemento / bandas | Mensual; 2026-11-01 | BASE→A, PARTE→B | Activo; 2026-11-01: sin valor / DENOMINADOR_CERO |
| 037 / 104 | variacion / bandas | Mensual; 2026-10-01 | ACT→A | Activo; 2026-11-01: sin valor / BASE_CERO |
| 038 / 105 | crecimiento_real / bandas | Mensual; 2027-01-01 | ACT→A | Activo; 2027-02-01: sin valor / AJUSTE_INFLACION_CERO |
| 039 / 106 | cociente / bandas | Mensual; 2026-11-01 | N→B, D→C | Activo; 2026-11-01: 0.125 / rojo |
| 040 / 107 | directo / bandas | Mensual; 2026-11-01 | V→C | Activo; 2026-11-01: -2 / verde |
| 041 / 108 | suma / bandas | Mensual; 2026-09-01 | V→A | Activo; 2026-11-01: 100005 / verde |
| 042 / 109 | cociente / bandas | Mensual; 2026-11-01 | Sin captura periódica | Bloqueo esperado; Se requiere al menos una entrada periódica; la evaluación sin aportaciones todavía no está integrada. |
| 043 / 110 | directo / bandas | Mensual; 2026-11-01 | V→A | Bloqueo esperado; Una fuente de captura periódica está clasificada como fija, calculada o consolidada. Corrige su origen; no puede solicitarse como captura periódica. |
| 044 / 111 | directo / bandas | Mensual; 2026-11-01 | V→A | Bloqueo esperado; Una fuente de captura periódica está clasificada como fija, calculada o consolidada. Corrige su origen; no puede solicitarse como captura periódica. |
| 045 / 112 | directo / bandas | Mensual; 2026-11-01 | V→A | Bloqueo esperado; Una fuente de captura periódica está clasificada como fija, calculada o consolidada. Corrige su origen; no puede solicitarse como captura periódica. |
| 046 / 113 | cociente / bandas | Mensual; 2026-11-01 | N→A | Bloqueo esperado; Registra y autoriza la referencia QA8DIC26_NO_EXISTE. |
| 047 / 114 | crecimiento_real / bandas | Mensual; 2026-09-01 | ACT→A | Activo; 2026-11-01: -4.761904761904761904761904761904761904761904761904761904761904761904761904761904761904761904761904762 / rojo |
| 048 / 115 | porcentaje_parte_total / bandas | Mensual; 2026-11-01 | N→A, D→B | Bloqueo esperado; Parte/total requiere resultado en %, conteos enteros y entradas de la misma unidad. Parte/total requiere entradas de la misma unidad, incluida la referencia fija. |
| 049 / 116 | variacion / bandas | Mensual; 2026-11-01 | ACT→A | Bloqueo esperado; Ese antecedente no tiene una entrada periódica con la que construir su historia. El alta de antecedentes iniciales documentados sigue pendiente; no se solicitará un valor anterior manual. |
| 050 / 117 | cociente / bandas | Mensual; 2026-11-01 | N→A, D→B | Activo; 2026-11-01: -500 / rojo |
| 051 / 118 | cociente / bandas | Trimestral; 2026-07-01 | N→A | Activo; 2026-07-01: 25 / verde |
| 052 / 119 | cociente / bandas | Semestral; 2026-01-01 | N→A | Activo; 2026-01-01: 25 / verde |
| 053 / 120 | cociente / bandas | Anual; 2026-01-01 | N→A | Activo; periodo actual sin envío para prueba manual |
| 054 / 121 | variacion / bandas | Anual; 2025-01-01 | ACT→A | Activo; 2025-01-01: sin valor / HISTORIAL_INSUFICIENTE |
| 055 / 122 | suma / bandas | Mensual; 2026-11-01 | 50 entradas → A/B/C | Activo; 2026-11-01: 50 / verde |
| 056 / 123 | directo / bandas | Mensual; 2026-11-01 | V→B | Activo; 2026-11-01: 12345678901234567890.123456789012 / verde |

## Controles comprobados y límites

- La simulación aritmética y el flujo operativo reutilizan las mismas operaciones.
  Revisión aprueba todas las aportaciones requeridas en una sola transacción.
- Captura envía solo sus entradas periódicas. Las referencias son solo lectura;
  los antecedentes de otra dependencia no se exponen a su capturista.
- Los antecedentes de cálculo salen de entradas aprobadas de ese indicador y
  metodología, con publicación de su periodo. Un resultado sin color también
  puede aportar un antecedente numérico validado. No se inventaron antecedentes
  manuales ni publicaciones históricas por SQL.
- Las tendencias consultan hasta tres resultados contiguos validados; un hueco o
  valor no calculable detiene la búsqueda. Cumplir meta conserva su vía de verde.
- Las fuentes se guardan en `fuentes_calculo` junto con el envío y la publicación.
  Una copia inexistente en un flujo que la requiere se marca como pendiente;
  no se sustituye por referencias actuales ni se recalcula lo publicado.
- La activación respeta el siguiente periodo completo y la primera vigencia de
  sus referencias. Una referencia que comienza a mitad de un trimestre puede
  retrasar el primer periodo elegible al trimestre completo siguiente.
- Se rechazaron validación anticipada, conjunto obsoleto, captura tardía/futura y
  corte futuro. La comprobación final utilizó el reloj normal. Los límites de
  solicitudes siguen activos; los grupos de laboratorio usan cuentas/IPs
  sintéticas diferenciadas sin cambiar la configuración del servidor.
- Compilaciones, pruebas unitarias, integración frontend/API/permisos y dos
  pruebas reales aisladas de PostgreSQL aprobadas; esquemas temporales eliminados.
  La revisión visual en navegador y el despliegue no forman parte de esta prueba.

Siguen pendientes: acumulación, consolidación de la misma variable entre varias
dependencias, alta administrativa de antecedentes iniciales documentados, evaluación
sin ninguna aportación periódica, gris persistido/justificación PDF y correcciones
posteriores al cierre o a la publicación. También la conciliación de las fichas del
cliente y sus parámetros particulares; estos ejemplos no la sustituyen.

## Evidencia

Los artefactos técnicos están fuera del código del producto, en
`../../QA-ampliacion-indicadores-2026-12-08/`: `lote-ampliado.json`,
`referencias-completas.json`, `flujo-0.json` a `flujo-2.json` y
`verificacion-normal.json`. Contienen IDs, variables, metodologías, versiones,
fechas de prueba y resultados; no contienen contraseñas. Las credenciales QA
continúan en el archivo local privado del lote inicial y no se incorporan a Git.
