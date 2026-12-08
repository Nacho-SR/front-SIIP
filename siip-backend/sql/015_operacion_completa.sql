-- Ampliación de operación. Aplicar solo en la base expresamente autorizada.
BEGIN;

ALTER TABLE variables_indicador ADD CONSTRAINT variables_indicador_propietario UNIQUE (indicador_id, id);
ALTER TABLE variables_indicador ADD COLUMN consolidacion text CHECK(consolidacion IN ('suma','rectificacion')),
  ADD COLUMN modo_acumulacion text CHECK(modo_acumulacion IN ('dato_periodo','total_acumulado'));
CREATE TABLE variables_dependencias(
 variable_id bigint NOT NULL REFERENCES variables_indicador(id),
 dependencia_id bigint NOT NULL REFERENCES dependencias(id),
 PRIMARY KEY(variable_id,dependencia_id)
);
CREATE INDEX variables_dependencias_responsable ON variables_dependencias(dependencia_id);
ALTER TABLE reportes_operativos ADD COLUMN evidencias jsonb NOT NULL DEFAULT '{}'::jsonb CHECK(jsonb_typeof(evidencias)='object');
CREATE TABLE documentos_operacion(
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 indicador_id bigint NOT NULL REFERENCES indicadores(id),metodologia_id bigint NOT NULL,variable_id bigint NOT NULL,
 periodo_inicio date NOT NULL,dependencia_id bigint REFERENCES dependencias(id),
 tipo text NOT NULL CHECK(tipo IN ('aporte','conciliacion')),
 version integer NOT NULL CHECK(version>0),objeto_clave text NOT NULL UNIQUE,
 nombre text NOT NULL CHECK(length(nombre) BETWEEN 1 AND 200),tamano integer NOT NULL CHECK(tamano>0 AND tamano<=20971520),
 sha256 text NOT NULL CHECK(sha256 ~ '^[a-f0-9]{64}$'),subido_por bigint NOT NULL REFERENCES usuarios(id),subido_en timestamptz NOT NULL DEFAULT now(),
 CHECK((tipo='aporte')=(dependencia_id IS NOT NULL)),
 FOREIGN KEY(indicador_id,metodologia_id) REFERENCES metodologias_indicador(indicador_id,id),
 FOREIGN KEY(indicador_id,variable_id) REFERENCES variables_indicador(indicador_id,id)
);
CREATE UNIQUE INDEX documentos_operacion_version ON documentos_operacion(metodologia_id,variable_id,periodo_inicio,tipo,COALESCE(dependencia_id,0),version);
CREATE INDEX documentos_operacion_periodo ON documentos_operacion(indicador_id,periodo_inicio,variable_id,id DESC);
CREATE TABLE conciliaciones_variable(
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 indicador_id bigint NOT NULL REFERENCES indicadores(id),metodologia_id bigint NOT NULL,variable_id bigint NOT NULL,
 periodo_inicio date NOT NULL,version integer NOT NULL CHECK(version>0),
 duplicados numeric NOT NULL CHECK(duplicados>=0 AND duplicados<1e32 AND scale(duplicados)<=32),
 valor numeric NOT NULL CHECK(valor>=0 AND valor<1e32 AND scale(valor)<=32),
 motivo text NOT NULL CHECK(length(btrim(motivo)) BETWEEN 1 AND 2000),
 documento_id bigint NOT NULL REFERENCES documentos_operacion(id),versiones_conjunto jsonb NOT NULL CHECK(jsonb_typeof(versiones_conjunto)='object'),
 revisado_por bigint NOT NULL REFERENCES usuarios(id),revisado_en timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(indicador_id,metodologia_id) REFERENCES metodologias_indicador(indicador_id,id),
 FOREIGN KEY(indicador_id,variable_id) REFERENCES variables_indicador(indicador_id,id),
 UNIQUE(metodologia_id,variable_id,periodo_inicio,version)
);
CREATE TABLE antecedentes_iniciales (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  indicador_id bigint NOT NULL REFERENCES indicadores(id),
  metodologia_id bigint NOT NULL,
  variable_id bigint,
  periodo_inicio date NOT NULL CHECK (periodo_inicio >= DATE '1900-01-01'),
  version integer NOT NULL CHECK (version > 0),
  valor numeric NOT NULL CHECK (valor > -1e32 AND valor < 1e32 AND scale(valor) <= 32),
  unidad_medida text NOT NULL CHECK (length(btrim(unidad_medida)) BETWEEN 1 AND 200),
  fuente text NOT NULL CHECK (length(btrim(fuente)) BETWEEN 1 AND 2000),
  autorizado_por bigint NOT NULL REFERENCES usuarios(id),
  autorizado_en timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (indicador_id, metodologia_id) REFERENCES metodologias_indicador(indicador_id, id),
  FOREIGN KEY (indicador_id, variable_id) REFERENCES variables_indicador(indicador_id, id)
);
CREATE UNIQUE INDEX antecedentes_version_unica ON antecedentes_iniciales (metodologia_id, COALESCE(variable_id, 0), periodo_inicio, version);
CREATE INDEX antecedentes_indicador ON antecedentes_iniciales(indicador_id,periodo_inicio DESC,id DESC);

