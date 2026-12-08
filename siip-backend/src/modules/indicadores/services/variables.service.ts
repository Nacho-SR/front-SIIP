import type {Variable} from '../schemas/variables.schema.js';
export function responsablesVariable(v:Variable):string[]{
 return v.tipoVariable==='consolidada'?(v.dependencias??[]).map(d=>d.id):v.dependenciaId?[v.dependenciaId]:[];
}
export function responsableVariable(v:Variable,id:string){return responsablesVariable(v).includes(id);}
