# Indicadores

30/11/2026: cálculo y semáforo separados, configurables y versionados. El nuevo
formato requiere SQL 010; aplicado con autorización el 30/11/2026 solo en SIIP
local, localhost:5432/public, tras pruebas aisladas aprobadas. No se ejecuta automáticamente. Lee
`Documentacion/configuracion-calculo-semaforo.md` antes de configurar o activar:
otros tipos se guardan como preparación, con historia/referencias y operación
todavía pendientes. Se conserva el formato anterior y el bloqueo de activos.

Actualización 17/11/2026, DEC-044/045: entradas/asignaciones, metodología preparada
con versiones y simulación, y activación auditada desde el siguiente periodo natural
completo. SQL 007/008 aplicados con autorización solo en SIIP local; no se ejecutan
al iniciar ni habilitan Captura/publicación por periodo. Ver
`Documentacion/metodologia-indicadores.md` y `Documentacion/activacion-indicadores.md`.

El alcance original de alta documental se conserva como antecedente:

Alta, listado y consulta de fichas documentales desde Administrador. Ficha y
auditoría atómicas; siempre inactivas al crear. SQL 005 prepara agrupaciones,
familias e indicadores y debe aplicarse en la base autorizada. No implementa
variables operativas, captura, edición/activación ni cálculo por periodo.
Contrato y límites: `Documentacion/alta-indicadores.md` en la raíz del repositorio.
