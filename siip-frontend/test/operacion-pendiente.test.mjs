import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';
import { createPinia, setActivePinia } from 'pinia';
import { createSSRApp } from 'vue';
import { renderToString } from 'vue/server-renderer';
import { createServer } from 'vite';

let HistorialRevisiones, ReviewView, vite, calendario, seguimiento, admin, catalogo, ReviewDetailView, NuevoIndicadorView, ConsultaView, router, useAuthStore, api;
before(async () => {
  vite = await createServer({
    server: { middlewareMode: true, watch: null, hmr: false, ws: false }, appType: 'custom',
    plugins: [{ name: 'test-memory-history', transform(code, id) {
      if (id.endsWith('/src/router/index.ts')) return code.replaceAll('createWebHistory', 'createMemoryHistory');
    } }],
  });
  calendario = await vite.ssrLoadModule('/src/core/operacion-pendiente.ts');
  seguimiento = await vite.ssrLoadModule('/src/modules/review/data/seguimiento.store.ts');
  admin = await vite.ssrLoadModule('/src/modules/admin/data/admin.store.ts');
  ({ default: api } = await vite.ssrLoadModule('/src/core/api.ts'));
  ({ default: catalogo } = await vite.ssrLoadModule('/src/modules/consulta/data/indicadores-siip.json'));

  ({ default: HistorialRevisiones } = await vite.ssrLoadModule('/src/components/HistorialRevisiones.vue'));
  ({ default: ReviewView } = await vite.ssrLoadModule('/src/modules/review/ReviewView.vue'));
  ({ default: ReviewDetailView } = await vite.ssrLoadModule('/src/modules/review/ReviewDetailView.vue'));
  ({ default: NuevoIndicadorView } = await vite.ssrLoadModule('/src/modules/admin/NuevoIndicadorView.vue'));
  ({ default: ConsultaView } = await vite.ssrLoadModule('/src/modules/consulta/ConsultaView.vue'));
  ({ default: router } = await vite.ssrLoadModule('/src/router/index.ts'));
  ({ useAuthStore } = await vite.ssrLoadModule('/src/store/auth.store.ts'));
  for (const route of router.getRoutes()) if (route.components) route.components.default = { render: () => null };
});
after(async () => { await vite?.close(); });
beforeEach(() => {
  setActivePinia(createPinia());
  const auth = useAuthStore();
  auth.initialized = true;
  auth.user = { id: '1', nombre: 'Revisión de prueba', correo: 'revision@example.test', rol: 'revision', dependencia_id: '7' };
  admin.adminState.indicadores = [];
  admin.adminState.error = '';
  admin.adminState.cargando = false;
});

async function render(component, preparar) {
  let state;
  const app = createSSRApp(component).use(router);
  app.mixin({ created() {
    if (this.$parent) return;
    state = this.$.setupState;
    preparar?.(state);
  } });
  return { html: await renderToString(app), state };
}

function expediente(cambios = {}) {
  return {
    id: 'envio-original', indicadorClave: catalogo[0].clave, indicadorNombre: 'Ejemplo',
    frecuencia: 'Mensual', periodo: '2026-09', estado: 'Observada', valor: 8,
    variablesCaptura: { A: 8 }, evidenciaNombre: 'EVIDENCIA_PRIVADA.pdf', descripcion: 'Descripción original',
    actualizadoEn: '2026-10-01T12:00:00Z', historial: [{ comentario: 'OBSERVACION_PRIVADA' }],
    publicacion: { valor: 7, semaforo: 'amarillo', version: 'v1', versionRegla: 'r1', publicadaEn: '2026-10-01T12:00:00Z' },
    ...cambios,
  };
}

async function conAlmacenamiento(nombre, almacenamiento, ejecutar) {
  const original = Object.getOwnPropertyDescriptor(globalThis, nombre);
  Object.defineProperty(globalThis, nombre, { configurable: true, value: almacenamiento });
  try { return await ejecutar(); }
  finally {
    if (original) Object.defineProperty(globalThis, nombre, original);
    else delete globalThis[nombre];
  }
}

