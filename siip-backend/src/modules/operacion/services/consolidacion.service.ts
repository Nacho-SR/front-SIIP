import {Decimal} from 'decimal.js';
import {HttpError} from '../../../shared/http-error.js';
import {entradaDecimalSchema} from '../../evaluacion/services/calculo.service.js';
import type {ContextoMetodologia} from '../../indicadores/schemas/metodologia.schema.js';
import {responsablesVariable} from '../../indicadores/services/variables.service.js';
import type {Aportacion} from './reportes-calculo.service.js';
const D=Decimal.clone({precision:100});
export interface Conciliacion {id:string;version:number;variableId:string;duplicados:string;valor:string;documentoId:string}
export function totalRectificado(aportes:string[],duplicados:string,tipoDato:string){
 const datos=aportes.map(v=>new D(v)),d=new D(duplicados),suma=datos.reduce((a,b)=>a.plus(b),new D(0)),maximo=Decimal.max(...datos);
 if(!datos.length||datos.some(n=>n.lt(0))||d.lt(0)||d.gt(suma.minus(maximo))||(tipoDato==='entero'&&!d.isInteger()))throw new HttpError(422,'DUPLICADOS_INVALIDOS','Los duplicados deben ser no negativos y dejar un total entre el mayor aporte y la suma; los conteos requieren enteros.');
 return decimalOperativo(suma.minus(d).toFixed());
}
export function decimalOperativo(valor:string){if(!entradaDecimalSchema.safeParse(valor).success)throw new HttpError(422,'TOTAL_FUERA_DE_RANGO','El total excede la precisión permitida para las entradas.');return valor;}
export function consolidarEntradas(ctx:ContextoMetodologia,requeridas:string[],reportes:Aportacion[],conciliaciones:Conciliacion[]=[]){
 const valores:Record<string,string>={},faltantes:string[]=[],porConciliar:string[]=[];
 for(const id of requeridas){
  const v=ctx.variables.find(v=>v.id===id);if(!v||!responsablesVariable(v).length)throw new HttpError(409,'METODOLOGIA_INCONSISTENTE','La metodología conserva variables sin responsables.');
  const aportes:string[]=[];
  for(const dep of responsablesVariable(v)){
   const filas=reportes.filter(r=>r.dependenciaId===dep&&['enviado','aprobado'].includes(r.estado));
   if(filas.length>1)throw new HttpError(409,'APORTACION_AMBIGUA','Hay más de una aportación de la misma dependencia.');
   const n=filas[0]?.valores[id];if(n===undefined){faltantes.push(id);break;}aportes.push(n);
  }
  if(faltantes.includes(id))continue;
  if(v.tipoVariable!=='consolidada'){valores[id]=aportes[0]!;continue;}
  if(v.consolidacion==='suma')valores[id]=decimalOperativo(aportes.reduce((a,b)=>a.plus(b),new D(0)).toFixed());
  else if(v.consolidacion==='rectificacion'){
   const c=conciliaciones.find(c=>c.variableId===id);if(!c){porConciliar.push(id);continue;}
   const valor=totalRectificado(aportes,c.duplicados,v.tipoDato);if(!new D(valor).eq(c.valor))throw new HttpError(409,'CONCILIACION_INCONSISTENTE','El total conciliado no corresponde a las aportaciones actuales.');valores[id]=valor;
  }else throw new HttpError(409,'CONSOLIDACION_NO_CONFIGURADA','Define el método de consolidación antes de operar.');
 }
 return{valores,faltantes,porConciliar};
}
