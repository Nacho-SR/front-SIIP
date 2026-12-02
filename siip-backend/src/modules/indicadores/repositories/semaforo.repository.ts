
import type { Pool } from 'pg';

import { HttpError } from '../../../shared/http-error.js';

import {
  simularPorcentaje
} from '../services/metodologia.service.js';

import {
  inicioPeriodoValido,
  type Frecuencia
} from '../services/periodos.service.js';

export interface ReglaSemaforoActiva {
  indicadorId: string;
  indicadorCodigo: string;
  metodologiaId: string;
  metodologiaVersion: number;
  frecuencia: Frecuencia;
  primerPeriodo: string;
  numeradorId: string;
  denominadorId: string;
  amarilloDesde: number;
  verdeDesde: number;
  versionVariables: number;
}

export interface EntradaSemaforo {
  indicadorId: string;
  periodoInicio: string;
  numerador: number;
  denominador: number;
}

export interface ResultadoSemaforo {
  indicadorId: string;
  periodoInicio: string;
  metodologiaId: string;
  metodologiaVersion: number;
  valor: string | null;
  semaforo: 'verde' | 'amarillo' | 'rojo' | null;
  motivo: 'DENOMINADOR_CERO' | null;
  provisional: true;
}

export interface SemaforoRepository {
  obtenerRegla(
    indicadorId: string,
    periodoInicio: string
  ): Promise<ReglaSemaforoActiva>;

  calcular(
    entrada: EntradaSemaforo
  ): Promise<ResultadoSemaforo>;
}

interface ReglaRow {
  indicador_id: string;
  codigo: string;
  frecuencia: Frecuencia;
  primer_periodo: string;
  metodologia_id: string;
  version: number;
  numerador_id: string;
  denominador_id: string;
  amarillo_desde: number;
  verde_desde: number;
  version_variables: number;
}

export function createSemaforoRepository(
  pool: Pool
): SemaforoRepository {

  async function obtenerRegla(
    indicadorId: string,
    periodoInicio: string
  ): Promise<ReglaSemaforoActiva> {

    // Buscar la metodología asociada con
    // la activación vigente para el período.

    const { rows } = await pool.query<ReglaRow>(
      `
      SELECT
        i.id::text AS indicador_id,
        i.codigo,
        i.periodicidad AS frecuencia,

        to_char(
          a.primer_periodo,
          'YYYY-MM-DD'
        ) AS primer_periodo,

        m.id::text AS metodologia_id,
        m.version,

        m.numerador_id::text AS numerador_id,
        m.denominador_id::text AS denominador_id,

        m.amarillo_desde::float8 AS amarillo_desde,
        m.verde_desde::float8 AS verde_desde,

        i.version_variables

      FROM indicadores i

      JOIN activaciones_indicador a
        ON a.indicador_id = i.id

      JOIN metodologias_indicador m
        ON m.id = a.metodologia_id

      WHERE i.id = $1
        AND i.activo = true
        AND a.desactivado_en IS NULL
        AND a.primer_periodo <= $2::date

      ORDER BY
        a.primer_periodo DESC,
        a.id DESC

      LIMIT 1
      `,
      [indicadorId, periodoInicio]
    );

    const row = rows[0];

    if (!row) {
      throw new HttpError(
        409,
        'INDICADOR_SIN_METODOLOGIA_VIGENTE',
        'El indicador no tiene una metodología activa para este período.'
      );
    }

    if (
      !inicioPeriodoValido(
        periodoInicio,
        row.frecuencia
      )
    ) {
      throw new HttpError(
        422,
        'PERIODO_INVALIDO',
        'El período no corresponde a la frecuencia configurada.'
      );
    }

    return {
      indicadorId: row.indicador_id,
      indicadorCodigo: row.codigo,
      metodologiaId: row.metodologia_id,
      metodologiaVersion: row.version,
      frecuencia: row.frecuencia,
      primerPeriodo: row.primer_periodo,
      numeradorId: row.numerador_id,
      denominadorId: row.denominador_id,
      amarilloDesde: row.amarillo_desde,
      verdeDesde: row.verde_desde,
      versionVariables: row.version_variables
    };
  }

  return {
    obtenerRegla,

    async calcular(
      entrada: EntradaSemaforo
    ): Promise<ResultadoSemaforo> {

      const regla = await obtenerRegla(
        entrada.indicadorId,
        entrada.periodoInicio
      );

      const resultado = simularPorcentaje({
        versionVariables:
          regla.versionVariables,

        regla: {
          tipo: 'porcentaje_parte_total',
          numeradorId: regla.numeradorId,
          denominadorId: regla.denominadorId,
          amarilloDesde: regla.amarilloDesde,
          verdeDesde: regla.verdeDesde
        },

        numerador: entrada.numerador,
        denominador: entrada.denominador
      });

      return {
        indicadorId: entrada.indicadorId,
        periodoInicio: entrada.periodoInicio,
        metodologiaId: regla.metodologiaId,
        metodologiaVersion:
          regla.metodologiaVersion,
        valor: resultado.valor,
        semaforo: resultado.semaforo,
        motivo: resultado.motivo,
        provisional: true
      };
    }
  };
}
