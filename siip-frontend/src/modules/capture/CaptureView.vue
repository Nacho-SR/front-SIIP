
<script setup lang="ts">
import {
  computed,
  onMounted,
  onUnmounted,
  reactive,
  ref,
  watch
} from 'vue';
import axios from 'axios';
import api from '../../core/api';
import { useAuthStore } from '../../store/auth.store';

interface VariableAsignada {
  id: string;
  codigo: string;
  descripcion: string;
  unidadMedida: string;
  tipoDato: 'entero' | 'decimal';
}

interface IndicadorAsignado {
  id: string;
  clave: string;
  nombre: string;
  agrupacion: string;
  familia: string;
  frecuencia: 'Mensual' | 'Trimestral' | 'Semestral' | 'Anual';
  activo: boolean;
  primerPeriodo: string | null;
  variables: VariableAsignada[];
  periodoActual: {
    inicio: string;
    fin: string;
  };
}

interface BandejaCaptura {
  dependencia: {
    id: string;
    clave: string;
    nombre: string;
  };
  fechaServidor: string;
  zonaHoraria: 'America/Mexico_City';
  indicadores: IndicadorAsignado[];
}

interface EstadoEnvio {
  enviando: boolean;
  enviado: boolean;
  error: string;
  mensaje: string;
}

const auth = useAuthStore();

const bandeja = ref<BandejaCaptura | null>(null);
const cargando = ref(true);
const error = ref('');
const busqueda = ref('');
const agrupacion = ref('');

const valores = reactive<Record<string, string>>({});
const observaciones = reactive<Record<string, string>>({});
const estados = reactive<Record<string, EstadoEnvio>>({});

const identidad = computed(
  () => `${auth.user?.id}:${auth.user?.rol}:${auth.user?.dependencia_id}`
);

const agrupaciones = computed(() => [
  ...new Set(
    bandeja.value?.indicadores.map(
      indicador => indicador.agrupacion
    ) ?? []
  )
]);

const indicadores = computed(() => {
  const texto = busqueda.value
    .trim()
    .toLocaleLowerCase('es');

  return (bandeja.value?.indicadores ?? []).filter(
    indicador =>
      (!agrupacion.value ||
        indicador.agrupacion === agrupacion.value) &&
      (!texto ||
        [
          indicador.clave,
          indicador.nombre,
          indicador.familia,
          ...indicador.variables.flatMap(
            variable => [
              variable.codigo,
              variable.descripcion
            ]
          )
        ].some(valor =>
          valor.toLocaleLowerCase('es').includes(texto)
        ))
  );
});

const totalVariables = computed(
  () => bandeja.value?.indicadores.reduce(
    (total, indicador) =>
      total + indicador.variables.length,
    0
  ) ?? 0
);

let solicitud = 0;
let controlador: AbortController | undefined;
let generacion = 0;

function claveValor(
  indicadorId: string,
  variableId: string
) {
  return `${indicadorId}:${variableId}`;
}

function estado(indicadorId: string): EstadoEnvio {
  return estados[indicadorId] ?? {
    enviando: false,
    enviado: false,
    error: '',
    mensaje: ''
  };
}

function formatearFecha(fecha: string) {
  const [anio, mes, dia] = fecha.split('-');
  return `${dia}/${mes}/${anio}`;
}

function puedeCapturar(indicador: IndicadorAsignado) {
  return indicador.activo &&
    indicador.primerPeriodo !== null &&
    indicador.periodoActual.inicio >=
      indicador.primerPeriodo;
}

function detalleError(cause: unknown) {
  if (
    axios.isAxiosError(cause) &&
    typeof cause.response?.data?.detail === 'string'
  ) {
    return cause.response.data.detail;
  }

  return 'No se pudo enviar el reporte.';
}

function limpiarFormulario() {
  generacion++;

  for (const clave of Object.keys(valores)) {
    delete valores[clave];
  }

  for (const clave of Object.keys(observaciones)) {
    delete observaciones[clave];
  }

  for (const clave of Object.keys(estados)) {
    delete estados[clave];
  }
}

async function cargarBandeja() {
  const actual = ++solicitud;

  controlador?.abort();
  controlador = new AbortController();

  limpiarFormulario();

  bandeja.value = null;
  error.value = '';
  cargando.value = auth.isCapturista;

  if (!auth.isCapturista) return;

  const sesion = identidad.value;

  try {
    const { data } = await api.get<BandejaCaptura>(
      '/captura/indicadores',
      { signal: controlador.signal }
    );

    if (
      actual === solicitud &&
      sesion === identidad.value
    ) {
      bandeja.value = data;
    }
  } catch (cause) {
    if (
      actual === solicitud &&
      sesion === identidad.value &&
      !axios.isCancel(cause)
    ) {
      error.value = detalleError(cause);
    }
  } finally {
    if (actual === solicitud) {
      cargando.value = false;
    }
  }
}

