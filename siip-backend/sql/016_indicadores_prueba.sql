BEGIN;

-- TEMP-PRUEBA-001: retirar según Documentacion/temporales-pruebas-produccion.md.
ALTER TABLE indicadores ADD COLUMN IF NOT EXISTS es_prueba BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE indicadores ADD COLUMN IF NOT EXISTS fecha_alta_prueba DATE;
ALTER TABLE indicadores ADD COLUMN IF NOT EXISTS fecha_actual_prueba DATE;
ALTER TABLE indicadores ADD COLUMN IF NOT EXISTS version_calendario_prueba INTEGER NOT NULL DEFAULT 0;
ALTER TABLE activaciones_indicador ADD COLUMN IF NOT EXISTS fecha_desactivacion_prueba DATE;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='indicadores'::regclass AND conname='ck_indicador_calendario_prueba') THEN
    ALTER TABLE indicadores ADD CONSTRAINT ck_indicador_calendario_prueba CHECK (
      version_calendario_prueba >= 0 AND (
        (NOT es_prueba AND fecha_alta_prueba IS NULL AND fecha_actual_prueba IS NULL AND version_calendario_prueba=0)
        OR (es_prueba AND fecha_alta_prueba IS NOT NULL AND fecha_actual_prueba IS NOT NULL
          AND fecha_alta_prueba >= DATE '1900-01-01' AND fecha_actual_prueba <= DATE '9999-12-31'
          AND fecha_actual_prueba >= fecha_alta_prueba)
      )
    );
  END IF;
END $$;

COMMIT;
