// TEMP-PRUEBA-001: calendario temporal; retirar antes de producción. Ver inventario en Documentacion.
import type {Pool,PoolClient} from 'pg';
import {z} from 'zod';
import {HttpError} from './http-error.js';
import {fechaCalendario} from '../modules/indicadores/services/periodos.service.js';

export const calendarioPruebaSchema=z.object({fechaAlta:fechaCalendario,fechaActual:fechaCalendario,version:z.number().int().nonnegative()});
export type CalendarioPrueba=z.infer<typeof calendarioPruebaSchema>;
export interface RelojPrueba {esPrueba?:boolean;fechaAltaPrueba?:string|null;fechaActualPrueba?:string|null;versionCalendarioPrueba?:number}
// El alias i procede únicamente de consultas estáticas del repositorio.
export const columnasPruebaSQL=`coalesce((to_jsonb(i)->>'es_prueba')::boolean,false) AS "esPrueba",
 to_jsonb(i)->>'fecha_alta_prueba' AS "fechaAltaPrueba",to_jsonb(i)->>'fecha_actual_prueba' AS "fechaActualPrueba",
 coalesce((to_jsonb(i)->>'version_calendario_prueba')::int,0) AS "versionCalendarioPrueba"`;
export const fechaPruebaSQL=`CASE WHEN to_jsonb(i)->>'es_prueba'='true' THEN (to_jsonb(i)->>'fecha_actual_prueba')::date ELSE NULL END`;

export function calendarioPrueba(row:RelojPrueba):CalendarioPrueba|null {
  if(!row.esPrueba)return null;
  const parsed=calendarioPruebaSchema.safeParse({fechaAlta:row.fechaAltaPrueba,fechaActual:row.fechaActualPrueba,version:row.versionCalendarioPrueba??0});
  if(!parsed.success || parsed.data.fechaActual<parsed.data.fechaAlta)throw new HttpError(409,'CALENDARIO_PRUEBA_INVALIDO','El calendario de prueba no está configurado o es anterior al alta.');
  return parsed.data;
}
export function fechaOperacion(row:RelojPrueba,real:string){return calendarioPrueba(row)?.fechaActual??real;}
export function comprobarFechaPrueba(cal:CalendarioPrueba,fecha:string){
  if(!fechaCalendario.safeParse(fecha).success || fecha<cal.fechaAlta)throw new HttpError(422,'FECHA_ANTERIOR_AL_ALTA','La fecha de prueba debe ser válida e igual o posterior al alta del indicador.');
}
export async function relojIndicador(db:Pool|PoolClient,id:string){
  const r=(await db.query<RelojPrueba>(`SELECT ${columnasPruebaSQL} FROM indicadores i WHERE i.id=$1`,[id])).rows[0];
  if(!r)throw new HttpError(404,'INDICADOR_NO_ENCONTRADO','No se encontró el indicador.');
  return r;
}
