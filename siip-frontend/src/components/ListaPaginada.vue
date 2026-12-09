<script setup lang="ts" generic="T">
import {computed, ref, watch} from 'vue';
const props = defineProps<{elementos: T[]; nombre?: string}>();
defineSlots<{default(props: {filas: T[]}): unknown}>();
const limite = ref(5), pagina = ref(1);
const paginas = computed(() => Math.max(1, Math.ceil(props.elementos.length / limite.value)));
const filas = computed(() => props.elementos.slice((pagina.value - 1) * limite.value, pagina.value * limite.value));
watch(() => props.elementos, () => { pagina.value = 1; });
watch(limite, () => { pagina.value = 1; });
watch(paginas, n => { pagina.value = Math.min(pagina.value, n); });
</script>
<template>
  <div class="lista-paginada">
    <div class="contenido-paginado"><slot :filas="filas" /></div>
    <nav class="paginacion" :aria-label="'Paginación de ' + (nombre || 'registros')">
      <label>Registros por página <select v-model="limite"><option :value="5">5</option><option :value="10">10</option><option :value="15">15</option></select></label>
      <span role="status">{{ elementos.length ? (pagina - 1) * limite + 1 : 0 }}–{{ Math.min(pagina * limite, elementos.length) }} de {{ elementos.length }}</span>
      <div class="acciones-pagina"><button type="button" class="btn-secundario" :disabled="pagina === 1" @click="pagina--">Anterior</button><span>Página {{ pagina }} de {{ paginas }}</span><button type="button" class="btn-secundario" :disabled="pagina === paginas" @click="pagina++">Siguiente</button></div>
    </nav>
  </div>
</template>
<style scoped>
.lista-paginada{min-width:0;width:100%}.contenido-paginado{overflow-x:auto;min-width:0}.paginacion,.acciones-pagina{display:flex;flex-wrap:wrap;align-items:center;gap:12px}.paginacion{justify-content:space-between;padding:16px 0;font-size:13px;color:var(--siip-muted)}label{display:flex;align-items:center;gap:8px}select{width:auto;min-width:70px}.acciones-pagina .btn-secundario{min-height:44px}.acciones-pagina span{white-space:nowrap}@media(max-width:600px){.paginacion{align-items:flex-start;flex-direction:column}.acciones-pagina{width:100%;justify-content:space-between}}
</style>
