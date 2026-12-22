import assert from 'node:assert/strict';
import { before, beforeEach, after, test } from 'node:test';
import { createSSRApp } from 'vue';
import { setImmediate } from 'node:timers/promises';
import { renderToString } from 'vue/server-renderer';
import { createPinia, setActivePinia } from 'pinia';
import { createServer } from 'vite';

let vite, CaptureView, FuentesAutomaticas, ListaPaginada, api, router, useAuthStore;
before(async () => {
  vite = await createServer({ server: { middlewareMode: true, watch: null, hmr: false, ws: false }, appType: 'custom',
    plugins: [{ name: 'memory-history', transform(code, id) {
      if (id.endsWith('/src/router/index.ts')) return code.replaceAll('createWebHistory', 'createMemoryHistory');
    } }],
  });
  ({ default: CaptureView } = await vite.ssrLoadModule('/src/modules/capture/CaptureView.vue'));
  ({ default: ListaPaginada } = await vite.ssrLoadModule('/src/components/ListaPaginada.vue'));
  ({ default: FuentesAutomaticas } = await vite.ssrLoadModule('/src/components/FuentesAutomaticas.vue'));
  ({ default: api } = await vite.ssrLoadModule('/src/core/api.ts'));
  ({ default: router } = await vite.ssrLoadModule('/src/router/index.ts'));
  ({ useAuthStore } = await vite.ssrLoadModule('/src/store/auth.store.ts'));
  for (const route of router.getRoutes()) if (route.components) route.components.default = { render: () => null };
});
after(async () => { await vite?.close(); });
beforeEach(() => {
  setActivePinia(createPinia());
  Object.assign(useAuthStore(), { initialized: true, user: {
    id: '1', nombre: 'Captura', correo: 'captura@example.test', rol: 'captura', dependencia_id: '7',
  } });
  api.defaults.adapter = async () => assert.fail('La prueba debe configurar su respuesta HTTP');
});
const variable = { id: '9007199254740995', codigo: 'N', descripcion: 'Luminarias reparadas', unidadMedida: 'luminarias', tipoDato: 'entero' };
const indicador = { id: '9007199254740994', clave: 'SIIP.05.F35.004', nombre: 'Alumbrado', agrupacion: '05. Servicios públicos',
  familia: 'F35. Alumbrado público', frecuencia: 'Mensual', activo: true, primerPeriodo: '2026-12-01',
  periodoActual: { inicio: '2026-11-01', fin: '2026-11-30' }, variables: [variable] };
const data = { dependencia: { id: '7', clave: 'DGSM', nombre: 'Dirección General de Servicios Municipales' },
  fechaServidor: '2026-11-23', zonaHoraria: 'America/Mexico_City', indicadores: [indicador,
  { ...indicador, id: '8', clave: 'SIIP.06.F36.001', nombre: 'Movilidad', agrupacion: '06. Movilidad', activo: false, primerPeriodo: null }] };
async function render(preparar) {
  let state;
  const app = createSSRApp(CaptureView).use(router);
  app.mixin({ created() { if (!this.$parent) { state = this.$.setupState; preparar?.(state); } } });
  return { html: await renderToString(app), state };
}
function response(config, value = data) { return { status: 200, headers: {}, config, data: value }; }


const pagina = reportes => ({fechaServidor:data.fechaServidor,reportes,siguienteCursor:null});
function adaptador(reportes=[]){return async config=>response(config,config.url==='/captura/indicadores'?data:pagina(reportes));}
const envio = cambios => ({id:'1',indicadorId:indicador.id,indicadorClave:indicador.clave,indicadorNombre:indicador.nombre,
  dependenciaId:'7',periodoInicio:'2026-11-01',estado:'observado',version:2,valores:{[variable.id]:'12'},
  observaciones:'Texto persistido',motivoRevision:'Revisar cifra',puedeCorregir:true,variables:[variable],...cambios});
const vigente = {...data,indicadores:[{...indicador,primerPeriodo:'2026-11-01'}]};

