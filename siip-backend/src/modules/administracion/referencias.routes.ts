import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { HttpError } from '../../shared/http-error.js';
import { requireRoles } from '../auth/guards/auth.guard.js';
import { idSchema } from '../auth/schemas/auth.schema.js';
import { crearReferenciaSchema, agregarValorSchema, referenciaSchema, historialReferenciaSchema } from './schemas/referencias.schema.js';
import type { CrearReferencia, AgregarValor } from './schemas/referencias.schema.js';
import type { ReferenciasRepository } from './repositories/referencias.repository.js';

export async function referenciasRoutes(app: FastifyInstance, options: { repository?: ReferenciasRepository }) {
  app.addHook('onRequest', app.requireSession);
  app.addHook('onRequest', requireRoles('administrador'));
  const repository = options.repository;
  const params = z.strictObject({ id: idSchema });
  app.addHook('preHandler', async () => {
    if (!repository) throw new HttpError(503, 'REFERENCIAS_NO_CONFIGURADAS', 'Falta configurar PostgreSQL para variables fijas.');
  });
  app.get('/variables-fijas', { schema: { querystring: z.strictObject({}), response: { 200: z.array(referenciaSchema) } } }, () => repository!.list());
  app.get<{ Params: { id: string } }>('/variables-fijas/:id', {
    schema: { params, response: { 200: historialReferenciaSchema } },
  }, request => repository!.find(request.params.id));
  app.post<{ Body: CrearReferencia }>('/variables-fijas', {
    bodyLimit: 16384, schema: { body: crearReferenciaSchema, response: { 201: historialReferenciaSchema } },
  }, async (request, reply) => reply.code(201).send(await repository!.create(request.body, request.usuario!.id)));
  app.post<{ Params: { id: string }; Body: AgregarValor }>('/variables-fijas/:id/valores', {
    bodyLimit: 16384, schema: { params, body: agregarValorSchema, response: { 201: historialReferenciaSchema } },
  }, async (request, reply) => reply.code(201).send(await repository!.addValue(request.params.id, request.body, request.usuario!.id)));
}
