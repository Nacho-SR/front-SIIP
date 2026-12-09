import {fechaOperacion,relojIndicador} from '../../../shared/indicadores-prueba.js';
import type {Pool,PoolClient} from 'pg';
import {randomUUID,createHash} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
import {HttpError} from '../../../shared/http-error.js';
import {leerMetodologias} from '../../indicadores/repositories/metodologia.repository.js';
import {idsPeriodicos} from '../../indicadores/services/metodologia-configurable.service.js';
import {responsableVariable,responsablesVariable} from '../../indicadores/services/variables.service.js';
import {inicioPeriodoValido,periodoNatural} from '../../indicadores/services/periodos.service.js';
import {totalRectificado,type Conciliacion} from '../services/consolidacion.service.js';
import {validarPdf,type DocumentStorage} from '../services/documentos.service.js';
type DB=Pool|PoolClient;
type Usuario={id:string;rol:string;dependencia_id:string|null};
type Destino={indicadorId:string;periodoInicio:string;variableId:string};
export type ConciliacionGuardada=Conciliacion&{versionesConjunto:Record<string,number>;motivo:string;revisadoPor:string;revisadoEn:Date};
const columnas=`id::text,variable_id::text AS "variableId",version,duplicados::text,valor::text,documento_id::text AS "documentoId",versiones_conjunto AS "versionesConjunto",motivo,revisado_por::text AS "revisadoPor",revisado_en AS "revisadoEn"`;
export async function leerConciliaciones(db:DB,indicadorId:string,periodo:string){return(await db.query<ConciliacionGuardada>(`SELECT DISTINCT ON(variable_id) ${columnas} FROM conciliaciones_variable WHERE indicador_id=$1 AND periodo_inicio=$2::date ORDER BY variable_id,version DESC`,[indicadorId,periodo])).rows;}
export function conciliacionesVigentes(conciliaciones:ConciliacionGuardada[],reportes:{id:string;version:number;estado?:string}[]){
 // La aprobación conjunta incrementa una vez las versiones sin cambiar las cifras conciliadas.
 const aprobados=reportes.length>0&&reportes.every(r=>r.estado==='aprobado');
 const versiones=Object.fromEntries(reportes.map(r=>[r.id,r.version-(aprobados?1:0)]));return conciliaciones.filter(c=>isDeepStrictEqual(c.versionesConjunto,versiones));
}
const columnasDoc=`id::text,indicador_id::text AS "indicadorId",variable_id::text AS "variableId",to_char(periodo_inicio,'YYYY-MM-DD') AS "periodoInicio",dependencia_id::text AS "dependenciaId",tipo,version,nombre,tamano,sha256,subido_por::text AS "subidoPor",subido_en AS "subidoEn"`;
type Documento={id:string;indicadorId:string;variableId:string;periodoInicio:string;dependenciaId:string|null;tipo:string;version:number;nombre:string;tamano:number;sha256:string;subidoPor:string;subidoEn:Date};
async function contexto(db:DB,d:Destino,u:Usuario,lock=false){
 const i=(await db.query<{activo:boolean}>('SELECT activo FROM indicadores WHERE id=$1'+(lock?' FOR UPDATE':''),[d.indicadorId])).rows[0];if(!i)throw new HttpError(404,'INDICADOR_NO_ENCONTRADO','No se encontró el indicador.');
 const a=(await db.query<{metodologiaId:string}>(`SELECT metodologia_id::text AS "metodologiaId" FROM activaciones_indicador WHERE indicador_id=$1 AND primer_periodo<=$2::date AND desactivado_en IS NULL ORDER BY primer_periodo DESC LIMIT 1`,[d.indicadorId,d.periodoInicio])).rows[0];
 const m=a&&(await leerMetodologias(db,d.indicadorId)).metodologias.find(m=>m.id===a.metodologiaId);
 const v=m?.contexto.variables.find(v=>v.id===d.variableId&&v.tipoVariable==='consolidada'&&v.consolidacion==='rectificacion'&&idsPeriodicos(m.regla).includes(v.id));
 if(!m||!v||!inicioPeriodoValido(d.periodoInicio,m.contexto.frecuencia))throw new HttpError(422,'EVIDENCIA_NO_APLICABLE','Selecciona una variable activa con rectificación por solapamiento y su periodo natural exigible.');
 if(u.rol==='captura'&&(!u.dependencia_id||!responsableVariable(v,u.dependencia_id)))throw new HttpError(403,'VARIABLE_AJENA','La variable no está asignada a tu dependencia.');
 const hoy=(await db.query<{hoy:string}>("SELECT to_char(now() AT TIME ZONE 'America/Mexico_City','YYYY-MM-DD') AS hoy")).rows[0]!.hoy;
 return{m,v,hoy:fechaOperacion(await relojIndicador(db,d.indicadorId),hoy),activo:i.activo,fin:periodoNatural(d.periodoInicio,m.contexto.frecuencia).fin};
}
async function auditar(db:DB,actor:string,entidad:string,id:string,data:unknown){await db.query(`INSERT INTO auditoria_configuracion(actor_id,entidad,registro_id,accion,antes,despues) VALUES($1,$2,$3,'crear',NULL,$4::jsonb)`,[actor,entidad,id,JSON.stringify(data)]);}
function errorDB(e:unknown):never{if(['42P01','42703'].includes((e as{code?:string}).code??''))throw new HttpError(503,'EVIDENCIAS_NO_CONFIGURADAS','Falta aplicar SQL 015 para evidencias y conciliación.');throw e;}
export function createEvidenciasRepository(pool:Pool,storage?:DocumentStorage,onHuerfano=(key:string)=>console.error('Archivo operativo pendiente de conciliación:',key)){
 return{
  async list(d:Destino,u:Usuario){try{
   await contexto(pool,d,u);
   const documentos=(await pool.query<Documento>(`SELECT ${columnasDoc} FROM documentos_operacion WHERE indicador_id=$1 AND periodo_inicio=$2::date AND variable_id=$3 AND ($4::bigint IS NULL OR dependencia_id=$4) ORDER BY id DESC`,[d.indicadorId,d.periodoInicio,d.variableId,u.rol==='captura'?u.dependencia_id:null])).rows;
   return{documentos,almacenamientoDisponible:!!storage};
  }catch(e){return errorDB(e);}},
  async upload(d:Destino,u:Usuario,nombre:string,version:number,contenido:Buffer){
   if(!storage)throw new HttpError(503,'R2_NO_CONFIGURADO','Configura el bucket privado de Cloudflare R2 antes de adjuntar PDF.');
   const sha=await validarPdf(contenido),db=await pool.connect(),key='evidencias/'+randomUUID()+'.pdf';let subido=false,commit=false,intentoSubida=false;
   try{
    await db.query('BEGIN');const c=await contexto(db,d,u,true);
    if(!c.activo||c.hoy<d.periodoInicio||(u.rol==='captura'&&c.hoy>c.fin))throw new HttpError(409,'EVIDENCIA_FUERA_DE_PLAZO','Captura adjunta evidencia dentro del periodo; Revisión puede conciliar desde su inicio. El indicador debe estar activo.');
    if((await db.query('SELECT id FROM resultados_indicadores WHERE indicador_id=$1 AND periodo_inicio=$2::date',[d.indicadorId,d.periodoInicio])).rows.length)throw new HttpError(409,'PERIODO_PUBLICADO','El periodo ya está publicado; sus archivos y fuentes se conservan.');
    const tipo=u.rol==='captura'?'aporte':'conciliacion',dep=u.rol==='captura'?u.dependencia_id:null;
    const previa=(await db.query<{version:number}>(`SELECT coalesce(max(version),0) AS version FROM documentos_operacion WHERE metodologia_id=$1 AND variable_id=$2 AND periodo_inicio=$3::date AND tipo=$4 AND dependencia_id IS NOT DISTINCT FROM $5::bigint`,[c.m.id,d.variableId,d.periodoInicio,tipo,dep])).rows[0]!.version;
    if(previa!==version)throw new HttpError(409,'EVIDENCIA_DESACTUALIZADA','Cambió el historial de archivos. Recarga antes de adjuntar otra versión.');
    intentoSubida=true;await storage.put(key,contenido);subido=true;
    const doc=(await db.query<Documento>(`INSERT INTO documentos_operacion(indicador_id,metodologia_id,variable_id,periodo_inicio,dependencia_id,tipo,version,objeto_clave,nombre,tamano,sha256,subido_por) VALUES($1,$2,$3,$4::date,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING ${columnasDoc}`,[d.indicadorId,c.m.id,d.variableId,d.periodoInicio,dep,tipo,version+1,key,nombre,contenido.length,sha,u.id])).rows[0]!;
    await auditar(db,u.id,'documentos_operacion',doc.id,doc);commit=true;await db.query('COMMIT');return doc;
   }catch(e){try{await db.query('ROLLBACK');}catch{onHuerfano(key);}if(subido&&!commit){try{await storage.delete(key);}catch{onHuerfano(key);}}else if(subido||intentoSubida)onHuerfano(key);return errorDB(e);}finally{db.release();}
  },
  async download(id:string,u:Usuario){try{
   const d=(await pool.query<Documento&{key:string}>(`SELECT ${columnasDoc},objeto_clave AS key FROM documentos_operacion WHERE id=$1`,[id])).rows[0];if(!d)throw new HttpError(404,'EVIDENCIA_NO_ENCONTRADA','No se encontró el documento.');
   if(u.rol==='captura'&&d.dependenciaId!==u.dependencia_id)throw new HttpError(403,'DOCUMENTO_AJENO','No tienes acceso al documento de otra dependencia ni a la conciliación interna.');
   if(!storage)throw new HttpError(503,'R2_NO_CONFIGURADO','Falta configurar el almacenamiento privado.');const contenido=await storage.get(d.key,d.tamano);
   if(contenido.length!==d.tamano||createHash('sha256').update(contenido).digest('hex')!==d.sha256)throw new HttpError(503,'DOCUMENTO_NO_INTEGRO','El archivo no coincide con su registro.');return{nombre:d.nombre,contenido};
  }catch(e){return errorDB(e);}},
  async conciliar(d:Destino,datos:{version:number;duplicados:string;motivo:string;documentoId:string;versionesConjunto:Record<string,number>},u:Usuario){const db=await pool.connect();try{
   await db.query('BEGIN');const c=await contexto(db,d,u,true);
   if(!c.activo||c.hoy<d.periodoInicio)throw new HttpError(409,'PERIODO_NO_HABILITADO','Concilia desde el inicio del periodo y con el indicador activo.');
   if((await db.query('SELECT id FROM resultados_indicadores WHERE indicador_id=$1 AND periodo_inicio=$2::date',[d.indicadorId,d.periodoInicio])).rows.length)throw new HttpError(409,'PERIODO_PUBLICADO','El periodo ya tiene una publicación validada.');
   const rows=(await db.query<{id:string;version:number;dependenciaId:string;valores:Record<string,string>;evidencias:Record<string,string>;estado:string}>(`SELECT id::text,version,dependencia_id::text AS "dependenciaId",valores,evidencias,estado FROM reportes_operativos WHERE indicador_id=$1 AND periodo_inicio=$2::date AND metodologia_id=$3 ORDER BY id`,[d.indicadorId,d.periodoInicio,c.m.id])).rows;
   if(!rows.length||!isDeepStrictEqual(datos.versionesConjunto,Object.fromEntries(rows.map(r=>[r.id,r.version]))))throw new HttpError(409,'CONJUNTO_DESACTUALIZADO','Comprueba las versiones actuales de todas las aportaciones.');
   const aportes=responsablesVariable(c.v).map(dep=>rows.find(r=>r.dependenciaId===dep));
   if(aportes.some(r=>!r||r.estado!=='enviado'||r.valores[d.variableId]===undefined||!r.evidencias[d.variableId]))throw new HttpError(409,'EVIDENCIAS_INCOMPLETAS','Se requieren todas las aportaciones enviadas y sus PDF originales, sin observaciones pendientes.');
   const valor=totalRectificado(aportes.map(r=>r!.valores[d.variableId]!),datos.duplicados,c.v.tipoDato);
   const previa=(await leerConciliaciones(db,d.indicadorId,d.periodoInicio)).find(v=>v.variableId===d.variableId);
   if((previa?.version??0)!==datos.version)throw new HttpError(409,'CONCILIACION_DESACTUALIZADA','Cambió la conciliación. Recarga antes de continuar.');
   const doc=(await db.query(`SELECT id FROM documentos_operacion WHERE id=$1 AND indicador_id=$2 AND metodologia_id=$3 AND periodo_inicio=$4::date AND variable_id=$5 AND tipo='conciliacion'`,[datos.documentoId,d.indicadorId,c.m.id,d.periodoInicio,d.variableId])).rows[0];if(!doc)throw new HttpError(422,'DOCUMENTO_INCOMPATIBLE','Selecciona el PDF de conciliación de esta variable y periodo.');
   const result=(await db.query<ConciliacionGuardada>(`INSERT INTO conciliaciones_variable(indicador_id,metodologia_id,variable_id,periodo_inicio,version,duplicados,valor,motivo,documento_id,versiones_conjunto,revisado_por) VALUES($1,$2,$3,$4::date,$5,$6,$7,$8,$9,$10::jsonb,$11) RETURNING ${columnas}`,[d.indicadorId,c.m.id,d.variableId,d.periodoInicio,datos.version+1,datos.duplicados,valor,datos.motivo,datos.documentoId,JSON.stringify(datos.versionesConjunto),u.id])).rows[0]!;
   await auditar(db,u.id,'conciliaciones_variable',result.id,result);await db.query('COMMIT');return result;
  }catch(e){await db.query('ROLLBACK');return errorDB(e);}finally{db.release();}}
 };
}
export type EvidenciasRepository=ReturnType<typeof createEvidenciasRepository>;
