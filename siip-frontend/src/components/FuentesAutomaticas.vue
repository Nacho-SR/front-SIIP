<script setup lang="ts">
import type { FuentesLectura } from '../core/fuentes.types';
defineProps<{ fuentes: FuentesLectura; conservadas?: boolean }>();
</script>
<template>
  <section class="fuentes-automaticas" aria-label="Fuentes automáticas del cálculo">
    <h4>Fuentes automáticas · solo lectura</h4>
    <p>{{ conservadas ? 'Estos valores están conservados con el envío.' : 'Se conservarán con el primer envío del periodo.' }}</p>
    <dl>
      <div v-for="r in fuentes.referencias" :key="r.campo">
        <dt>{{ r.campo }} · {{ r.clave }}</dt><dd><strong>{{ r.valor }} {{ r.unidadMedida }}</strong><br />Versión {{ r.version }} · vigente desde {{ r.vigenteDesde }}<br />{{ r.fuente }}</dd>
      </div>
      <div v-for="a in fuentes.antecedentes" :key="a.campo">
        <dt>{{ a.campo }} · {{ a.variable }} · {{ a.periodoInicio }}</dt>
        <dd>{{ a.reservado ? 'Antecedente de otra dependencia; lo consulta Revisión.' : a.valor ?? 'Sin antecedente validado. El cálculo conservará historial insuficiente.' }}</dd>
        <dd v-if="a.antecedenteId">Antecedente inicial autorizado, versión {{ a.versionAntecedente }}. {{ a.fuente }}</dd>
      </div>
    </dl>
    <details v-for="a in fuentes.acumulaciones??[]" :key="a.variableId"><summary>Acumulación de {{ a.variable }} · {{ a.periodos.length }} periodos anteriores del bloque</summary><p v-if="!a.periodos.length">Primer periodo del bloque: no se arrastran valores del bloque anterior.</p><ul><li v-for="p in a.periodos" :key="p.periodoInicio">{{ p.periodoInicio }}: {{ p.valor??'Sin antecedente: historial insuficiente; no se asume cero.' }}<span v-if="p.antecedenteId"> · antecedente inicial v{{ p.versionAntecedente }} · {{ p.fuente }}</span></li></ul></details>
    <details v-if="fuentes.historial.length"><summary>Resultados anteriores utilizados para el semáforo</summary><ul><li v-for="h in fuentes.historial" :key="h.resultadoId ?? h.antecedenteId ?? h.periodoInicio">{{ h.periodoInicio }}: {{ h.valor }} <span v-if="h.antecedenteId">· antecedente inicial autorizado v{{ h.versionAntecedente }} · {{ h.fuente }}</span></li></ul></details>
    <p v-else-if="!fuentes.referencias.length && !fuentes.antecedentes.length">Sin referencias externas o antecedentes de cálculo. El semáforo utilizará solo la historia validada disponible, si su regla la requiere.</p>
  </section>
</template>
<style scoped>
.fuentes-automaticas { margin: 16px 0; padding: 16px; border: 1px solid var(--siip-line); border-radius: var(--siip-radius-control); background: #f5f7f9; }
h4 { margin: 0 0 8px; } p, dd, li { font-size: 13px; line-height: 1.6; } dl { display: grid; gap: 14px; margin: 16px 0 0; } dt { font-weight: 700; overflow-wrap: anywhere; } dd { margin: 4px 0 0; overflow-wrap: anywhere; } summary { cursor: pointer; font-size: 13px; margin-top: 12px; }
</style>
