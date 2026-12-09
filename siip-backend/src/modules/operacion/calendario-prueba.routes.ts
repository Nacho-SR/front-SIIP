import type {FastifyInstance} from 'fastify';
import type {Pool} from 'pg';
import {z} from 'zod';
import {HttpError} from '../../shared/http-error.js';
import {calendarioPrueba,columnasPruebaSQL,comprobarFechaPrueba,type RelojPrueba} from '../../shared/indicadores-prueba.js';
import {requireRoles} from '../auth/guards/auth.guard.js';
import {idSchema} from '../auth/schemas/auth.schema.js';
import {fechaCalendario} from '../indicadores/services/periodos.service.js';
import type {CierresRepository} from './repositories/cierres.repository.js';
const bodySchema=z.strictObject({fecha:fechaCalendario,version:z.number().int().nonnegative().max(2147483646)});

export async function calendarioPruebaRoutes(app:FastifyInstance,opts:{pool?:Pool;habilitado:boolean;cierres?:CierresRepository}){
 app.addHook('onRequest',app.requireSession);
 app.patch<{Params:{indicadorId:string};Body:z.infer<typeof bodySchema>}>('/indicadores/:indicadorId/calendario-prueba',{
  onRequest:requireRoles('administrador','captura'),schema:{params:z.strictObject({indicadorId:idSchema}),body:bodySchema},
  config:{rateLimit:{max:10,timeWindow:'1 minute'}},
 },async req=>{
  if(!opts.habilitado)throw new HttpError(403,'PRUEBAS_NO_PERMITIDAS','El calendario de prueba no está permitido en producción.');
  if(!opts.pool)throw new HttpError(503,'CALENDARIO_NO_CONFIGURADO','Falta configurar PostgreSQL.');
  const db=await opts.pool.connect();let resultado;
  try{
   await db.query('BEGIN');
   const r=(await db.query<RelojPrueba&{activo:boolean;responsable:boolean}>(`SELECT ${columnasPruebaSQL},i.activo,
    EXISTS(SELECT 1 FROM variables_indicador v JOIN dependencias d ON d.id=$2::bigint AND d.activo
     WHERE v.indicador_id=i.id AND (v.dependencia_id=$2 OR EXISTS(SELECT 1 FROM variables_dependencias vd WHERE vd.variable_id=v.id AND vd.dependencia_id=$2))) AS responsable
    FROM indicadores i WHERE i.id=$1 FOR UPDATE OF i`,[req.params.indicadorId,req.usuario!.dependencia_id])).rows[0];
   if(!r)throw new HttpError(404,'INDICADOR_NO_ENCONTRADO','No se encontró el indicador.');
   const antes=calendarioPrueba(r);
   if(!antes)throw new HttpError(409,'INDICADOR_REAL','Solo los indicadores marcados como prueba tienen calendario modificable.');
   if(req.usuario!.rol==='captura'&&(!r.activo||!r.responsable))throw new HttpError(403,'INDICADOR_AJENO','Selecciona un indicador activo asignado a tu dependencia.');
   if(antes.version!==req.body.version)throw new HttpError(409,'CALENDARIO_DESACTUALIZADO','Cambió la fecha compartida. Actualiza el indicador antes de continuar.');
   comprobarFechaPrueba(antes,req.body.fecha);
   resultado={...antes,fechaActual:req.body.fecha,version:antes.version+1};
   await db.query('UPDATE indicadores SET fecha_actual_prueba=$2::date,version_calendario_prueba=version_calendario_prueba+1,actualizado_en=now() WHERE id=$1',[req.params.indicadorId,req.body.fecha]);
   await db.query("INSERT INTO auditoria_configuracion(actor_id,entidad,registro_id,accion,antes,despues) VALUES($1,'indicadores',$2,'modificar',$3::jsonb,$4::jsonb)",[req.usuario!.id,req.params.indicadorId,JSON.stringify({calendarioPrueba:antes}),JSON.stringify({calendarioPrueba:resultado})]);
   await db.query('COMMIT');
  }catch(e){await db.query('ROLLBACK');throw e;}finally{db.release();}
  let advertencia:string|null=null;
  try{const cierres=await opts.cierres?.actualizar([req.params.indicadorId]);if(cierres?.pendientes.length)advertencia='La fecha cambió. Hay cierres pendientes de comprobación.';}
  catch(e){app.log.error({err:e},'No se pudieron actualizar los cierres tras cambiar el calendario de prueba.');advertencia='La fecha cambió; los cierres se comprobarán automáticamente de nuevo.';}
  return {calendarioPrueba:resultado,advertencia};
 });
}
