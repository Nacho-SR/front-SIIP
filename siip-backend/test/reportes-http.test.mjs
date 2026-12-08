import assert from 'node:assert/strict';
import { test } from 'node:test';
import session from '@fastify/session';
import { hash } from 'argon2';
import { buildApp } from '../src/app.ts';
import { envSchema } from '../src/env.ts';

test('reportes: guards, filtros estrictos y esquema ausente fallan sin exponer SQL',async t=>{
  const origin='http://localhost:5173',password='Synthetic-reports-only-2026!';
  const account={id:'1',nombre:'Cuenta sintética',correo:'a@example.test',rol:'captura',dependencia_id:'7',
    activo:true,dependencia_activa:true,password_hash:await hash(password)};
  const calls=[];
  const app=await buildApp(envSchema.parse({FRONTEND_ORIGIN:origin,SESSION_SECRET:'synthetic-reports-http-secret-at-least-32-characters'}),{
    repository:{async findByCorreo(){return account;},async findById(){return account;}},
    sessionStore:new session.MemoryStore(),
    reportesPool:{async query(sql,params){calls.push({sql,params});throw Object.assign(new Error('PRIVATE_SQL_DETAIL'),{code:'42703'});}},
  });
  app.log.level='silent';t.after(()=>app.close());
  const cookie=r=>{const h=r.headers['set-cookie'];return(Array.isArray(h)?h[0]:h).split(';')[0];};
  assert.equal((await app.inject('/api/v1/operacion/reportes')).statusCode,401);
  const bootstrap=await app.inject('/api/v1/auth/sesion');
  const login=await app.inject({method:'POST',url:'/api/v1/auth/sesion',headers:{cookie:cookie(bootstrap),origin,'x-csrf-token':bootstrap.json().csrf_token},payload:{correo:account.correo,password}});
  assert.equal(login.statusCode,200,login.body);
  const headers={cookie:cookie(login),origin,'x-csrf-token':login.json().csrf_token};
  for(const path of ['/reportes?dependenciaId=8','/reportes?cursor=1%3BDELETE','/resultados?corte=2026-99']){
    assert.equal((await app.inject({url:'/api/v1/operacion'+path,headers})).statusCode,422);
  }
  assert.equal(calls.length,0);
  for(const rol of ['captura','consulta','administrador']){
    account.rol=rol;
    assert.equal((await app.inject({url:'/api/v1/operacion/seguimiento/reportes',headers})).statusCode,403);
  }
  account.rol='captura';
  for(const rol of ['revision','administrador','consulta']){
    account.rol=rol;
    assert.equal((await app.inject({url:'/api/v1/operacion/indicadores/1/periodos/2027-01-01/fuentes',headers})).statusCode,403);
  }
  account.rol='captura';
  const missing=await app.inject({url:'/api/v1/operacion/reportes',headers});
  assert.equal(missing.statusCode,503,missing.body);assert.equal(missing.json().codigo,'OPERACION_NO_CONFIGURADA');
  assert.match(missing.json().detail,/SQL 011 y 012/);assert.doesNotMatch(missing.body,/PRIVATE_SQL_DETAIL/);
  const deniedWrite=await app.inject({method:'POST',url:'/api/v1/operacion/reportes',headers:{cookie:headers.cookie,origin},payload:{indicadorId:'1',periodoInicio:'2026-12-01',valores:{'1':'5'}}});
  assert.equal(deniedWrite.statusCode,403);
});
