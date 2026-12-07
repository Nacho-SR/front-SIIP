
import type { FastifyInstance } from 'fastify';
import type { Pool, PoolClient } from 'pg';
import { Decimal } from 'decimal.js';
import { z } from 'zod';

import { HttpError } from '../../shared/http-error.js';
import { requireRoles } from '../auth/guards/auth.guard.js';
import { idSchema } from '../auth/schemas/auth.schema.js';
import {
  entradaDecimalSchema
} from '../evaluacion/services/calculo.service.js';
import {
  reglaMetodologiaSchema,
  contextoMetodologiaSchema
} from '../indicadores/schemas/metodologia.schema.js';
import {
  simularPorcentaje
} from '../indicadores/services/metodologia.service.js';
import {
  simularMetodologiaConfigurable,
  pendientesMetodologia
} from '../indicadores/services/metodologia-configurable.service.js';
import {
  operandosCalculo
} from '../indicadores/schemas/regla-configurable.schema.js';
import {
  inicioPeriodoValido,
  type Frecuencia
} from '../indicadores/services/periodos.service.js';

const D = Decimal.clone({
  precision: 100,
  rounding: Decimal.ROUND_HALF_UP
});

const periodoSchema = z.string().regex(
  /^\d{4}-\d{2}-\d{2}$/
);

const valoresSchema = z.record(
  z.string().regex(/^\d+$/),
  entradaDecimalSchema
).refine(
  valores => Object.keys(valores).length <= 50,
  'Se permiten hasta 50 variables.'
);

const enviarSchema = z.strictObject({
  indicadorId: idSchema,
  periodoInicio: periodoSchema,
  valores: valoresSchema,
  observaciones: z.string().max(2000).default('')
});

const revisionSchema = z.strictObject({
  decision: z.enum(['aprobar', 'observar']),
  motivo: z.string().trim().max(2000).default('')
}).superRefine((datos, ctx) => {
  if (datos.decision === 'observar' && !datos.motivo) {
    ctx.addIssue({
      code: 'custom',
      path: ['motivo'],
      message: 'Indica el motivo de la observación.'
    });
  }
});

const paramsSchema = z.strictObject({
  id: idSchema
});

type Valores = Record<string, string>;

type ReporteRow = {
  id: string;
  indicador_id: string;
  dependencia_id: string;
  periodo_inicio: string;
  valores: Valores;
  estado: string;
};

type VariableRow = {
  id: string;
  dependencia_id: string | null;
  tipo_dato: 'entero' | 'decimal';
};

type IndicadorRow = {
  activo: boolean;
  periodicidad: Frecuencia;
};

type ActivacionRow = {
  metodologia_id: string;
  version: number;
  regla: unknown;
  contexto: unknown;
};

type Resultado = {
  valor: string | null;
  semaforo: 'verde' | 'amarillo' | 'rojo' | null;
  motivo: string | null;
};

function fallo(
  status: number,
  codigo: string,
  mensaje: string
): never {
  throw new HttpError(status, codigo, mensaje);
}

async function obtenerIndicador(
  db: PoolClient,
  indicadorId: string
): Promise<IndicadorRow> {
  const { rows } = await db.query<IndicadorRow>(
    `
    SELECT activo, periodicidad
    FROM indicadores
    WHERE id = $1
    FOR UPDATE
    `,
    [indicadorId]
  );

  if (!rows[0]) {
    fallo(
      404,
      'INDICADOR_NO_ENCONTRADO',
      'El indicador no existe.'
    );
  }

  return rows[0];
}

async function leerIndicador(
  db: PoolClient,
  indicadorId: string
): Promise<IndicadorRow> {
  const { rows } = await db.query<IndicadorRow>(
    `
    SELECT activo, periodicidad
    FROM indicadores
    WHERE id = $1
    `,
    [indicadorId]
  );

  if (!rows[0]) {
    fallo(
      404,
      'INDICADOR_NO_ENCONTRADO',
      'El indicador no existe.'
    );
  }

  return rows[0];
}

