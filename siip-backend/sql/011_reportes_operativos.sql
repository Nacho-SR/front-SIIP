BEGIN;

-- ============================================
-- REPORTES ENVIADOS POR CAPTURA
-- ============================================

CREATE TABLE IF NOT EXISTS reportes_operativos (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

  indicador_id BIGINT NOT NULL
    REFERENCES indicadores(id),

  dependencia_id BIGINT NOT NULL
    REFERENCES dependencias(id),

  periodo_inicio DATE NOT NULL,

  valores JSONB NOT NULL,

  observaciones TEXT NOT NULL DEFAULT '',

  estado TEXT NOT NULL DEFAULT 'enviado'
    CHECK (estado IN (
      'enviado',
      'observado',
      'aprobado'
    )),

  creado_por BIGINT NOT NULL,
  creado_en TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  revisado_por BIGINT,
  revisado_en TIMESTAMPTZ,
  motivo_revision TEXT,

  actualizado_en TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT uq_reporte_operativo
    UNIQUE (
      indicador_id,
      dependencia_id,
      periodo_inicio
    ),

  CONSTRAINT ck_reporte_valores_objeto
    CHECK (jsonb_typeof(valores) = 'object'),

  CONSTRAINT ck_reporte_observaciones
    CHECK (char_length(observaciones) <= 2000)
);

CREATE INDEX IF NOT EXISTS idx_reportes_revision
  ON reportes_operativos (estado, creado_en);

CREATE INDEX IF NOT EXISTS idx_reportes_periodo
  ON reportes_operativos (
    indicador_id,
    periodo_inicio
  );

-- ============================================
-- RESULTADOS OFICIALES
-- ============================================

CREATE TABLE IF NOT EXISTS resultados_indicadores (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

  indicador_id BIGINT NOT NULL
    REFERENCES indicadores(id),

  periodo_inicio DATE NOT NULL,

  metodologia_id BIGINT NOT NULL
    REFERENCES metodologias_indicador(id),

  version_metodologia INTEGER NOT NULL,

  valor TEXT,
  semaforo TEXT
    CHECK (
      semaforo IN ('verde', 'amarillo', 'rojo')
      OR semaforo IS NULL
    ),

  motivo TEXT,

  calculado_en TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT uq_resultado_indicador_periodo
    UNIQUE (indicador_id, periodo_inicio)
);

CREATE INDEX IF NOT EXISTS idx_resultados_periodo
  ON resultados_indicadores(periodo_inicio);

-- ============================================
-- AUDITORÍA OPERATIVA
-- ============================================

CREATE TABLE IF NOT EXISTS auditoria_reportes (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

  reporte_id BIGINT NOT NULL
    REFERENCES reportes_operativos(id),

  actor_id BIGINT NOT NULL,

  accion TEXT NOT NULL
    CHECK (
      accion IN (
        'enviar',
        'reenviar',
        'aprobar',
        'observar'
      )
    ),

  estado_anterior TEXT,
  estado_nuevo TEXT NOT NULL,

  detalle JSONB NOT NULL DEFAULT '{}'::jsonb,

  creado_en TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_auditoria_reportes
  ON auditoria_reportes (
    reporte_id,
    creado_en
  );

COMMIT;