CREATE TABLE cierres_periodo (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  indicador_id bigint NOT NULL REFERENCES indicadores(id),
  activacion_id bigint NOT NULL REFERENCES activaciones_indicador(id),
  metodologia_id bigint NOT NULL,
  periodo_inicio date NOT NULL,
  periodo_fin date NOT NULL CHECK (periodo_fin >= periodo_inicio),
  estado text NOT NULL CHECK (estado IN ('completo','incumplido')),
  obligaciones jsonb NOT NULL CHECK (jsonb_typeof(obligaciones)='array' AND jsonb_array_length(obligaciones)>0),
  faltantes jsonb NOT NULL CHECK (jsonb_typeof(faltantes)='array'),
  creado_en timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (indicador_id,metodologia_id) REFERENCES metodologias_indicador(indicador_id,id),
  CHECK ((estado='completo')=(jsonb_array_length(faltantes)=0)),
  UNIQUE (indicador_id,periodo_inicio)
);
CREATE TABLE recepciones_justificacion (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  cierre_id bigint NOT NULL REFERENCES cierres_periodo(id),
  dependencia_id bigint NOT NULL REFERENCES dependencias(id),
  estado text NOT NULL CHECK (estado IN ('abierto','cerrado')),
  version integer NOT NULL DEFAULT 1 CHECK (version>0),
  motivo text NOT NULL CHECK (length(btrim(motivo)) BETWEEN 1 AND 2000),
  actualizado_por bigint NOT NULL REFERENCES usuarios(id),
  actualizado_en timestamptz NOT NULL DEFAULT now(),
  UNIQUE(cierre_id,dependencia_id)
);
CREATE TABLE documentos_justificacion (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  recepcion_id bigint NOT NULL REFERENCES recepciones_justificacion(id),
  version integer NOT NULL CHECK(version>0),
  objeto_clave text NOT NULL UNIQUE,
  nombre text NOT NULL CHECK(length(nombre) BETWEEN 1 AND 200),
  tamano integer NOT NULL CHECK(tamano>0 AND tamano<=20971520),
  sha256 text NOT NULL CHECK(sha256 ~ '^[a-f0-9]{64}$'),
  subido_por bigint NOT NULL REFERENCES usuarios(id),
  subido_en timestamptz NOT NULL DEFAULT now(),
  UNIQUE(recepcion_id,version)
);

ALTER TABLE auditoria_configuracion DROP CONSTRAINT auditoria_configuracion_entidad_check;
ALTER TABLE auditoria_configuracion ADD CONSTRAINT auditoria_configuracion_entidad_check CHECK (entidad IN (
  'usuarios', 'dependencias', 'agrupaciones_tematicas', 'familias', 'indicadores', 'variables_indicador',
  'metodologias_indicador', 'referencias_fijas', 'antecedentes_iniciales', 'recepciones_justificacion', 'documentos_justificacion',
  'documentos_operacion','conciliaciones_variable'
));
COMMIT;
