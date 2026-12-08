-- Ejecutar solo con autorización de la base concreta y search_path comprobado.
BEGIN;

ALTER TABLE variables_indicador ADD COLUMN IF NOT EXISTS tipo_variable text;
ALTER TABLE variables_indicador DROP CONSTRAINT IF EXISTS variables_indicador_tipo_variable_check;
ALTER TABLE variables_indicador ADD CONSTRAINT variables_indicador_tipo_variable_check
  CHECK (tipo_variable IN ('calculado', 'fija', 'actualizacion_periodica', 'consolidada'));

CREATE TABLE IF NOT EXISTS referencias_fijas (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  clave text NOT NULL UNIQUE CHECK (clave ~ '^[A-Z][A-Z0-9_]{0,99}$'),
  nombre text NOT NULL CHECK (length(btrim(nombre)) BETWEEN 1 AND 300),
  unidad_medida text NOT NULL CHECK (length(btrim(unidad_medida)) BETWEEN 1 AND 200)
);

CREATE TABLE IF NOT EXISTS valores_referencia_fija (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  referencia_id bigint NOT NULL REFERENCES referencias_fijas(id),
  version integer NOT NULL CHECK (version > 0),
  valor numeric NOT NULL CHECK (valor > -1e32 AND valor < 1e32 AND scale(valor) <= 32),
  fuente text NOT NULL CHECK (length(btrim(fuente)) BETWEEN 1 AND 2000),
  vigente_desde date NOT NULL CHECK (vigente_desde BETWEEN DATE '0001-01-01' AND DATE '9999-12-31'),
  autorizado_por bigint NOT NULL REFERENCES usuarios(id),
  autorizado_en timestamptz NOT NULL DEFAULT now(),
  UNIQUE (referencia_id, version),
  UNIQUE (referencia_id, vigente_desde)
);

COMMENT ON TABLE referencias_fijas IS 'Referencias externas compartidas. No son capturas periódicas ni antecedentes históricos.';
COMMENT ON TABLE valores_referencia_fija IS 'Versiones autorizadas por Administrador. No se sobrescriben ni recalculan resultados publicados.';
ALTER TABLE auditoria_configuracion DROP CONSTRAINT auditoria_configuracion_entidad_check;
ALTER TABLE auditoria_configuracion ADD CONSTRAINT auditoria_configuracion_entidad_check CHECK (entidad IN (
  'usuarios', 'dependencias', 'agrupaciones_tematicas', 'familias', 'indicadores', 'variables_indicador', 'metodologias_indicador', 'referencias_fijas'
));
COMMIT;
