import assert from 'node:assert/strict';
import {test} from 'node:test';
import {cambiosAuditados} from '../src/modules/operacion/services/historial.service.ts';
const variables=[{id:'21',codigo:'N',descripcion:'Luminarias atendidas',unidadMedida:'luminarias'}];
test('hilo: solo incluye cambios reales, con valores exactos y etiquetas históricas',()=>{
 const r=cambiosAuditados('reenviar',{'21':'50','22':'100.0'},{'21':'75','22':'100'},variables);
 assert.equal(r.comparacionDisponible,true);assert.deepEqual(r.cambios,[{variableId:'21',codigo:'N',descripcion:'Luminarias atendidas',unidadMedida:'luminarias',anterior:'50',actual:'75'}]);
 const exacto=cambiosAuditados('reenviar',{'21':'12345678901234567890.123456789012'},{'21':'12345678901234567890.123456789013'},variables);
 assert.equal(exacto.cambios[0].anterior,'12345678901234567890.123456789012');assert.equal(exacto.cambios[0].actual,'12345678901234567890.123456789013');
 assert.equal(cambiosAuditados('reenviar',{'21':'-0'},{'21':'0.0'},variables).cambios.length,0);
});
test('hilo: envío inicial no inventa cero; historial incompleto no inventa valores',()=>{
 const inicial=cambiosAuditados('enviar',null,{'21':'0'},variables);assert.equal(inicial.cambios[0].anterior,null);assert.equal(inicial.cambios[0].actual,'0');
 for(const antes of [undefined,null,{'21':'NaN'}])assert.deepEqual(cambiosAuditados('reenviar',antes,{'21':'75'},variables),{cambios:[],comparacionDisponible:false});
 assert.deepEqual(cambiosAuditados('observar',{'21':'50'},{'21':'75'},variables),{cambios:[],comparacionDisponible:false});
 assert.equal(cambiosAuditados('reenviar',{'21':'50'},{'21':'50'},variables).comparacionDisponible,true);
});
