-- Requiere 010–013. Sin cargar valores ni modificar envíos/publicaciones existentes.
BEGIN;
ALTER TABLE reportes_operativos ADD COLUMN IF NOT EXISTS fuentes_calculo jsonb
  CHECK (fuentes_calculo IS NULL OR jsonb_typeof(fuentes_calculo) = 'object');
ALTER TABLE resultados_indicadores ADD COLUMN IF NOT EXISTS fuentes_calculo jsonb
  CHECK (fuentes_calculo IS NULL OR jsonb_typeof(fuentes_calculo) = 'object');
COMMENT ON COLUMN reportes_operativos.fuentes_calculo IS 'Referencias y antecedentes fijados al primer envío del conjunto. No se actualizan en reenvíos.';
COMMENT ON COLUMN resultados_indicadores.fuentes_calculo IS 'Copia de las fuentes automáticas utilizadas en la validación. No recalcular publicaciones.';
COMMIT;
