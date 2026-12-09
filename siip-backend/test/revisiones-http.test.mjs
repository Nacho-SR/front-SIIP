import assert from 'node:assert/strict';
import {test} from 'node:test';
import session from '@fastify/session';
import {hash} from 'argon2';
import {buildApp} from '../src/app.ts';
import {envSchema} from '../src/env.ts';

test('revisiones: observa sin tocar el comentario de Captura y conserva historia con autor, fecha y versiones',async t=>{
  const origin='http://localhost:5173',password='Synthetic-revisiones-password-2026!';
  const account={id:'1',nombre:'Persona revisora',correo:'revision@example.test',rol:'revision',dependencia_id:'7',activo:true,dependencia_activa:true,password_hash:await hash(password)};
  const reporte={id:'11',indicador_id:'8',dependencia_id:'7',periodo_inicio:'2026-12-01',metodologia_id:null,version:3,valores:{21:'10'},observaciones:'COMENTARIO_ORIGINAL_CAPTURA',estado:'enviado',indicadorClave:'SIIP.99.F99.001',activo:true,creado_en:new Date('2026-12-01T15:00:00Z'),motivo_revision:null};
  const calls=[],audit=[{id:'1',accion:'enviar',fecha:'2026-12-01T15:00:00Z',actorNombre:'Persona capturista',versionRevisada:null,versionResultado:'3',motivo:reporte.observaciones,valoresAnteriores:null,valoresActuales:{21:'10'}}];
  const pool={async query(sql,params=[]){calls.push({sql,params});
    if(sql.includes('INSERT INTO auditoria_reportes')){const detalle=JSON.parse(params[5]);audit.push({id:String(audit.length+1),accion:params[2],fecha:'2026-12-09T15:00:00Z',actorNombre:account.nombre,versionRevisada:String(detalle.anterior.version),versionResultado:String(detalle.nuevo.version),motivo:detalle.nuevo.motivoRevision});return {rows:[]};}
    if(sql.includes('FROM auditoria_reportes a'))return {rows:audit.slice().reverse()};
    if(sql.includes('UPDATE reportes_operativos SET estado=\'observado\'')){reporte.estado='observado';reporte.version++;reporte.motivo_revision=params[2];return {rows:[]};}
    if(sql.includes('SELECT activo, periodicidad'))return {rows:[{activo:true,codigo:reporte.indicadorClave}]};
    if(sql.includes('FROM reportes_operativos r'))return {rows:[{...reporte}]};
    if(sql.includes("AS hoy"))return {rows:[{hoy:'2026-12-09'}]};
    return {rows:[]};
  },async connect(){return {query:this.query.bind(this),release(){}};}};
  const app=await buildApp(envSchema.parse({FRONTEND_ORIGIN:origin,SESSION_SECRET:'synthetic-history-secret-at-least-32-characters'}),{repository:{async findByCorreo(){return account;},async findById(){return account;}},sessionStore:new session.MemoryStore(),reportesPool:pool});
  app.log.level='silent';t.after(()=>app.close());
  const cookie=r=>{const h=r.headers['set-cookie'];return(Array.isArray(h)?h[0]:h).split(';')[0];};
  const path='/api/v1/operacion/reportes/11/revisiones';
  assert.equal((await app.inject(path)).statusCode,401);
  const bootstrap=await app.inject('/api/v1/auth/sesion');
  const login=await app.inject({method:'POST',url:'/api/v1/auth/sesion',headers:{cookie:cookie(bootstrap),origin,'x-csrf-token':bootstrap.json().csrf_token},payload:{correo:account.correo,password}});
  assert.equal(login.statusCode,200,login.body);
  const headers={cookie:cookie(login),origin,'x-csrf-token':login.json().csrf_token};
  const observed=await app.inject({method:'POST',url:'/api/v1/operacion/seguimiento/reportes/11/revision',headers,payload:{version:3,decision:'observar',motivo:'Corregir cantidad de luminarias'}});
  assert.equal(observed.statusCode,200,observed.body);
  assert.equal(reporte.observaciones,'COMENTARIO_ORIGINAL_CAPTURA');
  assert.equal(reporte.motivo_revision,'Corregir cantidad de luminarias');
  assert.equal(audit[1].versionRevisada,'3');assert.equal(audit[1].versionResultado,'4');
  // El historial no depende del motivo vigente, que se limpia al reenviar.
  reporte.motivo_revision=null;reporte.estado='enviado';reporte.version=5;
  audit.push({id:'3',accion:'reenviar',fecha:'2026-12-09T16:00:00Z',actorNombre:'Persona capturista',versionRevisada:'4',versionResultado:'5',motivo:'Corregí el dato según el registro',valoresAnteriores:{21:'10'},valoresActuales:{21:'12'}});
  const history=await app.inject({url:path,headers});assert.equal(history.statusCode,200,history.body);
  const hilo=history.json().revisiones;
  assert.equal(hilo[0].perfil,'captura');assert.equal(hilo[0].motivo,'Corregí el dato según el registro');
  assert.equal(hilo[0].cambios[0].anterior,'10');assert.equal(hilo[0].cambios[0].actual,'12');
  assert.equal(hilo[1].motivo,'Corregir cantidad de luminarias');assert.equal(hilo[1].actorNombre,'Persona revisora');
  assert.equal(hilo[2].motivo,'COMENTARIO_ORIGINAL_CAPTURA');assert.equal(hilo[2].cambios[0].anterior,null);
  assert.doesNotMatch(history.body,/valoresAnteriores|valoresActuales|fuentes|detalle/);
  await app.inject({url:path+'?cursor=9007199254740993',headers});
  assert.deepEqual(calls.filter(c=>c.sql.includes('FROM auditoria_reportes a')).at(-1).params,['11','9007199254740993']);
  assert.equal((await app.inject({url:path+'?cursor=1%3BDELETE',headers})).statusCode,422);
  for(const rol of ['administrador','consulta']){account.rol=rol;assert.equal((await app.inject({url:path,headers})).statusCode,403);}
  account.rol='captura';account.dependencia_id='9';const antes=calls.filter(c=>c.sql.includes('FROM auditoria_reportes a')).length;
  assert.equal((await app.inject({url:path,headers})).statusCode,403);
  assert.equal(calls.filter(c=>c.sql.includes('FROM auditoria_reportes a')).length,antes);
  account.dependencia_id='7';assert.equal((await app.inject({url:path,headers})).statusCode,200);
  const propios=await app.inject({url:'/api/v1/operacion/reportes?periodo=anteriores&busqueda='+encodeURIComponent("ÁREA_%' OR 1=1")+'&estado=aprobado&desde=2026-01&hasta=2026-10',headers});
  assert.equal(propios.statusCode,200,propios.body);
  const consulta=calls.findLast(c=>c.sql.includes("translate(lower(concat_ws"));
  assert.deepEqual(consulta.params.slice(0,3),['7','2026-12-09',null]);
  assert.equal(consulta.params[3],"area\\_\\%' or 1=1");
  assert.deepEqual(consulta.params.slice(4),['aprobado','2026-01-01','2026-10-01']);
  assert.match(consulta.sql,/r.estado IN \('enviado','aprobado'\)/);
  assert.doesNotMatch(consulta.sql,/OR 1=1/);
  const bandeja=await app.inject({url:'/api/v1/operacion/reportes?periodo=bandeja',headers});assert.equal(bandeja.statusCode,200,bandeja.body);
  assert.match(calls.findLast(c=>c.sql.includes("translate(lower(concat_ws")).sql,/r.estado='observado' OR/);
  for(const query of ['desde=2026-13','desde=2026-10&hasta=2026-01','estado=observado','busqueda='+encodeURIComponent('x'.repeat(201))])assert.equal((await app.inject({url:'/api/v1/operacion/reportes?periodo=anteriores&'+query,headers})).statusCode,422);
  account.rol='revision';const list=await app.inject({url:'/api/v1/operacion/seguimiento/reportes?estado=observado',headers});assert.equal(list.statusCode,200,list.body);
  assert.deepEqual(calls.findLast(c=>c.sql.includes("$1::text='todos'")).params,['observado',null]);
  assert.equal((await app.inject({url:'/api/v1/operacion/seguimiento/reportes?estado=otro',headers})).statusCode,422);
});
