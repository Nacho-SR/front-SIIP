<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import ListaPaginada from '../../components/ListaPaginada.vue';
import api from '../../core/api';
import { useAuthStore } from '../../store/auth.store';
import { endpointReferenciasFijas, errorReferenciaFija, type ReferenciaFija } from './data/referenciasFijas';

const auth = useAuthStore();
const contexto = computed(() => `${auth.user?.id}:${auth.user?.rol}`);
const referencias = ref<ReferenciaFija[]>([]);
const busqueda = ref('');
const error = ref('');
const cargando = ref(false);
const comprobado = ref(false);
let secuencia = 0;

function normalizar(texto: string) {
  return texto.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase('es').trim();
}

const filtradas = computed(() => {
  const termino = normalizar(busqueda.value);
  return referencias.value.filter(r => normalizar(`${r.clave} ${r.nombre}`).includes(termino));
});

async function cargar() {
  const peticion = ++secuencia;
  referencias.value = [];
  comprobado.value = false;
  error.value = '';
  cargando.value = auth.isAdmin;
  if (!auth.isAdmin) return;

  try {
    const { data } = await api.get<ReferenciaFija[]>(endpointReferenciasFijas);
    if (peticion !== secuencia) return;
    referencias.value = data;
    comprobado.value = true;
  } catch (cause) {
    if (peticion === secuencia) error.value = errorReferenciaFija(cause);
  } finally {
    if (peticion === secuencia) cargando.value = false;
  }
}

watch(contexto, () => {
  busqueda.value = '';
  void cargar();
}, { immediate: true, flush: 'sync' });
onBeforeUnmount(() => { ++secuencia; });
</script>

<template>
  <section class="panel variables-fijas" aria-labelledby="titulo-variables-fijas" :aria-busy="cargando">
    <header class="panel-header">
      <div>
        <h2 id="titulo-variables-fijas">Variables fijas</h2>
        <p>Consulta los valores de referencia que comparten los indicadores.</p>
      </div>
      <router-link v-if="comprobado" class="btn-principal" :to="{ name: 'AdministradorNuevaVariableFija' }">
        Nueva variable fija
      </router-link>
    </header>

    <p v-if="cargando" role="status">Cargando variables fijas…</p>
    <div v-if="error" class="error" role="alert">
      <p>{{ error }}</p>
      <button type="button" class="btn-secundario" @click="cargar">Reintentar carga</button>
    </div>

    <template v-if="comprobado">
      <p class="nota">El cálculo usa el valor vigente al inicio del periodo. La última versión registrada puede tener una vigencia futura.</p>
      <label v-if="referencias.length" class="busqueda-referencia">
        Buscar por clave o nombre
        <input v-model="busqueda" type="search" />
      </label>
      <p v-if="!referencias.length" role="status">Todavía no hay variables fijas registradas.</p>
      <p v-else-if="!filtradas.length" role="status">No hay variables que coincidan con la búsqueda.</p>
      <ListaPaginada v-else :elementos="filtradas" nombre="variables fijas" v-slot="{ filas }">
        <table>
          <caption class="sr-only">Catálogo de variables fijas</caption>
          <thead>
            <tr>
              <th scope="col">Variable</th>
              <th scope="col">Unidad</th>
              <th scope="col">Última versión registrada</th>
              <th scope="col">Vigente desde</th>
              <th scope="col">Acciones</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="referencia in filas" :key="referencia.id">
              <td><strong>{{ referencia.nombre }}</strong><span class="dato-secundario">{{ referencia.clave }}</span></td>
              <td>{{ referencia.unidadMedida }}</td>
              <td>{{ referencia.ultimaVersion.valor }}<span class="dato-secundario">Versión {{ referencia.ultimaVersion.version }}</span></td>
              <td><time :datetime="referencia.ultimaVersion.vigenteDesde">{{ referencia.ultimaVersion.vigenteDesde }}</time></td>
              <td>
                <div class="acciones-referencia">
                  <router-link
                    :to="{ name: 'AdministradorVersionesVariableFija', params: { id: referencia.id } }"
                    :aria-label="`Registrar versión de ${referencia.nombre}`"
                  >Registrar versión</router-link>
                  <router-link
                    :to="{ name: 'AdministradorVersionesVariableFija', params: { id: referencia.id }, hash: '#historial' }"
                    :aria-label="`Ver historial de ${referencia.nombre}`"
                  >Ver historial</router-link>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </ListaPaginada>
    </template>
  </section>
</template>

<style scoped>
.busqueda-referencia { display: grid; gap: 8px; max-width: 352px; margin: 16px 0; font-weight: 650; }
.busqueda-referencia input { width: 100%; }
td { vertical-align: top; overflow-wrap: anywhere; }
td time { white-space: nowrap; }
.dato-secundario { display: block; margin-top: 4px; color: var(--siip-muted); }
.acciones-referencia { display: flex; flex-wrap: wrap; gap: 0 16px; min-width: 128px; }
.acciones-referencia a { display: inline-flex; align-items: center; min-height: 44px; color: var(--siip-action); text-decoration: underline; text-underline-offset: 3px; }
</style>
