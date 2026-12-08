import type {FastifyInstance} from 'fastify';
import {z} from 'zod';
import {HttpError} from '../../shared/http-error.js';
import {requireRoles} from '../auth/guards/auth.guard.js';
import {idSchema} from '../auth/schemas/auth.schema.js';
import {guardarAntecedenteSchema,antecedenteSchema,type GuardarAntecedente} from './schemas/antecedentes.schema.js';
import type {AntecedentesRepository} from './repositories/antecedentes.repository.js';
export async function antecedentesRoutes(app:FastifyInstance,options:{repository?:AntecedentesRepository}) {
  app.addHook('onRequest',app.requireSession);app.addHook('onRequest',requireRoles('administrador'));
  const repository=options.repository,params=z.strictObject({id:idSchema}),path='/indicadores/:id/antecedentes';
  app.addHook('preHandler',async()=>{if(!repository)throw new HttpError(503,'ANTECEDENTES_NO_CONFIGURADOS','Falta configurar PostgreSQL para antecedentes iniciales.');});
  app.get<{Params:{id:string}}>(path,{schema:{params,response:{200:z.array(antecedenteSchema)}}},request=>repository!.list(request.params.id));
  app.post<{Params:{id:string};Body:GuardarAntecedente}>(path,{bodyLimit:16384,schema:{params,body:guardarAntecedenteSchema,response:{201:antecedenteSchema}}},async(request,reply)=>reply.code(201).send(await repository!.save(request.params.id,request.body,request.usuario!.id)));
}
