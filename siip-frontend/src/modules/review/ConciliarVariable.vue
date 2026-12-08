<script setup lang="ts">
import {computed,ref} from 'vue';
import axios from 'axios';
import api from '../../core/api';
import {useAuthStore} from '../../store/auth.store';
import EvidenciasVariable from '../../components/EvidenciasVariable.vue';
export interface VariableConsolidada{id:string;codigo:string;descripcion:string;unidadMedida:string;tipoDato:string;versionConciliacion:number;aportes:{dependenciaId:string;dependenciaNombre:string;valor:string|null;documentoId:string|null}[]}
const props=defineProps<{indicadorId:string;periodoInicio:string;variable:VariableConsolidada;versionesConjunto:Record<string,number>;conciliacion?:{valor:string;duplicados:string;documentoId:string};disabled:boolean}>();
const emit=defineEmits<{actualizar:[]}>(),auth=useAuthStore();
const duplicados=ref(props.conciliacion?.duplicados??''),motivo=ref(''),documento=ref(''),ocupado=ref(false),error=ref('');
const identidad=computed(()=>`${auth.user?.id}:${auth.user?.rol}:${props.indicadorId}:${props.periodoInicio}:${props.variable.id}:${JSON.stringify(props.versionesConjunto)}`);
async function guardar(){if(props.disabled||ocupado.value||!auth.isRevisor)return;error.value='';if(!duplicados.value.trim()||!motivo.value.trim()||!documento.value){error.value='Indica los duplicados, la explicación y el PDF de conciliación.';return;}
 const s=identidad.value;ocupado.value=true;
 try{await api.post('/operacion/indicadores/'+props.indicadorId+'/periodos/'+props.periodoInicio+'/variables/'+props.variable.id+'/conciliacion',{version:props.variable.versionConciliacion,duplicados:duplicados.value.trim(),motivo:motivo.value.trim(),documentoId:documento.value,versionesConjunto:props.versionesConjunto});if(s===identidad.value)emit('actualizar');}
 catch(e){if(s===identidad.value)error.value=axios.isAxiosError(e)?e.response?.data?.detail??'No se pudo guardar la conciliación.':'No se pudo comprobar la conciliación.';}finally{if(s===identidad.value)ocupado.value=false;}}
</script>
<template>
 <section class="conciliacion"><h3>Rectificar solapamiento · {{ variable.codigo }}</h3><p>{{ variable.descripcion }}</p><ul><li v-for="a in variable.aportes" :key="a.dependenciaId">{{ a.dependenciaNombre }}: <strong>{{ a.valor??'Sin aporte' }}</strong> {{ variable.unidadMedida }} · {{ a.documentoId?'PDF registrado':'Falta PDF' }}</li></ul>
  <p>El total real se calcula como suma de aportes menos duplicados. Debe quedar entre el mayor aporte individual y la suma. Si una persona aparece en tres aportes, se descuentan dos repeticiones.</p>
  <p v-if="conciliacion" role="status">Total conciliado: <strong>{{ conciliacion.valor }} {{ variable.unidadMedida }}</strong> · duplicados descontados: {{ conciliacion.duplicados }}. Los aportes originales se conservan.</p>
  <p v-if="error" role="alert">{{ error }}</p>
  <label>Duplicados que se deben descontar<input v-model="duplicados" type="text" inputmode="decimal" maxlength="34" :disabled="disabled||ocupado" /></label>
  <label>Explicación de la conciliación<textarea v-model="motivo" rows="3" maxlength="2000" :disabled="disabled||ocupado" /></label>
  <EvidenciasVariable :indicador-id="indicadorId" :periodo-inicio="periodoInicio" :variable-id="variable.id" :seleccion-inicial="conciliacion?.documentoId" :disabled="disabled||ocupado" @seleccionar="documento=$event" />
  <button type="button" class="btn-principal" :disabled="disabled||ocupado||!documento||!motivo.trim()||!duplicados.trim()" @click="guardar">{{ ocupado?'Calculando…':'Calcular y guardar conciliación' }}</button>
  <p>Guardar la conciliación no publica el indicador. Después verifica el cálculo completo y valida conjuntamente.</p>
 </section>
</template>
<style scoped>
.conciliacion{margin:20px 0;padding:20px;border:1px solid var(--siip-line);border-radius:var(--siip-radius-panel)}p,li{font-size:13px;line-height:1.7}label{display:grid;gap:8px;margin:16px 0}.btn-principal{margin-top:16px}
</style>