test('cada ficha de prueba usa su calendario y deja avanzar antes del primer periodo de captura',async()=>{
 const prueba={...indicador,primerPeriodo:'2020-02-01',periodoActual:{inicio:'2020-02-01',fin:'2020-02-29'},calendarioPrueba:{fechaAlta:'2020-01-15',fechaActual:'2020-02-10',version:1}};
 const {state,html}=await render(s=>{s.bandeja={...data,fechaServidor:'2026-12-09',indicadores:[prueba]};s.cargando=false;s.reportesComprobados=true;});
 assert.equal(state.puedeCapturar(prueba),true);assert.match(html,/Prueba · 2020-02-10/);
 assert.equal(state.puedeCapturar({...prueba,calendarioPrueba:undefined}),false);
 const antes={...prueba,periodoActual:{inicio:'2020-01-01',fin:'2020-01-31'},calendarioPrueba:{...prueba.calendarioPrueba,fechaActual:'2020-01-15'}};
 const inicio=await render(s=>{s.bandeja={...data,indicadores:[antes]};s.cargando=false;s.reportesComprobados=true;});
 assert.equal(inicio.state.puedeCapturar(antes),false);assert.match(inicio.html,/Calendarios de prueba/);assert.match(inicio.html,/Cambiar fecha/);
 const enviado=await render(s=>{s.bandeja={...data,indicadores:[prueba]};s.cargando=false;s.reportesComprobados=true;s.misReportes=[envio({estado:'enviado',periodoInicio:'2020-02-01'})];});
 assert.equal(enviado.state.porEnviar.length,0);assert.match(enviado.html,/Cambiar fecha/);
});

test('carga asignaciones y estado propio sin leer ni escribir almacenamiento local',async()=>{
  const requests=[];
  api.defaults.adapter=async config=>{requests.push(config);return adaptador()(config);};
  const {state}=await render();await state.cargarBandeja();
  assert.deepEqual(state.bandeja,data);assert.equal(state.reportesComprobados,true);
  assert.deepEqual(requests.map(r=>r.url),['/captura/indicadores','/operacion/reportes']);
  assert.deepEqual(requests[1].params,{periodo:'bandeja'});
  assert.equal(state.puedeCapturar(indicador),false);
  const {html}=await render(s=>{s.bandeja=data;s.cargando=false;s.reportesComprobados=true;});
  assert.match(html,/Luminarias reparadas/);assert.match(html,/01\/12\/2026/);assert.match(html,/Sin activar/);
  assert.doesNotMatch(html,/<form|type="submit"|Incumplido/);
});

test('los filtros usan las variables propias y distinguen vacío de búsqueda sin coincidencias',async()=>{
  const {state}=await render(s=>{s.bandeja=data;s.cargando=false;});
  state.busqueda=' REPARADAS ';assert.equal(state.indicadores.length,2);
  state.agrupacion='06. Movilidad';assert.equal(state.indicadores.length,1);
  state.busqueda='SIIP.05';assert.equal(state.indicadores.length,0);
  assert.match((await render(s=>{s.cargando=false;s.bandeja={...data,indicadores:[]};})).html,/No hay variables asignadas/);
});

test('una actualización conserva las cifras escritas y una observación recupera la versión persistida',async()=>{
  let reports=[envio()];
  api.defaults.adapter=async config=>response(config,config.url==='/captura/indicadores'?vigente:pagina(reports));
  const {state}=await render();await state.cargarBandeja();
  const key=state.claveValor(indicador.id,variable.id),form=state.claveFormulario(indicador.id);
  assert.equal(state.valores[key],'12');assert.equal(state.observaciones[form],'Texto persistido');
  state.valores[key]='20';state.observaciones[form]='Sin perder';
  await state.cargarBandeja();assert.equal(state.valores[key],'20');assert.equal(state.observaciones[form],'Sin perder');
  assert.equal(state.puedeCapturar(vigente.indicadores[0]),true);
  reports=[envio({version:3,valores:{[variable.id]:'18'}})];await state.cargarBandeja();
  assert.equal(state.puedeCapturar(vigente.indicadores[0]),false);
  state.recuperarReporte(indicador.id);assert.equal(state.valores[key],'18');
  let posted;
  api.defaults.adapter=async config=>{posted=JSON.parse(config.data);return response(config,envio({estado:'enviado',version:4,mensaje:'Confirmado'}));};
  await state.enviarReporte(vigente.indicadores[0]);
  assert.equal(posted.version,3);assert.deepEqual(posted.valores,{[variable.id]:'18'});
  assert.equal(state.misReportes[0].estado,'enviado');assert.equal(state.puedeCapturar(vigente.indicadores[0]),false);
});