test('el calendario incluye el último día local y cierra al iniciar el siguiente periodo', () => {
  for (const [frecuencia, periodo, antes, despues] of [
    ['Mensual', '2026-03', '2026-04-01T05:59:59.999Z', '2026-04-01T06:00:00Z'],
    ['Trimestral', '2026-T1', '2026-04-01T05:59:59.999Z', '2026-04-01T06:00:00Z'],
    ['Semestral', '2026-S1', '2026-07-01T05:59:59.999Z', '2026-07-01T06:00:00Z'],
    ['Anual', '2026', '2027-01-01T05:59:59.999Z', '2027-01-01T06:00:00Z'],
  ]) {
    assert.equal(calendario.estadoPeriodo(frecuencia, periodo, new Date(antes)), 'abierto');
    assert.equal(calendario.estadoPeriodo(frecuencia, periodo, new Date(despues)), 'cerrado');
  }
  assert.equal(calendario.estadoPeriodo('Trimestral', '2026-T2', new Date('2026-03-31T12:00:00Z')), 'futuro');
  for (const [frecuencia, periodo] of [['Bimestral', '2026-B1'], ['Mensual', '2026-13'], ['Anual', '0000'], ['Semestral', '2026-S3'], [null, '2026'], ['Anual', undefined]]) {
    assert.equal(calendario.estadoPeriodo(frecuencia, periodo), 'invalido');
  }
});

test('las funciones de escritura rechazan cambios sin alterar valores, variables, PDF, historia o publicación', async () => {
  const original = JSON.stringify([expediente()]);
  let contenido = original;
  let escrituras = 0;
  await conAlmacenamiento('sessionStorage', {
    getItem() { return contenido; }, setItem(_key, value) { escrituras++; contenido = value; },
  }, async () => {
    for (const accion of ['revisar', 'observar', 'validar']) {
      assert.throws(() => seguimiento.actualizarExpediente('envio-original', accion, 'Comentario'), /Vista previa/);
    }
    assert.equal(escrituras, 0);
    assert.equal(contenido, original);
    assert.deepEqual(seguimiento.obtenerExpedientes(), JSON.parse(original));
  });
});


test('Seguimiento bloquea validación no habilitada o sin conjunto calculable, incluso por llamada directa',async()=>{
  for(const [puedeAprobar,estado] of [[false,'calculado'],[true,'incompleto'],[true,'no_disponible']]){
    const {state,html}=await render(ReviewDetailView,s=>{
      s.cargando=false;s.reporte={id:'1',creadoEn:'2026-11-01T12:00:00Z',periodoInicio:'2026-11-01',estado:'enviado',version:3,puedeObservar:true,puedeAprobar,valores:{'1':'8'},variables:[]};
      s.previsualizacion={estado,valor:'8',semaforo:null,variablesFaltantes:[],aportaciones:[],versionesConjunto:{'1':3}};
    });
    assert.equal(state.puedeAprobar,false);
    assert.match(html.match(/<button[^>]*>\s*Validar conjunto y publicar\s*<\/button>/)?.[0]??'',/disabled/);
    api.defaults.adapter=async()=>assert.fail('No validar un conjunto abierto o incompleto');
    await state.revisar('aprobar');assert.equal(state.reporte.estado,'enviado');
  }
});
test('observar exige motivo y envía la versión que el revisor comprobó',async()=>{
  const {state}=await render(ReviewDetailView,s=>{s.cargando=false;s.reporte={observaciones:'COMENTARIO_CAPTURA_SIN_CAMBIAR',id:'1',creadoEn:'2026-11-01T12:00:00Z',periodoInicio:'2026-11-01',estado:'enviado',version:3,puedeObservar:true,puedeAprobar:false,valores:{},variables:[]};});
  await state.revisar('observar');assert.match(state.error,/obligatorio/);
  let body;
  api.defaults.adapter=async config=>{body=JSON.parse(config.data);return {status:200,data:{id:'1',estado:'observado',mensaje:'Observado'},headers:{},config};};
  state.motivo='Revisar cifra';await state.revisar('observar');
  assert.equal(body.version,3);assert.equal(body.motivo,'Revisar cifra');assert.equal(state.reporte.estado,'observado');
  assert.equal(state.reporte.observaciones,'COMENTARIO_CAPTURA_SIN_CAMBIAR');
  assert.equal(state.reporte.motivoRevision,'Revisar cifra');assert.equal(state.motivo,'');
  assert.equal(body.observaciones,undefined);
});

