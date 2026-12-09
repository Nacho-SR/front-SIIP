import assert from 'node:assert/strict';
import {before,beforeEach,after,test} from 'node:test';
import {createSSRApp} from 'vue';
import {renderToString} from 'vue/server-renderer';
import {createPinia,setActivePinia} from 'pinia';
import {createServer} from 'vite';
let vite,VariablesView,NuevoView,api,router,useAuthStore;
before(async()=>{
 vite=await createServer({server:{middlewareMode:true,watch:null,hmr:false,ws:false},appType:'custom',plugins:[{name:'memory-history',transform(code,id){if(id.endsWith('/src/router/index.ts'))return code.replaceAll('createWebHistory','createMemoryHistory');}}]});
 ({default:VariablesView}=await vite.ssrLoadModule('/src/modules/admin/VariablesIndicadorView.vue'));
 ({default:NuevoView}=await vite.ssrLoadModule('/src/modules/admin/NuevoIndicadorView.vue'));
 ({default:api}=await vite.ssrLoadModule('/src/core/api.ts'));
 ({default:router}=await vite.ssrLoadModule('/src/router/index.ts'));
 ({useAuthStore}=await vite.ssrLoadModule('/src/store/auth.store.ts'));
 for(const r of router.getRoutes())if(r.components)r.components.default={render:()=>null};
});
after(async()=>{await vite?.close();});
const variable={id:'144',codigo:'M',descripcion:'Mujeres totales',unidadMedida:'Mujeres',tipoDato:'entero',tipoVariable:'actualizacion_periodica',dependenciaId:'5',dependenciaNombre:'Prueba',dependenciaActiva:true};
const ficha=()=>({id:'1',activo:false,campos:{clave:'SIIP.99.F99.555',nombre:'Porcentaje de mujeres',variables:'M: Mujeres totales',condicionAcumulacion:'',agrupacion:'99. Pruebas',familia:'F99. Pruebas'}});
beforeEach(async()=>{
 setActivePinia(createPinia());Object.assign(useAuthStore(),{initialized:true,user:{id:'1',nombre:'Admin',rol:'administrador',dependencia_id:null}});
 await router.push({name:'AdministradorVariablesIndicador',params:{id:'1'}});
 api.defaults.adapter=async c=>({status:200,headers:{},config:c,data:c.url.endsWith('/variables')?{indicadorId:'1',version:1,variables:[{...variable}]}:c.url.endsWith('/dependencias')?[{id:'5',clave:'PRUEBA',nombre:'Prueba',activo:true}]:ficha()});
});
async function vista(component,preparar){
 let state;const app=createSSRApp(component).use(router);
 app.mixin({created(){if(!this.$parent){state=this.$.setupState;preparar?.(state);}}});
 return{html:await renderToString(app),state};
}
function preparar(s,activo=false){s.indicador={...ficha(),activo};s.aplicar({indicadorId:'1',version:1,variables:[{...variable}]});s.cargando=false;s.cargaCompleta=true;}

test('una variable registrada de indicador inactivo tiene definición editable',async()=>{
 const {state,html}=await vista(VariablesView,s=>preparar(s));
 assert.equal(state.puedeEditar,true);assert.doesNotMatch(html,/\sreadonly(?:\s|[=>])/);
 assert.match(html,/Puedes editar las variables registradas/);
 assert.match(html,/<select[^>]*><option value="entero"[^>]*selected>/);
});
test('la edición de unidad se envía por PUT conservando ID y versión, y actualiza la respuesta visible',async()=>{
 const {state}=await vista(VariablesView);await state.cargar();state.variables[0].unidadMedida='personas';
 let enviada;api.defaults.adapter=async c=>{assert.equal(c.method,'put');enviada=JSON.parse(c.data);return{status:200,headers:{},config:c,data:{indicadorId:'1',version:2,variables:enviada.variables.map(v=>({...v,dependenciaNombre:'Prueba',dependenciaActiva:true}))}};};
 await state.guardar();assert.equal(enviada.version,1);assert.equal(enviada.variables[0].id,'144');assert.equal(enviada.variables[0].unidadMedida,'personas');
 assert.equal(state.version,2);assert.equal(state.variables[0].unidadMedida,'personas');assert.equal(state.hayCambios,false);
});
test('un indicador activo conserva campos bloqueados y no permite guardar variables',async()=>{
 const {state,html}=await vista(VariablesView,s=>preparar(s,true));
 assert.equal(state.puedeEditar,false);assert.match(html,/readonly/);assert.match(html,/<select[^>]*\bdisabled[^>]*>/);
 api.defaults.adapter=async()=>assert.fail('No debe escribir');state.variables[0].unidadMedida='personas';await state.guardar();
});
test('la condición de acumulación es un selector con las dos opciones en alta y edición',async()=>{
 for(const editar of [false,true]){
  await router.push({name:'AdministradorNuevoIndicador',query:editar?{ver:'1'}:{}});
  const {state,html}=await vista(NuevoView,s=>{s.ficha=editar?ficha():null;s.cargaCompleta=true;s.cargandoFicha=false;s.clasificacionesCargadas=true;s.seccionActiva='metodologia';Object.assign(s.formulario,ficha().campos);});
  const campo=state.grupos.flatMap(g=>g.campos).find(c=>c.clave==='condicionAcumulacion');
  assert.equal(campo.tipo,'select');assert.deepEqual(campo.opciones,['Acumulable','No acumulable']);
  assert.match(html,/<option value="Acumulable"[^>]*>\s*Acumulable\s*<\/option>/);assert.match(html,/<option value="No acumulable"[^>]*>\s*No acumulable\s*<\/option>/);
 }
});