test('rechaza contexto ajeno, errores y respuestas atrasadas sin habilitar escritura',async()=>{
  const pending=[];
  api.defaults.adapter=config=>config.url==='/operacion/reportes'?Promise.resolve(response(config,pagina([]))):new Promise(resolve=>pending.push(()=>resolve(response(config))));
  const {state}=await render();const first=state.cargarBandeja();await setImmediate();
  const second=state.cargarBandeja();await setImmediate();pending[1]();await second;pending[0]();await first;
  assert.deepEqual(state.bandeja,data);
  api.defaults.adapter=adaptador([envio({dependenciaId:'8'})]);await state.cargarBandeja();
  assert.equal(state.bandeja,null);assert.equal(state.reportesComprobados,false);
  api.defaults.adapter=adaptador();await state.cargarBandeja();assert.deepEqual(state.bandeja,data);
  useAuthStore().user=null;await state.cargarBandeja();assert.equal(state.puedeCapturar(indicador),false);
});

test('otros perfiles no consultan envíos ni asignaciones y el cierre impide corregir',async()=>{
  for(const rol of ['consulta','revision','administrador',null]){
    useAuthStore().user=rol?{id:'2',rol,dependencia_id:'7'}:null;
    const {state}=await render();await state.cargarBandeja();assert.equal(state.bandeja,null);
  }
  useAuthStore().user={id:'1',rol:'captura',dependencia_id:'7'};
  const {state,html}=await render(s=>{s.bandeja=vigente;s.cargando=false;s.reportesComprobados=true;s.misReportes=[envio({puedeCorregir:false})];});
  assert.equal(state.puedeCapturar(vigente.indicadores[0]),false);assert.match(html,/Revisar cifra/);assert.match(html,/Corrección bloqueada/);
  await state.enviarReporte(vigente.indicadores[0]);
});

test('el historial pagina únicamente envíos propios y conserva motivos tras el cierre',async()=>{
  const {state}=await render();const requests=[];
  api.defaults.adapter=async config=>{requests.push(config);return response(config,{...pagina([envio({id:config.params.cursor?'2':'1',puedeCorregir:false})]),siguienteCursor:config.params.cursor?null:'1'});};
  await state.cargarHistorial();await state.cargarHistorial(true);
  assert.deepEqual(state.historial.map(r=>r.id),['1','2']);assert.equal(requests[1].params.cursor,'1');assert.equal(state.cursor,null);
});

test('las pestañas separan pendientes, preparación y entregas sin ocultar observaciones corregibles',async()=>{
 const recibido=envio({estado:'enviado',puedeCorregir:false});
 const{state,html}=await render(s=>{s.bandeja=vigente;s.cargando=false;s.reportesComprobados=true;s.misReportes=[recibido];s.historial=[{...recibido,version:1}];});
 assert.equal(state.pestana,'por-enviar');assert.equal(state.porEnviar.length,0);assert.equal(state.enPreparacion.length,0);
 assert.equal(state.enviosRegistrados.length,1);assert.equal(state.enviosRegistrados[0].version,2);
 assert.match(html,/role="tablist"/);assert.match(html,/aria-controls="captura-panel-anteriores"/);
 assert.match(html,/style="display:none;"[^>]*id="captura-panel-anteriores"|id="captura-panel-anteriores"[^>]*style="display:none;"/);
 state.misReportes=[envio()];state.versiones[state.claveFormulario(indicador.id)]=1;
 assert.equal(state.porEnviar.length,1);assert.equal(state.puedeCapturar(vigente.indicadores[0]),false);
 state.recuperarReporte(indicador.id);assert.equal(state.puedeCapturar(vigente.indicadores[0]),true);
});

