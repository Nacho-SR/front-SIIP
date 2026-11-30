# Configuración independiente de cálculo y semáforo — 30/11/2026

Solicitud del usuario: que los selectores cambien la metodología que se configura,
prueba y guarda, en lugar de limitarse a una calculadora separada. Esto amplía la
implementación técnica; no aprueba las preguntas pendientes del cuestionario ni
autoriza activar todas las fichas.

## Tipos identificados

Se cotejaron las 63 fichas de `Anexo 3_4 SIIP Sist.xlsx`, SHA-256
`24b7a60abba6210c3cd0a24d5b23d2216c5addf12b406b08236f383eb6c66b79`.
La extracción local vigente coincide con ese archivo. Menús y el cuestionario
mantienen sus límites de [conciliación](conciliacion-respuestas-cuestionario.md).

| Familia documental de semáforo | Fichas | Configuración |
| --- | ---: | --- |
| Bandas del valor del indicador | 36 | Valores altos o bajos favorables, dos límites y operadores inclusivos/exclusivos. Las unidades pueden ser %, puntos, años, eventos, etc. |
| Tendencia consecutiva o meta | 25 | Meta opcional en la unidad del resultado; dos incrementos para verde, dos no incrementos para amarillo y tres para rojo. Secuencias mixtas sin resolución: pendientes, sin color. |
| Porcentaje de cumplimiento de meta | 1 | Resultado/meta × 100, meta positiva y dos límites porcentuales. Ejemplo SIIP.01.F09.002. |
| Comparación con resultado anterior | 1 | Cero o disminución verde; igualdad positiva o aumento hasta el límite amarillo; aumento mayor rojo. Ejemplo SIIP.01.F04.002: límite 2 quejas por mil. |

La clasificación no corrige ambigüedades de fichas particulares. Por ejemplo,
una banda discreta no justifica inventar qué hacer con fracciones entre sus
valores; deben respetarse el tipo de dato y los límites autorizados.

El cálculo tiene siete opciones técnicas: **porcentaje parte/total**, **cociente
o tasa** con factor, **variación**, **complemento**, **crecimiento real**,
**valor directo** y **suma de entradas**. Porcentaje y tasa comparten la familia
aritmética de cociente. No se ejecutan fórmulas textuales ni código del Excel.
La suma no acumula periodos ni consolida dependencias automáticamente.

## Recorrido de administración

1. Guardar la ficha documental nueva, siempre inactiva.
2. Registrar sus entradas y responsables en Variables y dependencias.
3. Abrir Cálculo y semáforo, también enlazado desde la ficha recién guardada.
4. Seleccionar el cálculo: cambian sus operandos y factor, cuando corresponda.
5. Elegir el origen de cada operando: variable propia periódica, antecedente
   de una variable propia o referencia requerida. Para historia se distingue
   periodo anterior de mismo periodo del año previo. No se guarda un valor fijo
   ni se considera resuelta una referencia por escribir su clave.
6. Seleccionar el semáforo y sus parámetros. Las bandas permiten límites
   estrictos: amarillo >75 y verde ≥90 mantiene 75 exacto en rojo. Las versiones
   antiguas conservan amarillo ≥75 y sus propios umbrales.
7. Probar los mismos cálculo y semáforo seleccionados; después guardar la nueva
   versión preparada y revisar los requisitos de activación.

No hay dos selectores desconectados. El simulador recibe la misma regla que el
guardado; los valores manuales, incluida la historia hipotética contigua, son
solo de prueba y nunca se guardan como capturas o antecedentes oficiales.
La inflación se expresa en puntos porcentuales: 4 % es `4`, no `0.04`.

Se conservan versión, auditoría, bloqueo de activos, conflicto por concurrencia,
validación de variables propias, responsables activos y snapshot de ficha.
Una carga parcial/de otra ficha no habilita guardar. Cambiar ruta/cuenta o
selección invalida respuestas previas. Al cargar no se convierte ni sobrescribe
una metodología antigua; el formulario solo la representa con los dos selectores.

## Qué puede activarse

Se mantiene la vía compatible de parte/total ascendente, no acumulable, resultado
%, dos variables enteras de igual unidad y responsables activos. El formato
configurable admite también el límite amarillo exclusivo; no cambia el ejemplo
130 ni sus versiones.

Otros tipos se pueden **guardar y simular como preparación**, pero no activar
hasta integrar y validar su operación. El servidor bloquea explícitamente historia,
referencias, semáforos históricos, acumulación y combinaciones fuera de esa vía.
Escribir una clave de referencia no registra/autoriza su valor. Seleccionar un
antecedente no lo convierte en captura editable. No se recalculan publicaciones.

