<script setup lang="ts">
import ListaPaginada from '../../components/ListaPaginada.vue';
import {computed,onBeforeUnmount,reactive,ref,watch} from 'vue';
import {useRoute} from 'vue-router';
import axios from 'axios';
import api from '../../core/api';
import {useAuthStore} from '../../store/auth.store';
interface Variable {id:string;codigo:string;descripcion:string;unidadMedida:string;tipoDato:string}
interface Metodo {id:string;version:number;contexto:{frecuencia:string;unidadResultado:string;variables:Variable[]}}
interface Antecedente {id:string;metodologiaId:string;variableId:string|null;periodoInicio:string;version:number;valor:string;unidadMedida:string;fuente:string;autorizadoPor:string;autorizadoEn:string}
const route=useRoute(),auth=useAuthStore(),id=computed(()=>String(route.params.id??'')),identidad=computed(()=>`${id.value}:${auth.user?.id}:${auth.user?.rol}`);
const indicador=ref<{campos:{nombre:string;clave:string}}|null>(null),metodos=ref<Metodo[]>([]),registros=ref<Antecedente[]>([]);
const formulario=reactive({metodologiaId:'',variableId:'',periodoInicio:'',valor:'',fuente:''});
const cargando=ref(false),guardando=ref(false),comprobado=ref(false),error=ref(''),mensaje=ref('');let solicitud=0;
const metodo=computed(()=>metodos.value.find(m=>m.id===formulario.metodologiaId));
const unidad=computed(()=>formulario.variableId ? metodo.value?.contexto.variables.find(v=>v.id===formulario.variableId)?.unidadMedida??'' : metodo.value?.contexto.unidadResultado??'');
const anterior=computed(()=>registros.value.find(r=>r.metodologiaId===formulario.metodologiaId&&r.variableId===(formulario.variableId||null)&&r.periodoInicio===formulario.periodoInicio));
const bloqueado=computed(()=>!auth.isAdmin||!comprobado.value||cargando.value||guardando.value);
function detalle(e:unknown){return axios.isAxiosError(e)?e.response?.data?.detail??'No se pudo conectar con el servidor.':'No se pudo comprobar la configuración.';}
function vigente(n:number,s:string){return n===solicitud&&s===identidad.value&&auth.isAdmin;}
watch(()=>formulario.metodologiaId,()=>{formulario.variableId='';});
async function cargar(){
 const n=++solicitud,s=identidad.value;comprobado.value=false;indicador.value=null;metodos.value=[];registros.value=[];error.value='';mensaje.value='';
 Object.assign(formulario,{metodologiaId:'',variableId:'',periodoInicio:'',valor:'',fuente:''});
 if(!auth.isAdmin)return;cargando.value=true;
 try{
  const path='/administracion/indicadores/'+encodeURIComponent(id.value);
  const [f,m,a]=await Promise.all([api.get(path),api.get(path+'/metodologia'),api.get<Antecedente[]>(path+'/antecedentes')]);
  if(!vigente(n,s))return;
  if(f.data.id!==id.value||m.data.indicadorId!==id.value)throw new Error('Indicador discordante');
  indicador.value=f.data;metodos.value=m.data.metodologias;registros.value=a.data;formulario.metodologiaId=metodos.value[0]?.id??'';comprobado.value=true;
 }catch(e){if(vigente(n,s))error.value=detalle(e);}finally{if(vigente(n,s))cargando.value=false;}
}
async function guardar(){
 if(bloqueado.value||!metodo.value||!unidad.value)return;
 const n=++solicitud,s=identidad.value;guardando.value=true;error.value='';mensaje.value='';
 try{
  const {data}=await api.post<Antecedente>('/administracion/indicadores/'+encodeURIComponent(id.value)+'/antecedentes',{
   metodologiaId:formulario.metodologiaId,variableId:formulario.variableId||null,periodoInicio:formulario.periodoInicio,
   version:anterior.value?.version??0,valor:formulario.valor.trim(),unidadMedida:unidad.value,fuente:formulario.fuente.trim()});
  if(!vigente(n,s))return;
  registros.value=[data,...registros.value];formulario.valor='';formulario.fuente='';mensaje.value='Antecedente registrado y autorizado. Los envíos y publicaciones existentes conservan sus fuentes originales.';
 }catch(e){if(vigente(n,s))error.value=detalle(e);}finally{if(vigente(n,s))guardando.value=false;}
}
watch(identidad,()=>{cargando.value=false;guardando.value=false;void cargar();},{immediate:true,flush:'sync'});onBeforeUnmount(()=>{++solicitud;});
</script>
<template>
 <section class="panel antecedentes">
  <header class="panel-header"><div><span class="eyebrow">REFERENCIAS HISTÓRICAS</span><h2>Antecedentes iniciales</h2><p v-if="indicador">{{ indicador.campos.clave }} · {{ indicador.campos.nombre }}</p></div><router-link class="btn-secundario" :to="{name:'AdministradorIndicadores'}">Volver a indicadores</router-link></header>
  <p class="nota">Registra valores documentados anteriores a la primera activación, para variables o resultados. Se prioriza el dato real validado. Estos registros no crean publicaciones ni permiten completar cifras vencidas.</p>
  <p v-if="error" role="alert" class="mensaje-error">{{ error }}</p><p v-if="mensaje" role="status">{{ mensaje }}</p><p v-if="cargando" role="status">Cargando antecedentes…</p>
  <button v-if="error" type="button" class="btn-secundario" :disabled="cargando||guardando" @click="cargar">Recargar y descartar cambios</button>
  <form v-if="comprobado&&metodos.length" @submit.prevent="guardar"><fieldset :disabled="bloqueado"><legend>Registrar y autorizar una versión</legend>
   <div class="campos-grid"><label>Metodología<select v-model="formulario.metodologiaId" required><option v-for="m in metodos" :key="m.id" :value="m.id">Versión {{ m.version }} · {{ m.contexto.frecuencia }}</option></select></label>
    <label>Antecedente de<select v-model="formulario.variableId"><option value="">Resultado del indicador</option><option v-for="v in metodo?.contexto.variables??[]" :key="v.id" :value="v.id">Variable {{ v.codigo }} — {{ v.descripcion }}</option></select></label>
    <label>Inicio del periodo histórico<input v-model="formulario.periodoInicio" type="date" required min="1900-01-01" max="9999-12-31" /><small>Debe ser un inicio natural de {{ metodo?.contexto.frecuencia.toLowerCase() }}, ya concluido y anterior a la activación.</small></label>
    <label>Valor<input v-model="formulario.valor" type="text" inputmode="decimal" required maxlength="34" /></label>
    <label class="campo-bloqueado">Unidad de medida<input :value="unidad" disabled /></label>
   </div><label>Fuente, documento y edición o año<textarea v-model="formulario.fuente" required maxlength="2000" rows="3" /></label>
   <p v-if="anterior">Se conservará la versión {{ anterior.version }} y se autorizará una nueva. No se modificarán los cálculos que ya utilizaron la anterior.</p>
   <button class="btn-principal" type="submit" :disabled="!metodo||!unidad">{{ guardando?'Guardando…':'Registrar y autorizar antecedente' }}</button>
  </fieldset></form>
  <p v-else-if="comprobado">Guarda primero una metodología en Cálculo y semáforo para registrar sus antecedentes.</p>
  <div v-if="registros.length" class="tabla-scroll"><ListaPaginada :elementos="registros" v-slot="{ filas }"><table><thead><tr><th>Metodología / origen</th><th>Periodo</th><th>Versión</th><th>Valor</th><th>Fuente</th><th>Autorización</th></tr></thead><tbody>
   <tr v-for="a in filas" :key="a.id"><td>{{ a.metodologiaId }} · {{ a.variableId?'Variable '+a.variableId:'Resultado' }}</td><td>{{ a.periodoInicio }}</td><td>{{ a.version }}</td><td>{{ a.valor }} {{ a.unidadMedida }}</td><td>{{ a.fuente }}</td><td>Administrador #{{ a.autorizadoPor }}<br />{{ new Date(a.autorizadoEn).toLocaleString('es-MX',{timeZone:'America/Mexico_City'}) }}</td></tr>
  </tbody></table></ListaPaginada></div>
 </section>
</template>
<style scoped>
fieldset {margin:24px 0;padding:20px;border:1px solid var(--siip-line);border-radius:var(--siip-radius-panel);min-width:0} legend {font-weight:750;padding:0 8px} label{display:grid;gap:8px;margin-bottom:16px;font-weight:650} .campos-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:0 20px}small{font-size:12px;font-weight:400;color:var(--siip-muted)}.tabla-scroll{overflow-x:auto;margin-top:24px}table{width:100%;border-collapse:collapse;font-size:13px}th,td{padding:12px;text-align:left;border-bottom:1px solid var(--siip-line);vertical-align:top;overflow-wrap:anywhere}td:nth-child(5){min-width:200px}.mensaje-error{color:#842635}@media(max-width:650px){.campos-grid{grid-template-columns:1fr}}
</style>
