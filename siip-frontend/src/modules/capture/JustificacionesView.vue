<script setup lang="ts">
import ListaPaginada from '../../components/ListaPaginada.vue';
import {computed,onBeforeUnmount,reactive,ref,watch} from 'vue';
import axios from 'axios';
import api from '../../core/api';
import {useAuthStore} from '../../store/auth.store';
interface Cierre {id:string;clave:string;nombre:string;periodoInicio:string;periodoFin:string}
interface Recepcion {id:string;dependenciaId:string;estado:'abierto'|'cerrado';version:number;motivo:string}
interface Documento {id:string;recepcionId:string;version:number;nombre:string;tamano:number;subidoEn:string}
interface Detalle extends Cierre {dependenciasFaltantes:{id:string;nombre:string}[];recepciones:Recepcion[];documentos:Documento[];almacenamientoDisponible:boolean}
const auth=useAuthStore(),identidad=computed(()=>`${auth.user?.id}:${auth.user?.rol}:${auth.user?.dependencia_id}`);
const cierres=ref<Cierre[]>([]),seleccion=ref<Detalle|null>(null),cursor=ref<string|null>(null),cargando=ref(false),ocupado=ref(false),error=ref(''),mensaje=ref('');
const motivos=reactive<Record<string,string>>({}),archivos=reactive<Record<string,File|null>>({});let solicitud=0;
const permitido=computed(()=>auth.isAdmin||auth.isRevisor||auth.isCapturista);
const actual=(n:number,s:string)=>n===solicitud&&s===identidad.value&&permitido.value;
function detalleError(e:unknown){return axios.isAxiosError(e)?e.response?.data?.detail??'No se pudo conectar con el servidor.':e instanceof Error?e.message:'No se pudo completar la solicitud.';}
function recepcion(dep:string){return seleccion.value?.recepciones.find(r=>r.dependenciaId===dep);}
async function cargar(mas=false){
 const n=++solicitud,s=identidad.value;error.value='';cargando.value=true;if(!mas){cierres.value=[];seleccion.value=null;cursor.value=null;}
 try{const{data}=await api.get<{cierres:Cierre[];siguienteCursor:string|null}>('/operacion/cierres',{params:{cursor:mas?cursor.value:undefined}});if(actual(n,s)){cierres.value=mas?[...cierres.value,...data.cierres]:data.cierres;cursor.value=data.siguienteCursor;}}
 catch(e){if(actual(n,s))error.value=detalleError(e);}finally{if(actual(n,s))cargando.value=false;}
}
async function abrir(id:string){
 const n=++solicitud,s=identidad.value;seleccion.value=null;cargando.value=true;error.value='';mensaje.value='';
 try{const{data}=await api.get<Detalle>('/operacion/cierres/'+id);if(!actual(n,s))return;seleccion.value=data;for(const d of data.dependenciasFaltantes){motivos[d.id]=recepcion(d.id)?.motivo??'';archivos[d.id]=null;}}
 catch(e){if(actual(n,s))error.value=detalleError(e);}finally{if(actual(n,s))cargando.value=false;}
}
async function cambiar(dep:string,estado:'abierto'|'cerrado'){
 if(ocupado.value||!auth.isAdmin||!seleccion.value)return;
 const n=solicitud,s=identidad.value,id=seleccion.value.id;ocupado.value=true;error.value='';
 try{await api.post('/operacion/cierres/'+id+'/recepcion',{dependenciaId:dep,estado,version:recepcion(dep)?.version??0,motivo:motivos[dep]?.trim()});if(actual(n,s)){await abrir(id);mensaje.value=estado==='abierto'?'Recepción documental abierta. No se habilitaron cifras.':'Recepción documental cerrada.';}}
 catch(e){if(actual(n,s))error.value=detalleError(e);}finally{if(s===identidad.value)ocupado.value=false;}
}
function elegir(dep:string,e:Event){const f=(e.target as HTMLInputElement).files?.[0]??null;archivos[dep]=null;error.value='';if(f&&(!f.name.toLowerCase().endsWith('.pdf')||f.size>20*1024*1024||!f.size))error.value='Selecciona un PDF de hasta 20 MiB.';else archivos[dep]=f;}
async function subir(dep:string){
 const r=recepcion(dep),f=archivos[dep];if(ocupado.value||!auth.isCapturista||dep!==auth.user?.dependencia_id||!seleccion.value?.almacenamientoDisponible||r?.estado!=='abierto'||!f)return;
 const n=solicitud,s=identidad.value,id=seleccion.value.id;ocupado.value=true;error.value='';
 try{await api.post('/operacion/recepciones/'+r.id+'/documentos',f,{params:{nombre:f.name,version:r.version},headers:{'Content-Type':'application/pdf'},timeout:120_000});if(actual(n,s)){await abrir(id);mensaje.value='Justificación guardada. Se conserva el gris y el historial de documentos.';}}
 catch(e){if(actual(n,s))error.value=detalleError(e);}finally{if(s===identidad.value)ocupado.value=false;}
}
async function descargar(d:Documento){
 if(ocupado.value)return;const n=solicitud,s=identidad.value;ocupado.value=true;error.value='';
 try{const{data}=await api.get<Blob>('/operacion/documentos/'+d.id,{responseType:'blob',timeout:120_000});if(!actual(n,s))return;const url=URL.createObjectURL(data),a=document.createElement('a');a.href=url;a.download=d.nombre;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
 catch(e){if(actual(n,s))error.value=detalleError(e);}finally{if(s===identidad.value)ocupado.value=false;}
}
watch(identidad,()=>{++solicitud;ocupado.value=false;cargando.value=false;seleccion.value=null;cierres.value=[];if(permitido.value)void cargar();},{immediate:true,flush:'sync'});
onBeforeUnmount(()=>{++solicitud;});
</script>
<template>
 <section class="justificaciones" :aria-busy="cargando||ocupado">
  <header><div><h2>Cierres y justificaciones</h2><p>Incumplimientos por captura incompleta al finalizar el periodo. Los envíos completos continúan en revisión.</p></div><button class="btn-secundario" :disabled="cargando||ocupado" @click="cargar()">Actualizar lista</button></header>
  <p class="nota">La recepción acepta un PDF por dependencia y versión, hasta 20 MiB. Se conserva el historial. Una justificación no permite completar cifras fuera de plazo ni cambia el gris.</p>
  <p v-if="error" role="alert" class="error">{{ error }}</p><p v-if="mensaje" role="status">{{ mensaje }}</p><p v-if="cargando" role="status">Consultando cierres…</p>
  <p v-if="!cargando&&!cierres.length&&!error">No hay incumplimientos registrados para tu perfil.</p>
  <div class="tabla-scroll" v-if="cierres.length"><ListaPaginada :elementos="cierres" v-slot="{ filas }"><table><thead><tr><th>Indicador</th><th>Periodo cerrado</th><th>Estado</th><th>Acciones</th></tr></thead><tbody><tr v-for="c in filas" :key="c.id"><td>{{ c.clave }}<br />{{ c.nombre }}</td><td>{{ c.periodoInicio }} a {{ c.periodoFin }}</td><td>Gris · captura incompleta</td><td><button class="btn-secundario" :disabled="ocupado||cargando" @click="abrir(c.id)">Ver justificación</button></td></tr></tbody></table></ListaPaginada></div>
  <button v-if="cursor" class="btn-secundario" :disabled="ocupado||cargando" @click="cargar(true)">Cargar más cierres</button>
  <article v-if="seleccion" class="detalle"><h3>{{ seleccion.clave }} · {{ seleccion.nombre }}</h3><p>{{ seleccion.periodoInicio }} a {{ seleccion.periodoFin }} · Se conserva el gris.</p>
   <p v-if="!seleccion.almacenamientoDisponible" role="status" class="nota">La carga y descarga de archivos estará disponible al configurar el bucket privado de Cloudflare R2.</p>
   <p v-if="!seleccion.dependenciasFaltantes.length">Tu dependencia entregó su aportación. El incumplimiento corresponde a otra dependencia.</p>
   <section v-for="dep in seleccion.dependenciasFaltantes" :key="dep.id" class="dependencia"><h4>{{ dep.nombre }}</h4><p>{{ recepcion(dep.id)?'Recepción '+recepcion(dep.id)!.estado:'Recepción documental sin abrir' }}</p>
    <form v-if="auth.isAdmin" @submit.prevent="cambiar(dep.id,recepcion(dep.id)?.estado==='abierto'?'cerrado':'abierto')"><label>Motivo de apertura o cierre<textarea v-model="motivos[dep.id]" required maxlength="2000" rows="2" :disabled="ocupado||cargando" /></label><button class="btn-principal" :disabled="ocupado||cargando">{{ recepcion(dep.id)?.estado==='abierto'?'Cerrar recepción':'Abrir recepción de justificación' }}</button></form>
    <p v-else-if="recepcion(dep.id)?.motivo">Motivo: {{ recepcion(dep.id)!.motivo }}</p>
    <form v-if="auth.isCapturista&&recepcion(dep.id)?.estado==='abierto'" @submit.prevent="subir(dep.id)"><label>Justificación PDF · máximo 20 MiB<input type="file" accept="application/pdf,.pdf" required :disabled="ocupado||cargando||!seleccion.almacenamientoDisponible" @change="elegir(dep.id,$event)" /></label><button class="btn-principal" :disabled="ocupado||cargando||!archivos[dep.id]||!seleccion.almacenamientoDisponible">Adjuntar nueva versión</button></form>
    <ul><li v-for="d in seleccion.documentos.filter(d=>d.recepcionId===recepcion(dep.id)?.id)" :key="d.id"><span>Versión {{ d.version }} · {{ d.nombre }} · {{ (d.tamano/1024/1024).toFixed(2) }} MiB</span><button class="btn-secundario" :disabled="ocupado||cargando||!seleccion.almacenamientoDisponible" @click="descargar(d)">Descargar PDF</button></li></ul>
   </section>
  </article>
 </section>
</template>
<style scoped>
.justificaciones{padding:var(--siip-panel-padding);border:1px solid var(--siip-line);border-radius:var(--siip-radius-panel);background:white}header{display:flex;justify-content:space-between;gap:20px;flex-wrap:wrap}h2,h3,h4{color:var(--siip-wine,#70273b)}p{line-height:1.65}.nota{padding:16px;background:#f6f5f3;border-radius:8px}.error{color:#842635}.tabla-scroll{overflow-x:auto;margin:20px 0}table{width:100%;border-collapse:collapse;min-width:650px}th,td{padding:12px;text-align:left;border-bottom:1px solid var(--siip-line);vertical-align:top;font-size:13px}.detalle{margin-top:28px;border-top:1px solid var(--siip-line);padding-top:20px}.dependencia{padding:20px 0;border-bottom:1px solid var(--siip-line)}label{display:grid;gap:8px;margin:16px 0}ul{padding:0;list-style:none}li{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px;padding:12px 0}input[type=file]{width:100%}
</style>
