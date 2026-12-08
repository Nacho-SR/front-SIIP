import type {FastifyInstance,FastifyError} from 'fastify';
import {z} from 'zod';
import {HttpError} from '../../shared/http-error.js';
import {requireRoles} from '../auth/guards/auth.guard.js';
import {idSchema} from '../auth/schemas/auth.schema.js';
import {fechaCalendario} from '../indicadores/services/periodos.service.js';
import {entradaDecimalSchema} from '../evaluacion/services/calculo.service.js';
import {MAX_PDF_BYTES} from './services/documentos.service.js';
import type {EvidenciasRepository} from './repositories/evidencias.repository.js';
const destino=z.strictObject({indicadorId:idSchema,periodoInicio:fechaCalendario,variableId:idSchema});
const base='/indicadores/:indicadorId/periodos/:periodoInicio/variables/:variableId';
export async function evidenciasRoutes(app:FastifyInstance,options:{repository?:EvidenciasRepository;storageAvailable?:boolean}){
 const manejarError=app.errorHandler;app.setErrorHandler<FastifyError>((e,req,reply)=>manejarError.call(app,e.code==='FST_ERR_CTP_BODY_TOO_LARGE'?new HttpError(413,'PDF_DEMASIADO_GRANDE','El archivo no debe superar 20 MiB.'):e,req,reply));
 app.addHook('onRequest',app.requireSession);app.addHook('onRequest',requireRoles('captura','revision','administrador'));app.addHook('onSend',async(_r,reply,p)=>{reply.header('Cache-Control','private, no-store');return p;});
 const repo=()=>{if(!options.repository)throw new HttpError(503,'EVIDENCIAS_NO_CONFIGURADAS','Falta configurar la operación documental.');return options.repository;};
 app.addContentTypeParser('application/pdf',{parseAs:'buffer',bodyLimit:MAX_PDF_BYTES},(_r,b,done)=>done(null,b));
 app.get<{Params:z.infer<typeof destino>}>(base+'/evidencias',{schema:{params:destino}},req=>repo().list(req.params,req.usuario!));
 const carga=z.strictObject({nombre:z.string().min(1).max(200).regex(/^[^\x00-\x1f\x7f/\\]+\.pdf$/i),version:z.coerce.number().int().nonnegative().max(2147483646)});
 app.post<{Params:z.infer<typeof destino>;Querystring:z.infer<typeof carga>;Body:Buffer}>(base+'/evidencias',{
  onRequest:[requireRoles('captura','revision'),async()=>{if(!options.storageAvailable)throw new HttpError(503,'R2_NO_CONFIGURADO','Configura un bucket privado de R2 para adjuntar evidencia.');}],
  bodyLimit:MAX_PDF_BYTES,config:{rateLimit:{max:5,timeWindow:'1 minute'}},schema:{params:destino,querystring:carga,body:z.instanceof(Buffer)}
 },async(req,reply)=>reply.code(201).send(await repo().upload(req.params,req.usuario!,req.query.nombre,req.query.version,req.body)));
 const conciliar=z.strictObject({version:z.number().int().nonnegative().max(2147483646),duplicados:entradaDecimalSchema,motivo:z.string().trim().min(1).max(2000),documentoId:idSchema,versionesConjunto:z.record(idSchema,z.number().int().positive()).refine(v=>Object.keys(v).length>0&&Object.keys(v).length<=50)});
 app.post<{Params:z.infer<typeof destino>;Body:z.infer<typeof conciliar>}>(base+'/conciliacion',{onRequest:requireRoles('revision'),schema:{params:destino,body:conciliar}},req=>repo().conciliar(req.params,req.body,req.usuario!));
 app.get<{Params:{id:string}}>('/evidencias/:id/archivo',{schema:{params:z.strictObject({id:idSchema})}},async(req,reply)=>{
  const d=await repo().download(req.params.id,req.usuario!),nombre=encodeURIComponent(d.nombre).replace(/['()*]/g,c=>'%'+c.charCodeAt(0).toString(16).toUpperCase());
  return reply.type('application/pdf').header('Content-Disposition',`attachment; filename="evidencia-${req.params.id}.pdf"; filename*=UTF-8''${nombre}`).header('X-Content-Type-Options','nosniff').header('Content-Security-Policy','sandbox').send(d.contenido);
 });
}
