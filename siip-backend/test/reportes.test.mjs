import assert from 'node:assert/strict';
import { test } from 'node:test';
import { calcularConjunto, plazoReporte } from '../src/modules/operacion/services/reportes-calculo.service.ts';
import { enviarReporteSchema, revisionReporteSchema } from '../src/modules/operacion/schemas/reportes.schema.ts';

const contexto = {versionVariables:1,frecuencia:'Mensual',unidadResultado:'%',sentido:'Ascendente',acumulacion:'No acumulable',
  variables:['21','22'].map((id,i)=>({id,codigo:i?'D':'N',descripcion:'Conteos',unidadMedida:'reportes',tipoDato:'entero',
    dependenciaId:i?'8':'7',dependenciaNombre:'Prueba',dependenciaActiva:true}))};
const regla = {tipo:'porcentaje_parte_total',numeradorId:'21',denominadorId:'22',amarilloDesde:75,verdeDesde:90};
const aportes = (n='75',d='100')=>[{dependenciaId:'7',valores:{21:n},estado:'enviado'},{dependenciaId:'8',valores:{22:d},estado:'enviado'}];

test('captura incluye el último día; Revisión puede validar desde el inicio sin esperar al cierre',()=>{
  assert.equal(plazoReporte('2026-12-01',contexto,'2026-12-31').capturaAbierta,true);
  assert.equal(plazoReporte('2026-12-01',contexto,'2026-12-31').puedeValidar,true);
  assert.equal(plazoReporte('2026-12-01',contexto,'2027-01-01').capturaAbierta,false);
  assert.equal(plazoReporte('2026-12-01',contexto,'2027-01-01').puedeValidar,true);
  assert.equal(plazoReporte('2026-12-01',contexto,'2026-11-30').capturaAbierta,false);
  assert.equal(plazoReporte('2026-12-01',contexto,'2026-11-30').puedeValidar,false);
  assert.equal(plazoReporte('2026-12-01',contexto,'2026-12-01').puedeValidar,true);
  assert.equal(plazoReporte('2024-01-01',{...contexto,frecuencia:'Trimestral'},'2024-03-31').puedeValidar,true);
});
test('dos aportaciones enviadas se calculan juntas sin aprobaciones parciales',()=>{
  assert.equal(calcularConjunto(regla,contexto,aportes().slice(0,1)).estado,'incompleto');
  assert.equal(calcularConjunto(regla,contexto,aportes()).valor,'75.0000');
  assert.equal(calcularConjunto(regla,contexto,aportes()).semaforo,'amarillo');
  assert.throws(()=>calcularConjunto(regla,contexto,aportes('200')), {codigo:'CONTEOS_INVALIDOS'});
});
test('un valor de otra dependencia u observado nunca completa el conjunto',()=>{
  const inputs=aportes();inputs[1].estado='observado';
  assert.deepEqual(calcularConjunto(regla,contexto,inputs).variablesFaltantes,['22']);
  inputs[1].estado='enviado';inputs[1].dependenciaId='9';
  assert.deepEqual(calcularConjunto(regla,contexto,inputs).variablesFaltantes,['22']);
});
test('publicación y previsualización reutilizan bandas configurables sin volver al porcentaje heredado',()=>{
  const cfg={tipo:'configurable',calculo:{tipo:'porcentaje_parte_total',numerador:{origen:'periodica',variableId:'21'},denominador:{origen:'periodica',variableId:'22'}},
    semaforo:{tipo:'bandas',sentido:'ascendente',amarillo:'75',verde:'90',incluyeAmarillo:false,incluyeVerde:true}};
  assert.equal(calcularConjunto(cfg,contexto,aportes()).semaforo,'rojo');
  assert.equal(calcularConjunto(cfg,contexto,aportes('90')).semaforo,'verde');
  assert.equal(calcularConjunto(cfg,contexto,aportes('0','0')).semaforo,null);
});
test('fuentes históricas incompatibles y versiones ausentes no se convierten en aprobación',()=>{
  const cfg={tipo:'configurable',calculo:{tipo:'variacion',factor:'100',actual:{origen:'periodica',variableId:'21'},anterior:{origen:'historica',variableId:'21',periodo:'periodo_anterior'}},
    semaforo:{tipo:'bandas',sentido:'ascendente',amarillo:'0',verde:'10',incluyeAmarillo:true,incluyeVerde:true}};
  assert.throws(()=>calcularConjunto(cfg,contexto,aportes()),{codigo:'FUENTE_NO_DISPONIBLE'});
  assert.equal(revisionReporteSchema.safeParse({decision:'aprobar',version:1}).success,false);
  assert.equal(revisionReporteSchema.safeParse({decision:'observar',version:1,motivo:'Corregir'}).success,true);
  assert.equal(enviarReporteSchema.safeParse({indicadorId:'1',periodoInicio:'2026-02-30',valores:{21:'1'}}).success,false);
  assert.equal(enviarReporteSchema.safeParse({indicadorId:'1',periodoInicio:'0000-01-01',valores:{21:'1'}}).success,false);
});
