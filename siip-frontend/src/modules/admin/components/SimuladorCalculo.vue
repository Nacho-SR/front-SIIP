<script setup lang="ts">
import axios from 'axios';
import { computed, onUnmounted, reactive, ref, watch } from 'vue';
import api from '../../../core/api';
import { useAuthStore } from '../../../store/auth.store';

const auth = useAuthStore();
const tipos = {
  cociente: { nombre: 'Porcentaje, cociente o tasa', formula: 'Numerador / denominador × factor', campos: ['numerador', 'denominador', 'factor'] },
  variacion: { nombre: 'Variación entre dos valores', formula: '(Actual − anterior) / anterior × factor', campos: ['actual', 'anterior', 'factor'] },
  complemento: { nombre: 'Complemento respecto de una base', formula: '(Base − parte) / base × factor', campos: ['base', 'parte', 'factor'] },
  crecimiento_real: { nombre: 'Crecimiento real con inflación', formula: '((Actual / anterior) / (1 + inflación / 100) − 1) × 100', campos: ['actual', 'anterior', 'inflacionPorcentual'] },
};
const etiquetas: Record<string, string> = { numerador: 'Numerador', denominador: 'Denominador', factor: 'Factor',
  actual: 'Valor actual de prueba', anterior: 'Valor anterior de prueba', base: 'Base', parte: 'Parte', inflacionPorcentual: 'Inflación (%)' };
const tipo = ref<keyof typeof tipos>('cociente');
const datos = reactive<Record<string, string>>({ numerador: '', denominador: '', factor: '100', actual: '', anterior: '', base: '', parte: '', inflacionPorcentual: '' });
const seleccion = computed(() => tipos[tipo.value]);
const contexto = computed(() => `${auth.user?.id}:${auth.user?.rol}`);
const simulando = ref(false), error = ref('');
const resultado = ref<{ valor: string | null; motivo: string | null } | null>(null);
const motivos: Record<string, string> = { DENOMINADOR_CERO: 'El denominador es cero.', BASE_CERO: 'El valor anterior es cero.', AJUSTE_INFLACION_CERO: 'La inflación de −100 % hace que el ajuste sea cero.' };
let solicitud = 0;
watch([tipo, () => JSON.stringify(datos), contexto], () => {
  ++solicitud; resultado.value = null; error.value = ''; simulando.value = false;
}, { flush: 'sync' });
onUnmounted(() => { ++solicitud; });
async function simular() {
  if (!auth.isAdmin || simulando.value) return;
  resultado.value = null; error.value = '';
  const campos = Object.fromEntries(seleccion.value.campos.map(campo => [campo, datos[campo].trim()]));
  if (Object.values(campos).some(valor => !/^-?(?:0|[1-9]\d*)(?:\.\d+)?$/.test(valor)
    || valor.length > 34 || valor.replace(/[-.]/g, '').length > 32)) {
    error.value = 'Completa todos los valores con números de hasta 32 dígitos. Usa punto decimal, sin separadores de miles ni notación científica.';
    return;
  }
  const actual = ++solicitud, vista = contexto.value;
  simulando.value = true;
  try {
    const { data } = await api.post('/administracion/indicadores/calculos/simular', { tipo: tipo.value, ...campos });
    if (actual === solicitud && vista === contexto.value && auth.isAdmin) resultado.value = data;
  } catch (cause) {
    if (actual === solicitud && vista === contexto.value) error.value = axios.isAxiosError(cause)
      ? cause.response?.data?.detail || 'No se pudo simular el cálculo. Tus valores de prueba se conservan.'
      : 'No se pudo simular el cálculo.';
  } finally { if (actual === solicitud) simulando.value = false; }
}
</script>

<template>
  <section v-if="auth.isAdmin" class="simulador-calculo" aria-labelledby="titulo-simulador-calculo">
    <h3 id="titulo-simulador-calculo">Explorar tipos de cálculo</h3>
    <p>Prueba la operación con valores manuales. Esta simulación no guarda la metodología ni valores del indicador y no asigna semáforo.</p>
    <form @submit.prevent="simular">
      <fieldset :disabled="simulando">
        <legend>Datos de prueba</legend>
        <label>Tipo de cálculo
          <select v-model="tipo"><option v-for="(opcion, clave) in tipos" :key="clave" :value="clave">{{ opcion.nombre }}</option></select>
        </label>
        <p class="formula-calculo">{{ seleccion.formula }}</p>
        <div class="entradas-calculo">
          <label v-for="campo in seleccion.campos" :key="campo">{{ etiquetas[campo] }}
            <input v-model="datos[campo]" :name="`prueba-${campo}`" type="text" inputmode="decimal" maxlength="34" required autocomplete="off" />
          </label>
        </div>
        <p v-if="seleccion.campos.includes('factor')">Factor: 100 para porcentaje; 1 para cociente; 1,000 o 100,000 para tasas (escribe 1000 o 100000).</p>
        <p v-if="tipo === 'crecimiento_real'">Escribe la inflación como porcentaje: para 4 %, escribe 4. Estos datos no fijan una fuente o vigencia oficial.</p>
        <p v-if="tipo === 'variacion' || tipo === 'crecimiento_real'">El antecedente es manual únicamente en esta prueba. La recuperación automática desde la base todavía no está implementada.</p>
        <button type="submit" class="btn-secundario">{{ simulando ? 'Calculando…' : 'Simular operación' }}</button>
      </fieldset>
    </form>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <div v-if="resultado" class="resultado-calculo" role="status">
      <template v-if="resultado.valor !== null"><strong>Resultado de prueba: {{ resultado.valor }}</strong><p>Sin semáforo. El resultado no se publica ni se guarda como captura.</p></template>
      <template v-else><strong>Sin resultado numérico.</strong><p>{{ motivos[resultado.motivo ?? ''] }} No se interpreta como cero ni como incumplimiento.</p></template>
    </div>
    <p>Para guardar una metodología utiliza la configuración de abajo. Por ahora admite únicamente porcentaje parte/total ascendente, no acumulable y con dos conteos de la misma unidad. Los demás tipos requieren completar sus reglas operativas.</p>
  </section>
</template>

<style scoped>
.simulador-calculo { border: 1px solid #d8e0e8; border-radius: 12px; padding: 1.25rem; margin: 1.5rem 0; }
h3 { margin: 0 0 .75rem; }
p { line-height: 1.6; }
fieldset { border: 0; padding: 0; margin: 1rem 0; min-width: 0; }
legend { font-weight: 600; margin-bottom: .75rem; }
label { display: grid; gap: .5rem; font-weight: 600; }
input, select { width: 100%; box-sizing: border-box; padding: .7rem; border: 1px solid #aebdca; border-radius: 6px; color: inherit; background: white; font: inherit; }
.entradas-calculo { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 210px), 1fr)); gap: 1rem; }
.formula-calculo, .resultado-calculo { overflow-wrap: anywhere; }
.resultado-calculo { background: #f3f6f9; padding: 1rem; border-radius: 6px; margin-top: 1rem; }
:disabled { opacity: .65; }
</style>
