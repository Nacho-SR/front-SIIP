import assert from 'node:assert/strict';
import { test } from 'node:test';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { config } from 'dotenv';
import session from '@fastify/session';
import { createPool } from '../src/database/pool.ts';
import { buildApp } from '../src/app.ts';
import { envSchema } from '../src/env.ts';
import { createAuthRepository } from '../src/modules/auth/repositories/auth.repository.ts';
import { createUsersRepository } from '../src/modules/administracion/repositories/usuarios.repository.ts';
import { createUsersService } from '../src/modules/administracion/services/usuarios.service.ts';
import { createIndicatorsRepository } from '../src/modules/indicadores/repositories/indicadores.repository.ts';
import { createVariablesRepository } from '../src/modules/indicadores/repositories/variables.repository.ts';
import { createMetodologiaRepository } from '../src/modules/indicadores/repositories/metodologia.repository.ts';
config({quiet:true});

test('PostgreSQL aislado: cierre, roles, envíos versionados, validación conjunta, historia y rollback',
  {skip:!process.env.TEST_DATABASE_URL,timeout:120000},async()=>{
  const schema='siip_test_'+randomUUID().replaceAll('-','');
  assert.match(schema,/^siip_test_[a-f0-9]{32}$/);
  const database=createPool(process.env.TEST_DATABASE_URL);
  let pool,app,created=false;
  try{
    await database.query(`CREATE SCHEMA "${schema}"`);created=true;
    const url=new URL(process.env.TEST_DATABASE_URL);url.searchParams.set('options','-c search_path='+schema);
    pool=createPool(url.toString());
    assert.equal((await pool.query('SELECT current_schema() AS schema')).rows[0].schema,schema);
    for(const file of ['001_auth_propuesta.sql','002_auditoria_configuracion.sql','003_dependencia_revision.sql','004_rol_consulta.sql',
      '005_alta_indicadores.sql','006_variables_dependencias.sql','007_metodologias_indicador.sql','008_activacion_indicadores.sql',
      '010_metodologia_configurable.sql','011_reportes_operativos.sql','012_versiones_reportes.sql','013_variables_fijas.sql','014_fuentes_evaluacion.sql','015_operacion_completa.sql']){
      await pool.query(await readFile(new URL('../sql/'+file,import.meta.url),'utf8'));
    }
    const password='Synthetic-reportes-password-2026!', origin='http://localhost:5173';
    const service=createUsersService(createUsersRepository(pool));
    const admin=await service.createInitialAdmin({nombre:'Admin sintético',correo:'admin@example.test',password});
    const deps=[];for(const clave of ['QA','QB'])deps.push(await service.createDependency({clave,nombre:'Dependencia '+clave},admin.id));
    const accounts=[];
    for(const [rol,dep,correo] of [['captura',deps[0].id,'a'],['captura',deps[1].id,'b'],['revision',deps[0].id,'r'],['consulta',null,'c']]){
      accounts.push(await service.createUser({nombre:'Cuenta sintética',correo:correo+'@example.test',password,rol,dependencia_id:dep},admin.id));
    }
    const {fichas}=JSON.parse(await readFile(new URL('./fixtures/indicadores-prueba.json',import.meta.url),'utf8'));
    const hoy=(await pool.query(`SELECT to_char(now() AT TIME ZONE 'America/Mexico_City','YYYY-MM-DD') AS hoy`)).rows[0].hoy;
    const inicio=hoy.slice(0,7)+'-01';
    const desplazar=n=>{const d=new Date(inicio+'T12:00:00Z');d.setUTCMonth(d.getUTCMonth()+n);return d.toISOString().slice(0,10);};
    const anterior=desplazar(-1),otro=desplazar(-2);
    const fichasGuardadas=[];
    for(let i=0;i<2;i++){
      const f=await createIndicatorsRepository(pool).create({...fichas[i].campos,frecuencia:'Mensual',unidad:'%',sentido:'Ascendente',condicionAcumulacion:'No acumulable'},admin.id);
      const v=await createVariablesRepository(pool).save(f.id,{version:0,variables:['N','D'].map((codigo,j)=>({codigo,descripcion:'Conteos sintéticos',unidadMedida:'reportes',tipoDato:'entero',dependenciaId:deps[i===0?j:1].id}))},admin.id);
      const regla={tipo:'configurable',calculo:{tipo:'porcentaje_parte_total',numerador:{origen:'periodica',variableId:v.variables[0].id},denominador:{origen:'periodica',variableId:v.variables[1].id}},
        semaforo:{tipo:'bandas',sentido:'ascendente',amarillo:'75',verde:'90',incluyeAmarillo:true,incluyeVerde:true}};
      const m=(await createMetodologiaRepository(pool).save(f.id,{version:0,versionVariables:v.version,regla},admin.id)).metodologias[0];
      // Activaciones históricas exclusivamente ficticias del esquema de prueba.
      await pool.query('INSERT INTO activaciones_indicador(indicador_id,metodologia_id,primer_periodo,creado_por) VALUES($1,$2,$3::date,$4)',[f.id,m.id,otro,admin.id]);
      await pool.query('UPDATE indicadores SET activo=true WHERE id=$1',[f.id]);
      fichasGuardadas.push({f,v,m});
    }
    const {f,v,m}=fichasGuardadas[0],n=v.variables[0].id,d=v.variables[1].id;
    app=await buildApp(envSchema.parse({FRONTEND_ORIGIN:origin,SESSION_SECRET:randomUUID()}),{
      repository:createAuthRepository(pool),sessionStore:new session.MemoryStore(),reportesPool:pool});app.log.level='silent';
    const cookie=r=>{const h=r.headers['set-cookie'];return (Array.isArray(h)?h[0]:h).split(';')[0];};
    const headers=[];
    for(const correo of ['a','b','r','c','admin']){
      const bootstrap=await app.inject('/api/v1/auth/sesion');
      const r=await app.inject({method:'POST',url:'/api/v1/auth/sesion',headers:{cookie:cookie(bootstrap),origin,'x-csrf-token':bootstrap.json().csrf_token},payload:{correo:correo+'@example.test',password}});
      assert.equal(r.statusCode,200,r.body);headers.push({cookie:cookie(r),origin,'x-csrf-token':r.json().csrf_token});
    }
    const call=(who,method,path,payload)=>app.inject({method,url:'/api/v1/operacion'+path,headers:headers[who],...(payload?{payload}:{})});
    const send=(who,periodo,valores,version=0)=>call(who,'POST','/reportes',{indicadorId:f.id,periodoInicio:periodo,valores,version,observaciones:"Prueba'; DROP TABLE usuarios; --"});
    const a=await send(0,inicio,{[n]:'50'});assert.equal(a.statusCode,201,a.body);
    assert.equal((await send(0,anterior,{[n]:'50'})).statusCode,409);
    assert.equal((await send(1,inicio,{[n]:'100'})).statusCode,422);
    const preview=()=>call(2,'GET','/seguimiento/reportes/'+a.json().id+'/previsualizacion');
    assert.equal((await preview()).json().estado,'incompleto');
    const b=await send(1,inicio,{[d]:'100'});assert.equal(b.statusCode,201,b.body);
    const propios=await call(0,'GET','/reportes?periodo=actual');
    assert.equal(propios.json().reportes.length,1);assert.deepEqual(Object.keys(propios.json().reportes[0].valores),[n]);
    for(const who of [0,3,4])assert.equal((await call(who,'GET','/seguimiento/reportes')).statusCode,403);
    for(const who of [2,3,4])assert.equal((await call(who,'POST','/reportes',{indicadorId:f.id,periodoInicio:inicio,valores:{[n]:'1'}})).statusCode,403);
    const conjunta=(await preview()).json();assert.equal(conjunta.estado,'calculado');assert.equal(conjunta.aportaciones.length,2);
    const approve=(id,version,versionesConjunto)=>call(2,'POST','/seguimiento/reportes/'+id+'/revision',{decision:'aprobar',version,versionesConjunto});
    assert.equal((await approve(a.json().id,0,conjunta.versionesConjunto)).statusCode,409);
    const observed=await call(2,'POST','/seguimiento/reportes/'+a.json().id+'/revision',{decision:'observar',version:1,motivo:'Corregir N'});
    assert.equal(observed.statusCode,200,observed.body);
    assert.equal((await send(0,inicio,{[n]:'75'},1)).statusCode,409);
    const resent=await send(0,inicio,{[n]:'75'},2);assert.equal(resent.statusCode,201,resent.body);
    const revisiones=await call(0,'GET','/reportes/'+a.json().id+'/revisiones');
    assert.equal(revisiones.statusCode,200,revisiones.body);
    const observacionGuardada=revisiones.json().revisiones.find(r=>r.accion==='observar');
    assert.equal(observacionGuardada.motivo,'Corregir N');
    assert.equal(observacionGuardada.versionRevisada,'1');
    assert.equal(observacionGuardada.versionResultado,'2');
    const correccionGuardada=revisiones.json().revisiones.find(r=>r.accion==='reenviar');
    assert.equal(correccionGuardada.cambios[0].anterior,'50');
    assert.equal(correccionGuardada.cambios[0].actual,'75');
    assert.equal((await call(1,'GET','/reportes/'+a.json().id+'/revisiones')).statusCode,403);
    assert.equal(resent.json().creadoEn,a.json().creadoEn);
    const events=(await pool.query('SELECT detalle FROM auditoria_reportes WHERE reporte_id=$1 ORDER BY id',[a.json().id])).rows;
    assert.equal(events.at(-1).detalle.anterior.valores[n],'50');assert.equal(events.at(-1).detalle.nuevo.valores[n],'75');
    assert.equal((await pool.query('SELECT count(*)::int AS n FROM usuarios')).rows[0].n,5);

    const seed=async(periodo,values=['75','100'])=>{
      const rows=[];
      for(const [j,variable] of [n,d].entries())rows.push((await pool.query(`INSERT INTO reportes_operativos
        (indicador_id,dependencia_id,periodo_inicio,valores,creado_por,metodologia_id)
        VALUES($1,$2,$3::date,$4::jsonb,$5,$6) RETURNING id::text`,[f.id,deps[j].id,periodo,JSON.stringify({[variable]:values[j]}),accounts[j].id,m.id])).rows[0].id);
      return rows;
    };
    const previous=await seed(anterior),older=await seed(otro,['200','100']);
    await pool.query('UPDATE activaciones_indicador SET desactivado_en=now(),desactivado_por=$1 WHERE indicador_id=$2',[admin.id,f.id]);
    await pool.query('INSERT INTO activaciones_indicador(indicador_id,metodologia_id,primer_periodo,creado_por) VALUES($1,$2,$3::date,$4)',[f.id,m.id,desplazar(1),admin.id]);
    const oldPreview=await call(2,'GET','/seguimiento/reportes/'+previous[0]+'/previsualizacion');assert.equal(oldPreview.json().estado,'calculado',oldPreview.body);
    await pool.query("ALTER TABLE auditoria_reportes ADD CONSTRAINT qa_rollback CHECK (accion <> 'aprobar') NOT VALID");
    assert.equal((await approve(previous[0],1,oldPreview.json().versionesConjunto)).statusCode,500);
    assert.equal((await pool.query('SELECT count(*)::int AS n FROM reportes_operativos WHERE estado=$1',['aprobado'])).rows[0].n,0);
    await pool.query('ALTER TABLE auditoria_reportes DROP CONSTRAINT qa_rollback');
    const concurrent=await Promise.all([approve(previous[0],1,oldPreview.json().versionesConjunto),approve(previous[0],1,oldPreview.json().versionesConjunto)]);
    assert.deepEqual(concurrent.map(r=>r.statusCode).sort(),[200,409]);
    const published=(await pool.query('SELECT * FROM resultados_indicadores WHERE indicador_id=$1',[f.id])).rows;
    assert.equal(published.length,1);assert.equal(published[0].semaforo,'amarillo');
    const invalidPreview=await call(2,'GET','/seguimiento/reportes/'+older[0]+'/previsualizacion');assert.equal(invalidPreview.json().estado,'no_disponible');
    assert.equal((await approve(older[0],1,invalidPreview.json().versionesConjunto)).statusCode,422);
    assert.equal((await call(2,'POST','/seguimiento/reportes/'+older[0]+'/revision',{decision:'observar',version:1,motivo:'Corregir N'})).statusCode,200);
    assert.equal((await send(0,otro,{[n]:'80'},2)).statusCode,409);
    assert.equal((await pool.query('SELECT estado FROM reportes_operativos WHERE id=$1',[older[1]])).rows[0].estado,'enviado');

    const ajeno=fichasGuardadas[1];
    await pool.query(`INSERT INTO resultados_indicadores(indicador_id,periodo_inicio,metodologia_id,version_metodologia,valor,semaforo)
      VALUES($1,$2::date,$3,1,'66','rojo')`,[ajeno.f.id,anterior,ajeno.m.id]);
    const path='/resultados?corte='+anterior.slice(0,7);
    assert.equal((await call(0,'GET',path)).json().resultados.length,1);
    for(const who of [1,2,3,4])assert.equal((await call(who,'GET',path)).json().resultados.length,2);
    assert.equal((await call(3,'GET','/resultados?corte='+inicio.slice(0,7))).statusCode,422);
    await pool.query(`INSERT INTO resultados_indicadores(indicador_id,periodo_inicio,metodologia_id,version_metodologia,valor,semaforo)
      SELECT $1,fecha,$2,1,'1','rojo' FROM generate_series('2000-01-01'::date,'2020-12-01'::date,'1 month') fecha ON CONFLICT DO NOTHING`,[f.id,m.id]);
    assert.equal((await call(3,'GET','/resultados?corte=2000-01')).json().resultados[0].valor,'1');
    const historico=await call(0,'GET','/reportes?periodo=anteriores');assert.equal(historico.statusCode,200,historico.body);
    assert(historico.json().reportes.every(r=>r.dependenciaId===deps[0].id));
    await pool.query(`INSERT INTO reportes_operativos(indicador_id,dependencia_id,periodo_inicio,valores,creado_por,metodologia_id)
      SELECT $1,$2,fecha,$3::jsonb,$4,$5 FROM generate_series('2010-01-01'::date,'2014-12-01'::date,'1 month') fecha`,
      [f.id,deps[0].id,JSON.stringify({[n]:'1'}),accounts[0].id,m.id]);
    const page1=(await call(0,'GET','/reportes?periodo=anteriores')).json();assert.equal(page1.reportes.length,50);assert(page1.siguienteCursor);
    const page2=(await call(0,'GET','/reportes?periodo=anteriores&cursor='+page1.siguienteCursor)).json();
    assert.equal(new Set([...page1.reportes,...page2.reportes].map(r=>r.id)).size,61);assert.equal(page2.siguienteCursor,null);
    const actualCompleto=(await preview()).json();
    const aprobacionActual=await approve(a.json().id,resent.json().version,actualCompleto.versionesConjunto);
    assert.equal(aprobacionActual.statusCode,200,aprobacionActual.body);
    assert.equal(aprobacionActual.json().resultadoPublicado,true);
    for(const [frecuencia,corte,esperado] of [['Trimestral','2026-02','2025-10-01'],['Trimestral','2026-04','2026-01-01'],
      ['Semestral','2026-05','2025-07-01'],['Semestral','2026-06','2026-01-01'],['Anual','2026-11','2025-01-01']]){
      await pool.query("UPDATE metodologias_indicador SET contexto=jsonb_set(contexto,'{frecuencia}',to_jsonb($2::text)) WHERE id=$1",[m.id,frecuencia]);
      await pool.query(`INSERT INTO resultados_indicadores(indicador_id,periodo_inicio,metodologia_id,version_metodologia,valor,semaforo)
        VALUES($1,$2::date,$3,1,'33','rojo') ON CONFLICT DO NOTHING`,[f.id,esperado,m.id]);
      const r=await call(3,'GET','/resultados?corte='+corte);assert.equal(r.statusCode,200,r.body);
      assert.equal(r.json().resultados.find(x=>x.indicadorId===f.id)?.periodoInicio,esperado);
    }
  }finally{
    await app?.close();await pool?.end();
    if(created)await database.query(`DROP SCHEMA "${schema}" CASCADE`);
    await database.end();
  }
});
