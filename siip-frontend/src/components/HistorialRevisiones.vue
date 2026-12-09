<script setup lang="ts">
import {computed, onBeforeUnmount, ref, watch} from 'vue';
import axios from 'axios';
import api from '../core/api';
import {useAuthStore} from '../store/auth.store';
import ListaPaginada from './ListaPaginada.vue';
const props=defineProps<{reporteId:string; version:number}>();
interface Cambio {variableId:string; codigo:string; descripcion:string; unidadMedida:string; anterior:string|null; actual:string|null}
interface Revision {cambios?:Cambio[]; comparacionDisponible?:boolean; id:string; accion:'enviar'|'reenviar'|'observar'|'aprobar'; fecha:string; actorNombre:string; versionRevisada:string|null; versionResultado:string|null; motivo:string|null}
const auth=useAuthStore(), revisiones=ref<Revision[]>([]), cursor=ref<string|null>(null), abierto=ref(false), cargando=ref(false), consultado=ref(false), error=ref('');
const identidad=computed(()=>[props.reporteId,props.version,auth.user?.id,auth.user?.rol,auth.user?.dependencia_id].join(':'));
let solicitud=0;
async function cargar(mas=false){
  if(cargando.value || !['captura','revision'].includes(auth.user?.rol??''))return;
  const n=++solicitud,sesion=identidad.value;cargando.value=true;error.value='';
  try{
    const {data}=await api.get<{revisiones:Revision[];siguienteCursor:string|null}>('/operacion/reportes/'+encodeURIComponent(props.reporteId)+'/revisiones',{params:{cursor:mas?cursor.value??undefined:undefined}});
    if(n!==solicitud||sesion!==identidad.value)return;
    if(!Array.isArray(data.revisiones)||data.revisiones.some(r=>!['enviar','reenviar','observar','aprobar'].includes(r.accion)
      || typeof r.id!=='string' || !/^[1-9]\d{0,18}$/.test(r.id) || !Number.isFinite(Date.parse(r.fecha))))throw new Error('Historial inválido');
    revisiones.value=mas?[...revisiones.value,...data.revisiones.filter(r=>!revisiones.value.some(prev=>prev.id===r.id))]:data.revisiones;
    cursor.value=data.siguienteCursor;consultado.value=true;
  }catch(e){if(n===solicitud&&sesion===identidad.value)error.value=axios.isAxiosError(e)?e.response?.data?.detail??'No se pudo consultar el historial.':'No se pudo comprobar el historial de revisiones.';}
  finally{if(n===solicitud)cargando.value=false;}
}
function alternar(event:Event){abierto.value=(event.target as HTMLDetailsElement).open;if(abierto.value&&!consultado.value)void cargar();}
watch(identidad,()=>{++solicitud;revisiones.value=[];cursor.value=null;consultado.value=false;cargando.value=false;error.value='';if(abierto.value)void cargar();},{flush:'sync'});
onBeforeUnmount(()=>{++solicitud;});
const mensajes=computed(()=>[...revisiones.value].sort((a,b)=>BigInt(a.id)<BigInt(b.id)?-1:BigInt(a.id)>BigInt(b.id)?1:0));
const esCaptura=(r:Revision)=>['enviar','reenviar'].includes(r.accion);
const titulo=(r:Revision)=>({enviar:'Envío de datos',reenviar:'Corrección y reenvío',observar:'Solicitud de corrección',aprobar:'Conjunto validado'})[r.accion];
const fecha=(valor:string)=>new Intl.DateTimeFormat('es-MX',{dateStyle:'medium',timeStyle:'short',timeZone:'America/Mexico_City'}).format(new Date(valor));
</script>
<template>
  <details class="historial-revisiones" @toggle="alternar">
    <summary>Hilo de Captura y Revisión</summary>
    <div :aria-busy="cargando">
      <p>Comentarios y cambios de este envío, del más antiguo al más reciente.</p>
      <p v-if="cargando" role="status">Consultando conversación…</p>
      <div v-if="error" role="alert"><p>{{ error }}</p><button type="button" class="btn-secundario" :disabled="cargando" @click="cargar()">Reintentar historial</button></div>
      <p v-if="consultado&&!revisiones.length&&!error">Este envío todavía no tiene movimientos registrados en la auditoría.</p>
      <ListaPaginada v-if="mensajes.length" :elementos="mensajes" nombre="mensajes del hilo" v-slot="{filas}">
        <ol class="conversacion" role="list" aria-label="Comentarios de Captura y Revisión">
          <li v-for="r in filas" :key="r.id" :class="esCaptura(r)?'captura':'revision'">
            <article class="mensaje">
              <header><strong>{{ esCaptura(r)?'Captura':'Revisión' }} · {{ r.actorNombre }}</strong><time :datetime="r.fecha">{{ fecha(r.fecha) }}</time></header>
              <p class="accion">{{ titulo(r) }} · versión {{ r.versionRevisada??(r.accion==='enviar'?'inicial':'no registrada') }} → {{ r.versionResultado??'no registrada' }}</p>
              <p class="motivo">{{ r.motivo || (esCaptura(r)?'Sin comentario adicional de Captura.':'Sin comentario adicional de Revisión.') }}</p>
              <div v-if="esCaptura(r) && r.cambios?.length" class="cambios">
                <h4>{{ r.accion==='enviar'?'Valores enviados':'Valores modificados' }}</h4>
                <dl><div v-for="c in r.cambios" :key="c.variableId"><dt>{{ c.codigo }}<span v-if="c.descripcion"> · {{ c.descripcion }}</span></dt>
                  <dd><span class="valor"><small>Anterior</small>{{ c.anterior??'Sin registro' }}</span><span aria-hidden="true">→</span><span class="valor"><small>Actual</small>{{ c.actual??'Sin registro' }}</span><span v-if="c.unidadMedida" class="unidad">{{ c.unidadMedida }}</span></dd>
                </div></dl>
              </div>
              <p v-else-if="r.accion==='reenviar'" class="sin-cambios">{{ r.comparacionDisponible?'Sin cambios en los valores; se conserva el comentario del reenvío.':'No hay valores anteriores y actuales completos en la auditoría para comparar.' }}</p>
            </article>
          </li>
        </ol>
      </ListaPaginada>
      <button v-if="cursor" type="button" class="btn-secundario" :disabled="cargando" @click="cargar(true)">Cargar mensajes anteriores</button>
    </div>
  </details>
