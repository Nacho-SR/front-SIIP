import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createVariablesRepository } from '../src/modules/indicadores/repositories/variables.repository.ts';
const variable = { id: '1', codigo: 'N', descripcion: 'Reportes reparados', unidadMedida: 'reportes', tipoDato: 'entero',
  dependenciaId: null, dependenciaNombre: null, dependenciaActiva: null };
function fixture({ version = 0, activo = false, previous = [variable], active = [{ id: '7' }], auditFailure = false } = {}) {
  const calls = []; let released = false;
  const client = { async query(sql, params) {
    calls.push({ sql, params });
    if (sql.includes('FROM indicadores WHERE')) return { rows: [{ id: '1', activo, version_variables: version }] };
    if (sql.includes('FROM variables_indicador')) return { rows: previous };
    if (sql.includes('FROM dependencias')) return { rows: active };
    if (sql.includes('INSERT INTO variables_indicador')) return { rows: [{ id: '2' }] };
    if (sql.includes('INSERT INTO auditoria') && auditFailure) throw new Error('Sin auditoría');
    return { rows: [] };
  }, release() { released = true; } };
  return { calls, released: () => released, repository: createVariablesRepository({ connect: async () => client, query: client.query }) };
}
test('asignación y auditoría se confirman juntas, sin activar ni ejecutar fórmula', async () => {
  const f = fixture();
  const result = await f.repository.save('1', { version: 0, variables: [{ ...variable, dependenciaId: '7' }] }, '5');
  assert.equal(result.version, 1);
  const update = f.calls.find(c => c.sql.startsWith('UPDATE variables_indicador'));
  assert.deepEqual(update.params, ['7', '1', '1', null,null,null,variable.codigo,variable.descripcion,variable.unidadMedida,variable.tipoDato]);
  assert.ok(f.calls.some(c => c.sql.includes('FOR UPDATE')));
  assert.ok(f.calls.some(c => c.sql.includes('FOR SHARE')));
  assert.equal(f.calls.find(c => c.sql.includes('INSERT INTO auditoria')).params[0], '5');
  assert.equal(f.calls.some(c => /SET activo/.test(c.sql)), false);
  assert.equal(f.calls.at(-1).sql, 'COMMIT');
  assert.equal(f.released(), true);
});
test('una operación sin cambios conserva versión y no crea auditoría', async () => {
  const f = fixture();
  assert.equal((await f.repository.save('1', { version: 0, variables: [variable] }, '5')).version, 0);
  assert.equal(f.calls.some(c => /INSERT INTO auditoria|UPDATE indicadores/.test(c.sql)), false);
});

test('la asignación múltiple conserva y ordena identificadores mayores al entero seguro',async()=>{
 const ids=['9007199254740993','9007199254740992'];const f=fixture({active:ids.map(id=>({id}))});
 await f.repository.save('1',{version:0,variables:[{...variable,tipoVariable:'consolidada',consolidacion:'suma',dependencias:ids}]},'5');
 assert.deepEqual(f.calls.find(c=>c.sql.includes('INSERT INTO variables_dependencias')).params,['1',['9007199254740992','9007199254740993']]);assert.deepEqual(ids,['9007199254740993','9007199254740992']);
});
test('clasificación se conserva si se omite y su cambio incrementa versión con auditoría', async () => {
  const f = fixture({ previous: [{ ...variable, tipoVariable: 'fija' }] });
  assert.equal((await f.repository.save('1', { version: 0, variables: [variable] }, '5')).version, 0);
  const result = await f.repository.save('1', { version: 0, variables: [{ ...variable, tipoVariable: 'actualizacion_periodica' }] }, '5');
  assert.equal(result.version, 1);
  assert.equal(f.calls.find(c => c.sql.startsWith('UPDATE variables_indicador')).params[3], 'actualizacion_periodica');
  const audit = f.calls.find(c => c.sql.includes('INSERT INTO auditoria'));
  assert.equal(JSON.parse(audit.params[3]).tipoVariable, 'fija');
  assert.equal(JSON.parse(audit.params[4]).tipoVariable, 'actualizacion_periodica');
});
test('rechaza activo, versiones obsoletas, dependencias inactivas y variables ajenas u omitidas', async () => {
  for (const [options, data, codigo] of [
    [{ activo: true }, { version: 0, variables: [variable] }, 'INDICADOR_ACTIVO'],
    [{ version: 1 }, { version: 0, variables: [variable] }, 'CONFIGURACION_DESACTUALIZADA'],
    [{ active: [] }, { version: 0, variables: [{ ...variable, dependenciaId: '7' }] }, 'DEPENDENCIA_NO_DISPONIBLE'],
    [{}, { version: 0, variables: [variable, { ...variable, id: '99', codigo: 'D' }] }, 'VARIABLE_AJENA'],
    [{}, { version: 0, variables: [{ ...variable, id: undefined }] }, 'VARIABLE_OMITIDA'],
  ]) {
    const f = fixture(options);
    await assert.rejects(f.repository.save('1', data, '5'), { codigo });
    assert.equal(f.calls.at(-1).sql, 'ROLLBACK');
    assert.equal(f.released(), true);
  }
});

test('editar una definición conserva el ID, usa parámetros y confirma auditoría y versión en la misma transacción',async()=>{
 const f=fixture(),editada={...variable,codigo:'M',descripcion:"Mujeres'; DROP TABLE usuarios; --",unidadMedida:'personas',tipoDato:'decimal'};
 const r=await f.repository.save('1',{version:0,variables:[editada]},'5');
 const update=f.calls.find(c=>c.sql.startsWith('UPDATE variables_indicador'));
 assert.deepEqual(update.params,[null,'1','1',null,null,null,'M',editada.descripcion,'personas','decimal']);
 assert.match(update.sql,/WHERE id = \$2 AND indicador_id = \$3/);assert(!update.sql.includes(editada.descripcion));
 assert(!f.calls.some(c=>c.sql.includes('INSERT INTO variables_indicador')));assert.equal(r.version,1);
 const audit=f.calls.find(c=>c.sql.includes('INSERT INTO auditoria'));
 assert.equal(audit.params[1],'1');assert.equal(audit.params[2],'modificar');
 assert.equal(JSON.parse(audit.params[3]).unidadMedida,'reportes');assert.equal(JSON.parse(audit.params[4]).unidadMedida,'personas');
 assert.equal(f.calls.at(-1).sql,'COMMIT');
});

test('las definiciones activas y las ediciones sin auditoría no se guardan',async()=>{
 for(const [options,error] of [[{activo:true},{codigo:'INDICADOR_ACTIVO'}],[{auditFailure:true},/Sin auditoría/]]){
  const f=fixture(options);
  await assert.rejects(f.repository.save('1',{version:0,variables:[{...variable,unidadMedida:'personas'}]},'5'),error);
  assert.equal(f.calls.at(-1).sql,'ROLLBACK');assert(!f.calls.some(c=>c.sql==='COMMIT'));
 }
});
test('un fallo de auditoría revierte la asignación y la versión', async () => {
  const f = fixture({ auditFailure: true });
  await assert.rejects(f.repository.save('1', { version: 0, variables: [{ ...variable, dependenciaId: '7' }] }, '5'), /Sin auditoría/);
  assert.equal(f.calls.at(-1).sql, 'ROLLBACK');
  assert.equal(f.calls.some(c => c.sql === 'COMMIT'), false);
});