Las tendencias usan la vía de verde por meta del resultado evaluado y las rachas
ya descritas; los casos mixtos conservan motivo REGLA_PENDIENTE. No se implementa
verde permanente por haber cumplido una meta anterior. En operación real siguen
pendientes la integración del historial validado contiguo y la conciliación T04/T05.
Falta de historia o imposibilidad matemática deja sin color; no fabrica gris,
rojo o valor cero. La comparación se hace antes del redondeo de presentación.

## Persistencia y SQL 010

Se amplía **la tabla existente** `metodologias_indicador` con `configuracion jsonb`.
Es un catálogo cerrado de estructuras, validado con Zod; no un motor de expresiones
arbitrarias. Evita añadir columnas opcionales por cada operando/tipo de semáforo.
Las columnas de la regla antigua permanecen para sus versiones y FK existentes.

SQL 010 permite dos formatos excluyentes: legado con sus cuatro parámetros
presentes y configuración null; configurable con JSON estructurado y esos cuatro
parámetros null. CHECK IS TRUE impide eludir la forma con null en el JSON.
Las relaciones de IDs dentro de la configuración se validan en el repositorio
bajo el bloqueo del indicador; las variables no se eliminan mediante la API.
No se migra el contenido de versiones ni se cambia ningún indicador al aplicarlo.

**Estado: aplicado el 30/11/2026, con autorización expresa, únicamente en SIIP
local, localhost:5432/public.** Primero se aprobaron las dos pruebas reales de
metodología y activación en esquemas temporales, eliminados al terminar. Después
se aplicó SQL 010 y se comprobó que las cinco versiones de metodología existentes
permanecieran idénticas. Se conservaron 67 indicadores, 10 variables, una
activación y 97 eventos de auditoría. No se cargaron configuraciones ni cuentas
en public, ni se activaron indicadores. No asumir autorización para otros datos
o entornos. La lectura y los guardados legados funcionan con SQL 007;
guardar el nuevo formato sin SQL 010 responde 503 con instrucción concreta.
No se ejecutan migraciones al iniciar el backend.

El ERD `modelo_borrador_v02.drawio` y el modelo de 13 tablas son antecedentes;
no se sustituyen ni se presentan como esquema aplicado. Este cambio acotado
amplía SQL 007, sin crear el modelo operativo de capturas/referencias.

## API y comprobación

Se reutilizan GET/PUT `/administracion/indicadores/{id}/metodologia` y POST
`/administracion/indicadores/{id}/metodologia/simular`, relativos a `/api/v1`.
El formato viejo sigue aceptado. El nuevo usa:

```json
{
  "version": 0,
  "versionVariables": 1,
  "regla": {
    "tipo": "configurable",
    "calculo": {
      "tipo": "directo",
      "variable": { "origen": "periodica", "variableId": "1" }
    },
    "semaforo": {
      "tipo": "bandas",
      "sentido": "descendente",
      "amarillo": "10",
      "verde": "5",
      "incluyeAmarillo": true,
      "incluyeVerde": true
    }
  }
}
```

En simulación se omite `version` y se añaden `valores`, por ejemplo
`{"variable":"5"}`, e `historial` opcional (hasta tres cadenas decimales).
Las entradas exigen hasta 32 dígitos y punto decimal, sin exponentes o comas.
Los conteos parte/total conservan enteros seguros, no negativos y N ≤ D.
Los demás tipos respetan entero/decimal de la variable vinculada en la simulación.

Sesión exclusiva de Administrador, Origin y CSRF en escrituras/simulaciones,
`no-store`, límite 32768 bytes, JSON estricto y valores parametrizados en `pg`.
OpenAPI deriva sus estructuras Zod; las restricciones relacionales y de orden
de umbrales se explican junto a los esquemas.

Pruebas preparadas: aritmética/semáforos, fronteras estrictas, tendencias incompletas,
rechazo de expresiones, pertenencia, auditoría/rollback, versiones previas, cuatro
perfiles, selector→API→guardado→recarga y compilaciones. Las integraciones reales
de metodología y activación incluyen SQL 010 en esquemas temporales; no ejecutarlas
sin autorización concreta para cada base. Las dos integraciones reales se
aprobaron el 30/11/2026; la revisión visual permanece pendiente.

Evidencias locales: [pruebas aisladas](../../QA-configuracion-indicadores-2026-11-30/sql-010-pruebas-aisladas.log)
y [aplicación y conservación de datos](../../QA-configuracion-indicadores-2026-11-30/sql-010-aplicado.json).
