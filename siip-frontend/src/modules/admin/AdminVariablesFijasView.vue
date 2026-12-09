<script setup lang="ts">
import ListaPaginada from '../../components/ListaPaginada.vue';
import { computed, onBeforeUnmount, reactive, ref, watch } from 'vue';
import axios from 'axios';
import api from '../../core/api';
import { useAuthStore } from '../../store/auth.store';

interface Valor {
  id: string; version: number; valor: string; fuente: string; vigenteDesde: string;
  autorizadoPor: string; autorizadoEn: string;
}
interface Referencia {
  id: string; clave: string; nombre: string; unidadMedida: string; ultimaVersion: Valor;
}
interface Historial extends Referencia { valores: Valor[] }
const auth = useAuthStore();
const contexto = computed(() => `${auth.user?.id}:${auth.user?.rol}`);
const referencias = ref<Referencia[]>([]), seleccionada = ref<Historial | null>(null);
const busqueda = ref(''), error = ref(''), mensaje = ref('');
const cargando = ref(false), guardando = ref(false), comprobado = ref(false), creando = ref(true);
const formulario = reactive({ clave: '', nombre: '', unidadMedida: '', valor: '', fuente: '', vigenteDesde: '' });
let secuencia = 0;
const bloqueado = computed(() => !auth.isAdmin || cargando.value || guardando.value || !comprobado.value);
const filtradas = computed(() => referencias.value.filter(r =>
  `${r.clave} ${r.nombre}`.toLocaleLowerCase('es').includes(busqueda.value.trim().toLocaleLowerCase('es'))));
function detalleError(e: unknown) {
  return axios.isAxiosError(e) ? e.response?.data?.detail || 'No se pudo conectar con el servidor.' : 'No se pudo completar la solicitud.';
}
function vigente(peticion: number, usuario: string) { return secuencia === peticion && contexto.value === usuario && auth.isAdmin; }
function limpiarFormulario() { Object.assign(formulario, { clave: '', nombre: '', unidadMedida: '', valor: '', fuente: '', vigenteDesde: '' }); }
function nueva() {
  if (bloqueado.value) return;
  seleccionada.value = null; creando.value = true; error.value = ''; mensaje.value = ''; limpiarFormulario();
}
async function cargar() {
  const peticion = ++secuencia, usuario = contexto.value;
  referencias.value = []; seleccionada.value = null; creando.value = true; comprobado.value = false;
  error.value = ''; mensaje.value = ''; limpiarFormulario();
  if (!auth.isAdmin) return;
  cargando.value = true;
  try {
    const { data } = await api.get<Referencia[]>('/administracion/variables-fijas');
    if (!vigente(peticion, usuario)) return;
    referencias.value = data; comprobado.value = true;
  } catch (e) { if (vigente(peticion, usuario)) error.value = detalleError(e); }
  finally { if (vigente(peticion, usuario)) cargando.value = false; }
}
async function seleccionar(id: string) {
  if (bloqueado.value) return;
  const peticion = ++secuencia, usuario = contexto.value;
  seleccionada.value = null; creando.value = false; cargando.value = true; error.value = ''; mensaje.value = ''; limpiarFormulario();
  try {
    const { data } = await api.get<Historial>(`/administracion/variables-fijas/${encodeURIComponent(id)}`);
    if (!vigente(peticion, usuario)) return;
    if (data.id !== id) throw new Error('Respuesta discordante');
    seleccionada.value = data;
  } catch (e) { if (vigente(peticion, usuario)) error.value = detalleError(e); }
  finally { if (vigente(peticion, usuario)) cargando.value = false; }
}
async function guardar() {
  if (bloqueado.value || (!creando.value && !seleccionada.value)) return;
  const peticion = ++secuencia, usuario = contexto.value, id = seleccionada.value?.id;
  const valor = { valor: formulario.valor.trim(), fuente: formulario.fuente.trim(), vigenteDesde: formulario.vigenteDesde };
  const payload = creando.value
    ? { clave: formulario.clave, nombre: formulario.nombre, unidadMedida: formulario.unidadMedida, ...valor }
    : { version: seleccionada.value!.ultimaVersion.version, ...valor };
  guardando.value = true; error.value = ''; mensaje.value = '';
  try {
    const { data } = await api.post<Historial>(`/administracion/variables-fijas${id ? `/${encodeURIComponent(id)}/valores` : ''}`, payload);
    if (!vigente(peticion, usuario)) return;
    if (id && data.id !== id) throw new Error('Respuesta discordante');
    referencias.value = [...referencias.value.filter(r => r.id !== data.id), data].sort((a, b) => a.clave.localeCompare(b.clave));
    seleccionada.value = data; creando.value = false; limpiarFormulario();
    mensaje.value = 'Valor registrado y autorizado. Se conservan las versiones anteriores.';
  } catch (e) { if (vigente(peticion, usuario)) error.value = detalleError(e); }
  finally { if (vigente(peticion, usuario)) guardando.value = false; }
}
watch(contexto, () => { cargando.value = false; guardando.value = false; void cargar(); }, { immediate: true, flush: 'sync' });
onBeforeUnmount(() => { ++secuencia; });
</script>