async function enviarReporte(indicador: IndicadorAsignado) {
  const id = indicador.id;

  if (
    !auth.isCapturista ||
    !puedeCapturar(indicador) ||
    estado(id).enviando ||
    estado(id).enviado
  ) {
    return;
  }

  const datos: Record<string, string> = {};

  for (const variable of indicador.variables) {
    const valor = (
      valores[claveValor(id, variable.id)] ?? ''
    ).trim();

    if (!valor) {
      estados[id] = {
        enviando: false,
        enviado: false,
        error: `Falta capturar ${variable.codigo}.`,
        mensaje: ''
      };
      return;
    }

    if (
      !/^-?(?:0|[1-9]\d*)(?:\.\d+)?$/.test(valor) ||
      valor.length > 34 ||
      valor.replace(/[-.]/g, '').length > 32
    ) {
      estados[id] = {
        enviando: false,
        enviado: false,
        error: `El valor de ${variable.codigo} no es válido.`,
        mensaje: ''
      };
      return;
    }

    if (
      variable.tipoDato === 'entero' &&
      !/^-?(?:0|[1-9]\d*)$/.test(valor)
    ) {
      estados[id] = {
        enviando: false,
        enviado: false,
        error: `${variable.codigo} requiere un entero.`,
        mensaje: ''
      };
      return;
    }

    datos[variable.id] = valor;
  }

  const sesion = identidad.value;
  const versionFormulario = generacion;

  estados[id] = {
    enviando: true,
    enviado: false,
    error: '',
    mensaje: ''
  };

  try {
    const { data } = await api.post<{
      id: string;
      estado: string;
      mensaje: string;
    }>('/operacion/reportes', {
      indicadorId: id,
      periodoInicio: indicador.periodoActual.inicio,
      valores: datos,
      observaciones: observaciones[id] ?? ''
    });

    if (
      sesion !== identidad.value ||
      versionFormulario !== generacion
    ) {
      return;
    }

    estados[id] = {
      enviando: false,
      enviado: true,
      error: '',
      mensaje: data.mensaje
    };
  } catch (cause) {
    if (
      sesion !== identidad.value ||
      versionFormulario !== generacion
    ) {
      return;
    }

    estados[id] = {
      enviando: false,
      enviado: false,
      error: detalleError(cause),
      mensaje: ''
    };
  }
}

watch(identidad, () => {
  busqueda.value = '';
  agrupacion.value = '';
  void cargarBandeja();
}, { flush: 'sync' });

onMounted(() => {
  void cargarBandeja();
  window.addEventListener('focus', cargarBandeja);
});

onUnmounted(() => {
  ++solicitud;
  controlador?.abort();
  limpiarFormulario();
  window.removeEventListener('focus', cargarBandeja);
});
</script>

