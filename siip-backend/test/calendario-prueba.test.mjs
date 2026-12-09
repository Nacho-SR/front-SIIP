import assert from 'node:assert/strict';
import {test} from 'node:test';
import {fechaOperacion,calendarioPrueba,comprobarFechaPrueba} from '../src/shared/indicadores-prueba.ts';
import {createIndicatorSchema} from '../src/modules/indicadores/schemas/indicadores.schema.ts';
import {minimoInicio} from '../src/modules/indicadores/services/periodos.service.ts';
import {readFile} from 'node:fs/promises';
import Fastify from 'fastify';
import {validatorCompiler} from 'fastify-type-provider-zod';
import {calendarioPruebaRoutes} from '../src/modules/operacion/calendario-prueba.routes.ts';

const row={esPrueba:true,fechaAltaPrueba:'2020-01-15',fechaActualPrueba:'2020-02-10',versionCalendarioPrueba:2};
test('el reloj solo cambia indicadores marcados; exige fechas completas y conserva alta y versión',()=>{
 assert.equal(fechaOperacion({},'2026-12-09'),'2026-12-09');
 assert.equal(fechaOperacion(row,'2026-12-09'),'2020-02-10');
 const cal=calendarioPrueba(row);assert.deepEqual(cal,{fechaAlta:'2020-01-15',fechaActual:'2020-02-10',version:2});
 for(const fecha of ['2020-01-14','2020-02-30',"2020-02-10';DROP TABLE indicadores;--"])
  assert.throws(()=>comprobarFechaPrueba(cal,fecha),{statusCode:422});
 for(const fecha of ['2020-01-15','2020-01-16','2029-12-31'])comprobarFechaPrueba(cal,fecha);
 assert.throws(()=>fechaOperacion({...row,fechaActualPrueba:null},'2026-12-09'),{statusCode:409});
 assert.throws(()=>fechaOperacion({...row,fechaActualPrueba:'2020-01-01'},'2026-12-09'),{statusCode:409});
});
test('producción bloquea el calendario incluso para Administrador autenticado',async()=>{
 const app=Fastify();app.setValidatorCompiler(validatorCompiler);
 app.decorate('requireSession',async req=>{req.usuario={id:'1',rol:'administrador',dependencia_id:null};});
 await app.register(calendarioPruebaRoutes,{habilitado:false,pool:{connect(){assert.fail('No debe consultar PostgreSQL');}}});
 try{
  const r=await app.inject({method:'PATCH',url:'/indicadores/1/calendario-prueba',payload:{fecha:'2020-02-10',version:0}});
  assert.equal(r.statusCode,403);assert.match(r.body,/producción/);
 }finally{await app.close();}
});
test('el alta de prueba exige marca y fecha, sin alterar la regla del siguiente periodo completo',async()=>{
 const {fichas}=JSON.parse(await readFile(new URL('./fixtures/indicadores-prueba.json',import.meta.url),'utf8'));
 for(const cambio of [{esPrueba:true},{fechaAltaPrueba:'2020-01-15'},{esPrueba:true,fechaAltaPrueba:'2020-02-30'}])
  assert.equal(createIndicatorSchema.safeParse({...fichas[0].campos,...cambio}).success,false);
 assert.equal(createIndicatorSchema.parse({...fichas[0].campos,esPrueba:true,fechaAltaPrueba:'2020-01-15'}).esPrueba,true);
 for(const [frecuencia,inicio] of [['Mensual','2020-02-01'],['Trimestral','2020-04-01'],['Semestral','2020-07-01'],['Anual','2021-01-01']])
  assert.equal(minimoInicio(frecuencia,new Date('2020-01-15T18:00:00Z')),inicio);
});
