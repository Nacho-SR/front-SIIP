import assert from 'node:assert/strict';
import {test} from 'node:test';
import {evaluarCumplimiento,periodosCerrados} from '../src/modules/operacion/services/cierre.service.ts';
const obligaciones=[{variableId:'1',dependenciaIds:['7']},{variableId:'2',dependenciaIds:['8']}];
const aporte=(dep,valores,estado='enviado')=>({dependenciaId:dep,estado,valores});
test('el gris exige faltantes del conjunto y conserva el cumplimiento de la dependencia que entregó',()=>{
 assert.deepEqual(evaluarCumplimiento(obligaciones,[aporte('7',{'1':'10'})],false),{estado:'incumplido',faltantes:[{variableId:'2',dependenciaId:'8'}]});
 assert.equal(evaluarCumplimiento(obligaciones,[aporte('7',{'1':'10'}),aporte('8',{'2':'0'})],false).estado,'completo');
});
test('envíos completos pendientes u observados conservan revisión; un resultado publicado no se vuelve gris',()=>{
 for(const estado of ['enviado','observado','aprobado'])assert.equal(evaluarCumplimiento(obligaciones,[aporte('7',{'1':'10'},estado),aporte('8',{'2':'5'},estado)],false).estado,'completo');
 assert.equal(evaluarCumplimiento(obligaciones,[],true).estado,'completo');
 assert.throws(()=>evaluarCumplimiento([],[],false));
});
test('una variable compartida requiere todas sus aportaciones; un cero explícito cumple',()=>{
 const esperadas=[{variableId:'1',dependenciaIds:['7','8']}];
 assert.equal(evaluarCumplimiento(esperadas,[aporte('7',{'1':'0'})],false).faltantes[0].dependenciaId,'8');
 assert.equal(evaluarCumplimiento(esperadas,[aporte('7',{'1':'0'}),aporte('8',{'1':'0'})],false).estado,'completo');
});
test('el cierre espera el día posterior al fin y solo cubre periodos naturales completos',()=>{
 assert.deepEqual([...periodosCerrados('2026-11-01','Mensual','2026-11-30',null)],[]);
 assert.deepEqual([...periodosCerrados('2026-11-01','Mensual','2026-12-01',null)],[{inicio:'2026-11-01',fin:'2026-11-30'}]);
 assert.deepEqual([...periodosCerrados('2026-01-01','Trimestral','2026-07-01','2026-05-15')],[{inicio:'2026-01-01',fin:'2026-03-31'}]);
 assert.deepEqual([...periodosCerrados('2027-01-01','Mensual','2026-12-08',null)],[]);
});