test('validar envía el vector del conjunto y consulta solo su corte cerrado',async()=>{
  await router.replace('/seguimiento/1');
  const {state}=await render(ReviewDetailView,s=>{
    s.cargando=false;s.reporte={id:'1',indicadorId:'5',creadoEn:'2026-11-02T12:00:00Z',periodoInicio:'2026-11-01',periodoFin:'2026-11-30',fechaServidor:'2026-12-04',estado:'enviado',version:3,puedeObservar:true,puedeAprobar:true,valores:{},variables:[]};
    s.previsualizacion={estado:'calculado',valor:'75',semaforo:'amarillo',variablesFaltantes:[],aportaciones:[],versionesConjunto:{'1':3,'2':4}};
  });
  const requests=[];
  api.defaults.adapter=async config=>{requests.push(config);return {status:200,data:config.method==='post'?{id:'1',estado:'aprobado',mensaje:'Conjunto publicado',resultadoPublicado:true}:{resultados:[]},headers:{},config};};
  assert.equal(state.puedeAprobar,true);await state.revisar('aprobar');
  assert.deepEqual(JSON.parse(requests[0].data).versionesConjunto,{'1':3,'2':4});
  assert.equal(JSON.parse(requests[0].data).version,3);assert.equal(requests[1].params.corte,'2026-11');
  assert.equal(state.reporte.estado,'aprobado');assert.equal(state.puedeAprobar,false);
});

function clasificaciones(state, indicadores) {
  const registro = (texto, id) => {
    const [codigo, ...nombre] = texto.split('. ');
    return { id, codigo, nombre: nombre.join('. '), activo: true };
  };
  state.agrupaciones = indicadores.map((item, index) => registro(item.agrupacion, String(index + 1)));
  state.familias = indicadores.map((item, index) => ({ ...registro(item.familia, String(index + 1)), agrupacion_id: String(index + 1) }));
  state.clasificacionesCargadas = true;
}

test('cambiar agrupación filtra familias y borra una familia incompatible', async () => {
  useAuthStore().user.rol = 'administrador';
  const primero = catalogo[0];
  const otro = catalogo.find(indicador => indicador.agrupacion !== primero.agrupacion);
  const { html } = await render(NuevoIndicadorView, state => {
    clasificaciones(state, [primero, otro]);
    state.formulario.agrupacion = primero.agrupacion;
    state.formulario.familia = primero.familia;
    assert.ok(state.familiasDisponibles.includes(primero.familia));
    assert.equal(state.familiasDisponibles.includes(otro.familia), false);
    state.formulario.agrupacion = otro.agrupacion;
    assert.equal(state.formulario.familia, '');
    assert.ok(state.familiasDisponibles.includes(otro.familia));
  });
  assert.match(html, /indicadores nuevos se guardan como inactivos/);
});

test('el guardado también rechaza una familia de otra agrupación sin escribir', async () => {
  useAuthStore().user = { ...useAuthStore().user, rol: 'administrador', dependencia_id: null };
  const primero = catalogo[0];
  const otro = catalogo.find(indicador => indicador.agrupacion !== primero.agrupacion);
  let escrituras = 0;
  await conAlmacenamiento('localStorage', { setItem() { escrituras++; } }, async () => {
    const { state } = await render(NuevoIndicadorView, state => {
      clasificaciones(state, [primero, otro]);
      state.cargaCompleta = true;
      for (const campo of state.camposRequeridos) state.formulario[campo.clave] = 'Ejemplo';
      Object.assign(state.formulario, { clave: 'FICHA-PRUEBA', agrupacion: primero.agrupacion, familia: otro.familia });
    });
    api.defaults.adapter = async () => assert.fail('La familia incompatible no debe enviarse');
    await state.guardar();
    assert.match(state.error, /familia que pertenezca/);
    assert.equal(escrituras, 0);
    assert.equal(admin.adminState.indicadores.length, 0);
  });
});

