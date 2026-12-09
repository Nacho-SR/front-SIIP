import assert from 'node:assert/strict';
import {test} from 'node:test';
import {randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {config} from 'dotenv';
import session from '@fastify/session';
import {createPool} from '../src/database/pool.ts';
import {buildApp} from '../src/app.ts';
import {envSchema} from '../src/env.ts';
import {createAuthRepository} from '../src/modules/auth/repositories/auth.repository.ts';
import {createUsersRepository} from '../src/modules/administracion/repositories/usuarios.repository.ts';
import {createUsersService} from '../src/modules/administracion/services/usuarios.service.ts';
import {createIndicatorsRepository} from '../src/modules/indicadores/repositories/indicadores.repository.ts';
import {createVariablesRepository} from '../src/modules/indicadores/repositories/variables.repository.ts';
import {createMetodologiaRepository} from '../src/modules/indicadores/repositories/metodologia.repository.ts';
import {createActivacionRepository} from '../src/modules/indicadores/repositories/activacion.repository.ts';
import {createBandejaRepository} from '../src/modules/operacion/repositories/bandeja.repository.ts';
import {createCierresRepository} from '../src/modules/operacion/repositories/cierres.repository.ts';
config({quiet:true});

test('PostgreSQL aislado: calendario compartido, permisos, captura, revisión, publicación, cierre y retroceso',
 {skip:!process.env.TEST_DATABASE_URL,timeout:120000},async()=>{
 const schema='siip_test_'+randomUUID().replaceAll('-','');assert.match(schema,/^siip_test_[a-f0-9]{32}$/);
 const database=createPool(process.env.TEST_DATABASE_URL);let pool,app,created=false;
 try{
  await database.query(`CREATE SCHEMA "${schema}"`);created=true;
  const url=new URL(process.env.TEST_DATABASE_URL);url.searchParams.set('options','-c search_path='+schema);
  pool=createPool(url.toString());assert.equal((await pool.query('SELECT current_schema() AS s')).rows[0].s,schema);
  for(const file of ['001_auth_propuesta.sql','002_auditoria_configuracion.sql','003_dependencia_revision.sql','004_rol_consulta.sql',
   '005_alta_indicadores.sql','006_variables_dependencias.sql','007_metodologias_indicador.sql','008_activacion_indicadores.sql',
   '010_metodologia_configurable.sql','011_reportes_operativos.sql','012_versiones_reportes.sql','013_variables_fijas.sql',
   '014_fuentes_evaluacion.sql','015_operacion_completa.sql','016_indicadores_prueba.sql','016_indicadores_prueba.sql'])
   await pool.query(await readFile(new URL('../sql/'+file,import.meta.url),'utf8'));
  const origin='http://localhost:5173',password='Synthetic-calendar-2026!';
  const users=createUsersService(createUsersRepository(pool));
  const admin=await users.createInitialAdmin({nombre:'Admin sintético',correo:'admin@example.test',password});
  const deps=[];for(const clave of ['QA','QB','QC'])deps.push(await users.createDependency({clave,nombre:'Sintética '+clave},admin.id));
  for(const [correo,rol,dep] of [['a','captura',0],['b','captura',1],['ajeno','captura',2],['r','revision',0],['c','consulta',null]])
   await users.createUser({nombre:'Cuenta sintética',correo:correo+'@example.test',password,rol,dependencia_id:dep===null?null:deps[dep].id},admin.id);
  const dependencies={repository:createAuthRepository(pool),sessionStore:new session.MemoryStore(),reportesPool:pool,
   indicators:createIndicatorsRepository(pool),variables:createVariablesRepository(pool),metodologias:createMetodologiaRepository(pool),
   activaciones:createActivacionRepository(pool),bandeja:createBandejaRepository(pool),cierres:createCierresRepository(pool)};
  app=await buildApp(envSchema.parse({FRONTEND_ORIGIN:origin,SESSION_SECRET:randomUUID()}),dependencies);app.log.level='silent';
  const ips={admin:'127.0.0.2',a:'127.0.0.3',b:'127.0.0.4',ajeno:'127.0.0.5',r:'127.0.0.6',c:'127.0.0.7'};
  const cookie=r=>{const h=r.headers['set-cookie'];return(Array.isArray(h)?h[0]:h).split(';')[0];};
  const login=async(instance,correo)=>{
   const b=await instance.inject({url:'/api/v1/auth/sesion',remoteAddress:ips[correo]});
   const r=await instance.inject({method:'POST',url:'/api/v1/auth/sesion',remoteAddress:ips[correo],headers:{cookie:cookie(b),origin,'x-csrf-token':b.json().csrf_token},payload:{correo:correo+'@example.test',password}});
   assert.equal(r.statusCode,200,r.body);return{cookie:cookie(r),origin,'x-csrf-token':r.json().csrf_token};
  };
  const headers={};for(const who of ['admin','a','b','ajeno','r','c'])headers[who]=await login(app,who);
  const call=(who,method,path,payload,instance=app,h=headers[who])=>instance.inject({method,url:'/api/v1'+path,remoteAddress:ips[who],headers:h,...(payload?{payload}:{})});
  const ok=async(p,status=200)=>{const r=await p;assert.equal(r.statusCode,status,r.body);return r.json();};
  const {fichas}=JSON.parse(await readFile(new URL('./fixtures/indicadores-prueba.json',import.meta.url),'utf8'));
  const campos={...fichas[0].campos,frecuencia:'Mensual',unidad:'%',sentido:'Ascendente',condicionAcumulacion:'No acumulable'};
  const base='/administracion/indicadores';
  const f=await ok(call('admin','POST',base,{...campos,esPrueba:true,fechaAltaPrueba:'2020-01-15'}),201);
  assert.deepEqual(f.calendarioPrueba,{fechaAlta:'2020-01-15',fechaActual:'2020-01-15',version:0});
  const real=await ok(call('admin','POST',base,{...campos,clave:campos.clave.replace(/\d{3}$/,'999')}),201);
  assert.equal(real.calendarioPrueba,undefined);
  assert.equal((await call('admin','PATCH',base+'/'+f.id,{...campos,esPrueba:false,fechaAltaPrueba:null})).statusCode,409);
  const v=await ok(call('admin','PUT',base+'/'+f.id+'/variables',{version:0,variables:['N','D'].map((codigo,i)=>({codigo,descripcion:'Conteos sintéticos',unidadMedida:'reportes',tipoDato:'entero',dependenciaId:deps[i].id}))}));
  const n=v.variables[0].id,d=v.variables[1].id;
  const m=await ok(call('admin','PUT',base+'/'+f.id+'/metodologia',{version:0,versionVariables:v.version,regla:{tipo:'porcentaje_parte_total',numeradorId:n,denominadorId:d,amarilloDesde:75,verdeDesde:90}}));
  const prep=await ok(call('admin','GET',base+'/'+f.id+'/activacion'));assert.equal(prep.minimoInicio,'2020-02-01');assert.equal(prep.puedeActivar,true,JSON.stringify(prep));
  await ok(call('admin','POST',base+'/'+f.id+'/activacion',{metodologiaId:m.metodologias[0].id,primerPeriodo:'2020-02-01'}));
  const clock=(who,fecha,version,id=f.id)=>call(who,'PATCH','/operacion/indicadores/'+id+'/calendario-prueba',{fecha,version});
  const calendarPath='/api/v1/operacion/indicadores/'+f.id+'/calendario-prueba';
  assert.equal((await app.inject({method:'PATCH',url:calendarPath,payload:{fecha:'2020-02-10',version:0}})).statusCode,403);
  for(const extra of [{'x-csrf-token':'invalid'},{origin:'https://other.example.test'}])
   assert.equal((await app.inject({method:'PATCH',url:calendarPath,headers:{...headers.admin,...extra},payload:{fecha:'2020-02-10',version:0}})).statusCode,403);
  assert.equal((await clock('a','2020-01-14',0)).statusCode,422);
  assert.equal((await clock('ajeno','2020-02-10',0)).statusCode,403);
  for(const who of ['r','c'])assert.equal((await clock(who,'2020-02-10',0)).statusCode,403);
  assert.equal((await clock('admin','2020-02-10',0,real.id)).statusCode,409);
  await ok(clock('a','2020-02-10',0));
  assert.equal((await clock('b','2020-02-11',0)).statusCode,409);
  assert.equal((await call('b','GET',base+'/'+f.id)).statusCode,403);
  // La ficha administrativa sigue restringida; la fecha compartida se verifica en la bandeja.
  const bandeja=await ok(call('b','GET','/captura/indicadores'));
  assert.equal(bandeja.indicadores.find(i=>i.id===f.id).calendarioPrueba.fechaActual,'2020-02-10');
  const send=(who,periodo,valores,version=0)=>call(who,'POST','/operacion/reportes',{indicadorId:f.id,periodoInicio:periodo,valores,version,observaciones:'Prueba aislada'});
  assert.equal((await send('a','2020-01-01',{[n]:'50'})).statusCode,422);
  const a=await ok(send('a','2020-02-01',{[n]:'50'}),201);
  await ok(send('b','2020-02-01',{[d]:'100'}),201);
  assert.equal(a.fechaServidor,'2020-02-10');assert.equal(a.calendarioPrueba.fechaActual,'2020-02-10');
  const path='/operacion/seguimiento/reportes/'+a.id;
  const detail=await ok(call('r','GET',path));assert.equal(detail.calendarioPrueba.fechaActual,'2020-02-10');
  await ok(call('r','POST',path+'/revision',{decision:'observar',version:1,motivo:'Corregir N'}));
  const resend=await ok(send('a','2020-02-01',{[n]:'75'},2),201);
  const preview=await ok(call('r','GET',path+'/previsualizacion'));
  await ok(call('r','POST',path+'/revision',{decision:'aprobar',version:resend.version,versionesConjunto:preview.versionesConjunto}));
  const publicado=(await pool.query('SELECT * FROM resultados_indicadores WHERE indicador_id=$1',[f.id])).rows;
  assert.equal(publicado.length,1);assert.equal(publicado[0].valor,'75.0000');
  await ok(clock('b','2020-03-10',1));
  const mar=await ok(send('a','2020-03-01',{[n]:'30'}),201);
  await ok(call('r','POST','/operacion/seguimiento/reportes/'+mar.id+'/revision',{decision:'observar',version:1,motivo:'Incompleto'}));
  await ok(clock('a','2020-04-01',2));
  assert.equal((await send('a','2020-03-01',{[n]:'40'},2)).statusCode,409);
  const cierres=(await pool.query("SELECT periodo_inicio,estado FROM cierres_periodo WHERE indicador_id=$1 ORDER BY periodo_inicio",[f.id])).rows;
  assert.equal(cierres.length,2);assert.deepEqual(cierres.map(c=>c.estado),['completo','incumplido']);
  const resultados=await ok(call('c','GET','/operacion/resultados?corte=2020-03'));assert(resultados.resultados.some(i=>i.indicadorId===f.id&&i.semaforo==='gris'));
  await ok(clock('b','2020-03-10',3));
  assert.deepEqual((await pool.query('SELECT * FROM resultados_indicadores WHERE indicador_id=$1',[f.id])).rows,publicado);
  assert.equal((await pool.query('SELECT count(*)::int AS n FROM cierres_periodo WHERE indicador_id=$1',[f.id])).rows[0].n,2);
  const audit=(await pool.query("SELECT creado_en FROM auditoria_configuracion WHERE despues ? 'calendarioPrueba' ORDER BY id DESC LIMIT 1")).rows[0];
  assert(audit.creado_en.getUTCFullYear()>=2026);
  const salto=await ok(clock('admin','2030-01-01',4));assert(salto.advertencia);
  assert.equal((await pool.query('SELECT count(*)::int AS n FROM cierres_periodo WHERE indicador_id=$1',[f.id])).rows[0].n,62);
  await ok(call('admin','PATCH',base+'/'+f.id+'/estado',{activo:false}));
  const baja=(await pool.query("SELECT to_char(fecha_desactivacion_prueba,'YYYY-MM-DD') AS fecha FROM activaciones_indicador WHERE indicador_id=$1",[f.id])).rows[0];
  assert.equal(baja.fecha,'2030-01-01');
  await ok(clock('admin','2032-01-01',5));
  const final=(await pool.query("SELECT count(*)::int AS n,to_char(max(periodo_fin),'YYYY-MM-DD') AS fin FROM cierres_periodo WHERE indicador_id=$1",[f.id])).rows[0];
  assert.equal(final.n,119);assert.equal(final.fin,'2029-12-31');
 }finally{
  await app?.close();await pool?.end();
  if(created)await database.query(`DROP SCHEMA "${schema}" CASCADE`);
  await database.end();
 }
});
