import {test} from 'node:test';
import assert from 'node:assert/strict';
import {periodosAcumulacion,configuracionAcumulacion} from '../src/modules/indicadores/services/acumulacion.service.ts';
import {totalRectificado,consolidarEntradas} from '../src/modules/operacion/services/consolidacion.service.ts';
import {calcularConjunto} from '../src/modules/operacion/services/reportes-calculo.service.ts';
import {resolverAcumulaciones} from '../src/modules/operacion/repositories/fuentes.repository.ts';
import {pendientesMetodologia} from '../src/modules/indicadores/services/metodologia-configurable.service.ts';
const v={id:'1',codigo:'N',descripcion:'Total',tipoDato:'entero',unidadMedida:'personas',dependenciaId:'7',dependenciaNombre:'A',dependenciaActiva:true,modoAcumulacion:'dato_periodo'};
const ctx={versionVariables:1,frecuencia:'Mensual',unidadResultado:'personas',sentido:'Ascendente',acumulacion:'Acumulable',variables:[v]};
const regla={tipo:'configurable',calculo:{tipo:'directo',variable:{origen:'periodica',variableId:'1'}},semaforo:{tipo:'bandas',sentido:'ascendente',amarillo:'20',verde:'30',incluyeAmarillo:true,incluyeVerde:true},acumulacion:{meses:3,inicioBloque:'2026-10-01'}};
const aporte=n=>[{dependenciaId:'7',estado:'enviado',valores:{'1':n}}];

test('una condición sin declarar exige completar la ficha, sin asumir acumulación ni modos de entrada',()=>{
 const indefinido={...ctx,acumulacion:'',variables:[{...v,modoAcumulacion:undefined}]};
 assert.throws(()=>configuracionAcumulacion(regla,indefinido),{codigo:'CONDICION_ACUMULACION_PENDIENTE'});
 assert.deepEqual(pendientesMetodologia(regla,indefinido),['Define en la ficha la condición de acumulación: Acumulable o No acumulable.']);
});
test('bloques naturales bimestrales, trimestrales, semestrales y multianuales separados de captura',()=>{
 assert.deepEqual(periodosAcumulacion(regla,ctx,'2026-12-01'),['2026-10-01','2026-11-01']);
 assert.deepEqual(periodosAcumulacion(regla,ctx,'2027-04-01'),[]);
 assert.deepEqual(periodosAcumulacion({...regla,acumulacion:{meses:2,inicioBloque:'2026-01-01'}},ctx,'2026-04-01'),['2026-03-01']);
 assert.deepEqual(periodosAcumulacion({...regla,acumulacion:{meses:6,inicioBloque:'2026-01-01'}},{...ctx,frecuencia:'Trimestral'},'2026-04-01'),['2026-01-01']);
 assert.deepEqual(periodosAcumulacion({...regla,acumulacion:{meses:24,inicioBloque:'2025-01-01'}},{...ctx,frecuencia:'Anual'},'2026-01-01'),['2025-01-01']);
 assert.throws(()=>configuracionAcumulacion({...regla,acumulacion:{meses:2,inicioBloque:'2026-01-01'}},{...ctx,frecuencia:'Trimestral'}),{codigo:'BLOQUE_ACUMULACION_INVALIDO'});
 assert.throws(()=>configuracionAcumulacion({...regla,acumulacion:{meses:3,inicioBloque:'2026-02-01'}},ctx),{codigo:'BLOQUE_ACUMULACION_INVALIDO'});
 assert.throws(()=>periodosAcumulacion(regla,ctx,'2026-09-01'),{codigo:'PERIODO_ANTERIOR_AL_BLOQUE'});
});
test('dato periódico suma una vez, total acumulado usa el actual; cero es dato y no se saltan faltantes',()=>{
 const f={version:1,metodologiaId:'2',periodoInicio:'2026-12-01',operandos:{},historial:[],acumulaciones:[{variableId:'1',periodos:[{periodoInicio:'2026-10-01',valor:'10',resultadoId:'8'},{periodoInicio:'2026-11-01',valor:'15',resultadoId:'9'}]}]};
 const r=calcularConjunto(regla,ctx,aporte('5'),f);assert.equal(r.valor,'30');assert.equal(r.semaforo,'verde');assert.deepEqual(r.valoresPeriodo,{'1':'5'});assert.deepEqual(r.valoresEvaluados,{'1':'30'});
 assert.equal(calcularConjunto(regla,{...ctx,variables:[{...v,modoAcumulacion:'total_acumulado'}]},aporte('5'),{...f,acumulaciones:[]}).valor,'5');
 assert.equal(calcularConjunto(regla,ctx,aporte('0'),f).valor,'25');
 const sinHistoria=calcularConjunto(regla,ctx,aporte('5'),{...f,acumulaciones:[{variableId:'1',periodos:[{periodoInicio:'2026-10-01',valor:null,resultadoId:null}]}]});
 assert.equal(sinHistoria.motivo,'HISTORIAL_INSUFICIENTE');assert.deepEqual(sinHistoria.valoresPeriodo,{'1':'5'});assert.deepEqual(sinHistoria.valoresEvaluados,{});
});
test('consolidar exige todos los aportes y solo suma partes autorizadas sin sobrescribir',()=>{
 const multi={...v,tipoVariable:'consolidada',consolidacion:'suma',dependenciaId:null,dependencias:[{id:'7',nombre:'A',activo:true},{id:'8',nombre:'B',activo:true}]},c={...ctx,acumulacion:'No acumulable',variables:[multi]};
 const rows=[...aporte('10'),{dependenciaId:'8',estado:'enviado',valores:{'1':'15'}}];
 assert.equal(consolidarEntradas(c,['1'],rows).valores['1'],'25');assert.equal(rows[0].valores['1'],'10');
 assert.deepEqual(consolidarEntradas(c,['1'],rows.slice(0,1)).faltantes,['1']);
 const rect={...c,variables:[{...multi,consolidacion:'rectificacion'}]};
 assert.deepEqual(consolidarEntradas(rect,['1'],rows).porConciliar,['1']);
 assert.equal(consolidarEntradas(rect,['1'],rows,[{variableId:'1',duplicados:'5',valor:'20'}]).valores['1'],'20');
 assert.throws(()=>consolidarEntradas(rect,['1'],rows,[{variableId:'1',duplicados:'5',valor:'21'}]),{codigo:'CONCILIACION_INCONSISTENTE'});
});
test('duplicados son repeticiones descontadas, sin negativos ni total menor al mayor aporte',()=>{
 assert.equal(totalRectificado(['10','15'],'5','entero'),'20');assert.equal(totalRectificado(['10','10','10'],'20','entero'),'10');
 for(const [aportes,d] of [[['10','15'],'11'],[['10','15'],'-1'],[['10','15'],'0.5'],[['-1','15'],'0']])assert.throws(()=>totalRectificado(aportes,d,'entero'),{codigo:'DUPLICADOS_INVALIDOS'});
 assert.equal(totalRectificado(['0.1','0.2'],'0.1','decimal'),'0.2');
});

test('un bloque de cien años consulta periodos en lote y conserva cada ausencia sin miles de consultas',async()=>{
 const consultas=[];const db={async query(sql,params){consultas.push({sql,params});return{rows:[]};}};
 const a=await resolverAcumulaciones(db,'9','8',{...regla,acumulacion:{meses:1200,inicioBloque:'2026-01-01'}},ctx,'2125-12-01');
 assert.equal(consultas.length,2);assert.equal(a[0].periodos.length,1199);assert(a[0].periodos.every(p=>p.valor===null));assert.equal(consultas[0].params[1].length,1199);
});
