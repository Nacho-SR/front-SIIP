import assert from 'node:assert/strict';
import { test } from 'node:test';
import { periodoAnterior } from '../src/modules/indicadores/services/periodos.service.ts';
import { resolverFuentes, comprobarFuentes, fuentesLectura, minimoConReferencias } from '../src/modules/operacion/repositories/fuentes.repository.ts';
import { calcularConjunto } from '../src/modules/operacion/services/reportes-calculo.service.ts';
const p=variableId=>({origen:'periodica',variableId});
const bandas={tipo:'bandas',sentido:'ascendente',amarillo:'10',verde:'20',incluyeAmarillo:true,incluyeVerde:true};
const contexto={versionVariables:1,frecuencia:'Mensual',unidadResultado:'servicios por mil',sentido:'Ascendente',acumulacion:'No acumulable',variables:[{id:'1',codigo:'N',tipoDato:'entero',unidadMedida:'servicios',dependenciaId:'7'}]};
const regla={tipo:'configurable',calculo:{tipo:'cociente',numerador:p('1'),denominador:{origen:'referencia',clave:'POBLACION'},factor:'1000'},semaforo:bandas};
const referencia={referenciaId:'4',valorId:'5',version:2,valor:'100000',fuente:'Fuente sintética',vigenteDesde:'2026-12-15',unidadMedida:'personas'};
test('periodos anteriores respetan frecuencia natural y mismo periodo del año anterior',()=>{
 for(const [fecha,frecuencia,anual,esperada] of [['2027-01-01','Mensual',false,'2026-12-01'],['2027-04-01','Trimestral',false,'2027-01-01'],['2027-07-01','Semestral',true,'2026-07-01'],['2027-01-01','Anual',false,'2026-01-01']])assert.equal(periodoAnterior(fecha,frecuencia,anual),esperada);
});
test('una referencia futura mueve la primera activación al periodo completo aplicable',async()=>{
 const db={query:async()=>({rows:[{desde:'2027-02-15'}]})};
 assert.equal(await minimoConReferencias(db,regla,'Mensual','2026-12-01'),'2027-03-01');
 assert.equal(await minimoConReferencias(db,regla,'Trimestral','2026-12-01'),'2027-04-01');
});
test('referencia vigente al inicio y snapshot se consumen sin captura manual ni consulta posterior',async()=>{
 const calls=[];const db={async query(sql,params){calls.push({sql,params});return{rows:[referencia]};}};
 const fuentes=await resolverFuentes(db,'10','20',regla,contexto,'2027-01-01');
 assert.deepEqual(calls[0].params,['POBLACION','2027-01-01']);assert.match(calls[0].sql,/vigente_desde <= \$2/);
 const r=calcularConjunto(regla,contexto,[{dependenciaId:'7',estado:'enviado',valores:{'1':'2500'}}],fuentes);
 assert.equal(r.valor,'25');assert.equal(r.semaforo,'verde');assert.equal(calls.length,1);
 assert.equal(comprobarFuentes(fuentes,'20',regla,contexto,'2027-01-01').operandos.denominador.valor,'100000');
 assert.throws(()=>comprobarFuentes({...fuentes,periodoInicio:'2027-02-01'},'20',regla,contexto,'2027-01-01'),{codigo:'FUENTES_INCONSISTENTES'});
 assert.throws(()=>comprobarFuentes(null,'20',regla,contexto,'2027-01-01'),{codigo:'FUENTES_HISTORICAS_PENDIENTES'});
 await assert.rejects(resolverFuentes({query:async()=>({rows:[]})},'10','20',regla,contexto,'2027-01-01'),{codigo:'REFERENCIA_NO_VIGENTE'});
});
test('historia no salta un mes ausente; datos validados sin color conservan su valor',async()=>{
 const r={tipo:'configurable',calculo:{tipo:'directo',variable:p('1')},semaforo:{tipo:'tendencia_meta',meta:'100',incrementosVerde:2,noIncrementosAmarillo:2,noIncrementosRojo:3,secuenciasMixtas:'pendiente'}};
 const pedidos=[];const db={async query(sql,params){pedidos.push(params);return{rows:params[1]==='2027-03-01'?[{resultadoId:'3',valor:'12'}]:[]};}};
 const fuentes=await resolverFuentes(db,'10','20',r,contexto,'2027-04-01');
 assert.equal(fuentes.historial.length,1);assert.equal(fuentes.historial[0].valor,'12');assert.equal(pedidos.length,3);assert.equal(pedidos[2][2],'2027-02-01');
 const aporte=valor=>[{dependenciaId:'7',estado:'enviado',valores:{'1':valor}}];
 assert.equal(calcularConjunto(r,contexto,aporte('15'),fuentes).motivo,'HISTORIAL_INSUFICIENTE');
 assert.equal(calcularConjunto(r,contexto,aporte('100'),fuentes).semaforo,'verde');
});
test('antecedente se obtiene de la aportación aprobada y no se expone al capturista de otra dependencia',async()=>{
 const r={tipo:'configurable',calculo:{tipo:'variacion',actual:p('1'),anterior:{origen:'historica',variableId:'1',periodo:'mismo_periodo_anio_anterior'},factor:'100'},semaforo:bandas};
 const calls=[];const f=await resolverFuentes({async query(sql,params){calls.push({sql,params});return{rows:[{periodoInicio:'2026-01-01',valor:'100',reporteId:'3',versionReporte:2,resultadoId:'4'}]};}},'10','20',r,{...contexto,frecuencia:'Semestral'},'2027-01-01');
 assert.deepEqual(calls[0].params,['10',['2026-01-01'],'1','20','valoresEvaluados']);assert.match(calls[0].sql,/r.estado='aprobado'/);
 assert.equal(fuentesLectura(f,contexto,'8').antecedentes[0].valor,null);
 assert.equal(fuentesLectura(f,contexto,'7').antecedentes[0].valor,'100');
 assert.equal(calcularConjunto(r,contexto,[{dependenciaId:'7',estado:'enviado',valores:{'1':'120'}}],f).valor,'20');
});
test('clave de referencia permanece parametrizada aunque contenga sintaxis SQL',async()=>{
 const attack="'; DROP TABLE usuarios;--",calls=[];
 await assert.rejects(resolverFuentes({async query(sql,params){calls.push({sql,params});return{rows:[]};}},'10','20',{...regla,calculo:{...regla.calculo,denominador:{origen:'referencia',clave:attack}}},contexto,'2027-01-01'));
 assert.equal(calls[0].sql.includes(attack),false);assert.equal(calls[0].params[0],attack);
});