test('el alta espera al servidor y no escribe localStorage ni activa Consulta', async () => {
  const campos = { clave: 'FICHA-PRUEBA', nombre: 'Ejemplo', agrupacion: catalogo[0].agrupacion, familia: catalogo[0].familia };
  api.defaults.adapter = async () => { throw new Error('Sin conexión'); };
  await assert.rejects(admin.guardarIndicador(campos), /Sin conexión/);
  assert.equal(admin.adminState.indicadores.length, 0);
  const confirmado = { id: '9007199254740993', campos: { ...campos, consecutivo: '130' }, activo: false,
    creadoEn: '2026-11-09T12:00:00Z', actualizadoEn: '2026-11-09T12:00:00Z' };
  let enviado;
  api.defaults.adapter = async config => { enviado = config; return { status: 201, data: confirmado, config, headers: {} }; };
  await conAlmacenamiento('localStorage', { getItem() { assert.fail('No leer fichas demo'); }, setItem() { assert.fail('No guardar fichas locales'); } }, async () => {
    assert.deepEqual(await admin.guardarIndicador({ ...campos, consecutivo: '999' }), confirmado);
  });
  assert.equal(enviado.url, '/administracion/indicadores');
  assert.equal(JSON.parse(enviado.data).consecutivo, undefined);
  assert.equal(admin.adminState.indicadores.length, 1);
  const { state } = await render(ConsultaView);
  assert.equal(state.indicadores.length, 0);
  assert.equal(state.indicadores.some(indicador => indicador.clave === campos.clave), false);
});

test('el listado y la ficha se recuperan por API y los errores permiten reintentar', async () => {
  const confirmado = { id: '1', campos: { clave: 'SIIP.05.F35.004' }, activo: false };
  const urls = [];
  api.defaults.adapter = async config => { urls.push(config.url); return { status: 200, data: config.url.endsWith('/1') ? confirmado : [confirmado], config, headers: {} }; };
  await admin.refrescarAdmin();
  assert.deepEqual(admin.adminState.indicadores, [confirmado]);
  assert.deepEqual(await admin.obtenerIndicadorAdmin('1'), confirmado);
  assert.deepEqual(urls, ['/administracion/indicadores', '/administracion/indicadores/1']);
  api.defaults.adapter = async () => { throw new Error('Sin conexión'); };
  await assert.rejects(admin.refrescarAdmin());
  assert.deepEqual(admin.adminState.indicadores, []);
  assert.match(admin.adminState.error, /No se pudo cargar/);
  assert.equal(admin.adminState.cargando, false);
});


test('Revisión presenta por separado los comentarios y permite encontrar expedientes ya resueltos',async()=>{
 const {html}=await render(ReviewDetailView,s=>{s.cargando=false;s.reporte={id:'11',estado:'observado',version:4,observaciones:'NOTA_DE_CAPTURA',motivoRevision:'NOTA_DE_REVISION',creadoEn:'2026-12-01T12:00:00Z',valores:{},variables:[]};});
 assert.match(html,/Observaciones de Captura/);assert.match(html,/Observaciones de Revisión/);
 assert.match(html,/NOTA_DE_CAPTURA/);assert.match(html,/NOTA_DE_REVISION/);assert.match(html,/Hilo de Captura y Revisión/);
 const {state,html:bandeja}=await render(ReviewView,s=>{s.cargando=false;});assert.match(bandeja,/Con observaciones/);assert.match(bandeja,/Validados/);
 let request;api.defaults.adapter=async c=>{request=c;return {status:200,headers:{},config:c,data:{reportes:[],siguienteCursor:null}};};
 state.estadoFiltro='aprobado';await state.cargarExpedientes();assert.equal(request.params.estado,'aprobado');
});