<template>
  <div class="capture-page">
    <header class="page-heading">
      <div>
        <p class="eyebrow">Captura · Asignaciones</p>
        <h1>Mis indicadores</h1>
        <p class="intro">
          Registra los valores de tu dependencia
          y envíalos a Seguimiento para revisión.
        </p>
      </div>

      <button
        v-if="auth.isCapturista"
        type="button"
        class="refresh"
        :disabled="cargando"
        @click="cargarBandeja"
      >
        {{ cargando ? 'Actualizando…' : 'Actualizar asignaciones' }}
      </button>
    </header>

    <p class="information-note">
      Los valores enviados no se semaforizan
      automáticamente en Captura. El semáforo
      oficial se genera después de la aprobación
      de Seguimiento y únicamente cuando los
      datos del período están completos.
    </p>

    <p v-if="!auth.isCapturista" role="alert" class="message">
      Esta sección está disponible para cuentas de Captura.
    </p>

    <section v-else :aria-busy="cargando">
      <p v-if="cargando" role="status" class="message">
        Cargando asignaciones…
      </p>

      <div v-else-if="error" role="alert" class="message error">
        <p>{{ error }}</p>
        <button type="button" @click="cargarBandeja">
          Reintentar
        </button>
      </div>

      <template v-else-if="bandeja">
        <div class="dependency-summary">
          <div>
            <p class="eyebrow">
              Dependencia responsable ·
              {{ bandeja.dependencia.clave }}
            </p>
            <h2>{{ bandeja.dependencia.nombre }}</h2>
          </div>

          <p class="totals">
            {{ bandeja.indicadores.length }} indicadores ·
            {{ totalVariables }} variables
          </p>
        </div>

        <p class="calendar-reference">
          Fecha del servidor:
          {{ formatearFecha(bandeja.fechaServidor) }} ·
          {{ bandeja.zonaHoraria }}.
        </p>

        <div class="filters">
          <label>
            Buscar indicador o variable
            <input
              v-model="busqueda"
              type="search"
              placeholder="Clave, nombre o descripción"
            />
          </label>

          <label>
            Agrupación temática
            <select v-model="agrupacion">
              <option value="">Todas las agrupaciones</option>
              <option
                v-for="opcion in agrupaciones"
                :key="opcion"
                :value="opcion"
              >
                {{ opcion }}
              </option>
            </select>
          </label>
        </div>

        <p class="result-count">
          {{ indicadores.length }} de
          {{ bandeja.indicadores.length }} indicadores
        </p>

        <p
          v-if="!bandeja.indicadores.length"
          class="message"
        >
          No hay variables asignadas a tu dependencia.
        </p>

        <div class="indicator-list">
          <article
            v-for="indicador in indicadores"
            :key="indicador.id"
            class="indicator-card"
          >
            <div class="card-heading">
              <span class="indicator-key">
                {{ indicador.clave }}
              </span>

              <span class="activation-status">
                {{ indicador.activo ? 'Activado' : 'Sin activar' }}
              </span>
            </div>

            <h2>{{ indicador.nombre }}</h2>

            <p class="classification">
              {{ indicador.agrupacion }} /
              {{ indicador.familia }}
            </p>

            <dl class="indicator-details">
              <div>
                <dt>Frecuencia</dt>
                <dd>{{ indicador.frecuencia }}</dd>
              </div>

              <div>
                <dt>Inicio de aplicación</dt>
                <dd>
                  {{
                    indicador.primerPeriodo
                      ? formatearFecha(indicador.primerPeriodo)
                      : 'Sin inicio registrado'
                  }}
                </dd>
              </div>

              <div>
                <dt>Período actual</dt>
                <dd>
                  {{ formatearFecha(indicador.periodoActual.inicio) }}
                  al
                  {{ formatearFecha(indicador.periodoActual.fin) }}
                </dd>
              </div>
            </dl>

            <p
              v-if="!puedeCapturar(indicador)"
              class="information-note"
            >
              Este indicador aún no está habilitado
              para enviar datos del período actual.
            </p>

            <form
              v-else
              class="capture-form"
              @submit.prevent="enviarReporte(indicador)"
            >
              <h3>
                Variables asignadas
                ({{ indicador.variables.length }})
              </h3>

              <div
                v-for="variable in indicador.variables"
                :key="variable.id"
                class="variable-row"
              >
                <div class="variable-info">
                  <span class="variable-code">
                    {{ variable.codigo }}
                  </span>
                  <p>{{ variable.descripcion }}</p>
                  <small>
                    Unidad: {{ variable.unidadMedida }} ·
                    {{ variable.tipoDato === 'entero' ? 'Entero' : 'Decimal' }}
                  </small>
                </div>

                <label class="value-field">
                  Valor del período
                  <input
                    v-model="valores[claveValor(indicador.id, variable.id)]"
                    type="text"
                    :inputmode="variable.tipoDato === 'entero' ? 'numeric' : 'decimal'"
                    autocomplete="off"
                    placeholder="Sin capturar"
                    :disabled="estado(indicador.id).enviando || estado(indicador.id).enviado"
                    required
                  />
                </label>
              </div>

              <label class="observations-field">
                Observaciones
                <textarea
                  v-model="observaciones[indicador.id]"
                  rows="3"
                  maxlength="2000"
                  placeholder="Información adicional del reporte"
                  :disabled="estado(indicador.id).enviando || estado(indicador.id).enviado"
                />
              </label>

              <p
                v-if="estado(indicador.id).error"
                class="error"
                role="alert"
              >
                {{ estado(indicador.id).error }}
              </p>

              <p
                v-if="estado(indicador.id).mensaje"
                class="success"
                role="status"
              >
                {{ estado(indicador.id).mensaje }}
              </p>

              <button
                type="submit"
                class="send-button"
                :disabled="estado(indicador.id).enviando || estado(indicador.id).enviado"
              >
                {{
                  estado(indicador.id).enviando
                    ? 'Enviando…'
                    : estado(indicador.id).enviado
                      ? 'Reporte enviado'
                      : 'Enviar a Seguimiento'
                }}
              </button>
            </form>

            <p class="scope-note">
              Solo se muestran las variables de tu dependencia.
              Los valores no se consideran aprobados hasta
              que Seguimiento resuelva el reporte.
            </p>
          </article>
        </div>
      </template>
    </section>
  </div>
