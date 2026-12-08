<script setup lang="ts">
import {computed,onBeforeUnmount,ref,watch} from 'vue';
import axios from 'axios';
import api from '../core/api';
import {useAuthStore} from '../store/auth.store';
const props=defineProps<{indicadorId:string;periodoInicio:string;variableId:string;seleccionInicial?:string;disabled?:boolean}>();
const emit=defineEmits<{seleccionar:[id:string]}>();
interface Documento{id:string;tipo:string;version:number;nombre:string;dependenciaId:string|null}
const auth=useAuthStore(),documentos=ref<Documento[]>([]),seleccion=ref(''),archivo=ref<File|null>(null),disponible=ref(false),ocupado=ref(false),comprobado=ref(false),error=ref('');let solicitud=0;
const identidad=computed(()=>`${props.indicadorId}:${props.periodoInicio}:${props.variableId}:${auth.user?.id}:${auth.user?.rol}:${auth.user?.dependencia_id}`);
const endpoint=computed(()=>'/operacion/indicadores/'+props.indicadorId+'/periodos/'+props.periodoInicio+'/variables/'+props.variableId+'/evidencias');
const propios=computed(()=>documentos.value.filter(d=>auth.isRevisor?d.tipo==='conciliacion':d.tipo==='aporte'&&d.dependenciaId===auth.user?.dependencia_id));
const bloqueado=computed(()=>props.disabled||ocupado.value||!comprobado.value);
const vigente=(n:number,s:string)=>n===solicitud&&s===identidad.value;
const detalle=(e:unknown)=>axios.isAxiosError(e)?e.response?.data?.detail??'No se pudo conectar con el servidor.':'No se pudo comprobar el archivo.';
async function cargar(){const n=++solicitud,s=identidad.value;documentos.value=[];seleccion.value='';archivo.value=null;comprobado.value=false;ocupado.value=true;disponible.value=false;error.value='';emit('seleccionar','');
 try{const{data}=await api.get<{documentos:Documento[];almacenamientoDisponible:boolean}>(endpoint.value);if(!vigente(n,s))return;documentos.value=data.documentos;disponible.value=data.almacenamientoDisponible;seleccion.value=propios.value.find(d=>d.id===props.seleccionInicial)?.id??'';emit('seleccionar',seleccion.value);comprobado.value=true;}
 catch(e){if(vigente(n,s))error.value=detalle(e);}finally{if(vigente(n,s))ocupado.value=false;}}
function elegir(e:Event){archivo.value=null;error.value='';const f=(e.target as HTMLInputElement).files?.[0];if(!f)return;if(!f.size||f.size>20*1024*1024||!f.name.toLowerCase().endsWith('.pdf')){error.value='Selecciona un PDF de hasta 20 MiB.';return;}archivo.value=f;}
async function subir(){if(bloqueado.value||!disponible.value||!archivo.value)return;const n=solicitud,s=identidad.value;ocupado.value=true;error.value='';
 try{const{data}=await api.post<Documento>(endpoint.value,archivo.value,{params:{nombre:archivo.value.name,version:propios.value[0]?.version??0},headers:{'Content-Type':'application/pdf'},timeout:120_000});if(!vigente(n,s))return;documentos.value=[data,...documentos.value];seleccion.value=data.id;archivo.value=null;emit('seleccionar',data.id);}
 catch(e){if(vigente(n,s))error.value=detalle(e);}finally{if(vigente(n,s))ocupado.value=false;}}
async function descargar(d:Documento){if(ocupado.value)return;const n=solicitud,s=identidad.value;ocupado.value=true;error.value='';try{const{data}=await api.get<Blob>('/operacion/evidencias/'+d.id+'/archivo',{responseType:'blob',timeout:120_000});if(!vigente(n,s))return;const url=URL.createObjectURL(data),a=document.createElement('a');a.href=url;a.download=d.nombre;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}catch(e){if(vigente(n,s))error.value=detalle(e);}finally{if(vigente(n,s))ocupado.value=false;}}
watch(identidad,()=>void cargar(),{immediate:true,flush:'sync'});onBeforeUnmount(()=>{++solicitud;});
</script>
<template>
 <section class="evidencia" :aria-busy="ocupado"><h5>{{ auth.isRevisor?'PDF de conciliación':'Evidencia del aporte y sus posibles duplicados' }}</h5>
  <p v-if="!disponible&&comprobado" role="status">Falta configurar el bucket privado de R2 para cargar PDF.</p><p v-if="error" role="alert">{{ error }}</p>
  <button v-if="error" type="button" class="btn-secundario" :disabled="ocupado" @click="cargar">Recargar historial de evidencia</button>
  <label>Adjuntar PDF · máximo 20 MiB<input type="file" accept="application/pdf,.pdf" :disabled="bloqueado||!disponible" @change="elegir" /></label><button type="button" class="btn-secundario" :disabled="bloqueado||!disponible||!archivo" @click="subir">Subir evidencia</button>
  <label v-if="propios.length">Versión que respalda esta operación<select v-model="seleccion" :disabled="bloqueado" @change="emit('seleccionar',seleccion)"><option value="">Selecciona un documento</option><option v-for="d in propios" :key="d.id" :value="d.id">Versión {{ d.version }} · {{ d.nombre }}</option></select></label>
  <ul v-if="documentos.length"><li v-for="d in documentos" :key="d.id">{{ d.tipo==='aporte'?'Aporte de dependencia #'+d.dependenciaId:'Conciliación' }} · v{{ d.version }} · {{ d.nombre }} <button type="button" class="btn-secundario" :disabled="ocupado||!disponible" @click="descargar(d)">Descargar PDF</button></li></ul>
 </section>
</template>
<style scoped>
.evidencia{padding:16px;margin-top:16px;border:1px solid var(--siip-line);border-radius:var(--siip-radius-control);width:100%;min-width:0}h5{margin:0 0 12px;font-size:14px}label{display:grid;gap:8px;margin:12px 0;font-size:13px}input[type=file]{width:100%}ul{padding:0;list-style:none}li{display:flex;flex-wrap:wrap;align-items:center;gap:12px;padding:10px 0;font-size:13px;overflow-wrap:anywhere}p{font-size:13px;line-height:1.6}
</style>
