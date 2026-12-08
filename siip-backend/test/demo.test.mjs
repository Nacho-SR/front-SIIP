import assert from 'node:assert/strict';
import {test} from 'node:test';
import session from '@fastify/session';
import {hash} from 'argon2';
import {configurarDemo, esFichaDemo} from '../src/shared/demo.ts';
import {buildApp} from '../src/app.ts';
import {envSchema} from '../src/env.ts';

test('demo: optativo, local y exclusivamente para las claves ficticias', () => {
  const env={NODE_ENV:'development',HOST:'127.0.0.1',DATABASE_URL:'postgresql://localhost:5432/SIIP'};
  assert.equal(configurarDemo(false,env),undefined);
  assert.equal(configurarDemo(true,env),'2028-01-15');
  for(const cambio of [{NODE_ENV:'production'},{HOST:'0.0.0.0'},{DATABASE_URL:'postgresql://remote:5432/SIIP'},{DATABASE_URL:'postgresql://localhost:5432/otra'}])
    assert.throws(()=>configurarDemo(true,{...env,...cambio}));
  assert.equal(esFichaDemo('SIIP.01.F01.001'),false);
  assert.equal(esFichaDemo('SIIP.99.F99.001'),true);
  assert.equal(esFichaDemo('otra'),false);
});

test('demo HTTP: solo cuenta ficticia; fecha simulada y escrituras solo de ficha ficticia', async t => {
  const origin='http://localhost:5173',password='Synthetic-demo-password-2026!';
  const account={id:'1',nombre:'Revisión sintética',correo:'qa.siip.revision.20261208@example.test',rol:'revision',dependencia_id:'7',activo:true,dependencia_activa:true,password_hash:await hash(password)};
  const contexto={versionVariables:1,frecuencia:'Mensual',unidadResultado:'%',sentido:'Ascendente',acumulacion:'No acumulable',variables:[{id:'21',codigo:'V',descripcion:'Conteo',unidadMedida:'personas',tipoDato:'entero',dependenciaId:'7',dependenciaNombre:'Prueba',dependenciaActiva:true}]};
  const row={id:'1',indicador_id:'1',dependencia_id:'7',periodo_inicio:'2028-01-01',metodologia_id:'1',version:1,valores:{21:'10'},observaciones:'',estado:'enviado',indicadorClave:'SIIP.99.F99.001',indicadorNombre:'PRUEBA',activo:true,contexto};
  const app=await buildApp(envSchema.parse({FRONTEND_ORIGIN:origin,SESSION_SECRET:'synthetic-demo-secret-at-least-32-characters'}),{
    repository:{async findByCorreo(){return account;},async findById(){return account;}},sessionStore:new session.MemoryStore(),demoFecha:'2028-01-15',
    reportesPool:{async query(){return {rows:[row]};},async connect(){return {async query(){return {rows:[row]};},release(){}};}},
  });
  app.log.level='silent';t.after(()=>app.close());
  const cookie=r=>{const h=r.headers['set-cookie'];return(Array.isArray(h)?h[0]:h).split(';')[0];};
  const bootstrap=await app.inject('/api/v1/auth/sesion');
  const login=await app.inject({method:'POST',url:'/api/v1/auth/sesion',headers:{cookie:cookie(bootstrap),origin,'x-csrf-token':bootstrap.json().csrf_token},payload:{correo:account.correo,password}});
  assert.equal(login.statusCode,200,login.body);
  const headers={cookie:cookie(login),origin,'x-csrf-token':login.json().csrf_token};
  const path='/api/v1/operacion/seguimiento/reportes/1';
  const response=await app.inject({url:path,headers});
  assert.equal(response.statusCode,200,response.body);
  assert.equal(response.json().puedeAprobar,true);
  assert.equal(response.json().modoDemostracion,true);
  assert.equal(response.json().fechaServidor,'2028-01-15');
  row.indicadorClave='SIIP.01.F01.001';
  assert.equal((await app.inject({url:path,headers})).json().puedeAprobar,true);
  const denied=await app.inject({method:'POST',url:path+'/revision',headers,payload:{decision:'observar',version:1,motivo:'Prueba'}});
  assert.equal(denied.statusCode,403,denied.body);
  assert.equal(denied.json().codigo,'SOLO_FICHA_DEMO');
  account.correo='revision@institucion.test';
  assert.equal((await app.inject({url:path,headers})).statusCode,403);
});
