import type {ContextoMetodologia,ReglaMetodologia} from '../schemas/metodologia.schema.js';
import {inicioPeriodoValido,mesesFrecuencia,siguientePeriodo} from './periodos.service.js';
import {HttpError} from '../../../shared/http-error.js';
export function configuracionAcumulacion(regla:ReglaMetodologia,ctx:ContextoMetodologia){
 if(!['Acumulable','No acumulable'].includes(ctx.acumulacion))throw new HttpError(422,'CONDICION_ACUMULACION_PENDIENTE','Define en la ficha la condición de acumulación: Acumulable o No acumulable.');
 if(ctx.acumulacion==='No acumulable'){
  if(regla.tipo==='configurable'&&regla.acumulacion)throw new HttpError(422,'ACUMULACION_NO_APLICABLE','La ficha está clasificada como no acumulable.');
  return undefined;
 }
 const c=regla.tipo==='configurable'?regla.acumulacion:undefined;
 if(!c)throw new HttpError(422,'ACUMULACION_INCOMPLETA','Configura el intervalo de acumulación y el inicio del primer bloque.');
 const paso=mesesFrecuencia[ctx.frecuencia],mes=Number(c.inicioBloque.slice(5,7))-1;
 if(!inicioPeriodoValido(c.inicioBloque,ctx.frecuencia)||c.meses%paso!==0||mes%Math.min(c.meses,12)!==0)throw new HttpError(422,'BLOQUE_ACUMULACION_INVALIDO','El intervalo debe contener periodos completos de captura y comenzar en un bloque natural: bimestre, trimestre, semestre o enero para años.');
 return c;
}
export function periodosAcumulacion(regla:ReglaMetodologia,ctx:ContextoMetodologia,periodo:string){
 const c=configuracionAcumulacion(regla,ctx);if(!c)return[];
 if(periodo<c.inicioBloque)throw new HttpError(422,'PERIODO_ANTERIOR_AL_BLOQUE','El periodo no puede comenzar antes del primer bloque acumulable.');
 const indice=(d:string)=>Number(d.slice(0,4))*12+Number(d.slice(5,7))-1;
 const desde=indice(c.inicioBloque)+Math.floor((indice(periodo)-indice(c.inicioBloque))/c.meses)*c.meses;
 let inicio=String(Math.floor(desde/12)).padStart(4,'0')+'-'+String(desde%12+1).padStart(2,'0')+'-01';
 const periodos:string[]=[];for(;inicio<periodo;inicio=siguientePeriodo(inicio,ctx.frecuencia))periodos.push(inicio);
 return periodos;
}