</template>

<style scoped>
.capture-page {
  max-width: 1540px;
  margin: 0 auto;
  color: #272b32;
}

.page-heading,
.dependency-summary,
.card-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}

.eyebrow {
  margin: 0 0 8px;
  color: #8a692f;
  font-size: 12px;
  font-weight: 800;
  letter-spacing: .09em;
  text-transform: uppercase;
}

h1 {
  margin: 0;
  color: #431c2a;
  font: 500 clamp(30px, 4vw, 42px) Georgia, serif;
}

h2 {
  margin: 0;
  font-size: 19px;
  line-height: 1.45;
}

h3 {
  margin: 0;
  color: #431c2a;
  font-size: 15px;
}

.intro,
.classification,
.totals,
.calendar-reference,
.scope-note,
.result-count {
  color: #666b73;
  line-height: 1.6;
}

.intro {
  margin: 10px 0 0;
}

button,
input,
select,
textarea {
  font: inherit;
}

button:focus-visible,
input:focus-visible,
select:focus-visible,
textarea:focus-visible {
  outline: 3px solid #245a81;
  outline-offset: 3px;
}

button:disabled {
  opacity: .55;
  cursor: not-allowed;
}

.refresh {
  padding: 11px 15px;
  border: 1px solid #ded9d5;
  border-radius: 9px;
  background: #fff;
  color: #70273b;
  font-weight: 700;
  cursor: pointer;
}

.information-note {
  margin: 24px 0;
  padding: 13px 16px;
  border-left: 3px solid #c69a4b;
  background: #faf7f0;
  color: #60533c;
  line-height: 1.6;
}

.dependency-summary {
  padding: 0 0 24px;
  border-bottom: 1px solid #e8e4dd;
}

.filters {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
  margin: 24px 0;
}

.filters label,
.value-field,
.observations-field {
  display: grid;
  gap: 8px;
  font-size: 13px;
  font-weight: 700;
}

.filters input,
.filters select,
.value-field input,
.observations-field textarea {
  box-sizing: border-box;
  width: 100%;
  min-width: 0;
  padding: 11px 12px;
  border: 1px solid #d7dde3;
  border-radius: 8px;
  background: #fff;
  color: #272b32;
}

.indicator-list {
  display: grid;
  gap: 16px;
}

.indicator-card {
  min-width: 0;
  padding: 24px;
  border: 1px solid #e8e4dd;
  border-radius: 14px;
  background: #fff;
  box-shadow: 0 3px 14px #431c2a05;
}

.card-heading {
  margin-bottom: 12px;
}

.indicator-key {
  color: #70273b;
  font-size: 13px;
  font-weight: 800;
}

.activation-status {
  padding: 5px 9px;
  border: 1px solid #e3ded5;
  border-radius: 7px;
  color: #605748;
  font-size: 12px;
}

.indicator-details {
  display: flex;
  flex-wrap: wrap;
  gap: 16px 48px;
  margin: 20px 0;
}

.indicator-details dt {
  margin-bottom: 4px;
  color: #666b73;
  font-size: 12px;
}

.indicator-details dd {
  margin: 0;
  font-size: 14px;
  font-weight: 700;
}

.capture-form {
  display: grid;
  gap: 18px;
  padding-top: 20px;
  border-top: 1px solid #eeeae4;
}

.variable-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 190px;
  align-items: center;
  gap: 20px;
  padding-bottom: 16px;
  border-bottom: 1px solid #eeeae4;
}

.variable-info p {
  margin: 8px 0;
  line-height: 1.5;
}

.variable-info small {
  color: #747b83;
}

.variable-code {
  display: inline-block;
  padding: 5px 8px;
  border-radius: 6px;
  background: #f6f1f2;
  color: #70273b;
  font-size: 12px;
  font-weight: 800;
}

.send-button {
  justify-self: end;
  padding: 12px 18px;
  border: none;
  border-radius: 9px;
  background: #70273b;
  color: #fff;
  font-weight: 800;
  cursor: pointer;
}

.error {
  color: #ac3249;
}

.success {
  color: #287449;
}

.message {
  padding: 24px;
  border: 1px solid #e8e4dd;
  border-radius: 12px;
  background: #fff;
}

.scope-note {
  margin: 18px 0 0;
  font-size: 12px;
}

@media (max-width: 700px) {
  .page-heading,
  .dependency-summary {
    align-items: flex-start;
    flex-direction: column;
  }

  .filters,
  .variable-row {
    grid-template-columns: 1fr;
  }

  .indicator-card {
    padding: 16px;
  }

  .send-button {
    justify-self: stretch;
  }
}
</style>