async function obtenerActivacion(
  db: PoolClient,
  indicadorId: string,
  periodoInicio: string,
  frecuencia: Frecuencia
): Promise<ActivacionRow> {
  if (!inicioPeriodoValido(periodoInicio, frecuencia)) {
    fallo(
      422,
      'PERIODO_INVALIDO',
      'Selecciona un período natural válido.'
    );
  }

  const { rows } = await db.query<ActivacionRow>(
    `
    SELECT
      m.id::text AS metodologia_id,
      m.version,
      m.contexto,
      CASE
        WHEN m.tipo = 'configurable'
          THEN to_jsonb(m)->'configuracion'
        ELSE jsonb_build_object(
          'tipo', m.tipo,
          'numeradorId', m.numerador_id::text,
          'denominadorId', m.denominador_id::text,
          'amarilloDesde', m.amarillo_desde::float8,
          'verdeDesde', m.verde_desde::float8
        )
      END AS regla
    FROM activaciones_indicador a
    JOIN metodologias_indicador m
      ON m.id = a.metodologia_id
    WHERE a.indicador_id = $1
      AND a.primer_periodo <= $2::date
      AND a.desactivado_en IS NULL
    ORDER BY
      a.primer_periodo DESC,
      a.id DESC
    LIMIT 1
    `,
    [indicadorId, periodoInicio]
  );

  if (!rows[0]) {
    fallo(
      409,
      'SIN_ACTIVACION_APLICABLE',
      'El indicador no está habilitado para el período.'
    );
  }

  return rows[0];
}

async function obtenerVariables(
  db: PoolClient,
  indicadorId: string
): Promise<VariableRow[]> {
  const { rows } = await db.query<VariableRow>(
    `
    SELECT
      id::text,
      dependencia_id::text,
      tipo_dato
    FROM variables_indicador
    WHERE indicador_id = $1
    `,
    [indicadorId]
  );

  return rows;
}

function validarValores(
  variables: VariableRow[],
  dependenciaId: string,
  valores: Valores
): void {
  const asignadas = variables.filter(
    variable =>
      variable.dependencia_id === dependenciaId
  );

  if (!asignadas.length) {
    fallo(
      403,
      'SIN_VARIABLES_ASIGNADAS',
      'No tienes variables asignadas en este indicador.'
    );
  }

  const recibidas = Object.keys(valores);

  if (
    recibidas.length !== asignadas.length ||
    asignadas.some(
      variable => valores[variable.id] === undefined
    ) ||
    recibidas.some(
      id => !asignadas.some(variable => variable.id === id)
    )
  ) {
    fallo(
      422,
      'CAPTURA_INCOMPLETA',
      'Debes registrar exactamente las variables asignadas a tu dependencia.'
    );
  }

  for (const variable of asignadas) {
    const valor = new D(valores[variable.id]!);

    if (
      variable.tipo_dato === 'entero' &&
      !valor.isInteger()
    ) {
      fallo(
        422,
        'TIPO_INVALIDO',
        'Una variable requiere un número entero.'
      );
    }
  }
}

async function auditar(
  db: PoolClient,
  reporteId: string,
  actorId: string,
  accion: 'enviar' | 'reenviar' | 'aprobar' | 'observar',
  anterior: string | null,
  nuevo: string,
  detalle: object = {}
): Promise<void> {
  await db.query(
    `
    INSERT INTO auditoria_reportes (
      reporte_id,
      actor_id,
      accion,
      estado_anterior,
      estado_nuevo,
      detalle
    )
    VALUES ($1, $2, $3, $4, $5, $6::jsonb)
    `,
    [
      reporteId,
      actorId,
      accion,
      anterior,
      nuevo,
      JSON.stringify(detalle)
    ]
  );
}

// ============================================
// MOTOR COMPARTIDO
// ============================================

