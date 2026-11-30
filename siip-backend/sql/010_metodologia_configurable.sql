-- Separar cálculo y semáforo sin alterar versiones anteriores. Requiere SQL 007.
-- No configura ni activa indicadores. Aplicar solo en una base expresamente autorizada.
BEGIN;
ALTER TABLE metodologias_indicador
  ADD COLUMN configuracion jsonb,
  ALTER COLUMN numerador_id DROP NOT NULL,
  ALTER COLUMN denominador_id DROP NOT NULL,
  ALTER COLUMN amarillo_desde DROP NOT NULL,
  ALTER COLUMN verde_desde DROP NOT NULL;
ALTER TABLE metodologias_indicador DROP CONSTRAINT metodologias_indicador_tipo_check;
ALTER TABLE metodologias_indicador ADD CONSTRAINT metodologia_formato CHECK ((
  (tipo = 'porcentaje_parte_total' AND configuracion IS NULL
    AND numerador_id IS NOT NULL AND denominador_id IS NOT NULL
    AND amarillo_desde IS NOT NULL AND verde_desde IS NOT NULL)
  OR
  (tipo = 'configurable' AND configuracion IS NOT NULL
    AND jsonb_typeof(configuracion) = 'object'
    AND configuracion->>'tipo' = 'configurable'
    AND jsonb_typeof(configuracion->'calculo') = 'object'
    AND jsonb_typeof(configuracion->'semaforo') = 'object'
    AND configuracion ?& ARRAY['tipo', 'calculo', 'semaforo']
    AND numerador_id IS NULL AND denominador_id IS NULL
    AND amarillo_desde IS NULL AND verde_desde IS NULL)
) IS TRUE);
COMMIT;