<template>
  <section class="panel variables-fijas" aria-labelledby="titulo-variables-fijas">
    <header class="panel-header">
      <div><span class="eyebrow">REFERENCIAS EXTERNAS</span><h2 id="titulo-variables-fijas">Variables fijas</h2>
        <p>Registra valores compartidos, como población municipal. El Administrador registra y autoriza cada versión.</p></div>
      <button class="btn-principal" type="button" :disabled="bloqueado" @click="nueva">Nueva variable fija</button>
    </header>
    <p class="nota">Los cálculos recuperan el valor vigente al inicio del periodo y conservan su versión con el primer envío. Actualizar este catálogo no cambia envíos ni publicaciones anteriores.</p>
    <p v-if="error" class="mensaje-error" role="alert">{{ error }}</p>
    <p v-if="mensaje" class="nota" role="status">{{ mensaje }}</p>
    <p v-if="cargando" role="status">Cargando configuración…</p>
    <button v-if="error" type="button" class="btn-secundario" :disabled="cargando || guardando || !auth.isAdmin" @click="cargar">Recargar catálogo y descartar cambios</button>
    <div v-if="comprobado" class="distribucion">
      <aside aria-label="Catálogo de variables fijas">
        <label>Buscar por clave o nombre<input v-model="busqueda" type="search" /></label>
        <p v-if="!referencias.length">Todavía no hay variables fijas registradas.</p>
        <p v-else-if="!filtradas.length">Sin coincidencias.</p>
        <ul class="lista-referencias">
          <li v-for="r in filtradas" :key="r.id"><button type="button" :aria-pressed="seleccionada?.id === r.id" :disabled="bloqueado" @click="seleccionar(r.id)">
            <strong>{{ r.nombre }}</strong><span>{{ r.clave }} · {{ r.unidadMedida }}</span>
            <span>Última versión registrada: {{ r.ultimaVersion.valor }} · desde {{ r.ultimaVersion.vigenteDesde }}</span>
          </button></li>
        </ul>
      </aside>
      <div class="configuracion">
        <form v-if="creando || seleccionada" @submit.prevent="guardar">
          <fieldset :disabled="bloqueado">
            <legend>{{ creando ? 'Registrar una variable fija' : `Nuevo valor para ${seleccionada?.nombre}` }}</legend>
            <div v-if="creando" class="campos-grid">
              <label>Clave<input v-model="formulario.clave" required maxlength="100" pattern="[A-Za-z][A-Za-z0-9_]{0,99}" placeholder="POBLACION_MUNICIPAL" /><small>Única. Letras, números y guion bajo; se guardará en mayúsculas.</small></label>
              <label>Nombre<input v-model="formulario.nombre" required maxlength="300" /></label>
              <label>Unidad de medida<input v-model="formulario.unidadMedida" required maxlength="200" placeholder="personas" /></label>
            </div>
            <p v-else>{{ seleccionada?.clave }} · {{ seleccionada?.unidadMedida }}. La definición y los valores anteriores se conservan.</p>
            <div class="campos-grid">
              <label>Valor<input v-model="formulario.valor" type="text" inputmode="decimal" required maxlength="34" /><small>Decimal con punto, sin separadores de miles. Hasta 32 dígitos.</small></label>
              <label>Vigente desde<input v-model="formulario.vigenteDesde" type="date" required max="9999-12-31" /><small v-if="seleccionada">Debe ser posterior a {{ seleccionada.ultimaVersion.vigenteDesde }}.</small></label>
            </div>
            <label>Fuente y edición o año<textarea v-model="formulario.fuente" required maxlength="2000" rows="3" placeholder="Institución, documento, año y enlace o referencia verificable" /></label>
            <p class="nota">Guardar autoriza este valor con tu cuenta. No permite editarlo ni eliminarlo después; registra una nueva versión para una vigencia posterior.</p>
            <button class="btn-principal" type="submit">{{ guardando ? 'Guardando…' : 'Registrar y autorizar valor' }}</button>
          </fieldset>
        </form>
        <section v-if="seleccionada" aria-labelledby="titulo-historial">
          <h3 id="titulo-historial">Historial de valores</h3>
          <p>Últimas {{ seleccionada.valores.length }} de {{ seleccionada.ultimaVersion.version }} versiones. La última registrada puede tener una vigencia futura.</p>
          <div class="tabla-scroll"><ListaPaginada :elementos="seleccionada.valores" v-slot="{ filas }"><table><thead><tr><th>Versión</th><th>Valor</th><th>Vigente desde</th><th>Fuente</th><th>Autorización</th></tr></thead>
            <tbody><tr v-for="v in filas" :key="v.id"><td>{{ v.version }}</td><td>{{ v.valor }} {{ seleccionada.unidadMedida }}</td><td>{{ v.vigenteDesde }}</td><td class="fuente">{{ v.fuente }}</td><td>Administrador #{{ v.autorizadoPor }}<br />{{ new Date(v.autorizadoEn).toLocaleString('es-MX', { timeZone: 'America/Mexico_City' }) }}</td></tr></tbody>
          </table></ListaPaginada></div>
        </section>
      </div>
    </div>
  </section>
