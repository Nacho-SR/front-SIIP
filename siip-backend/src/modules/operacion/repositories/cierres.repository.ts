import {fechaPruebaSQL,columnasPruebaSQL,fechaOperacion,type RelojPrueba} from '../../../shared/indicadores-prueba.js';
import type {Pool,PoolClient} from 'pg';
import {createHash,randomUUID} from 'node:crypto';
import {HttpError} from '../../../shared/http-error.js';
import {reglaMetodologiaSchema,contextoMetodologiaSchema} from '../../indicadores/schemas/metodologia.schema.js';
import {idsPeriodicos} from '../../indicadores/services/metodologia-configurable.service.js';
import {evaluarCumplimiento,periodosCerrados,type ObligacionPeriodo} from '../services/cierre.service.js';
import {validarPdf,type DocumentStorage} from '../services/documentos.service.js';
import {responsablesVariable} from '../../indicadores/services/variables.service.js';
import {inicioPeriodoValido} from '../../indicadores/services/periodos.service.js';
type DB=Pool|PoolClient;
type Usuario={id:string;rol:string;dependencia_id:string|null};
type Cierre={id:string;indicadorId:string;clave:string;nombre:string;metodologiaId:string;periodoInicio:string;periodoFin:string;estado:'completo'|'incumplido';obligaciones:ObligacionPeriodo[];faltantes:{variableId:string;dependenciaId:string}[];creadoEn:Date};
type Recepcion={id:string;cierreId:string;dependenciaId:string;dependenciaNombre:string;estado:'abierto'|'cerrado';version:number;motivo:string;actualizadoPor:string;actualizadoEn:Date};
type Documento={id:string;recepcionId:string;version:number;nombre:string;tamano:number;sha256:string;subidoPor:string;subidoEn:Date};
const columnasCierre=`c.id::text,c.indicador_id::text AS "indicadorId",i.codigo AS clave,i.nombre,c.metodologia_id::text AS "metodologiaId",
 to_char(c.periodo_inicio,'YYYY-MM-DD') AS "periodoInicio",to_char(c.periodo_fin,'YYYY-MM-DD') AS "periodoFin",c.estado,c.obligaciones,c.faltantes,c.creado_en AS "creadoEn"`;
