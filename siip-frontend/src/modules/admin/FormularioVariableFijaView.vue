<script setup lang="ts">
import axios from 'axios';
import { computed, onBeforeUnmount, onMounted, reactive, ref, useTemplateRef, watch, watchPostEffect } from 'vue';
import { useRoute } from 'vue-router';
import ListaPaginada from '../../components/ListaPaginada.vue';
import api from '../../core/api';
import { enfocarFormulario, useAvisosFormulario } from '../../core/avisosFormulario';
import { useAuthStore } from '../../store/auth.store';
import { endpointReferenciasFijas, errorReferenciaFija, type HistorialReferenciaFija } from './data/referenciasFijas';

const props = defineProps<{ id?: string }>();
const route = useRoute();
const auth = useAuthStore();
const creando = computed(() => !props.id);
const endpoint = computed(() => props.id
  ? `${endpointReferenciasFijas}/${encodeURIComponent(props.id)}`
  : endpointReferenciasFijas);
const contexto = computed(() => `${props.id ?? ''}:${auth.user?.id}:${auth.user?.rol}`);
const seleccionada = ref<HistorialReferenciaFija | null>(null);
const formularioVacio = { clave: '', nombre: '', unidadMedida: '', valor: '', fuente: '', vigenteDesde: '' };
const formulario = reactive({ ...formularioVacio });
const cargando = ref(false);
const guardando = ref(false);
const comprobado = ref(false);
const desactualizada = ref(false);
const error = ref('');
const mensaje = ref('');
const titulo = useTemplateRef<HTMLElement>('titulo');
const historial = useTemplateRef<HTMLElement>('historial');
let secuencia = 0;

const registrada = computed(() => creando.value && !!seleccionada.value);
const bloqueado = computed(() => !auth.isAdmin || cargando.value || guardando.value || !comprobado.value
  || desactualizada.value || registrada.value);

useAvisosFormulario(error, mensaje);
watchPostEffect(() => {
  if (route.hash === '#historial') enfocarFormulario(historial.value);
});
onMounted(() => {
  if (route.hash !== '#historial' && !error.value) enfocarFormulario(titulo.value);
});

async function cargar() {
  if (guardando.value) return;
  const peticion = ++secuencia;
  seleccionada.value = null;
  comprobado.value = false;
  error.value = '';
  mensaje.value = '';
  cargando.value = auth.isAdmin;
  if (!auth.isAdmin) return;

  try {
    const id = props.id;
    let detalle: HistorialReferenciaFija | null = null;
    if (id) {
      const { data } = await api.get<HistorialReferenciaFija>(endpoint.value);
      detalle = data;
    } else {
      await api.get(endpoint.value);
    }
    if (peticion !== secuencia) return;
    if (detalle && detalle.id !== id) throw new Error('La respuesta no corresponde a la variable solicitada.');
    seleccionada.value = detalle;
    desactualizada.value = false;
    comprobado.value = true;
  } catch (cause) {
    if (peticion === secuencia) error.value = errorReferenciaFija(cause);
  } finally {
    if (peticion === secuencia) cargando.value = false;
  }
}

async function guardar() {
  if (bloqueado.value) return;
  const actual = seleccionada.value;
  const peticion = ++secuencia;
  const valor = {
    valor: formulario.valor.trim(),
    fuente: formulario.fuente.trim(),
    vigenteDesde: formulario.vigenteDesde
  };
  const payload = actual
    ? { version: actual.ultimaVersion.version, ...valor }
    : { clave: formulario.clave, nombre: formulario.nombre, unidadMedida: formulario.unidadMedida, ...valor };

  guardando.value = true;
  error.value = '';
  mensaje.value = '';
  try {
    const { data } = await api.post<HistorialReferenciaFija>(actual ? `${endpoint.value}/valores` : endpoint.value, payload);
    if (peticion !== secuencia) return;
    if (actual && data.id !== actual.id) throw new Error('La respuesta no corresponde a la referencia seleccionada.');
    seleccionada.value = data;
    Object.assign(formulario, formularioVacio);
    mensaje.value = actual
      ? `Versión ${data.ultimaVersion.version} registrada y autorizada.`
      : `Variable ${data.clave} registrada con su primera versión autorizada.`;
  } catch (cause) {
    if (peticion !== secuencia) return;
    error.value = errorReferenciaFija(cause);
    desactualizada.value = !!actual && axios.isAxiosError(cause)
      && cause.response?.data?.codigo === 'REFERENCIA_DESACTUALIZADA';
  } finally {
    if (peticion === secuencia) guardando.value = false;
  }
}

watch(contexto, () => {
  guardando.value = false;
  desactualizada.value = false;
  Object.assign(formulario, formularioVacio);
  void cargar();
}, { immediate: true, flush: 'sync' });
onBeforeUnmount(() => { ++secuencia; });
</script>