test('el historial carga al abrir su pestaña una vez y conserva cifras y observaciones al volver',async()=>{
 const solicitudes=[];api.defaults.adapter=async c=>{solicitudes.push(c);return response(c,c.url==='/captura/indicadores'?vigente:pagina(c.params.periodo==='anteriores'?[envio({id:'90',periodoInicio:'2026-10-01',estado:'aprobado'})]:[]));};
 const{state}=await render();await state.cargarBandeja();assert.equal(solicitudes.length,2);
 const key=state.claveValor(indicador.id,variable.id),form=state.claveFormulario(indicador.id);state.valores[key]='27';state.observaciones[form]='Conservar al cambiar de pestaña';
 await state.seleccionarPestana('anteriores');assert.equal(state.historialConsultado,true);assert.equal(state.enviosRegistrados[0].id,'90');
 await state.seleccionarPestana('por-enviar');await state.seleccionarPestana('anteriores');
 assert.equal(solicitudes.length,3);assert.equal(state.valores[key],'27');assert.equal(state.observaciones[form],'Conservar al cambiar de pestaña');
});

test('completa las páginas del periodo actual antes de clasificar una captura como pendiente',async()=>{
 const calls=[];api.defaults.adapter=async c=>{calls.push(c);if(c.url==='/captura/indicadores')return response(c,vigente);return response(c,{...pagina([envio({id:c.params.cursor?'2':'1',estado:'enviado',puedeCorregir:false})]),siguienteCursor:c.params.cursor?null:'1'});};
 const{state}=await render();await state.cargarBandeja();assert.equal(calls.length,3);assert.deepEqual(calls[2].params,{periodo:'bandeja',cursor:'1'});assert.equal(state.misReportes.length,2);assert.equal(state.totalPorEnviar,0);
});

test('un fallo del historial permite reintentar sin perder entregas actuales ni el formulario',async()=>{
 const{state}=await render(s=>{s.bandeja=vigente;s.reportesComprobados=true;s.misReportes=[envio({estado:'enviado'})];});
 state.valores[state.claveValor(indicador.id,variable.id)]='28';
 api.defaults.adapter=async()=>{throw{isAxiosError:true,response:{data:{detail:'Historial temporalmente no disponible'}}};};
 await state.seleccionarPestana('anteriores');assert.equal(state.historialConsultado,false);assert.match(state.errorHistorial,/temporalmente/);assert.equal(state.enviosRegistrados.length,1);
 api.defaults.adapter=async c=>response(c,pagina([]));await state.seleccionarPestana('anteriores');assert.equal(state.historialConsultado,true);assert.equal(state.errorHistorial,'');
 assert.equal(state.valores[state.claveValor(indicador.id,variable.id)],'28');
});

test('un envío observado sale del historial y permanece en Por enviar',async()=>{
 const{state,html}=await render(s=>{s.bandeja=vigente;s.cargando=false;s.reportesComprobados=true;s.misReportes=[envio()];s.busqueda='Otro indicador';s.pestana='anteriores';});
 assert.equal(state.porEnviar.length,0);assert.equal(state.enviosRegistrados.length,0);assert.equal(state.totalPorEnviar,1);assert.doesNotMatch(html,/Ir a corregir captura/);
});

test('enviar mueve la captura al historial y conserva una confirmación visible al desaparecer de pendientes',async()=>{
 api.defaults.adapter=c=>Promise.resolve(response(c,c.url==='/captura/indicadores'?vigente:pagina([])));
 const{state}=await render();await state.cargarBandeja();state.valores[state.claveValor(indicador.id,variable.id)]='42';
 api.defaults.adapter=async c=>response(c,envio({estado:'enviado',puedeCorregir:false,version:1,valores:{[variable.id]:'42'},mensaje:'Envío confirmado'}));
 await state.enviarReporte(vigente.indicadores[0]);assert.equal(state.porEnviar.length,0);assert.equal(state.enviosRegistrados.length,1);assert.match(state.mensajeEnvio,/Envío confirmado/);
 assert.equal(state.enviosRegistrados[0].valores[variable.id],'42');
});
test('las fuentes automáticas muestran valores y fuentes en solo lectura sin inputs',async()=>{
 const html=await renderToString(createSSRApp(FuentesAutomaticas,{conservadas:true,fuentes:{referencias:[{campo:'denominador',clave:'POBLACION',valor:'100000',unidadMedida:'personas',version:1,vigenteDesde:'2026-01-01',fuente:'Fuente QA <script>no ejecutar</script>'}],antecedentes:[],historial:[]}}));
 assert.match(html,/100000 personas/);assert.match(html,/solo lectura/);assert.match(html,/conservados con el envío/);
 assert.doesNotMatch(html,/<input|<textarea|<script>/);assert.match(html,/&lt;script&gt;/);
});
test('fuentes del periodo rechaza respuestas atrasadas al cambiar la sesión y no habilita editar referencias',async()=>{
 const i={...indicador,primerPeriodo:'2026-11-01'};
 const {state}=await render(s=>{s.bandeja={...data,indicadores:[i]};s.cargando=false;s.reportesComprobados=true;});
 let resolve;api.defaults.adapter=config=>new Promise(done=>{resolve=value=>done(response(config,value));});
 const pending=state.cargarFuentes(i);await setImmediate();
 useAuthStore().user=null;state.limpiarFormulario();resolve({indicadorId:i.id,periodoInicio:i.periodoActual.inicio,referencias:[],antecedentes:[],historial:[],conservadas:false});await pending;
 assert.deepEqual(Object.keys(state.fuentes),[]);
});

