<script setup lang="ts">
import {computed, onBeforeUnmount, ref, watch} from 'vue';
import axios from 'axios';
import api from '../core/api';
import {useAuthStore} from '../store/auth.store';
import ListaPaginada from './ListaPaginada.vue';
const props=defineProps<{reporteId:string; version:number}>();
interface Revision {id:string; accion:'observar'|'aprobar'; fecha:string; actorNombre:string; versionRevisada:string|null; versionResultado:string|null; motivo:string|null}
const auth=useAuthStore(), revisiones=ref<Revision[]>([]), cursor=ref<string|null>(null), abierto=ref(false), cargando=ref(false), consultado=ref(false), error=ref('');
const identidad=computed(()=>[props.reporteId,props.version,auth.user?.id,auth.user?.rol,auth.user?.dependencia_id].join(':'));
let solicitud=0;
async function cargar(mas=false){
  if(cargando.value || !['captura','revision'].includes(auth.user?.rol??''))return;
  const n=++solicitud,sesion=identidad.value;cargando.value=true;error.value='';
  try{
    const {data}=await api.get<{revisiones:Revision[];siguienteCursor:string|null}>('/operacion/reportes/'+encodeURIComponent(props.reporteId)+'/revisiones',{params:{cursor:mas?cursor.value??undefined:undefined}});
    if(n!==solicitud||sesion!==identidad.value)return;
    if(!Array.isArray(data.revisiones)||data.revisiones.some(r=>!['observar','aprobar'].includes(r.accion)))throw new Error('Historial inválido');
    revisiones.value=mas?[...revisiones.value,...data.revisiones.filter(r=>!revisiones.value.some(prev=>prev.id===r.id))]:data.revisiones;
    cursor.value=data.siguienteCursor;consultado.value=true;
  }catch(e){if(n===solicitud&&sesion===identidad.value)error.value=axios.isAxiosError(e)?e.response?.data?.detail??'No se pudo consultar el historial.':'No se pudo comprobar el historial de revisiones.';}
  finally{if(n===solicitud)cargando.value=false;}
}
function alternar(event:Event){abierto.value=(event.target as HTMLDetailsElement).open;if(abierto.value&&!consultado.value)void cargar();}
watch(identidad,()=>{++solicitud;revisiones.value=[];cursor.value=null;consultado.value=false;cargando.value=false;error.value='';if(abierto.value)void cargar();},{flush:'sync'});
onBeforeUnmount(()=>{++solicitud;});
const fecha=(valor:string)=>new Intl.DateTimeFormat('es-MX',{dateStyle:'medium',timeStyle:'short',timeZone:'America/Mexico_City'}).format(new Date(valor));
</script>
<template>
  <details class="historial-revisiones" @toggle="alternar">
    <summary>Historial de revisiones</summary>
    <div :aria-busy="cargando">
      <p>Decisiones de Revisión para este envío. Los comentarios de Captura se conservan por separado.</p>
      <p v-if="cargando" role="status">Consultando revisiones…</p>
      <div v-if="error" role="alert"><p>{{ error }}</p><button type="button" class="btn-secundario" :disabled="cargando" @click="cargar()">Reintentar historial</button></div>
      <p v-if="consultado&&!revisiones.length&&!error">Este envío todavía no tiene decisiones de Revisión registradas.</p>
      <ListaPaginada v-if="revisiones.length" :elementos="revisiones" nombre="revisiones" v-slot="{filas}">
        <ol><li v-for="r in filas" :key="r.id"><strong>{{ r.accion==='observar'?'Devuelto con observación':'Conjunto validado' }}</strong>
          <p>{{ r.actorNombre }} · {{ fecha(r.fecha) }}</p>
          <p>Versión revisada: {{ r.versionRevisada??'No registrada' }} · versión resultante: {{ r.versionResultado??'No registrada' }}</p>
          <p class="motivo">{{ r.motivo || 'Sin comentario adicional de Revisión.' }}</p>
        </li></ol>
      </ListaPaginada>
      <button v-if="cursor" type="button" class="btn-secundario" :disabled="cargando" @click="cargar(true)">Cargar más revisiones</button>
    </div>
  </details>
</template>
<style scoped>
.historial-revisiones{margin-top:20px;border-top:1px solid var(--siip-line);font-size:14px;overflow-wrap:anywhere}summary{padding:14px 0;min-height:44px;cursor:pointer;color:var(--siip-action);font-weight:650}ol{padding:0;list-style:none;margin:0}li{padding:16px 0;border-bottom:1px solid var(--siip-line)}p{line-height:1.6;margin:8px 0;color:var(--siip-muted);font-size:13px}.motivo{white-space:pre-wrap;color:var(--siip-ink);font-size:14px}
</style>
