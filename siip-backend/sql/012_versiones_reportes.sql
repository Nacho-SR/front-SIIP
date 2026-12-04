-- Requiere SQL 011. Preparado; no ejecutar sin autorización de la base concreta.
-- No reconstruye ni asigna por inferencia la metodología de envíos anteriores.
BEGIN;
ALTER TABLE reportes_operativos
  ADD COLUMN metodologia_id BIGINT REFERENCES metodologias_indicador(id),
  ADD COLUMN version INTEGER NOT NULL DEFAULT 1 CHECK (version > 0);
CREATE INDEX idx_reportes_propios ON reportes_operativos (dependencia_id, id DESC);
-- Las versiones anteriores/nuevas se conservan completas en detalle de la
-- auditoría existente; ninguna ruta permite actualizar o eliminar esos eventos.
COMMIT;