</template>
<style scoped>
.historial-revisiones{margin-top:20px;border-top:1px solid var(--siip-line);font-size:14px;overflow-wrap:anywhere}summary{padding:14px 0;min-height:44px;cursor:pointer;color:var(--siip-action);font-weight:650}.conversacion{padding:8px 0;list-style:none;margin:0;display:grid;gap:16px}.conversacion>li{display:flex}.revision{justify-content:flex-start}.captura{justify-content:flex-end}.mensaje{width:88%;min-width:0;padding:16px;border:1px solid var(--siip-line);border-radius:var(--siip-radius-panel);background:var(--siip-surface)}.captura .mensaje{background:#f4f7fa;border-color:#cfdae4}.revision .mensaje{border-left:3px solid var(--siip-action)}header{display:flex;flex-wrap:wrap;justify-content:space-between;gap:8px}header strong{font-size:13px}time,.accion,.sin-cambios{font-size:12px;color:var(--siip-muted)}p{line-height:1.6;margin:8px 0;color:var(--siip-muted);font-size:13px}.motivo{white-space:pre-wrap;color:var(--siip-ink);font-size:14px}.cambios{margin-top:16px;padding-top:12px;border-top:1px solid var(--siip-line)}h4{font-size:13px;margin:0 0 12px}dl{margin:0}dl>div+div{margin-top:16px}dt{font-size:13px;font-weight:600}dd{display:flex;flex-wrap:wrap;align-items:center;gap:12px;margin:8px 0 0;font-size:14px;font-variant-numeric:tabular-nums}.valor{display:grid;gap:4px;min-width:0}.valor small{font-size:12px;color:var(--siip-muted);font-weight:400}.unidad{color:var(--siip-muted);font-size:12px}@media(max-width:600px){.mensaje{width:96%;padding:12px}header{flex-direction:column}.valor{max-width:100%}}
</style>