<template>
  <section class="panel formulario-referencia" aria-labelledby="titulo-referencia" :aria-busy="cargando || guardando">
    <router-link class="regresar" :to="{ name: 'AdministradorVariablesFijas' }">← Regresar a Variables fijas</router-link>
    <header class="panel-header">
      <div>
        <h2 id="titulo-referencia" ref="titulo" class="ancla-formulario" tabindex="-1">
          {{ creando ? 'Nueva variable fija' : 'Versiones de la variable fija' }}
        </h2>
        <p v-if="seleccionada"><strong>{{ seleccionada.nombre }}</strong> · {{ seleccionada.clave }} · {{ seleccionada.unidadMedida }}</p>
      </div>
      <router-link v-if="seleccionada && !creando && route.hash !== '#historial'" class="btn-secundario" :to="{ hash: '#historial' }">
        Ver historial
      </router-link>
    </header>

    <p v-if="cargando" role="status">Cargando configuración…</p>
    <div v-if="error" ref="avisoError" class="error ancla-formulario" role="alert" tabindex="-1">
      <p>{{ error }}</p>
      <button v-if="!comprobado || desactualizada" type="button" class="btn-secundario" @click="cargar">
        {{ creando ? 'Reintentar carga' : 'Recargar historial' }}
      </button>
    </div>
    <div v-if="mensaje" ref="avisoExito" class="mensaje ancla-formulario" tabindex="-1">
      <p role="status">{{ mensaje }}</p>
      <router-link
        v-if="registrada && seleccionada"
        :to="{ name: 'AdministradorVersionesVariableFija', params: { id: seleccionada.id }, hash: '#historial' }"
      >Ver historial de la variable →</router-link>
    </div>

    <form v-if="comprobado && !registrada" @submit.prevent="guardar">
      <fieldset :disabled="guardando">
        <legend>{{ creando ? 'Definición y valor inicial' : 'Registrar una nueva versión' }}</legend>
        <div v-if="creando" class="campos-referencia">
          <label>
            Clave
            <input v-model="formulario.clave" required maxlength="100" pattern="[A-Za-z][A-Za-z0-9_]{0,99}" placeholder="POBLACION_MUNICIPAL" />
            <small>Única. Letras, números y guion bajo. Se guardará en mayúsculas.</small>
          </label>
          <label>Nombre<input v-model="formulario.nombre" required maxlength="300" /></label>
          <label>Unidad de medida<input v-model="formulario.unidadMedida" required maxlength="200" placeholder="personas" /></label>
        </div>
        <div class="campos-referencia">
          <label>
            <span>Valor{{ seleccionada ? ` (${seleccionada.unidadMedida})` : '' }}</span>
            <input v-model="formulario.valor" type="text" inputmode="decimal" required maxlength="34" />
            <small>Decimal con punto, sin separadores de miles. Hasta 32 dígitos.</small>
          </label>
          <label>
            Vigente desde
            <input v-model="formulario.vigenteDesde" type="date" required max="9999-12-31" />
            <small v-if="seleccionada">Debe ser posterior a {{ seleccionada.ultimaVersion.vigenteDesde }}.</small>
          </label>
        </div>
        <label>
          Fuente y edición o año
          <textarea v-model="formulario.fuente" required maxlength="2000" rows="3" placeholder="Institución, documento, año y enlace o referencia verificable" />
        </label>
        <p class="nota">Al guardar, autorizas este valor con tu cuenta. Una versión nueva conserva los valores anteriores y sus autorizaciones.</p>
        <button class="btn-principal" type="submit" :disabled="bloqueado">
          {{ guardando ? 'Guardando…' : 'Registrar y autorizar valor' }}
        </button>
      </fieldset>
    </form>

    <section
      v-if="seleccionada && !creando"
      id="historial"
      ref="historial"
      class="historial ancla-formulario"
      aria-labelledby="titulo-historial"
      tabindex="-1"
    >
      <h3 id="titulo-historial">Historial de versiones</h3>
      <p>Se muestran {{ seleccionada.valores.length }} de {{ seleccionada.ultimaVersion.version }} versiones, de la más reciente a la más antigua.</p>
      <ListaPaginada :elementos="seleccionada.valores" nombre="versiones de la referencia" v-slot="{ filas }">
        <table>
          <thead>
            <tr><th scope="col">Versión</th><th scope="col">Valor</th><th scope="col">Vigente desde</th><th scope="col">Fuente</th><th scope="col">Autorización</th></tr>
          </thead>
          <tbody>
            <tr v-for="valor in filas" :key="valor.id">
              <td>{{ valor.version }}</td>
              <td>{{ valor.valor }} {{ seleccionada.unidadMedida }}</td>
              <td class="fecha">{{ valor.vigenteDesde }}</td>
              <td class="fuente">{{ valor.fuente }}</td>
              <td>Administrador #{{ valor.autorizadoPor }}<br />{{ new Date(valor.autorizadoEn).toLocaleString('es-MX', { timeZone: 'America/Mexico_City' }) }}</td>
            </tr>
          </tbody>
        </table>
      </ListaPaginada>
    </section>
  </section>
</template>

<style scoped>
.regresar { display: inline-block; padding: 8px 0; color: var(--siip-action); text-decoration: underline; }
.panel-header { margin: 8px 0 16px; }
fieldset { border: 1px solid var(--siip-line); border-radius: var(--siip-radius-panel); min-width: 0; padding: 16px; }
legend { padding: 0 8px; font-weight: 750; }
label { display: grid; align-content: start; gap: 8px; min-width: 0; margin: 0 0 16px; font-weight: 650; }
input, textarea { width: 100%; }
small { color: var(--siip-muted); font-size: 12px; font-weight: 400; line-height: 1.5; }
.campos-referencia { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 215px), 1fr)); gap: 0 16px; }
.mensaje, .error { margin-bottom: 16px; }
.mensaje a { text-decoration: underline; }
.historial { margin-top: 24px; }
.historial h3 { margin-bottom: 8px; font-weight: 750; }
.historial td { vertical-align: top; overflow-wrap: anywhere; }
.fecha { white-space: nowrap; }
.fuente { white-space: pre-wrap; min-width: 180px; }
</style>