test('paginación común muestra 5, 10 o 15 registros y limita la última página',async()=>{
  const elementos=Array.from({length:23},(_,i)=>i+1);
  for (const [limite,pagina,esperados] of [[5,1,[1,2,3,4,5]],[10,2,[11,12,13,14,15,16,17,18,19,20]],[15,2,[16,17,18,19,20,21,22,23]]]) {
    let state; const app=createSSRApp(ListaPaginada,{elementos});
    app.mixin({created(){if(!this.$parent){state=this.$.setupState;state.limite=limite;state.pagina=pagina;}}});
    const html=await renderToString(app);
    assert.deepEqual(state.filas,esperados);assert.match(html,/Registros por página/);
    assert.equal(state.paginas,Math.ceil(23/limite));
  }
});

test('el modal muestra definición y medio de verificación junto al calendario y al historial de la captura', async () => {
  for (const tieneReferenciasFijas of [false, true]) {
    const { html } = await render(s => {
      const prueba = {
        ...vigente.indicadores[0],
        tieneReferenciasFijas,
        calendarioPrueba: { fechaAlta: '2026-11-01', fechaActual: '2026-11-23', version: 1 },
      };
      s.bandeja = { ...vigente, indicadores: [prueba] };
      s.cargando = false;
      s.reportesComprobados = true;
      s.indicadorAbierto = indicador.id;
      s.misReportes = [envio()];
      s.fichas = {
        [indicador.id]: {
          id: indicador.id,
          definicion: 'Definición comprobada',
          fuente: 'Registro institucional <anexo>\nBitácora del periodo',
          objetivo: 'Objetivo comprobado',
          unidad: '%',
          algoritmo: 'FORMULA_QUE_NO_SE_MUESTRA',
        },
      };
    });
    const modal = html.split('role="dialog"')[1];
    assert.ok(modal, 'La ficha debe estar en el modal de captura');
    assert.match(modal, /<dt[^>]*>Definición<\/dt><dd[^>]*>Definición comprobada<\/dd>/);
    assert.match(modal, /<dt[^>]*>Medio de verificación<\/dt><dd[^>]*>Registro institucional &lt;anexo&gt;\nBitácora del periodo<\/dd>/);
    assert.match(modal, /Objetivo comprobado/);
    assert.match(modal, /Indicador de prueba · calendario compartido/);
    assert.match(modal, /class="historial-revisiones"/);
    assert.match(modal, /type="file"/);
    assert.doesNotMatch(modal, /FORMULA_QUE_NO_SE_MUESTRA/);
    assert.equal(modal.includes('Consultar fuentes automáticas'), tieneReferenciasFijas);
  }
});