async function evaluarPeriodo(
  db: PoolClient,
  indicadorId: string,
  periodoInicio: string,
  frecuencia: Frecuencia,
  reportePreliminarId?: string
): Promise<{
  estado: 'calculado' | 'incompleto' | 'no_disponible';
  resultado: Resultado | null;
  motivo: string | null;
  faltantes: string[];
  version: number;
  metodologiaId: string;
}> {
  const activacion = await obtenerActivacion(
    db,
    indicadorId,
    periodoInicio,
    frecuencia
  );

  const regla = reglaMetodologiaSchema.parse(
    activacion.regla
  );

  const contexto = contextoMetodologiaSchema.parse(
    activacion.contexto
  );

  const variables = await obtenerVariables(
    db,
    indicadorId
  );

  let requeridas: string[];

  if (regla.tipo === 'porcentaje_parte_total') {
    requeridas = [
      regla.numeradorId,
      regla.denominadorId
    ];
  } else {
    const pendientes = pendientesMetodologia(
      regla,
      contexto
    );

    if (pendientes.length) {
      return {
        estado: 'no_disponible',
        resultado: null,
        motivo: pendientes.join(' '),
        faltantes: [],
        version: activacion.version,
        metodologiaId: activacion.metodologia_id
      };
    }

    const operandos = Object.values(
      operandosCalculo(regla.calculo)
    );

    if (
      operandos.some(
        operando => operando.origen !== 'periodica'
      )
    ) {
      return {
        estado: 'no_disponible',
        resultado: null,
        motivo: 'El cálculo requiere fuentes históricas o referencias no integradas.',
        faltantes: [],
        version: activacion.version,
        metodologiaId: activacion.metodologia_id
      };
    }

    requeridas = operandos.map(
      operando =>
        operando.origen === 'periodica'
          ? operando.variableId
          : ''
    );
  }

  const idsRequeridos = [...new Set(requeridas)];

  if (
    idsRequeridos.some(
      id => !variables.some(
        variable =>
          variable.id === id &&
          variable.dependencia_id !== null
      )
    )
  ) {
    fallo(
      409,
      'METODOLOGIA_INCONSISTENTE',
      'La metodología contiene variables sin responsable.'
    );
  }

  const parametros: string[] = [
    indicadorId,
    periodoInicio
  ];

  let filtroPreliminar = '';

  if (reportePreliminarId) {
    parametros.push(reportePreliminarId);

    filtroPreliminar = `
      OR id = $3
    `;
  }

  const { rows } = await db.query<ReporteRow>(
    `
    SELECT
      id::text,
      indicador_id::text,
      dependencia_id::text,
      to_char(periodo_inicio, 'YYYY-MM-DD')
        AS periodo_inicio,
      valores,
      estado
    FROM reportes_operativos
    WHERE indicador_id = $1
      AND periodo_inicio = $2::date
      AND (
        estado = 'aprobado'
        ${filtroPreliminar}
      )
    `,
    parametros
  );

  const disponibles = new Map<string, string>();

  for (const reporte of rows) {
    for (const [id, valor] of Object.entries(
      reporte.valores
    )) {
      const variable = variables.find(
        item => item.id === id
      );

      if (
        variable?.dependencia_id ===
          reporte.dependencia_id
      ) {
        disponibles.set(id, valor);
      }
    }
  }

  const faltantes = idsRequeridos.filter(
    id => !disponibles.has(id)
  );

  if (faltantes.length) {
    return {
      estado: 'incompleto',
      resultado: null,
      motivo: 'Faltan variables aprobadas para completar el cálculo.',
      faltantes,
      version: activacion.version,
      metodologiaId: activacion.metodologia_id
    };
  }

  let resultado: Resultado;

  if (regla.tipo === 'porcentaje_parte_total') {
    const numerador = new D(
      disponibles.get(regla.numeradorId)!
    );

    const denominador = new D(
      disponibles.get(regla.denominadorId)!
    );

    if (
      !numerador.isInteger() ||
      !denominador.isInteger() ||
      numerador.lt(0) ||
      denominador.lt(0) ||
      numerador.gt(Number.MAX_SAFE_INTEGER) ||
      denominador.gt(Number.MAX_SAFE_INTEGER) ||
      numerador.gt(denominador)
    ) {
      fallo(
        422,
        'CONTEOS_INVALIDOS',
        'Los valores no cumplen las reglas de parte y total.'
      );
    }

    resultado = simularPorcentaje({
      versionVariables: contexto.versionVariables,
      regla,
      numerador: numerador.toNumber(),
      denominador: denominador.toNumber()
    });
  } else {
    const operandos = operandosCalculo(
      regla.calculo
    );

    const valoresCalculo: Valores = {};

    for (const [campo, origen] of Object.entries(
      operandos
    )) {
      if (origen.origen !== 'periodica') {
        fallo(
          409,
          'FUENTE_NO_DISPONIBLE',
          'La metodología requiere una fuente no integrada.'
        );
      }

      valoresCalculo[campo] =
        disponibles.get(origen.variableId)!;
    }

    resultado = simularMetodologiaConfigurable({
      versionVariables: contexto.versionVariables,
      regla,
      valores: valoresCalculo,
      historial: []
    });
  }

  return {
    estado: 'calculado',
    resultado,
    motivo: resultado.motivo,
    faltantes: [],
    version: activacion.version,
    metodologiaId: activacion.metodologia_id
  };
}