</template>

<style scoped>
.distribucion { display: grid; grid-template-columns: minmax(220px, .8fr) minmax(0, 1.5fr); gap: 24px; margin-top: 24px; }
.distribucion > *, fieldset { min-width: 0; }
label { display: grid; gap: 8px; margin-bottom: 16px; font-weight: 650; }
input, textarea { width: 100%; box-sizing: border-box; }
small, .lista-referencias span { color: var(--siip-muted); font-size: 12px; font-weight: 400; line-height: 1.6; }
fieldset { border: 1px solid var(--siip-line); border-radius: var(--siip-radius-panel); padding: 20px; margin: 0 0 24px; }
legend { font-weight: 750; padding: 0 8px; }
.campos-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0 16px; }
.lista-referencias { list-style: none; padding: 0; margin: 0; display: grid; gap: 10px; }
.lista-referencias button { width: 100%; display: grid; gap: 5px; text-align: left; border: 1px solid var(--siip-line); border-radius: var(--siip-radius-control); padding: 16px; background: white; overflow-wrap: anywhere; }
.lista-referencias button[aria-pressed="true"] { background: #eaf3f9; border-color: #245a81; }
.tabla-scroll { overflow-x: auto; }
table { width: 100%; border-collapse: collapse; font-size: 13px; }
th, td { text-align: left; padding: 12px; border-bottom: 1px solid var(--siip-line); vertical-align: top; }
.fuente { white-space: pre-wrap; min-width: 180px; overflow-wrap: anywhere; }
.mensaje-error { color: #842635; }
@media (max-width: 900px) { .distribucion { grid-template-columns: 1fr; } }
@media (max-width: 540px) { .campos-grid { grid-template-columns: 1fr; } fieldset { padding: 14px; } }
</style>
