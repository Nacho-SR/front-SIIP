<script setup lang="ts">
import { computed } from 'vue';

import type {
  ResultadoTiempoReal
} from '../composables/useSemaforoTiempoReal';

const props = defineProps<{
  resultado: ResultadoTiempoReal | null;
  calculando: boolean;
  error: string;
}>();

const estado = computed(() => {
  if (props.calculando) {
    return 'Calculando';
  }

  if (!props.resultado?.semaforo) {
    return 'Sin determinar';
  }

  return {
    verde: 'Favorable',
    amarillo: 'Atención',
    rojo: 'Crítico'
  }[props.resultado.semaforo];
});
</script>

<template>
  <section
    class="semaforo-tiempo-real"
    aria-label="Vista previa del semáforo"
  >
    <div class="encabezado">
      <span>RESULTADO DEL INDICADOR</span>
      <strong>Vista previa</strong>
    </div>

    <div class="resultado">
      <div>
        <small>Resultado calculado</small>

        <strong class="valor">
          {{
            resultado?.valor !== null &&
            resultado?.valor !== undefined
              ? `${resultado.valor} %`
              : '—'
          }}
        </strong>
      </div>

      <div class="clasificacion">
        <div class="luces">
          <span
            class="luz verde"
            :class="{
              encendida:
                resultado?.semaforo === 'verde'
            }"
          />

          <span
            class="luz amarillo"
            :class="{
              encendida:
                resultado?.semaforo === 'amarillo'
            }"
          />

          <span
            class="luz rojo"
            :class="{
              encendida:
                resultado?.semaforo === 'rojo'
            }"
          />
        </div>

        <strong>{{ estado }}</strong>
      </div>
    </div>

    <p v-if="calculando" role="status">
      Calculando según la metodología vigente…
    </p>

    <p v-else-if="error" class="error" role="alert">
      {{ error }}
    </p>

    <p v-else-if="resultado?.motivo === 'DENOMINADOR_CERO'">
      El denominador es cero. No se puede
      determinar el porcentaje ni su color.
    </p>

    <p v-else>
      Resultado provisional. No representa
      una captura validada ni publicada.
    </p>
  </section>
</template>

<style scoped>
.semaforo-tiempo-real {
  padding: 22px;
  border: 1px solid #e6e1dd;
  border-radius: 14px;
  background: #fff;
  box-shadow: 0 8px 25px #70273b09;
}

.encabezado {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  align-items: center;
}

.encabezado span {
  font-size: 11px;
  font-weight: 800;
  letter-spacing: .1em;
  color: #245a81;
}

.encabezado strong {
  padding: 6px 10px;
  border-radius: 20px;
  background: #f6eee8;
  color: #70273b;
  font-size: 11px;
}

.resultado {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 22px;
  margin: 24px 0;
}

.resultado small {
  display: block;
  margin-bottom: 7px;
  color: #747b85;
}

.valor {
  font-size: clamp(28px, 4vw, 39px);
  color: #70273b;
  font-weight: 800;
}

.clasificacion {
  display: grid;
  justify-items: center;
  gap: 12px;
  color: #30343a;
  font-size: 13px;
}

.luces {
  display: flex;
  gap: 10px;
  padding: 10px 13px;
  border-radius: 28px;
  background: #f2f3f4;
}

.luz {
  width: 18px;
  height: 18px;
  border-radius: 50%;
  opacity: .2;
  transition:
    opacity .2s ease,
    box-shadow .2s ease,
    transform .2s ease;
}

.verde {
  background: #27965b;
}

.amarillo {
  background: #e2ad39;
}

.rojo {
  background: #cb4141;
}

.encendida {
  opacity: 1;
  transform: scale(1.1);
  box-shadow: 0 0 0 4px #0000000d;
}

.semaforo-tiempo-real p {
  margin: 0;
  color: #7b818a;
  font-size: 12px;
  line-height: 1.7;
}

.semaforo-tiempo-real .error {
  color: #b13c3c;
}

@media (max-width: 480px) {
  .resultado {
    flex-direction: column;
    align-items: flex-start;
  }

  .clasificacion {
    justify-items: start;
  }
}
</style>