// ============================================
// PUBLICACIÓN OFICIAL
// ============================================

async function publicarSiCompleto(
  db: PoolClient,
  indicadorId: string,
  periodoInicio: string,
  frecuencia: Frecuencia
): Promise<boolean> {
  const evaluacion = await evaluarPeriodo(
    db,
    indicadorId,
    periodoInicio,
    frecuencia
  );

  if (evaluacion.estado === 'incompleto') {
    return false;
  }

  if (
    evaluacion.estado === 'no_disponible' ||
    !evaluacion.resultado
  ) {
    fallo(
      409,
      'METODOLOGIA_NO_OPERABLE',
      evaluacion.motivo ||
      'No es posible calcular el indicador.'
    );
  }

  const { rowCount } = await db.query(
    `
    INSERT INTO resultados_indicadores (
      indicador_id,
      periodo_inicio,
      metodologia_id,
      version_metodologia,
      valor,
      semaforo,
      motivo
    )
    VALUES ($1, $2::date, $3, $4, $5, $6, $7)
    ON CONFLICT (
      indicador_id,
      periodo_inicio
    ) DO NOTHING
    `,
    [
      indicadorId,
      periodoInicio,
      evaluacion.metodologiaId,
      evaluacion.version,
      evaluacion.resultado.valor,
      evaluacion.resultado.semaforo,
      evaluacion.resultado.motivo
    ]
  );

  return rowCount === 1;
}

// ============================================
// RUTAS
// ============================================