test('historial usa API, pagina sin duplicados y no muestra una respuesta de otra sesión',async()=>{
 let state;const app=createSSRApp(HistorialRevisiones,{reporteId:'11',version:4});
 app.mixin({created(){if(!this.$parent)state=this.$.setupState;}});await renderToString(app);
 let count=0;api.defaults.adapter=async c=>({status:200,headers:{},config:c,data:{revisiones:[{id:String(++count),accion:'observar',actorNombre:'Revisión',fecha:'2026-12-09T12:00:00Z',versionRevisada:'1',versionResultado:'2',motivo:'Corregir'}],siguienteCursor:count===1?'1':null}});
 await state.cargar();await state.cargar(true);assert.equal(state.revisiones.length,2);assert.equal(state.cursor,null);
 let resolver;api.defaults.adapter=c=>new Promise(done=>{resolver=data=>done({status:200,headers:{},config:c,data});});
 const pendiente=state.cargar();await new Promise(resolve=>setImmediate(resolve));useAuthStore().user=null;resolver({revisiones:[{id:'99',accion:'aprobar'}],siguienteCursor:null});await pendiente;
 assert.equal(state.revisiones.some(r=>r.id==='99'),false);
});


test('el hilo alterna ambos perfiles en orden cronológico y muestra anterior/actual sin redondear',async()=>{
 let state;const app=createSSRApp(HistorialRevisiones,{reporteId:'11',version:5});
 app.mixin({created(){if(!this.$parent){state=this.$.setupState;state.revisiones=[
  {id:'9007199254740995',accion:'reenviar',fecha:'2026-12-09T15:00:00Z',actorNombre:'Ana',motivo:'Ya corregí la cifra',versionRevisada:'4',versionResultado:'5',comparacionDisponible:true,cambios:[{variableId:'21',codigo:'N',descripcion:'Luminarias atendidas',unidadMedida:'luminarias',anterior:'12345678901234567890.123456789012',actual:'12345678901234567890.123456789013'}]},
  {id:'9007199254740994',accion:'observar',fecha:'2026-12-08T15:00:00Z',actorNombre:'Luis',motivo:'Revisar las luminarias'},
  {id:'9007199254740993',accion:'enviar',fecha:'2026-12-07T15:00:00Z',actorNombre:'Ana',motivo:'Adjunto el primer dato'},
 ];}}});
 const html=await renderToString(app);assert.deepEqual(state.mensajes.map(r=>r.id),['9007199254740993','9007199254740994','9007199254740995']);
 assert.ok(html.indexOf('Adjunto el primer dato')<html.indexOf('Revisar las luminarias'));assert.ok(html.indexOf('Revisar las luminarias')<html.indexOf('Ya corregí la cifra'));
 assert.match(html,/Captura · Ana/);assert.match(html,/Revisión · Luis/);assert.match(html,/Anterior/);assert.match(html,/Actual/);
 assert.match(html,/12345678901234567890\.123456789012/);assert.match(html,/12345678901234567890\.123456789013/);
});

test('el hilo rechaza identificadores y fechas inválidas sin romper la conversación',async()=>{
 for(const cambio of [{id:'id-invalido'},{fecha:'fecha-invalida'}]){
  let state;const app=createSSRApp(HistorialRevisiones,{reporteId:'11',version:5});
  app.mixin({created(){if(!this.$parent)state=this.$.setupState;}});await renderToString(app);
  api.defaults.adapter=async c=>({status:200,headers:{},config:c,data:{revisiones:[{id:'1',accion:'enviar',fecha:'2026-12-09T12:00:00Z',...cambio}],siguienteCursor:null}});
  await state.cargar();assert.equal(state.revisiones.length,0);assert.match(state.error,/No se pudo comprobar/);
 }
});
