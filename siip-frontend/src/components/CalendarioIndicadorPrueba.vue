<script setup lang="ts">
// TEMP-PRUEBA-001: retirar con el calendario temporal antes de producción.
import {computed,onBeforeUnmount,ref,watch} from 'vue';
import axios from 'axios';
import api from '../core/api';
import {useAuthStore} from '../store/auth.store';
import type {CalendarioPrueba} from '../modules/admin/data/admin.store';
const props=defineProps<{indicadorId:string;calendario:CalendarioPrueba;disabled?:boolean}>();
const emit=defineEmits<{actualizar:[]}>();
const auth=useAuthStore(),fecha=ref(props.calendario.fechaActual),ocupado=ref(false),error=ref(''),mensaje=ref('');
const identidad=computed(()=>[props.indicadorId,auth.user?.id,auth.user?.rol,auth.user?.dependencia_id].join(':'));
let desmontado=false;
onBeforeUnmount(()=>{desmontado=true;});
watch(()=>[identidad.value,props.calendario.version],()=>{fecha.value=props.calendario.fechaActual;error.value='';mensaje.value='';ocupado.value=false;});
async function aplicar(){
 if(props.disabled||ocupado.value||!['captura','administrador'].includes(auth.user?.rol??''))return;
 error.value='';mensaje.value='';
 if(!/^\d{4}-\d{2}-\d{2}$/.test(fecha.value)||fecha.value<props.calendario.fechaAlta){error.value='La fecha debe ser igual o posterior al alta del indicador.';return;}
 const sesion=identidad.value;ocupado.value=true;
 try{const {data}=await api.patch('/operacion/indicadores/'+encodeURIComponent(props.indicadorId)+'/calendario-prueba',{fecha:fecha.value,version:props.calendario.version});if(desmontado||sesion!==identidad.value)return;mensaje.value=data.advertencia||'Calendario compartido actualizado.';emit('actualizar');}
 catch(e){if(!desmontado&&sesion===identidad.value)error.value=axios.isAxiosError(e)?e.response?.data?.detail??'No se pudo actualizar el calendario.':'No se pudo comprobar el calendario.';}
 finally{if(!desmontado&&sesion===identidad.value)ocupado.value=false;}
}
</script>
<template>
 <section class="calendario-prueba"><h3>Indicador de prueba · calendario compartido</h3>
  <p>Alta de prueba: {{ calendario.fechaAlta }}. Fecha en uso: <strong>{{ calendario.fechaActual }}</strong>.</p>
  <p>La fecha se aplica a las dependencias y a Revisión. Retroceder conserva los envíos, cierres y publicaciones; no reinicia los datos.</p>
  <div class="controles"><label>Fecha de la prueba<input v-model="fecha" type="date" :min="calendario.fechaAlta" max="9999-12-31" :disabled="disabled||ocupado" /></label><button type="button" class="btn-secundario" :disabled="disabled||ocupado||fecha===calendario.fechaActual" @click="aplicar">{{ ocupado?'Aplicando…':'Aplicar calendario' }}</button></div>
  <p v-if="error" class="error" role="alert">{{ error }}</p><p v-if="mensaje" role="status">{{ mensaje }}</p>
 </section>
</template>
<style scoped>
.calendario-prueba{padding:16px;border:1px solid #cfdae4;background:#f4f7fa;border-radius:var(--siip-radius-panel);margin:20px 0;overflow-wrap:anywhere}h3{font-size:15px;margin:0}p{font-size:13px;line-height:1.6;color:var(--siip-muted)}.controles{display:flex;flex-wrap:wrap;gap:16px;align-items:end}label{display:grid;gap:8px;font-size:13px}input{width:100%;min-width:0}.error{color:var(--siip-danger)}
</style>