test('cerrar y abrir el formulario conserva cifras y PDF temporal, que nunca se envía al servidor',async()=>{
  const {state}=await render(s=>{s.bandeja=vigente;s.cargando=false;s.reportesComprobados=true;});
  api.defaults.adapter=async c=>response(c,{indicadores:[{id:indicador.id,definicion:'Ficha'}]});
  await state.abrirCaptura(indicador.id);
  const key=state.claveFormulario(indicador.id);state.valores[state.claveValor(indicador.id,variable.id)]='42';
  const file=new File(['%PDF-1.7\nprueba local'],'prueba.pdf',{type:'application/pdf'});
  await state.elegirPdf(vigente.indicadores[0],{target:{files:[file],value:'prueba.pdf'}});
  state.cerrarModal();await state.abrirCaptura(indicador.id);
  assert.equal(state.valores[state.claveValor(indicador.id,variable.id)],'42');assert.equal(state.pdfTemporales[key].name,'prueba.pdf');
  let posted;api.defaults.adapter=async c=>{posted=JSON.parse(c.data);return response(c,envio({estado:'enviado',puedeCorregir:false,version:1,mensaje:'Confirmado'}));};
  await state.enviarReporte(vigente.indicadores[0]);
  assert.deepEqual(posted.valores,{[variable.id]:'42'});assert.equal(posted.pdf,undefined);assert.equal(JSON.stringify(posted).includes('prueba.pdf'),false);
  assert.equal(state.estado(indicador.id).error,'');assert.equal(state.indicadorAbierto,null);
});

test('observados vigentes o vencidos permanecen en Por enviar, sin habilitar cifras fuera de plazo',async()=>{
 const actual=envio({puedeCorregir:false}),anterior=envio({id:'9',periodoInicio:'2026-10-01',puedeCorregir:false});
 const{state,html}=await render(s=>{s.bandeja=vigente;s.cargando=false;s.reportesComprobados=true;s.misReportes=[actual,anterior];});
 assert.equal(state.totalPorEnviar,2);assert.equal(state.porEnviar.length,1);assert.equal(state.observadosAnteriores.length,1);assert.equal(state.enviosRegistrados.length,0);
 assert.match(html,/Observaciones de otros periodos/);assert.match(html,/Corrección bloqueada/);
 api.defaults.adapter=async()=>assert.fail('No debe enviar una corrección bloqueada');
 await state.enviarReporte(vigente.indicadores[0]);assert.equal(state.puedeCapturar(vigente.indicadores[0]),false);
});

test('el historial combina búsqueda sin acentos, estado y rango de inicio del periodo',async()=>{
 const{state}=await render(s=>{s.bandeja=vigente;s.misReportes=[envio({id:'10',estado:'enviado',indicadorNombre:'Atención de alumbrado'}),envio({id:'11',estado:'aprobado',periodoInicio:'2026-10-01',indicadorNombre:'Atención de parques'}),envio({id:'12',estado:'observado'})];});
 assert.equal(state.enviosRegistrados.length,2);state.busquedaHistorial='atencion';state.estadoHistorial='aprobado';state.desdeHistorial='2026-09';state.hastaHistorial='2026-10';
 assert.deepEqual(state.enviosFiltrados.map(r=>r.id),['11']);state.busquedaHistorial='10';state.estadoHistorial='';state.hastaHistorial='2026-11';assert.deepEqual(state.enviosFiltrados.map(r=>r.id),['10']);
 state.desdeHistorial='2026-12';assert.equal(state.rangoHistorialInvalido,true);assert.equal(state.enviosFiltrados.length,0);
 state.limpiarFiltrosHistorial();assert.equal(state.enviosFiltrados.length,2);
});

test('cargar historial envía filtros al servidor y descarta respuestas anteriores',async()=>{
 const{state}=await render(s=>{s.bandeja=vigente;s.reportesComprobados=true;});
 const pendientes=[];api.defaults.adapter=c=>new Promise(done=>pendientes.push({c,done}));
 const primera=state.cargarHistorial();await setImmediate();
 state.busquedaHistorial='parques';state.estadoHistorial='aprobado';state.desdeHistorial='2026-01';state.hastaHistorial='2026-10';await setImmediate();
 const segunda=state.cargarHistorial();await setImmediate();
 const p=pendientes[1];assert.equal(p.c.params.busqueda,'parques');assert.equal(p.c.params.estado,'aprobado');assert.equal(p.c.params.desde,'2026-01');assert.equal(p.c.params.hasta,'2026-10');
 p.done(response(p.c,pagina([envio({id:'22',estado:'aprobado',indicadorNombre:'Parques',periodoInicio:'2026-10-01'})])));await segunda;
 pendientes[0].done(response(pendientes[0].c,pagina([envio({id:'21',estado:'enviado'})])));await primera;
 assert.deepEqual(state.historial.map(r=>r.id),['22']);assert.deepEqual(state.enviosFiltrados.map(r=>r.id),['22']);
});
