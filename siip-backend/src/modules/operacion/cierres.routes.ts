import type {FastifyInstance,FastifyError} from 'fastify';
import {z} from 'zod';
import {HttpError} from '../../shared/http-error.js';
import {requireRoles} from '../auth/guards/auth.guard.js';
import {idSchema} from '../auth/schemas/auth.schema.js';
import {MAX_PDF_BYTES} from './services/documentos.service.js';
import type {CierresRepository} from './repositories/cierres.repository.js';
const params=z.strictObject({id:idSchema});
const recepcionSchema=z.strictObject({dependenciaId:idSchema,version:z.number().int().nonnegative().max(2147483646),estado:z.enum(['abierto','cerrado']),motivo:z.string().trim().min(1).max(2000)});
export async function cierresRoutes(app:FastifyInstance,options:{repository?:CierresRepository;storageAvailable?:boolean}) {
 const manejarError=app.errorHandler;
 app.setErrorHandler<FastifyError>((error,request,reply)=>manejarError.call(app,error.code==='FST_ERR_CTP_BODY_TOO_LARGE'?new HttpError(413,'PDF_DEMASIADO_GRANDE','El archivo no debe superar 20 MiB.'):error,request,reply));
 app.addHook('onRequest',app.requireSession);app.addHook('onRequest',requireRoles('administrador','revision','captura'));
 app.addHook('onSend',async(_req,reply,payload)=>{reply.header('Cache-Control','private, no-store');return payload;});
 const repo=()=>{if(!options.repository)throw new HttpError(503,'CIERRES_NO_CONFIGURADOS','Falta configurar PostgreSQL para cierres y justificaciones.');return options.repository;};
 app.addContentTypeParser('application/pdf',{parseAs:'buffer',bodyLimit:MAX_PDF_BYTES},(_req,body,done)=>done(null,body));
 app.get<{Querystring:{cursor?:string}}>('/cierres',{schema:{querystring:z.strictObject({cursor:idSchema.optional()})}},request=>repo().list(request.usuario!,request.query.cursor));
 app.get<{Params:{id:string}}>('/cierres/:id',{schema:{params}},request=>repo().detail(request.params.id,request.usuario!));
 app.post('/cierres/actualizar',{onRequest:requireRoles('administrador'),schema:{body:z.strictObject({})}},()=>repo().actualizar());
 app.post<{Params:{id:string};Body:z.infer<typeof recepcionSchema>}>('/cierres/:id/recepcion',{onRequest:requireRoles('administrador'),schema:{params,body:recepcionSchema}},request=>repo().cambiarRecepcion(request.params.id,request.body,request.usuario!.id));
 app.post<{Params:{id:string};Querystring:{nombre:string;version:number};Body:Buffer}>('/recepciones/:id/documentos',{
  onRequest:[requireRoles('captura'),async()=>{if(!options.storageAvailable)throw new HttpError(503,'R2_NO_CONFIGURADO','Configura el bucket privado de Cloudflare R2 antes de adjuntar documentos.');}],
  bodyLimit:MAX_PDF_BYTES,config:{rateLimit:{max:5,timeWindow:'1 minute'}},
  schema:{params,body:z.instanceof(Buffer),querystring:z.strictObject({nombre:z.string().min(1).max(200).regex(/^[^\x00-\x1f\x7f/\\]+\.pdf$/i),version:z.coerce.number().int().positive().max(2147483646)})},
 },async(request,reply)=>reply.code(201).send(await repo().upload(request.params.id,request.usuario!,request.query.nombre,request.query.version,request.body)));
 app.get<{Params:{id:string}}>('/documentos/:id',{schema:{params}},async(request,reply)=>{
  const d=await repo().download(request.params.id,request.usuario!);
  const nombre=encodeURIComponent(d.nombre).replace(/['()*]/g,c=>'%'+c.charCodeAt(0).toString(16).toUpperCase());
  return reply.type('application/pdf').header('Content-Disposition',`attachment; filename="justificacion-${request.params.id}.pdf"; filename*=UTF-8''${nombre}`)
    .header('X-Content-Type-Options','nosniff').header('Content-Security-Policy','sandbox').send(d.contenido);
 });
}
