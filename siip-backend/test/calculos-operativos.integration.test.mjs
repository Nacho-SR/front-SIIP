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
import {createReferenciasRepository} from '../src/modules/administracion/repositories/referencias.repository.ts';
import {createIndicatorsRepository} from '../src/modules/indicadores/repositories/indicadores.repository.ts';
import {createVariablesRepository} from '../src/modules/indicadores/repositories/variables.repository.ts';
import {createMetodologiaRepository} from '../src/modules/indicadores/repositories/metodologia.repository.ts';
import {createActivacionRepository} from '../src/modules/indicadores/repositories/activacion.repository.ts';
import {createBandejaRepository} from '../src/modules/operacion/repositories/bandeja.repository.ts';
import {createAntecedentesRepository} from '../src/modules/administracion/repositories/antecedentes.repository.ts';
import {createCierresRepository} from '../src/modules/operacion/repositories/cierres.repository.ts';
import {createEvidenciasRepository} from '../src/modules/operacion/repositories/evidencias.repository.ts';
import {PDFDocument} from 'pdf-lib';
config({quiet:true});
test('PostgreSQL aislado: siete cálculos, cuatro semáforos, referencias conservadas e historia contigua por el flujo real', {skip:!process.env.TEST_DATABASE_URL,timeout:120000},async()=>{
 const schema='siip_test_'+randomUUID().replaceAll('-','');assert.match(schema,/^siip_test_[a-f0-9]{32}$/);
 const database=createPool(process.env.TEST_DATABASE_URL);let pool,app,created=false;
 try{
  await database.query(`CREATE SCHEMA "${schema}"`);created=true;
  const url=new URL(process.env.TEST_DATABASE_URL);url.searchParams.set('options','-c search_path='+schema);pool=createPool(url.toString());
  assert.equal((await pool.query('SELECT current_schema() AS schema')).rows[0].schema,schema);
  for(const file of ['001_auth_propuesta.sql','002_auditoria_configuracion.sql','003_dependencia_revision.sql','004_rol_consulta.sql','005_alta_indicadores.sql','006_variables_dependencias.sql','007_metodologias_indicador.sql','008_activacion_indicadores.sql','010_metodologia_configurable.sql','011_reportes_operativos.sql','012_versiones_reportes.sql','013_variables_fijas.sql','014_fuentes_evaluacion.sql','015_operacion_completa.sql']) await pool.query(await readFile(new URL('../sql/'+file,import.meta.url),'utf8'));
  const service=createUsersService(createUsersRepository(pool)),password='Synthetic-calculos-password-2026!',origin='http://localhost:5173';
  const admin=await service.createInitialAdmin({nombre:'Admin QA',correo:'admin@example.test',password});
  const deps=[],cuentas=[];
  for(const clave of ['A','B','C']){const d=await service.createDependency({clave:'QA'+clave,nombre:'Dependencia '+clave},admin.id);deps.push(d);cuentas.push(await service.createUser({nombre:'Captura '+clave,correo:clave.toLowerCase()+'@example.test',password,rol:'captura',dependencia_id:d.id},admin.id));}
  const review=await service.createUser({nombre:'Revisión QA',correo:'r@example.test',password,rol:'revision',dependencia_id:deps[0].id},admin.id);
  const consulta=await service.createUser({nombre:'Consulta QA',correo:'q@example.test',password,rol:'consulta',dependencia_id:null},admin.id);
  const refs=createReferenciasRepository(pool);
  await refs.create({clave:'POBLACION_QA',nombre:'Población ficticia',unidadMedida:'personas',valor:'100000',fuente:'Fuente sintética',vigenteDesde:'2026-01-01'},admin.id);
  await refs.create({clave:'INFLACION_QA',nombre:'Inflación ficticia',unidadMedida:'%',valor:'5',fuente:'Fuente sintética',vigenteDesde:'2026-01-01'},admin.id);
  let hoy='2026-12-08';const clock=()=>new Date(hoy+'T18:00:00Z');
  const wrap=db=>({async query(sql,params){if(sql.trim()==="SELECT to_char(now() AT TIME ZONE 'America/Mexico_City','YYYY-MM-DD') AS hoy")return{rows:[{hoy}]};return db.query(sql,params);},async connect(){const c=await db.connect();return{...wrap(c),release:()=>c.release()};}});
  const activaciones=createActivacionRepository(pool,clock,true),variables=createVariablesRepository(pool),metodos=createMetodologiaRepository(pool);
  const archivos=new Map(),huerfanos=[];let falloRespuestaSubida=false;
  const storage={async put(k,b){archivos.set(k,Buffer.from(b));if(falloRespuestaSubida)throw new Error('Respuesta de almacenamiento incierta');},async get(k){return archivos.get(k);},async delete(k){archivos.delete(k);}};
  const cierres=createCierresRepository(wrap(pool),storage,key=>huerfanos.push(key));
  app=await buildApp(envSchema.parse({FRONTEND_ORIGIN:origin,SESSION_SECRET:randomUUID()}),{repository:createAuthRepository(pool),sessionStore:new session.MemoryStore(),referencias:refs,variables,metodologias:metodos,activaciones,bandeja:createBandejaRepository(pool,clock),reportesPool:wrap(pool),antecedentes:createAntecedentesRepository(wrap(pool)),cierres,evidencias:createEvidenciasRepository(wrap(pool),storage),documentStorageAvailable:true});app.log.level='silent';
  const cookie=r=>(Array.isArray(r.headers['set-cookie'])?r.headers['set-cookie'][0]:r.headers['set-cookie']).split(';')[0];
  const clients=[];
  for(const account of [admin,...cuentas,review,consulta]){const b=await app.inject('/api/v1/auth/sesion');const l=await app.inject({method:'POST',url:'/api/v1/auth/sesion',remoteAddress:'127.0.0.'+(clients.length+1),headers:{origin,cookie:cookie(b),'x-csrf-token':b.json().csrf_token},payload:{correo:account.correo,password}});assert.equal(l.statusCode,200,l.body);clients.push({origin,cookie:cookie(l),'x-csrf-token':l.json().csrf_token});}
  let numeroSolicitud=0;
  const request=async(headers,method,path,payload,status=200)=>{const r=await app.inject({method,url:'/api/v1'+path,remoteAddress:'127.0.'+Math.floor(++numeroSolicitud/250)+'.'+(numeroSolicitud%250+1),headers,...(payload?{payload}:{})});assert.equal(r.statusCode,status,r.body);return r.json();};
  const {fichas}=JSON.parse(await readFile(new URL('./fixtures/indicadores-prueba.json',import.meta.url),'utf8'));
  const bandas={tipo:'bandas',sentido:'ascendente',amarillo:'10',verde:'20',incluyeAmarillo:true,incluyeVerde:true};
  const definiciones=[
   {tipo:'porcentaje_parte_total',vars:2,unidad:'%',valores:['90','100'],esperado:'90',color:'verde',meta:true},
   {tipo:'cociente',vars:2,unidad:'por mil',valores:['3','8'],esperado:'375',color:'verde'},
   {tipo:'variacion',vars:1,unidad:'%',valores:['100'],anterior:'120',esperado:'20',color:'verde'},
   {tipo:'complemento',vars:2,unidad:'%',valores:['100','30'],esperado:'70',color:'verde'},
   {tipo:'crecimiento_real',vars:1,unidad:'%',valores:['1000'],anterior:'1100',esperado:'4.7619047619',color:'rojo'},
   {tipo:'directo',vars:1,unidad:'puntos',valores:['4.99'],esperado:'4.99',color:'verde',desc:true},
   {tipo:'suma',vars:3,unidad:'puntos',valores:['5','7','9'],esperado:'21',color:'verde'},
   {tipo:'suma',vars:2,unidad:'personas',valores:['2','3'],esperado:'100005',color:'verde',fija:true},
   {tipo:'directo',vars:1,unidad:'acciones',tendencia:true},
   {tipo:'directo',vars:1,unidad:'incidencias',comparacion:true},
  ];
  const indicadores=[];
  for(const [index,d] of definiciones.entries()){
   const ficha=await createIndicatorsRepository(pool).create({...fichas[0].campos,clave:'SIIP.05.F35.'+String(700+index),frecuencia:'Mensual',unidad:d.unidad,sentido:d.desc?'Descendente':'Ascendente',condicionAcumulacion:'No acumulable'},admin.id);
   const vs=await variables.save(ficha.id,{version:0,variables:Array.from({length:d.vars},(_,i)=>({codigo:'V'+i,descripcion:'Valor sintético',unidadMedida:'personas',tipoDato:d.tipo==='porcentaje_parte_total'?'entero':'decimal',dependenciaId:deps[i].id}))},admin.id);
   const p=i=>({origen:'periodica',variableId:vs.variables[i].id}),h={origen:'historica',variableId:vs.variables[0].id,periodo:'periodo_anterior'};
   let calculo;
   if(d.tipo==='porcentaje_parte_total'||d.tipo==='cociente')calculo={tipo:d.tipo,numerador:p(0),denominador:p(1),...(d.tipo==='cociente'?{factor:'1000'}:{})};
   if(d.tipo==='variacion')calculo={tipo:d.tipo,actual:p(0),anterior:h,factor:'100'};
   if(d.tipo==='complemento')calculo={tipo:d.tipo,base:p(0),parte:p(1),factor:'100'};
   if(d.tipo==='crecimiento_real')calculo={tipo:d.tipo,actual:p(0),anterior:h,inflacion:{origen:'referencia',clave:'INFLACION_QA'}};
   if(d.tipo==='directo')calculo={tipo:d.tipo,variable:p(0)};
   if(d.tipo==='suma')calculo={tipo:d.tipo,sumandos:vs.variables.map((_,i)=>p(i)).concat(d.fija?[{origen:'referencia',clave:'POBLACION_QA'}]:[])};
   let semaforo=d.desc?{...bandas,sentido:'descendente',amarillo:'10',verde:'5'}:bandas;
   if(d.meta)semaforo={tipo:'porcentaje_meta',meta:'100',amarillo:'75',verde:'90',incluyeAmarillo:true,incluyeVerde:true};
   if(d.tendencia)semaforo={tipo:'tendencia_meta',meta:'100',incrementosVerde:2,noIncrementosAmarillo:2,noIncrementosRojo:3,secuenciasMixtas:'pendiente'};
   if(d.comparacion)semaforo={tipo:'comparacion_anterior',incrementoMaximoAmarillo:'1',ceroEsVerde:true};
   const m=(await metodos.save(ficha.id,{version:0,versionVariables:vs.version,regla:{tipo:'configurable',calculo,semaforo}},admin.id)).metodologias[0];
   const prep=await activaciones.find(ficha.id);assert.equal(prep.puedeActivar,true,prep.pendientes.join(' '));
   await request(clients[0],'POST','/administracion/indicadores/'+ficha.id+'/activacion',{metodologiaId:m.id,primerPeriodo:'2027-01-01'});
   indicadores.push({ficha,vs,m,d});
  }
  async function publicar(item,mes,valores){
   hoy=`2027-${String(mes).padStart(2,'0')}-15`;const periodo=hoy.slice(0,7)+'-01';const reports=[];
   for(let i=0;i<item.vs.variables.length;i++){
    const v=item.vs.variables[i];
    const r=await request(clients[i+1],'POST','/operacion/reportes',{indicadorId:item.ficha.id,periodoInicio:periodo,valores:{[v.id]:valores[i]}},201);reports.push(r);
    if(item.d.fija&&i===0) await pool.query("UPDATE valores_referencia_fija SET valor=200000 WHERE referencia_id=(SELECT id FROM referencias_fijas WHERE clave='POBLACION_QA')");
   }
   const path='/operacion/seguimiento/reportes/'+reports[0].id;
   const before=await request(clients[4],'GET',path+'/previsualizacion');
   hoy=mes===12?'2028-01-01':`2027-${String(mes+1).padStart(2,'0')}-01`;
   await request(clients[4],'POST',path+'/revision',{version:reports[0].version,decision:'aprobar',versionesConjunto:before.versionesConjunto});
   return before;
  }
  for(const item of indicadores.filter(i=>!i.d.tendencia&&!i.d.comparacion)){
   let result=await publicar(item,1,item.d.valores);
   if(item.d.anterior){assert.equal(result.motivo,'HISTORIAL_INSUFICIENTE');result=await publicar(item,2,[item.d.anterior]);}
   assert.ok(result.valor.startsWith(item.d.esperado),item.d.tipo+': '+result.valor);assert.equal(result.semaforo,item.d.color);
   if(item.d.fija){assert.equal(result.fuentes.referencias[0].valor,'100000');assert.equal(result.fuentes.referencias[0].version,1);}
  }
  const tendencia=indicadores.find(i=>i.d.tendencia);
  for(const [i,valor,color,motivo] of [[1,'10',null,'HISTORIAL_INSUFICIENTE'],[2,'12',null,'HISTORIAL_INSUFICIENTE'],[3,'15','verde',null],[4,'15',null,'REGLA_PENDIENTE'],[5,'15','amarillo',null],[6,'15','rojo',null]]){const r=await publicar(tendencia,i,[valor]);assert.equal(r.semaforo,color);assert.equal(r.motivo,motivo);}
  const comparacion=indicadores.find(i=>i.d.comparacion);
  for(const [mes,valor,color] of [[1,'0','verde'],[2,'1','amarillo'],[3,'3','rojo'],[4,'2','verde']])assert.equal((await publicar(comparacion,mes,[valor])).semaforo,color);
  assert.equal((await pool.query("SELECT count(*)::int AS n FROM resultados_indicadores WHERE fuentes_calculo IS NULL")).rows[0].n,0);
  const f=indicadores.find(i=>i.d.fija);hoy='2027-03-15';
  const sources=await request(clients[1],'GET',`/operacion/indicadores/${f.ficha.id}/periodos/2027-01-01/fuentes`);
  await request(clients[1],'GET',`/operacion/indicadores/${f.ficha.id}/periodos/2027-04-01/fuentes`,undefined,409);
  assert.equal(sources.referencias[0].valor,'100000');assert.equal(sources.conservadas,true);
  const body={indicadorId:f.ficha.id,periodoInicio:'2027-03-01',valores:{[f.vs.variables[0].id]:'2',fija:'1'}};
  await request(clients[2],'POST','/operacion/reportes',body,422);
  await request(clients[3],'GET',`/operacion/indicadores/${f.ficha.id}/periodos/2027-01-01/fuentes`,undefined,403);
  // SQL 015: acumulación, antecedentes, consolidación y documentos solo en este esquema.
  hoy='2026-12-08';
  async function preparar(numero,vars,calculo,extra={}){
   const ficha=await createIndicatorsRepository(pool).create({...fichas[0].campos,clave:'SIIP.05.F35.'+numero,frecuencia:'Mensual',unidad:'personas',sentido:'Ascendente',condicionAcumulacion:extra.acumulacion?'Acumulable':'No acumulable'},admin.id);
   const vs=await variables.save(ficha.id,{version:0,variables:vars.map((c,i)=>({codigo:'E'+i,descripcion:'Entrada sintética',unidadMedida:'personas',tipoDato:'entero',dependenciaId:deps[i%2].id,...c}))},admin.id);
   const regla={tipo:'configurable',calculo:calculo(vs.variables),semaforo:extra.semaforo??bandas,...(extra.acumulacion?{acumulacion:extra.acumulacion}:{})};
   const m=(await metodos.save(ficha.id,{version:0,versionVariables:vs.version,regla},admin.id)).metodologias[0];
   return{ficha,vs,m};
  }
  const periodica=v=>({origen:'periodica',variableId:v.id});
  const activar=async(item,primerPeriodo='2027-01-01')=>request(clients[0],'POST','/administracion/indicadores/'+item.ficha.id+'/activacion',{metodologiaId:item.m.id,primerPeriodo});
  async function enviar(item,mes,dep,valores,evidencias={}){hoy=`2027-${String(mes).padStart(2,'0')}-15`;return request(clients[dep+1],'POST','/operacion/reportes',{indicadorId:item.ficha.id,periodoInicio:hoy.slice(0,7)+'-01',valores,evidencias},201);}
  async function validar(item,reporte,mes){hoy=`2027-${String(mes+1).padStart(2,'0')}-01`;const path='/operacion/seguimiento/reportes/'+reporte.id;const p=await request(clients[4],'GET',path+'/previsualizacion');await request(clients[4],'POST',path+'/revision',{version:reporte.version,decision:'aprobar',versionesConjunto:p.versionesConjunto});return p;}
  const acumulado=await preparar('780',[{modoAcumulacion:'dato_periodo'},{modoAcumulacion:'total_acumulado'}],vs=>({tipo:'cociente',numerador:periodica(vs[0]),denominador:periodica(vs[1]),factor:'100'}),{acumulacion:{meses:3,inicioBloque:'2027-01-01'}});
  await activar(acumulado);
  for(const [mes,n,d,esperado] of [[1,'10','100','10'],[2,'15','100','25'],[3,'15','200','20'],[4,'5','50','10']]){
   const a=await enviar(acumulado,mes,0,{[acumulado.vs.variables[0].id]:n});await enviar(acumulado,mes,1,{[acumulado.vs.variables[1].id]:d});
   assert.equal((await validar(acumulado,a,mes)).valor,esperado);
  }
  hoy='2026-12-08';
  const inicial=await preparar('781',[{modoAcumulacion:'dato_periodo'}],vs=>({tipo:'directo',variable:periodica(vs[0])}),{acumulacion:{meses:3,inicioBloque:'2027-01-01'}});
  await activar(inicial,'2027-02-01');
  const seed={metodologiaId:inicial.m.id,variableId:inicial.vs.variables[0].id,periodoInicio:'2027-01-01',version:0,valor:'10',unidadMedida:'personas',fuente:'Documento sintético QA'};
  // El antecedente debe ser un periodo concluido; el reloj de prueba avanza, sin tocar el servidor normal.
  hoy='2027-02-01';
  await request(clients[1],'POST','/operacion/reportes',{indicadorId:inicial.ficha.id,periodoInicio:'2027-02-01',valores:{[inicial.vs.variables[0].id]:'15'}},409);
  await request(clients[1],'POST','/administracion/indicadores/'+inicial.ficha.id+'/antecedentes',seed,403);
  await request(clients[0],'POST','/administracion/indicadores/'+inicial.ficha.id+'/antecedentes',seed,201);
  const inc=await enviar(inicial,2,0,{[inicial.vs.variables[0].id]:'15'});const incp=await validar(inicial,inc,2);assert.equal(incp.valor,'25');assert.equal(incp.fuentes.acumulaciones[0].periodos[0].versionAntecedente,1);
  hoy='2026-12-08';
  const tendenciaInicial=await preparar('782',[{}],vs=>({tipo:'directo',variable:periodica(vs[0])}),{semaforo:{tipo:'tendencia_meta',meta:'100',incrementosVerde:2,noIncrementosAmarillo:2,noIncrementosRojo:3,secuenciasMixtas:'pendiente'}});
  await activar(tendenciaInicial,'2027-02-01');
  hoy='2027-02-01';for(const[periodoInicio,valor]of[['2026-12-01','8'],['2027-01-01','10']])await request(clients[0],'POST','/administracion/indicadores/'+tendenciaInicial.ficha.id+'/antecedentes',{metodologiaId:tendenciaInicial.m.id,variableId:null,periodoInicio,valor,version:0,unidadMedida:'personas',fuente:'Historia sintética documentada'},201);
  const tr=await enviar(tendenciaInicial,2,0,{[tendenciaInicial.vs.variables[0].id]:'12'});assert.equal((await validar(tendenciaInicial,tr,2)).semaforo,'verde');
  hoy='2026-12-08';const variacionInicial=await preparar('787',[{}],vs=>({tipo:'variacion',actual:periodica(vs[0]),anterior:{origen:'historica',variableId:vs[0].id,periodo:'periodo_anterior'},factor:'100'}));await activar(variacionInicial,'2027-02-01');hoy='2027-02-01';
  const sv={metodologiaId:variacionInicial.m.id,variableId:variacionInicial.vs.variables[0].id,periodoInicio:'2027-01-01',version:0,valor:'100',unidadMedida:'personas',fuente:'Antecedente sintético documentado'};
  await request(clients[0],'POST','/administracion/indicadores/'+variacionInicial.ficha.id+'/antecedentes',sv,201);
  const vr=await enviar(variacionInicial,2,0,{[variacionInicial.vs.variables[0].id]:'120'});
  await request(clients[0],'POST','/administracion/indicadores/'+variacionInicial.ficha.id+'/antecedentes',{...sv,version:1,valor:'50'},201);
  assert.equal((await validar(variacionInicial,vr,2)).valor,'20');
  const vr2=await enviar(variacionInicial,3,0,{[variacionInicial.vs.variables[0].id]:'132'});assert.equal((await validar(variacionInicial,vr2,3)).valor,'10');
  hoy='2026-12-08';
  const multi=modo=>({tipoVariable:'consolidada',dependenciaId:null,dependencias:[deps[0].id,deps[1].id],consolidacion:modo});
  const suma=await preparar('783',[multi('suma')],vs=>({tipo:'directo',variable:periodica(vs[0])}));await activar(suma);
  const sa=await enviar(suma,1,0,{[suma.vs.variables[0].id]:'10'});await enviar(suma,1,1,{[suma.vs.variables[0].id]:'15'});assert.equal((await validar(suma,sa,1)).valor,'25');
  hoy='2026-12-08';const rect=await preparar('784',[multi('rectificacion')],vs=>({tipo:'directo',variable:periodica(vs[0])}));await activar(rect);hoy='2027-01-15';
  const pdfDoc=await PDFDocument.create();pdfDoc.addPage();const pdf=Buffer.from(await pdfDoc.save());
  const pathEvidencia=item=>`/operacion/indicadores/${item.ficha.id}/periodos/2027-01-01/variables/${item.vs.variables[0].id}`;
  async function archivo(client,path,version,status=201){const r=await app.inject({method:'POST',url:'/api/v1'+path+'?nombre=Prueba.pdf&version='+version,remoteAddress:'127.1.0.'+(++numeroSolicitud%250+1),headers:{...client,'content-type':'application/pdf'},payload:pdf});assert.equal(r.statusCode,status,r.body);return r.json();}
  const ea=await archivo(clients[1],pathEvidencia(rect)+'/evidencias',0),eb=await archivo(clients[2],pathEvidencia(rect)+'/evidencias',0);
  await request(clients[3],'GET',pathEvidencia(rect)+'/evidencias',undefined,403);await request(clients[5],'GET','/operacion/evidencias/'+ea.id+'/archivo',undefined,403);
  const ra=await enviar(rect,1,0,{[rect.vs.variables[0].id]:'10'},{[rect.vs.variables[0].id]:ea.id});await enviar(rect,1,1,{[rect.vs.variables[0].id]:'15'},{[rect.vs.variables[0].id]:eb.id});hoy='2027-02-01';
  let rp=await request(clients[4],'GET','/operacion/seguimiento/reportes/'+ra.id+'/previsualizacion');assert.equal(rp.estado,'incompleto');
  const er=await archivo(clients[4],pathEvidencia(rect)+'/evidencias',0);
  const conciliacion={version:0,duplicados:'5',documentoId:er.id,motivo:'Se identificaron cinco repeticiones en las listas sintéticas.',versionesConjunto:rp.versionesConjunto};
  await request(clients[0],'POST',pathEvidencia(rect)+'/conciliacion',conciliacion,403);
  await request(clients[4],'POST',pathEvidencia(rect)+'/conciliacion',{...conciliacion,duplicados:'11'},422);
  const rc=await request(clients[4],'POST',pathEvidencia(rect)+'/conciliacion',conciliacion);assert.equal(rc.valor,'20');
  await request(clients[4],'POST',pathEvidencia(rect)+'/conciliacion',conciliacion,409);
  rp=await validar(rect,ra,1);assert.equal(rp.valor,'20');assert.equal(rp.conciliaciones[0].id,rc.id);
  const revisado=await request(clients[4],'GET','/operacion/seguimiento/reportes/'+ra.id+'/previsualizacion');assert.equal(revisado.valor,'20');assert.equal(revisado.estado,'calculado');
  const originales=(await pool.query('SELECT valores FROM reportes_operativos WHERE indicador_id=$1 ORDER BY id',[rect.ficha.id])).rows;assert.deepEqual(originales.map(r=>r.valores[rect.vs.variables[0].id]),['10','15']);
  const snap=(await pool.query('SELECT fuentes_calculo FROM resultados_indicadores WHERE indicador_id=$1',[rect.ficha.id])).rows[0].fuentes_calculo;assert.equal(snap.valoresPeriodo[rect.vs.variables[0].id],'20');assert.equal(snap.conciliaciones[0].duplicados,'5');
  hoy='2026-12-08';const gris=await preparar('785',[{},{}],vs=>({tipo:'suma',sumandos:vs.map(periodica)}));await activar(gris);
  const completo=await preparar('786',[{},{}],vs=>({tipo:'suma',sumandos:vs.map(periodica)}));await activar(completo);
  const cp=await enviar(completo,1,0,{[completo.vs.variables[0].id]:'1'});await enviar(completo,1,1,{[completo.vs.variables[1].id]:'0'});
  await enviar(gris,1,0,{[gris.vs.variables[0].id]:'10'});hoy='2027-02-01';
  const cierre=await cierres.actualizar([gris.ficha.id,suma.ficha.id,rect.ficha.id,completo.ficha.id]);assert.equal(cierre.incumplidos,1);assert.equal((await cierres.actualizar([gris.ficha.id])).nuevos,0);
  assert.equal((await request(clients[1],'GET','/operacion/reportes?periodo=anteriores')).reportes.find(r=>r.id===cp.id).estado,'enviado');
  assert.equal((await pool.query('SELECT estado FROM cierres_periodo WHERE indicador_id=$1',[completo.ficha.id])).rows[0].estado,'completo');
  const g=(await request(clients[0],'GET','/operacion/cierres')).cierres.find(c=>c.indicadorId===gris.ficha.id);assert(g);
  await request(clients[0],'POST','/operacion/cierres/'+g.id+'/recepcion',{dependenciaId:deps[0].id,version:0,estado:'abierto',motivo:'No tiene faltantes'},422);
  const recepcion=await request(clients[0],'POST','/operacion/cierres/'+g.id+'/recepcion',{dependenciaId:deps[1].id,version:0,estado:'abierto',motivo:'Recibir únicamente justificación documental'});
  await archivo(clients[1],'/operacion/recepciones/'+recepcion.id+'/documentos',recepcion.version,403);
  const j1=await archivo(clients[2],'/operacion/recepciones/'+recepcion.id+'/documentos',recepcion.version);
  const detalle=await request(clients[2],'GET','/operacion/cierres/'+g.id);const j2=await archivo(clients[2],'/operacion/recepciones/'+recepcion.id+'/documentos',detalle.recepciones[0].version);assert.equal(j2.version,2);
  const cantidadArchivos=archivos.size,antesFallo=await request(clients[0],'GET','/operacion/cierres/'+g.id);
  await pool.query("ALTER TABLE auditoria_configuracion ADD CONSTRAINT qa_auditoria_pdf CHECK(entidad<>'documentos_justificacion') NOT VALID");
  await archivo(clients[2],'/operacion/recepciones/'+recepcion.id+'/documentos',antesFallo.recepciones[0].version,500);
  await pool.query('ALTER TABLE auditoria_configuracion DROP CONSTRAINT qa_auditoria_pdf');assert.equal(archivos.size,cantidadArchivos);
  falloRespuestaSubida=true;await archivo(clients[2],'/operacion/recepciones/'+recepcion.id+'/documentos',antesFallo.recepciones[0].version,500);falloRespuestaSubida=false;assert.equal(huerfanos.length,1);assert(archivos.has(huerfanos[0]));archivos.delete(huerfanos[0]);
  const descarga=await app.inject({url:'/api/v1/operacion/documentos/'+j1.id,headers:clients[4]});assert.equal(descarga.statusCode,200);assert.deepEqual(descarga.rawPayload,pdf);
  const key=(await pool.query('SELECT objeto_clave FROM documentos_justificacion WHERE id=$1',[j1.id])).rows[0].objeto_clave;archivos.set(key,Buffer.from('archivo corrupto'));await request(clients[4],'GET','/operacion/documentos/'+j1.id,undefined,503);archivos.set(key,pdf);
  await request(clients[5],'GET','/operacion/documentos/'+j1.id,undefined,403);await request(clients[1],'GET','/operacion/documentos/'+j1.id,undefined,403);
  const consultaGris=(await request(clients[5],'GET','/operacion/resultados?corte=2027-01')).resultados.find(r=>r.indicadorId===gris.ficha.id);assert.equal(consultaGris.semaforo,'gris');assert.equal(consultaGris.justificada,true);assert.equal(consultaGris.versionPublicacion,null);assert.equal(consultaGris.documentos,undefined);
  await request(clients[2],'POST','/operacion/reportes',{indicadorId:gris.ficha.id,periodoInicio:'2027-01-01',valores:{[gris.vs.variables[1].id]:'15'}},409);
  const ultimo=await request(clients[0],'GET','/operacion/cierres/'+g.id);await request(clients[0],'POST','/operacion/cierres/'+g.id+'/recepcion',{dependenciaId:deps[1].id,version:ultimo.recepciones[0].version,estado:'cerrado',motivo:'Recepción concluida'});
  await archivo(clients[2],'/operacion/recepciones/'+recepcion.id+'/documentos',ultimo.recepciones[0].version+1,409);
  assert.equal((await pool.query('SELECT count(*)::int AS n FROM documentos_justificacion')).rows[0].n,2);
 }finally{await app?.close();await pool?.end();if(created)await database.query(`DROP SCHEMA "${schema}" CASCADE`);await database.end();}
});