export async function reportesRoutes(
  app: FastifyInstance,
  options: { pool?: Pool }
) {
  app.addHook('onRequest', app.requireSession);

  const pool = options.pool;

  // ==========================================
  // ENVIAR CAPTURA
  // ==========================================

  app.post<{
    Body: z.infer<typeof enviarSchema>;
  }>(
    '/reportes',
    {
      onRequest: requireRoles('captura'),
      bodyLimit: 16384,
      config: {
        rateLimit: {
          max: 20,
          timeWindow: '10 minutes'
        }
      },
      schema: {
        body: enviarSchema
      }
    },
    async (request, reply) => {
      if (!pool) {
        fallo(
          503,
          'REPORTES_NO_CONFIGURADOS',
          'El servicio de reportes no está disponible.'
        );
      }

      const actorId = request.usuario!.id;
      const dependenciaId =
        request.usuario!.dependencia_id;

      if (!dependenciaId) {
        fallo(
          403,
          'DEPENDENCIA_REQUERIDA',
          'Tu cuenta requiere una dependencia activa.'
        );
      }

      const datos = request.body;
      const db = await pool.connect();

      try {
        await db.query('BEGIN');

        const indicador = await obtenerIndicador(
          db,
          datos.indicadorId
        );

        if (!indicador.activo) {
          fallo(
            409,
            'INDICADOR_INACTIVO',
            'El indicador no está activo.'
          );
        }

        await obtenerActivacion(
          db,
          datos.indicadorId,
          datos.periodoInicio,
          indicador.periodicidad
        );

        const fecha = await db.query<{ hoy: string }>(
          `
          SELECT to_char(
            now() AT TIME ZONE 'America/Mexico_City',
            'YYYY-MM-DD'
          ) AS hoy
          `
        );

        if (
          datos.periodoInicio > fecha.rows[0]!.hoy
        ) {
          fallo(
            409,
            'PERIODO_FUTURO',
            'No se pueden enviar datos de períodos futuros.'
          );
        }

        const variables = await obtenerVariables(
          db,
          datos.indicadorId
        );

        validarValores(
          variables,
          dependenciaId,
          datos.valores
        );

        const resultadoExistente = await db.query(
          `
          SELECT id
          FROM resultados_indicadores
          WHERE indicador_id = $1
            AND periodo_inicio = $2::date
          `,
          [
            datos.indicadorId,
            datos.periodoInicio
          ]
        );

        if (resultadoExistente.rows.length) {
          fallo(
            409,
            'PERIODO_CERRADO',
            'El período ya tiene un resultado oficial.'
          );
        }

        const existente = await db.query<ReporteRow>(
          `
          SELECT
            id::text,
            indicador_id::text,
            dependencia_id::text,
            to_char(periodo_inicio, 'YYYY-MM-DD')
              AS periodo_inicio,
            valores,
            estado
          FROM reportes_operativos
          WHERE indicador_id = $1
            AND dependencia_id = $2
            AND periodo_inicio = $3::date
          FOR UPDATE
          `,
          [
            datos.indicadorId,
            dependenciaId,
            datos.periodoInicio
          ]
        );

        let reporteId: string;
        let accion: 'enviar' | 'reenviar';
        let anterior: string | null;

        const reporte = existente.rows[0];

        if (reporte) {
          if (reporte.estado !== 'observado') {
            fallo(
              409,
              'REPORTE_NO_EDITABLE',
              'Solo puedes reenviar reportes observados.'
            );
          }

          anterior = reporte.estado;
          accion = 'reenviar';
          reporteId = reporte.id;

          await db.query(
            `
            UPDATE reportes_operativos
            SET valores = $2::jsonb,
                observaciones = $3,
                estado = 'enviado',
                creado_por = $4,
                creado_en = NOW(),
                revisado_por = NULL,
                revisado_en = NULL,
                motivo_revision = NULL,
                actualizado_en = NOW()
            WHERE id = $1
            `,
            [
              reporteId,
              JSON.stringify(datos.valores),
              datos.observaciones,
              actorId
            ]
          );
        } else {
          anterior = null;
          accion = 'enviar';

          const insertado = await db.query<{
            id: string;
          }>(
            `
            INSERT INTO reportes_operativos (
              indicador_id,
              dependencia_id,
              periodo_inicio,
              valores,
              observaciones,
              creado_por
            )
            VALUES (
              $1, $2, $3::date,
              $4::jsonb, $5, $6
            )
            RETURNING id::text
            `,
            [
              datos.indicadorId,
              dependenciaId,
              datos.periodoInicio,
              JSON.stringify(datos.valores),
              datos.observaciones,
              actorId
            ]
          );

          reporteId = insertado.rows[0]!.id;
        }

        await auditar(
          db,
          reporteId,
          actorId,
          accion,
          anterior,
          'enviado'
        );

        await db.query('COMMIT');

        return reply.code(201).send({
          id: reporteId,
          estado: 'enviado',
          mensaje:
            'Reporte enviado a Seguimiento. Aún no tiene semaforización oficial.'
        });
      } catch (error) {
        await db.query('ROLLBACK');
        throw error;
      } finally {
        db.release();
      }
    }
  );

  // ==========================================
  // BANDEJA DE SEGUIMIENTO
  // ==========================================

  app.get(
    '/seguimiento/reportes',
    {
      onRequest: requireRoles('revision'),
      schema: {
        querystring: z.strictObject({})
      }
    },
    async (_request, reply) => {
      if (!pool) {
        fallo(
          503,
          'REPORTES_NO_CONFIGURADOS',
          'El servicio de reportes no está disponible.'
        );
      }

      reply.header('Cache-Control', 'no-store');

      const { rows } = await pool.query(
        `
        SELECT
          r.id::text,
          r.indicador_id::text AS "indicadorId",
          i.codigo AS "indicadorClave",
          i.nombre AS "indicadorNombre",
          r.dependencia_id::text AS "dependenciaId",
          d.nombre AS "dependenciaNombre",
          to_char(r.periodo_inicio, 'YYYY-MM-DD')
            AS "periodoInicio",
          r.valores,
          r.observaciones,
          r.estado,
          r.creado_en AS "creadoEn"
        FROM reportes_operativos r
        JOIN indicadores i
          ON i.id = r.indicador_id
        JOIN dependencias d
          ON d.id = r.dependencia_id
        WHERE r.estado = 'enviado'
        ORDER BY r.creado_en ASC
        LIMIT 100
        `
      );

      return { reportes: rows };
    }
  );

  // ==========================================
  // DETALLE DE SEGUIMIENTO
  // ==========================================

  app.get<{
    Params: { id: string };
  }>(
    '/seguimiento/reportes/:id',
    {
      onRequest: requireRoles('revision'),
      schema: {
        params: paramsSchema
      }
    },
    async (request, reply) => {
      if (!pool) {
        fallo(
          503,
          'REPORTES_NO_CONFIGURADOS',
          'El servicio de reportes no está disponible.'
        );
      }

      reply.header('Cache-Control', 'no-store');

      const { rows } = await pool.query(
        `
        SELECT
          r.id::text,
          r.indicador_id::text AS "indicadorId",
          i.codigo AS "indicadorClave",
          i.nombre AS "indicadorNombre",
          r.dependencia_id::text AS "dependenciaId",
          d.nombre AS "dependenciaNombre",
          to_char(r.periodo_inicio, 'YYYY-MM-DD')
            AS "periodoInicio",
          r.valores,
          r.observaciones,
          r.estado,
          r.creado_en AS "creadoEn"
        FROM reportes_operativos r
        JOIN indicadores i
          ON i.id = r.indicador_id
        JOIN dependencias d
          ON d.id = r.dependencia_id
        WHERE r.id = $1
        `,
        [request.params.id]
      );

      if (!rows[0]) {
        fallo(
          404,
          'REPORTE_NO_ENCONTRADO',
          'No se encontró el reporte solicitado.'
        );
      }

      return rows[0];
    }
  );

  // ==========================================
  // PREVISUALIZACIÓN
  // ==========================================

  app.get<{
    Params: { id: string };
  }>(
    '/seguimiento/reportes/:id/previsualizacion',
    {
      onRequest: requireRoles('revision'),
      schema: {
        params: paramsSchema
      }
    },
    async (request, reply) => {
      if (!pool) {
        fallo(
          503,
          'REPORTES_NO_CONFIGURADOS',
          'El servicio de reportes no está disponible.'
        );
      }

      reply.header('Cache-Control', 'no-store');

      const db = await pool.connect();

      try {
        await db.query(
          'BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY'
        );

        const { rows } = await db.query<ReporteRow>(
          `
          SELECT
            id::text,
            indicador_id::text,
            dependencia_id::text,
            to_char(periodo_inicio, 'YYYY-MM-DD')
              AS periodo_inicio,
            valores,
            estado
          FROM reportes_operativos
          WHERE id = $1
          `,
          [request.params.id]
        );

        const reporte = rows[0];

        if (!reporte) {
          fallo(
            404,
            'REPORTE_NO_ENCONTRADO',
            'No se encontró el reporte.'
          );
        }

        const indicador = await leerIndicador(
          db,
          reporte.indicador_id
        );

        const evaluacion = await evaluarPeriodo(
          db,
          reporte.indicador_id,
          reporte.periodo_inicio,
          indicador.periodicidad,
          reporte.id
        );

        await db.query('COMMIT');

        return {
          estado: evaluacion.estado,
          oficial: false,
          valor: evaluacion.resultado?.valor ?? null,
          semaforo: evaluacion.resultado?.semaforo ?? null,
          motivo: evaluacion.motivo,
          variablesFaltantes: evaluacion.faltantes,
          periodoInicio: reporte.periodo_inicio,
          versionMetodologia: evaluacion.version
        };
      } catch (error) {
        await db.query('ROLLBACK');
        throw error;
      } finally {
        db.release();
      }
    }
  );

  // ==========================================
  // APROBAR / OBSERVAR
  // ==========================================

  app.post<{
    Params: { id: string };
    Body: z.infer<typeof revisionSchema>;
  }>(
    '/seguimiento/reportes/:id/revision',
    {
      onRequest: requireRoles('revision'),
      bodyLimit: 4096,
      schema: {
        params: paramsSchema,
        body: revisionSchema
      }
    },
    async (request, reply) => {
      if (!pool) {
        fallo(
          503,
          'REPORTES_NO_CONFIGURADOS',
          'El servicio de reportes no está disponible.'
        );
      }

      const db = await pool.connect();

      try {
        await db.query('BEGIN');

        const localizado = await db.query<{
          indicador_id: string;
        }>(
          `
          SELECT indicador_id::text
          FROM reportes_operativos
          WHERE id = $1
          `,
          [request.params.id]
        );

        if (!localizado.rows[0]) {
          fallo(
            404,
            'REPORTE_NO_ENCONTRADO',
            'No se encontró el reporte.'
          );
        }

        const indicador = await obtenerIndicador(
          db,
          localizado.rows[0].indicador_id
        );

        const { rows } = await db.query<ReporteRow>(
          `
          SELECT
            id::text,
            indicador_id::text,
            dependencia_id::text,
            to_char(periodo_inicio, 'YYYY-MM-DD')
              AS periodo_inicio,
            valores,
            estado
          FROM reportes_operativos
          WHERE id = $1
          FOR UPDATE
          `,
          [request.params.id]
        );

        const reporte = rows[0];

        if (!reporte || reporte.estado !== 'enviado') {
          fallo(
            409,
            'REPORTE_NO_REVISABLE',
            'El reporte ya fue revisado o no está disponible.'
          );
        }

        const nuevoEstado =
          request.body.decision === 'aprobar'
            ? 'aprobado'
            : 'observado';

        if (
          nuevoEstado === 'aprobado' &&
          !indicador.activo
        ) {
          fallo(
            409,
            'INDICADOR_INACTIVO',
            'No se puede aprobar un indicador inactivo.'
          );
        }

        await db.query(
          `
          UPDATE reportes_operativos
          SET estado = $2,
              revisado_por = $3,
              revisado_en = NOW(),
              motivo_revision = $4,
              actualizado_en = NOW()
          WHERE id = $1
          `,
          [
            reporte.id,
            nuevoEstado,
            request.usuario!.id,
            request.body.motivo || null
          ]
        );

        await auditar(
          db,
          reporte.id,
          request.usuario!.id,
          request.body.decision,
          reporte.estado,
          nuevoEstado,
          request.body.motivo
            ? { motivo: request.body.motivo }
            : {}
        );

        let resultadoPublicado = false;

        if (nuevoEstado === 'aprobado') {
          resultadoPublicado = await publicarSiCompleto(
            db,
            reporte.indicador_id,
            reporte.periodo_inicio,
            indicador.periodicidad
          );
        }

        await db.query('COMMIT');

        return reply.code(200).send({
          id: reporte.id,
          estado: nuevoEstado,
          resultadoPublicado,
          mensaje: resultadoPublicado
            ? 'Reporte aprobado y resultado oficial generado.'
            : nuevoEstado === 'aprobado'
              ? 'Reporte aprobado. El resultado espera otras variables aprobadas o ya existe publicación.'
              : 'Reporte observado. Captura podrá corregirlo y reenviarlo.'
        });
      } catch (error) {
        await db.query('ROLLBACK');
        throw error;
      } finally {
        db.release();
      }
    }
  );

  // ==========================================
  // RESULTADOS OFICIALES PARA CONSULTA
  // ==========================================

  app.get(
    '/resultados',
    {
      schema: {
        querystring: z.strictObject({})
      }
    },
    async (_request, reply) => {
      if (!pool) {
        fallo(
          503,
          'REPORTES_NO_CONFIGURADOS',
          'El servicio de reportes no está disponible.'
        );
      }

      reply.header('Cache-Control', 'no-store');

      const { rows } = await pool.query(
        `
        SELECT
          r.indicador_id::text AS "indicadorId",
          i.codigo AS "indicadorClave",
          i.nombre AS "indicadorNombre",

          i.meta_texto AS "metaEsperada",

          CASE
            WHEN m.tipo = 'porcentaje_parte_total'
              THEN m.verde_desde::text
            ELSE NULL
          END AS "umbralVerde",

          to_char(
            r.periodo_inicio,
            'YYYY-MM-DD'
          ) AS "periodoInicio",

          r.version_metodologia AS "metodologiaVersion",
          r.valor,
          r.semaforo,
          r.motivo,
          r.calculado_en AS "calculadoEn"

        FROM resultados_indicadores r

        JOIN indicadores i
          ON i.id = r.indicador_id

        JOIN metodologias_indicador m
          ON m.id = r.metodologia_id

        ORDER BY
          r.periodo_inicio DESC,
          i.codigo ASC

        LIMIT 200
        `
      );

      return { resultados: rows };
    }
  );
}
