import type { FastifyInstance } from 'fastify';

import { z } from 'zod';

import { HttpError } from '../../shared/http-error.js';

import {
  requireRoles
} from '../auth/guards/auth.guard.js';

import {
  idSchema
} from '../auth/schemas/auth.schema.js';

import type {
  SemaforoRepository
} from './repositories/semaforo.repository.js';

const paramsSchema = z.strictObject({
  id: idSchema
});

const fechaSchema = z.string().regex(
  /^\d{4}-(0[1-9]|1[0-2])-01$/
);

const consultaSchema = z.strictObject({
  periodoInicio: fechaSchema
});

const capturaSchema = z.strictObject({
  periodoInicio: fechaSchema,

  numerador: z.number()
    .int()
    .min(0)
    .max(Number.MAX_SAFE_INTEGER),

  denominador: z.number()
    .int()
    .min(0)
    .max(Number.MAX_SAFE_INTEGER)

}).refine(
  data => data.numerador <= data.denominador,
  {
    path: ['numerador'],
    message:
      'El numerador no puede superar al denominador.'
  }
);

const resultadoSchema = z.strictObject({
  indicadorId: z.string(),
  periodoInicio: z.string(),
  metodologiaId: z.string(),
  metodologiaVersion: z.number(),
  valor: z.string().nullable(),

  semaforo: z.enum([
    'verde',
    'amarillo',
    'rojo'
  ]).nullable(),

  motivo: z.literal(
    'DENOMINADOR_CERO'
  ).nullable(),

  provisional: z.literal(true)
});

export async function semaforoRoutes(
  app: FastifyInstance,
  options: {
    repository?: SemaforoRepository;
  }
) {

  // ==========================================
  // SEGURIDAD
  // ==========================================

  app.addHook(
    'onRequest',
    app.requireSession
  );

  app.addHook(
    'onRequest',
    requireRoles(
      'captura',
      'revision',
      'administrador'
    )
  );

  // ==========================================
  // SERVICIO NO CONFIGURADO
  // ==========================================

  if (!options.repository) {
    const unavailable = async () => {
      throw new HttpError(
        503,
        'SEMAFORO_NO_CONFIGURADO',
        'El cálculo de semaforización no está disponible.'
      );
    };

    app.get(
      '/indicadores/:id/semaforo',
      unavailable
    );

    app.post(
      '/indicadores/:id/semaforo/calcular',
      unavailable
    );

    return;
  }

  const repository = options.repository;

  // ==========================================
  // CONSULTAR REGLA VIGENTE
  // ==========================================

  app.get<{
    Params: { id: string };
    Querystring: { periodoInicio: string };
  }>(
    '/indicadores/:id/semaforo',
    {
      schema: {
        params: paramsSchema,
        querystring: consultaSchema
      }
    },

    async request => {
      return repository.obtenerRegla(
        request.params.id,
        request.query.periodoInicio
      );
    }
  );

  // ==========================================
  // CALCULAR VISTA PREVIA
  // ==========================================

  app.post<{
    Params: { id: string };

    Body: {
      periodoInicio: string;
      numerador: number;
      denominador: number;
    };
  }>(
    '/indicadores/:id/semaforo/calcular',
    {
      bodyLimit: 4096,

      config: {
        rateLimit: {
          max: 120,
          timeWindow: '1 minute'
        }
      },

      schema: {
        params: paramsSchema,
        body: capturaSchema,
        response: {
          200: resultadoSchema
        }
      }
    },

    async request => {
      return repository.calcular({
        indicadorId: request.params.id,
        periodoInicio:
          request.body.periodoInicio,
        numerador: request.body.numerador,
        denominador: request.body.denominador
      });
    }
  );
}
