-- Clasificación metodológica de las variables.
-- Requiere SQL 006.
-- No activa indicadores ni modifica el motor de cálculo.

BEGIN;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_type t
        JOIN pg_namespace n ON n.oid = t.typnamespace
        WHERE t.typname = 'tipo_variable_enum'
          AND n.nspname = 'public'
    ) THEN
        CREATE TYPE public.tipo_variable_enum AS ENUM (
            'calculado',
            'fija',
            'actualizacion_periodica',
            'consolidada'
        );
    END IF;
END
$$;

ALTER TABLE public.variables_indicador
ADD COLUMN IF NOT EXISTS tipo_variable
    public.tipo_variable_enum;

COMMENT ON COLUMN public.variables_indicador.tipo_variable IS
    'Clasificación metodológica y operativa de la variable del indicador';

COMMIT;