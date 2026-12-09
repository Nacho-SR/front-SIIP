import assert from 'node:assert/strict';
import {after,before,beforeEach,test} from 'node:test';
import {setImmediate} from 'node:timers/promises';
import {createPinia,setActivePinia} from 'pinia';
import {createSSRApp} from 'vue';
import {renderToString} from 'vue/server-renderer';
import {createServer} from 'vite';

let vite,View,api,router,useAuthStore;
before(async()=>{
 vite=await createServer({server:{middlewareMode:true,watch:null,hmr:false,ws:false},appType:'custom',
  plugins:[{name:'memory-history',transform(code,id){if(id.endsWith('/src/router/index.ts'))return code.replaceAll('createWebHistory','createMemoryHistory');}}]});
 ({default:View}=await vite.ssrLoadModule('/src/modules/admin/MetodologiaIndicadorView.vue'));
 ({default:api}=await vite.ssrLoadModule('/src/core/api.ts'));
 ({default:router}=await vite.ssrLoadModule('/src/router/index.ts'));
 ({useAuthStore}=await vite.ssrLoadModule('/src/store/auth.store.ts'));
 for(const route of router.getRoutes())if(route.components)route.components.default={render:()=>null};
});
after(async()=>{await vite?.close();});
beforeEach(async()=>{
 setActivePinia(createPinia());Object.assign(useAuthStore(),{initialized:true,user:{id:'1',nombre:'Admin',rol:'administrador',dependencia_id:null}});
 await router.push({name:'AdministradorMetodologiaIndicador',params:{id:'1'}});
 api.defaults.adapter=async config=>({status:200,config,headers:{},data:config.url.endsWith('/variables-fijas')?refs
  :config.url.endsWith('/metodologia')?{indicadorId:'1',version:0,metodologias:[]}
  :config.url.endsWith('/variables')?{indicadorId:'1',version:1,variables}
  :ficha()});
});
const refs=[{id:'1',clave:'POBLACION_TOTAL',nombre:'Población municipal',unidadMedida:'personas'},
 {id:'2',clave:'POBLACION_MUJERES',nombre:'Población de mujeres',unidadMedida:'personas'},
 {id:'3',clave:'INFLACION_ANUAL',nombre:'Inflación anual',unidadMedida:'%'}];
const variables=['1','2'].map((id,i)=>({id,codigo:i?'D':'N',descripcion:'Conteos',unidadMedida:'personas',tipoDato:'entero',dependenciaId:'7',dependenciaNombre:'Prueba',dependenciaActiva:true}));
const ficha=(condicion='No acumulable')=>({id:'1',activo:false,campos:{clave:'SIIP.05.F35.001',nombre:'Prueba',unidad:'%',condicionAcumulacion:condicion,algoritmo:'N/D',semaforizacion:'Bandas'}});
async function vista(preparar){
 let state;const app=createSSRApp(View).use(router);
 app.mixin({created(){if(this.$parent)return;state=this.$.setupState;preparar?.(state);}});
 return{html:await renderToString(app),state};
}
function preparar(s,condicion='No acumulable'){
 s.indicador=ficha(condicion);s.variables=variables;s.referencias=refs;s.versionVariables=1;s.cargando=false;s.cargaCompleta=true;
 s.tipoCalculo='cociente';s.tipoSemaforo='bandas_ascendentes';s.amarillo='75';s.verde='90';
 s.origenes.numerador={origen:'periodica',variableId:'1'};s.origenes.denominador={origen:'referencia',clave:'POBLACION_TOTAL'};
}
test('carga el catálogo autorizado; filtra por clave sin distinguir mayúsculas y mantiene filtros independientes',async()=>{
 const {state}=await vista();await state.cargar();assert.deepEqual(state.referencias,refs);
 state.filtrosReferencias.denominador='  poblacion_  ';
 assert.deepEqual(state.referenciasFiltradas('denominador').map(r=>r.clave),['POBLACION_TOTAL','POBLACION_MUJERES']);
 assert.equal(state.referenciasFiltradas('numerador').length,3);
 state.filtrosReferencias.denominador='sin_coincidencias';assert.equal(state.referenciasFiltradas('denominador').length,0);
 state.filtrosReferencias.denominador='';assert.equal(state.referenciasFiltradas('denominador').length,3);
});
test('el selector muestra clave, nombre y unidad, y filtrar no cambia la referencia de la regla',async()=>{
 const {state,html}=await vista(s=>{preparar(s);s.filtrosReferencias.denominador='inflacion';});
 assert.match(html,/Filtrar referencias por clave/);assert.match(html,/INFLACION_ANUAL — Inflación anual \(%\)/);
 assert.match(html,/POBLACION_TOTAL — selección actual fuera de la lista/);
 assert.deepEqual(state.regla.calculo.denominador,{origen:'referencia',clave:'POBLACION_TOTAL'});
 assert.equal(state.reglaValida,true);
});
test('se informa el catálogo vacío o sin coincidencias; una clave inexistente no permite guardar',async()=>{
 const vacio=await vista(s=>{preparar(s);s.referencias=[];});assert.match(vacio.html,/Todavía no hay variables fijas autorizadas/);assert.equal(vacio.state.reglaValida,false);
 const filtrado=await vista(s=>{preparar(s);s.filtrosReferencias.denominador='ZZZZ';});assert.match(filtrado.html,/No hay referencias que coincidan/);
 filtrado.state.origenes.denominador.clave='INVENTADA';assert.equal(filtrado.state.reglaValida,false);
});
test('un fallo del catálogo permite configurar captura periódica y reintentar las referencias sin perder la regla',async()=>{
 const {state}=await vista();const adapter=api.defaults.adapter;
 api.defaults.adapter=async c=>{if(c.url.endsWith('/variables-fijas'))throw new Error('Catálogo no disponible');return adapter(c);};
 await state.cargar();assert.equal(state.cargaCompleta,true);assert.match(state.errorReferencias,/Catálogo no disponible/);
 preparar(state);state.origenes.denominador={origen:'periodica',variableId:'2'};assert.equal(state.reglaValida,true);
 state.origenes.denominador={origen:'referencia',clave:'POBLACION_TOTAL'};assert.equal(state.reglaValida,false);
 api.defaults.adapter=adapter;await state.cargarReferencias();assert.equal(state.reglaValida,true);assert.equal(state.origenes.denominador.clave,'POBLACION_TOTAL');
});
test('acumulación solo aparece y se exige con la declaración explícita Acumulable',async()=>{
 for(const condicion of ['',undefined,'No acumulable','Acumulable']){
  const {state,html}=await vista(s=>{preparar(s);s.indicador.campos.condicionAcumulacion=condicion;});
  assert.equal(html.includes('Acumulación entre periodos'),condicion==='Acumulable');
  assert.equal(state.reglaValida,condicion!=='Acumulable');
  state.intervaloAcumulacion='3';state.inicioBloque='2027-01-01';
  assert.equal(!!state.regla.acumulacion,condicion==='Acumulable');
 }
});
test('una respuesta de referencias de otra sesión se descarta',async()=>{
 const {state}=await vista();let responder;
 api.defaults.adapter=c=>new Promise(resolve=>{responder=()=>resolve({status:200,headers:{},config:c,data:refs});});
 const carga=state.cargarReferencias();await setImmediate();
 useAuthStore().user=null;await setImmediate();responder();await carga;
 assert.equal(state.referencias.length,0);
});