const columnasRecepcion=`r.id::text,r.cierre_id::text AS "cierreId",r.dependencia_id::text AS "dependenciaId",d.nombre AS "dependenciaNombre",r.estado,r.version,r.motivo,r.actualizado_por::text AS "actualizadoPor",r.actualizado_en AS "actualizadoEn"`;
const columnasDocumento=`id::text,recepcion_id::text AS "recepcionId",version,nombre,tamano,sha256,subido_por::text AS "subidoPor",subido_en AS "subidoEn"`;
const errorDB=(e:unknown):never=>{if(['42P01','42703'].includes((e as {code?:string}).code??''))throw new HttpError(503,'CIERRES_NO_CONFIGURADOS','Falta aplicar SQL 015 para cierres y justificaciones.');throw e;};
async function cierre(db:DB,id:string){const row=(await db.query<Cierre>(`SELECT ${columnasCierre} FROM cierres_periodo c JOIN indicadores i ON i.id=c.indicador_id WHERE c.id=$1`,[id])).rows[0];if(!row)throw new HttpError(404,'CIERRE_NO_ENCONTRADO','No se encontró el cierre.');return row;}
function puedeLeer(c:Cierre,u:Usuario){return u.rol!=='captura'||c.obligaciones.some(o=>o.dependenciaIds.includes(u.dependencia_id??''));}
async function recepcion(db:DB,id:string,lock=false){const r=(await db.query<Recepcion>(`SELECT ${columnasRecepcion} FROM recepciones_justificacion r JOIN dependencias d ON d.id=r.dependencia_id WHERE r.id=$1${lock?' FOR UPDATE OF r':''}`,[id])).rows[0];if(!r)throw new HttpError(404,'RECEPCION_NO_ENCONTRADA','No se encontró la recepción documental.');return r;}
async function auditar(db:DB,actor:string,entidad:string,id:string,antes:unknown,despues:unknown){await db.query(`INSERT INTO auditoria_configuracion(actor_id,entidad,registro_id,accion,antes,despues) VALUES($1,$2,$3,$4,$5::jsonb,$6::jsonb)`,[actor,entidad,id,antes?'modificar':'crear',antes?JSON.stringify(antes):null,JSON.stringify(despues)]);}
export function createCierresRepository(pool:Pool,storage?:DocumentStorage,onLimpiezaFallida=(key:string)=>console.error('Carga documental pendiente de conciliación:',key)) {
 return {
  async actualizar(indicadorIds?:string[]){
   try{
    const hoy=(await pool.query<{hoy:string}>("SELECT to_char(now() AT TIME ZONE 'America/Mexico_City','YYYY-MM-DD') AS hoy")).rows[0]!.hoy;
    const activaciones=(await pool.query<{id:string;indicadorId:string;metodologiaId:string;primerPeriodo:string;fechaReferencia?:string;desactivadoEn:string|null;contexto:unknown;regla:unknown}>(`
      SELECT a.id::text,a.indicador_id::text AS "indicadorId",a.metodologia_id::text AS "metodologiaId",to_char(a.primer_periodo,'YYYY-MM-DD') AS "primerPeriodo",
       CASE WHEN to_jsonb(i)->>'es_prueba'='true' THEN coalesce(to_jsonb(a)->>'fecha_desactivacion_prueba',to_char(a.desactivado_en AT TIME ZONE 'America/Mexico_City','YYYY-MM-DD')) ELSE to_char(a.desactivado_en AT TIME ZONE 'America/Mexico_City','YYYY-MM-DD') END AS "desactivadoEn",to_char(coalesce(${fechaPruebaSQL},$1::date),'YYYY-MM-DD') AS "fechaReferencia",m.contexto,
       CASE WHEN m.tipo='configurable' THEN to_jsonb(m)->'configuracion' ELSE jsonb_build_object('tipo',m.tipo,'numeradorId',m.numerador_id::text,'denominadorId',m.denominador_id::text,'amarilloDesde',m.amarillo_desde,'verdeDesde',m.verde_desde) END AS regla
      FROM activaciones_indicador a JOIN metodologias_indicador m ON m.id=a.metodologia_id JOIN indicadores i ON i.id=a.indicador_id
      WHERE a.primer_periodo<coalesce(${fechaPruebaSQL},$1::date) AND ($2::bigint[] IS NULL OR a.indicador_id=ANY($2::bigint[])) ORDER BY a.id`,[hoy,indicadorIds??null])).rows;
    const existentes=new Set((await pool.query<{clave:string}>(`SELECT indicador_id::text||':'||to_char(periodo_inicio,'YYYY-MM-DD') AS clave FROM cierres_periodo WHERE ($1::bigint[] IS NULL OR indicador_id=ANY($1::bigint[]))`,[indicadorIds??null])).rows.map(r=>r.clave));
    let nuevos=0,incumplidos=0;const pendientes:{activacionId:string;indicadorId:string;motivo:string}[]=[];
    for(const a of activaciones){
     const ctx=contextoMetodologiaSchema.safeParse(a.contexto),r=reglaMetodologiaSchema.safeParse(a.regla);
     if(!ctx.success||!r.success){pendientes.push({activacionId:a.id,indicadorId:a.indicadorId,motivo:'Metodología histórica no comprobada.'});continue;}
     const contexto=ctx.data,ids=idsPeriodicos(r.data);
     const obligaciones=contexto.variables.filter(v=>ids.includes(v.id)).map(v=>({variableId:v.id,dependenciaIds:responsablesVariable(v)}));
     if(!ids.length||obligaciones.length!==ids.length||obligaciones.some(o=>!o.dependenciaIds.length)||!inicioPeriodoValido(a.primerPeriodo,contexto.frecuencia)){pendientes.push({activacionId:a.id,indicadorId:a.indicadorId,motivo:'Faltan obligaciones, responsables o un inicio natural comprobado.'});continue;}
     for(const p of periodosCerrados(a.primerPeriodo,contexto.frecuencia,a.fechaReferencia??hoy,a.desactivadoEn)){
      if(existentes.has(a.indicadorId+':'+p.inicio))continue;
      if(nuevos>=60){pendientes.push({activacionId:a.id,indicadorId:a.indicadorId,motivo:'Cierres pendientes del siguiente lote automático.'});return {fechaServidor:hoy,nuevos,incumplidos,pendientes};}
      const db=await pool.connect();try{
       await db.query('BEGIN');const vigente=(await db.query<RelojPrueba>(`SELECT id,${columnasPruebaSQL} FROM indicadores i WHERE id=$1 FOR UPDATE`,[a.indicadorId])).rows[0];
       if(vigente&&p.fin>=fechaOperacion(vigente,hoy)){await db.query('COMMIT');continue;}
       if((await db.query('SELECT id FROM cierres_periodo WHERE indicador_id=$1 AND periodo_inicio=$2::date',[a.indicadorId,p.inicio])).rows.length){await db.query('COMMIT');continue;}
       const publicado=(await db.query('SELECT id FROM resultados_indicadores WHERE indicador_id=$1 AND periodo_inicio=$2::date',[a.indicadorId,p.inicio])).rows.length>0;
       const rows=(await db.query<{dependenciaId:string;estado:string;valores:Record<string,string>}>(`SELECT dependencia_id::text AS "dependenciaId",estado,valores FROM reportes_operativos WHERE indicador_id=$1 AND periodo_inicio=$2::date AND metodologia_id=$3`,[a.indicadorId,p.inicio,a.metodologiaId])).rows;
       const result=evaluarCumplimiento(obligaciones,rows,publicado);
       await db.query(`INSERT INTO cierres_periodo(indicador_id,activacion_id,metodologia_id,periodo_inicio,periodo_fin,estado,obligaciones,faltantes) VALUES($1,$2,$3,$4::date,$5::date,$6,$7::jsonb,$8::jsonb)`,[a.indicadorId,a.id,a.metodologiaId,p.inicio,p.fin,result.estado,JSON.stringify(obligaciones),JSON.stringify(result.faltantes)]);
       await db.query('COMMIT');nuevos++;if(result.estado==='incumplido')incumplidos++;
      }catch(e){await db.query('ROLLBACK');throw e;}finally{db.release();}
     }
    }
    return{fechaServidor:hoy,nuevos,incumplidos,pendientes};
   }catch(e){return errorDB(e);}
  },
  async list(u:Usuario,cursor?:string){try{
   const rows=(await pool.query<Cierre>(`SELECT ${columnasCierre} FROM cierres_periodo c JOIN indicadores i ON i.id=c.indicador_id
     WHERE c.estado='incumplido' AND ($1::bigint IS NULL OR c.id<$1::bigint) AND ($2::bigint IS NULL OR EXISTS
       (SELECT 1 FROM jsonb_array_elements(c.obligaciones) o WHERE (o->'dependenciaIds') ? $2::text)) ORDER BY c.id DESC LIMIT 51`,[cursor??null,u.rol==='captura'?u.dependencia_id:null])).rows;
   return{cierres:rows.slice(0,50).map(c=>({...c,faltantes:u.rol==='captura'?c.faltantes.filter(f=>f.dependenciaId===u.dependencia_id):c.faltantes,obligaciones:undefined})),siguienteCursor:rows.length>50?rows[49]!.id:null,almacenamientoDisponible:!!storage};
  }catch(e){return errorDB(e);}},
  async detail(id:string,u:Usuario){try{
   const c=await cierre(pool,id);if(!puedeLeer(c,u))throw new HttpError(403,'CIERRE_AJENO','No tienes acceso al cierre.');
   const rows=(await pool.query<Recepcion>(`SELECT ${columnasRecepcion} FROM recepciones_justificacion r JOIN dependencias d ON d.id=r.dependencia_id WHERE r.cierre_id=$1 AND ($2::bigint IS NULL OR r.dependencia_id=$2) ORDER BY r.id`,[id,u.rol==='captura'?u.dependencia_id:null])).rows;
   const documentos=rows.length?(await pool.query<Documento>(`SELECT ${columnasDocumento} FROM documentos_justificacion WHERE recepcion_id=ANY($1::bigint[]) ORDER BY id DESC`,[rows.map(r=>r.id)])).rows:[];
   const ids=[...new Set(c.faltantes.map(f=>f.dependenciaId))];
   const deps=(await pool.query<{id:string;nombre:string}>(`SELECT id::text,nombre FROM dependencias WHERE id=ANY($1::bigint[]) AND ($2::bigint IS NULL OR id=$2)`,[ids,u.rol==='captura'?u.dependencia_id:null])).rows;
   return{...c,obligaciones:undefined,faltantes:u.rol==='captura'?c.faltantes.filter(f=>f.dependenciaId===u.dependencia_id):c.faltantes,dependenciasFaltantes:deps,recepciones:rows,documentos,almacenamientoDisponible:!!storage};
  }catch(e){return errorDB(e);}},
  async cambiarRecepcion(cierreId:string,data:{dependenciaId:string;version:number;estado:'abierto'|'cerrado';motivo:string},actor:string){const db=await pool.connect();try{
   await db.query('BEGIN');await db.query('SELECT id FROM cierres_periodo WHERE id=$1 FOR UPDATE',[cierreId]);const c=await cierre(db,cierreId);
   if(c.estado!=='incumplido'||!c.faltantes.some(f=>f.dependenciaId===data.dependenciaId))throw new HttpError(422,'SIN_INCUMPLIMIENTO_PROPIO','Solo se abre recepción para dependencias con aportaciones faltantes en ese cierre.');
   const before=(await db.query<Recepcion>(`SELECT ${columnasRecepcion} FROM recepciones_justificacion r JOIN dependencias d ON d.id=r.dependencia_id WHERE r.cierre_id=$1 AND r.dependencia_id=$2 FOR UPDATE OF r`,[cierreId,data.dependenciaId])).rows[0];
   if((before?.version??0)!==data.version)throw new HttpError(409,'RECEPCION_DESACTUALIZADA','Cambió la recepción documental. Recarga antes de continuar.');
   let id:string;
   if(before){await db.query(`UPDATE recepciones_justificacion SET estado=$2,version=version+1,motivo=$3,actualizado_por=$4,actualizado_en=now() WHERE id=$1`,[before.id,data.estado,data.motivo,actor]);id=before.id;}
   else{if(data.estado!=='abierto')throw new HttpError(422,'RECEPCION_NO_ABIERTA','Abre primero la recepción documental.');id=(await db.query<{id:string}>(`INSERT INTO recepciones_justificacion(cierre_id,dependencia_id,estado,motivo,actualizado_por) VALUES($1,$2,'abierto',$3,$4) RETURNING id::text`,[cierreId,data.dependenciaId,data.motivo,actor])).rows[0]!.id;}
   const after=await recepcion(db,id);await auditar(db,actor,'recepciones_justificacion',id,before??null,after);await db.query('COMMIT');return after;
  }catch(e){await db.query('ROLLBACK');return errorDB(e);}finally{db.release();}},
  async upload(id:string,u:Usuario,nombre:string,version:number,contenido:Buffer){
   if(!storage)throw new HttpError(503,'R2_NO_CONFIGURADO','Configura un bucket privado de Cloudflare R2 antes de adjuntar documentos.');
   const sha256=await validarPdf(contenido),db=await pool.connect(),key='justificaciones/'+randomUUID()+'.pdf';let subido=false,commitIniciado=false,intentoSubida=false;
   try{
    await db.query('BEGIN');const r=await recepcion(db,id,true);
    if(r.dependenciaId!==u.dependencia_id)throw new HttpError(403,'RECEPCION_AJENA','Solo puedes adjuntar la justificación de tu dependencia.');
    if(r.estado!=='abierto')throw new HttpError(409,'RECEPCION_CERRADA','La recepción documental está cerrada.');
    if(r.version!==version)throw new HttpError(409,'RECEPCION_DESACTUALIZADA','Cambió la recepción. Recarga antes de subir el documento.');
    const siguiente=(await db.query<{version:number}>('SELECT coalesce(max(version),0)+1 AS version FROM documentos_justificacion WHERE recepcion_id=$1',[id])).rows[0]!.version;
    intentoSubida=true;await storage.put(key,contenido);subido=true;
    const result=(await db.query<Documento>(`INSERT INTO documentos_justificacion(recepcion_id,version,objeto_clave,nombre,tamano,sha256,subido_por) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING ${columnasDocumento}`,[id,siguiente,key,nombre,contenido.length,sha256,u.id])).rows[0]!;
    await db.query('UPDATE recepciones_justificacion SET version=version+1,actualizado_en=now(),actualizado_por=$2 WHERE id=$1',[id,u.id]);
    await auditar(db,u.id,'documentos_justificacion',result.id,null,result);
    commitIniciado=true;await db.query('COMMIT');return result;
   }catch(e){
    try{await db.query('ROLLBACK');}catch{onLimpiezaFallida(key);}
    if(subido&&!commitIniciado){try{await storage.delete(key);}catch{onLimpiezaFallida(key);}}
    else if(subido&&commitIniciado)onLimpiezaFallida(key);
    else if(intentoSubida)onLimpiezaFallida(key);
    return errorDB(e);
   }finally{db.release();}
  },
  async download(id:string,u:Usuario){try{
   const doc=(await pool.query<Documento & {key:string;dependenciaId:string}>(`SELECT ${columnasDocumento},objeto_clave AS key,(SELECT dependencia_id::text FROM recepciones_justificacion WHERE id=recepcion_id) AS "dependenciaId" FROM documentos_justificacion WHERE id=$1`,[id])).rows[0];
   if(!doc)throw new HttpError(404,'DOCUMENTO_NO_ENCONTRADO','No se encontró el documento.');
   if(u.rol==='captura'&&doc.dependenciaId!==u.dependencia_id)throw new HttpError(403,'DOCUMENTO_AJENO','No tienes acceso al documento.');
   if(!storage)throw new HttpError(503,'R2_NO_CONFIGURADO','Falta configurar el almacenamiento privado.');
   const contenido=await storage.get(doc.key,doc.tamano);
   if(contenido.length!==doc.tamano||createHash('sha256').update(contenido).digest('hex')!==doc.sha256)throw new HttpError(503,'DOCUMENTO_NO_INTEGRO','El archivo no coincide con el documento registrado.');
   return{nombre:doc.nombre,contenido};
  }catch(e){return errorDB(e);}},
 };
}
export type CierresRepository=ReturnType<typeof createCierresRepository>;
