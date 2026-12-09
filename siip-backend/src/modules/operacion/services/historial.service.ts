import {Decimal} from 'decimal.js';
import {idSchema} from '../../auth/schemas/auth.schema.js';
import {entradaDecimalSchema} from '../../evaluacion/services/calculo.service.js';

interface Variable {id:string; codigo:string; descripcion:string; unidadMedida:string}
function valoresAuditados(value:unknown):Record<string,string>|null {
  if(!value || typeof value!=='object' || Array.isArray(value))return null;
  if(Object.entries(value).some(([id,valor])=>!idSchema.safeParse(id).success || !entradaDecimalSchema.safeParse(valor).success))return null;
  return value as Record<string,string>;
}

export function cambiosAuditados(accion:string, anteriores:unknown, actuales:unknown, variables:Variable[]) {
  const cambios:{variableId:string;codigo:string;descripcion:string;unidadMedida:string;anterior:string|null;actual:string|null}[]=[];
  if(!['enviar','reenviar'].includes(accion))return {cambios,comparacionDisponible:false};
  const antes=accion==='enviar'?{}:valoresAuditados(anteriores), despues=valoresAuditados(actuales);
  if(!antes || !despues)return {cambios,comparacionDisponible:false};
  for(const id of new Set([...Object.keys(antes),...Object.keys(despues)])){
    const anterior=antes[id]??null, actual=despues[id]??null;
    if(anterior===actual || (anterior!==null && actual!==null && new Decimal(anterior).eq(actual)))continue;
    const variable=variables.find(v=>v.id===id);
    cambios.push({variableId:id,codigo:variable?.codigo??`Variable #${id}`,descripcion:variable?.descripcion??'',unidadMedida:variable?.unidadMedida??'',anterior,actual});
  }
  return {cambios,comparacionDisponible:true};
}
