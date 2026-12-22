
<script setup lang="ts">
import ListaPaginada from '../../components/ListaPaginada.vue';
import {
  computed,
  onMounted,
  onUnmounted,
  ref,
  watch
} from 'vue';
import axios from 'axios';
import { useRoute } from 'vue-router';
import api from '../../core/api';
import { useAvisosFormulario } from '../../core/avisosFormulario';
import {
  obtenerIndicadorAdmin,
  type IndicadorAdmin
} from './data/admin.store';
import { useAuthStore } from '../../store/auth.store';

interface Activacion {
  id: string;
  metodologiaId: string;
  versionMetodologia: number;
  primerPeriodo: string;
  creadoEn: string;
  creadoPor: string;
  desactivadoEn: string | null;
  desactivadoPor: string | null;
}

interface Preparacion {
  indicadorId: string;
  activo: boolean;
  metodologiaId: string | null;
  versionMetodologia: number;
  frecuencia: string;
  minimoInicio: string;
  puedeActivar: boolean;
  pendientes: string[];
  historial: Activacion[];
}

interface VariablePreparacion {
  id: string;
  codigo: string;
  descripcion: string;
  unidadMedida: string;
  tipoDato: 'entero' | 'decimal';
  dependenciaId: string | null;
  dependenciaNombre: string | null;
  dependenciaActiva: boolean | null;
}

interface VariablesPreparacion {
  indicadorId: string;
  version: number;
  variables: VariablePreparacion[];
}

type Frecuencia =
  | 'Mensual'
  | 'Trimestral'
  | 'Semestral'
  | 'Anual';

const mesesPorFrecuencia: Record<Frecuencia, number> = {
  Mensual: 1,
  Trimestral: 3,
  Semestral: 6,
  Anual: 12
};

const route = useRoute();
const desdeActivacion = computed(() => route.query.desde === 'activacion');
const auth = useAuthStore();

const id = computed(() =>
  String(route.params.id ?? '')
);

const base = computed(() =>
  '/administracion/indicadores/' +
  encodeURIComponent(id.value)
);

const endpoint = computed(() =>
  base.value + '/activacion'
);

const contexto = computed(() =>
  `${id.value}:${auth.user?.id}:${auth.user?.rol}:${auth.user?.dependencia_id}`
);

const indicador = ref<IndicadorAdmin | null>(null);
const preparacion = ref<Preparacion | null>(null);

const configuracionVariables =
  ref<VariablesPreparacion | null>(null);

const primerPeriodo = ref('');
const confirmar = ref(false);

const cargando = ref(true);
const guardando = ref(false);
const cargaCompleta = ref(false);

const error = ref('');
const mensaje = ref('');
useAvisosFormulario(error, mensaje);

// ======================================================
// VALIDACIÓN DEL PERÍODO
// ======================================================

function inicioNaturalValido(
  fecha: string,
  frecuencia: string
): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) {
    return false;
  }

  if (
    !Object.prototype.hasOwnProperty.call(
      mesesPorFrecuencia,
      frecuencia
    )
  ) {
    return false;
  }

  const [anio, mes, dia] = fecha
    .split('-')
    .map(Number);

  const cantidadMeses =
    mesesPorFrecuencia[frecuencia as Frecuencia];

  return (
    anio >= 1900 &&
    anio <= 9999 &&
    mes >= 1 &&
    mes <= 12 &&
    dia === 1 &&
    (mes - 1) % cantidadMeses === 0
  );
}

const fechaValida = computed(() => {
  const actual = preparacion.value;

  if (!actual || !primerPeriodo.value) {
    return false;
  }

  return (
    inicioNaturalValido(
      primerPeriodo.value,
      actual.frecuencia
    ) &&
    primerPeriodo.value >= actual.minimoInicio
  );
});

// ======================================================
// VALIDACIÓN DE ACTIVACIÓN
// ======================================================

const puedeEnviar = computed(() =>
  auth.isAdmin &&
  cargaCompleta.value &&
  !cargando.value &&
  !guardando.value &&
  preparacion.value?.puedeActivar === true &&
  !preparacion.value.activo &&
  !!preparacion.value.metodologiaId &&
  fechaValida.value &&
  confirmar.value
);

const variables = computed(() =>
  configuracionVariables.value?.variables ?? []
);

const sinResponsable = computed(() =>
  variables.value.filter(
    variable => !variable.dependenciaId
  ).length
);

const responsablesInactivos = computed(() =>
  variables.value.filter(
    variable =>
      variable.dependenciaId &&
      variable.dependenciaActiva !== true
  ).length
);

const asignadasActivas = computed(() =>
  variables.value.length -
  sinResponsable.value -
  responsablesInactivos.value
);

const activacionVigente = computed(() => {
  const abiertas =
    preparacion.value?.historial.filter(
      activacion => activacion.desactivadoEn === null
    ) ?? [];

  return preparacion.value?.activo &&
    abiertas.length === 1
    ? abiertas[0]
    : null;
});

const estadoPreparacion = computed(() =>
  preparacion.value?.activo
    ? activacionVigente.value
      ? 'Activación registrada'
      : 'Activación por revisar'
    : preparacion.value?.puedeActivar
      ? 'Puede elegir el periodo inicial'
      : 'Preparación incompleta'
);

// ======================================================
// DIAGNÓSTICO TEMPORAL DE ACTIVACIÓN
// IMPORTANTE: ELIMINAR AL CERRAR LAS PRUEBAS DEL SIIP
// ======================================================

const diagnosticoBloqueos = computed(() => {
  const motivos: string[] = [];

  if (!auth.isAdmin) {
    motivos.push('La sesión no tiene permisos de Administración.');
  }

  if (!cargaCompleta.value) {
    motivos.push('La carga de configuración no está completa.');
  }

  if (cargando.value) {
    motivos.push('La configuración todavía está cargando.');
  }

  if (guardando.value) {
    motivos.push('Existe una operación de guardado en curso.');
  }

  if (preparacion.value?.activo) {
    motivos.push('El indicador ya se encuentra activo.');
  }

  if (preparacion.value?.puedeActivar !== true) {
    motivos.push(
      'El backend no ha autorizado la activación.'
    );
  }

  if (!preparacion.value?.metodologiaId) {
    motivos.push('No hay una metodología guardada.');
  }

  if (!primerPeriodo.value) {
    motivos.push('No has seleccionado una fecha de inicio.');
  } else if (!fechaValida.value) {
    motivos.push(
      'La fecha seleccionada no cumple las reglas del período.'
    );
  }

  if (!confirmar.value) {
    motivos.push('Falta marcar la casilla de confirmación.');
  }

  return motivos;
});

// ======================================================
// MANEJO DE RESPUESTAS
// ======================================================

function detalle(cause: unknown): string {
  return axios.isAxiosError(cause)
    ? cause.response?.data?.detail ||
        'No se pudo conectar con el servidor. Intenta recargar la comprobación.'
    : cause instanceof Error
      ? cause.message
      : 'No se pudo completar la operación.';
}

function aplicar(data: Preparacion) {
  preparacion.value = data;
  primerPeriodo.value = '';
  confirmar.value = false;
}

let solicitud = 0;
let controlador: AbortController | undefined;

function limpiar() {
  indicador.value = null;
  preparacion.value = null;
  configuracionVariables.value = null;

  cargaCompleta.value = false;
  primerPeriodo.value = '';
  confirmar.value = false;
}

// ======================================================
// CARGAR CONFIGURACIÓN
// ======================================================

async function cargar() {
  if (guardando.value) return;

  const actual = ++solicitud;
  const vista = contexto.value;

  controlador?.abort();
  controlador = new AbortController();

  limpiar();
  error.value = '';
  mensaje.value = '';

  cargando.value = auth.isAdmin && !!id.value;

  if (!auth.isAdmin || !id.value) {
    return;
  }

  try {
    const [ficha, response, entradas] =
      await Promise.all([
        obtenerIndicadorAdmin(id.value),

        api.get<Preparacion>(
          endpoint.value,
          { signal: controlador.signal }
        ),

        api.get<VariablesPreparacion>(
          base.value + '/variables',
          { signal: controlador.signal }
        )
      ]);

    if (
      actual !== solicitud ||
      vista !== contexto.value
    ) {
      return;
    }

    if (
      ficha.id !== id.value ||
      response.data.indicadorId !== id.value ||
      entradas.data.indicadorId !== id.value ||
      ficha.activo !== response.data.activo
    ) {
      throw new Error(
        'Cambió el indicador durante la consulta. Recarga la comprobación.'
      );
    }

    indicador.value = ficha;
    configuracionVariables.value = entradas.data;

    aplicar(response.data);
    cargaCompleta.value = true;
  } catch (cause) {
    if (
      actual === solicitud &&
      vista === contexto.value &&
      !axios.isCancel(cause)
    ) {
      error.value = detalle(cause);
    }
  } finally {
    if (actual === solicitud) {
      cargando.value = false;
    }
  }
}

// ======================================================
// ACTIVACIÓN
// ======================================================

async function activar() {
  if (!puedeEnviar.value) return;

  guardando.value = true;
  error.value = '';
  mensaje.value = '';

  const inicio = primerPeriodo.value;
  const actual = solicitud;
  const vista = contexto.value;

  try {
    const { data } = await api.post<Preparacion>(
      endpoint.value,
      {
        metodologiaId:
          preparacion.value!.metodologiaId,
        primerPeriodo: inicio
      }
    );

    if (
      actual !== solicitud ||
      vista !== contexto.value
    ) {
      return;
    }

    aplicar(data);

    if (indicador.value) {
      indicador.value.activo = data.activo;
    }

    mensaje.value =
      `Indicador activado con inicio el ${inicio}. ` +
      'No se han creado capturas ni publicaciones.';
  } catch (cause) {
    if (
      actual === solicitud &&
      vista === contexto.value
    ) {
      error.value = detalle(cause);
      confirmar.value = false;
    }
  } finally {
    if (
      actual === solicitud &&
      vista === contexto.value
    ) {
      guardando.value = false;
    }
  }
}

// ======================================================
// CICLO DE VIDA
// ======================================================

watch(
  contexto,
  () => {
    guardando.value = false;
    void cargar();
  },
  { flush: 'sync' }
);

watch(primerPeriodo, () => {
  confirmar.value = false;
});

onMounted(() => {
  void cargar();
});

onUnmounted(() => {
  ++solicitud;
  controlador?.abort();
});
</script>

<template>
  <section
    class="panel activacion-indicador"
    :aria-busy="cargando"
  >
    <router-link
      :to="{ name: desdeActivacion ? 'AdministradorActivacion' : 'AdministradorIndicadores' }"
    >
      ← {{ desdeActivacion ? 'Regresar a Preparación y activación' : 'Regresar a Indicadores' }}
    </router-link>

    <div class="panel-header">
      <div>
        <span class="eyebrow">
          CONFIGURACIÓN DEL INDICADOR
        </span>

        <h2>
          Preparación y activación del indicador
        </h2>

        <p v-if="indicador">
          <strong>{{ indicador.campos.clave }}</strong>
          —
          {{ indicador.campos.nombre }}
        </p>
      </div>

      <button
        v-if="auth.isAdmin && !error"
        type="button"
        class="btn-secundario"
        :disabled="cargando || guardando"
        @click="cargar"
      >
        Actualizar comprobación
      </button>
    </div>

    <p v-if="!auth.isAdmin" role="alert">
      Esta sección está disponible solo para Administración.
    </p>

    <nav
      v-if="auth.isAdmin"
      class="configuracion-nav"
      aria-label="Preparación del indicador"
    >
      <router-link
        class="btn-secundario"
        :to="{
          name: 'AdministradorNuevoIndicador',
          query: { ver: id }
        }"
      >
        Ver ficha documental
      </router-link>

      <router-link
        class="btn-secundario"
        :to="{
          name: 'AdministradorVariablesIndicador',
          params: { id }
        }"
      >
        Variables y dependencias
      </router-link>

      <router-link
        class="btn-secundario"
        :to="{
          name: 'AdministradorMetodologiaIndicador',
          params: { id }
        }"
      >
        Cálculo y semáforo
      </router-link>
    </nav>

    <p v-if="cargando" role="status">
      Comprobando configuración…
    </p>

    <div v-if="error" ref="avisoError" class="error ancla-formulario" role="alert" tabindex="-1">
      <p>{{ error }}</p>

      <button
        type="button"
        class="btn-secundario"
        :disabled="guardando || cargando"
        @click="cargar"
      >
        Recargar comprobación y descartar la selección
      </button>
    </div>

    <p v-if="mensaje" ref="avisoExito" class="mensaje ancla-formulario" role="status" tabindex="-1">
      {{ mensaje }}
    </p>

    <template
      v-if="
        preparacion &&
        cargaCompleta &&
        !cargando
      "
    >
      <dl class="resumen-activacion">
        <div>
          <dt>Estado</dt>
          <dd>
            {{
              preparacion.activo
                ? 'Activo'
                : 'Inactivo'
            }}
          </dd>
        </div>

        <div>
          <dt>Frecuencia</dt>
          <dd>{{ preparacion.frecuencia }}</dd>
        </div>

        <div>
          <dt>Preparación</dt>
          <dd>{{ estadoPreparacion }}</dd>
        </div>

        <div>
          <dt>Zona horaria</dt>
          <dd>America/Mexico_City</dd>
        </div>
      </dl>

      <section
        class="preparacion-detalle"
        aria-labelledby="preparacion-titulo"
      >
        <h3 id="preparacion-titulo">
          Configuración registrada
        </h3>

        <p class="nota">
          La ficha documental describe el indicador.
          Para activarlo también necesita variables,
          responsables y una metodología configurados.
          Esta comprobación técnica no sustituye
          la autorización de la ficha.
        </p>

        <dl class="lista-preparacion">
          <div>
            <dt>Variables para captura</dt>

            <dd>
              {{
                variables.length
                  ? `${variables.length} registradas`
                  : 'Sin variables registradas'
              }}
            </dd>
          </div>

          <div>
            <dt>Dependencias responsables</dt>

            <dd>
              <template v-if="variables.length">
                {{ asignadasActivas }}
                de
                {{ variables.length }}
                variables con responsable activo.

                <span v-if="sinResponsable">
                  {{ sinResponsable }} sin asignar.
                </span>

                <span v-if="responsablesInactivos">
                  {{ responsablesInactivos }}
                  con responsable inactivo
                  o no disponible.
                </span>
              </template>

              <template v-else>
                Registra primero las variables
                para asignar responsables.
              </template>
            </dd>
          </div>

          <div>
            <dt>Metodología guardada</dt>

            <dd>
              {{
                preparacion.metodologiaId
                  ? `Versión ${preparacion.versionMetodologia}`
                  : 'Sin metodología de cálculo y semáforo'
              }}

              <small>
                La comprobación de requisitos indica
                si corresponde a la ficha y
                las asignaciones actuales.
              </small>
            </dd>
          </div>

          <div>
            <dt>Inicio de operación</dt>

            <dd>
              <template v-if="preparacion.activo">
                {{
                  activacionVigente
                    ? `Registrado: ${activacionVigente.primerPeriodo} · metodología versión ${activacionVigente.versionMetodologia}`
                    : 'No se identificó una única activación vigente. Solicita revisión.'
                }}
              </template>

              <template v-else>
                Por elegir al activar.
                Primer inicio permitido:
                {{ preparacion.minimoInicio }}.
              </template>
            </dd>
          </div>
        </dl>

        <details
          v-if="variables.length"
          class="detalle-variables"
        >
          <summary>
            Ver variables y responsables
          </summary>

          <div
            class="tabla-variables"
            tabindex="0"
            role="region"
            aria-label="Variables registradas y dependencias responsables"
          >
            <ListaPaginada :elementos="variables" v-slot="{ filas }"><table>
              <thead>
                <tr>
                  <th>Código</th>
                  <th>Descripción</th>
                  <th>Unidad</th>
                  <th>Tipo de dato</th>
                  <th>Dependencia responsable</th>
                  <th>Asignación</th>
                </tr>
              </thead>

              <tbody>
                <tr
                  v-for="variable in filas"
                  :key="variable.id"
                >
                  <td>{{ variable.codigo }}</td>
                  <td>{{ variable.descripcion }}</td>
                  <td>{{ variable.unidadMedida }}</td>

                  <td>
                    {{
                      variable.tipoDato === 'entero'
                        ? 'Número entero'
                        : 'Número decimal'
                    }}
                  </td>

                  <td>
                    {{
                      variable.dependenciaNombre ??
                      (
                        variable.dependenciaId
                          ? 'Dependencia no disponible'
                          : 'Sin asignar'
                      )
                    }}
                  </td>

                  <td>
                    {{
                      !variable.dependenciaId
                        ? 'Sin asignar'
                        : variable.dependenciaActiva
                          ? 'Activa'
                          : 'Inactiva o no disponible'
                    }}
                  </td>
                </tr>
              </tbody>
            </table></ListaPaginada>
          </div>
        </details>
      </section>

      <div
        v-if="
          !preparacion.activo &&
          preparacion.pendientes.length
        "
        class="pendientes"
        role="status"
      >
        <h3>Antes de activar</h3>

        <ul>
          <li
            v-for="pendiente in preparacion.pendientes"
            :key="pendiente"
          >
            {{ pendiente }}
          </li>
        </ul>
      </div>

      <p
        v-if="preparacion.activo"
        class="nota"
      >
        El inicio y la metodología aplicados
        se conservan en el historial.
        La captura y publicación de resultados
        se realizan en sus módulos correspondientes.
      </p>

      <form
        v-else
        class="formulario-activacion"
        @submit.prevent="activar"
      >
        <fieldset
          class="fieldset-seleccion"
          :disabled="guardando"
        >
          <legend>
            Confirmar activación
          </legend>

          <p class="nota">
            Elige el inicio de un período natural
            desde {{ preparacion.minimoInicio }}.
            La activación comienza desde el siguiente período completo.
            El servidor comprobará nuevamente
            las fechas y toda la configuración
            al confirmar.
          </p>

          <p v-if="indicador?.campos.condicionAcumulacion==='Acumulable'" class="nota">Si el bloque acumulable comenzó antes del primer periodo, registra antecedentes documentados para cada Dato del periodo previo. Los periodos que todavía no concluyen se documentan al cerrar y antes del primer envío; nunca se asumen como cero.</p>

          <label class="campo-fecha">
            Inicio del primer período

            <input
              v-model="primerPeriodo"
              type="date"
              :min="preparacion.minimoInicio"
              max="9999-12-01"
              required
            />
          </label>

          <p
            v-if="primerPeriodo && !fechaValida"
            class="error-fecha"
            role="alert"
          >
            La fecha seleccionada no es válida
            para la frecuencia
            {{ preparacion.frecuencia.toLowerCase() }}.
            El inicio mínimo es
            {{ preparacion.minimoInicio }}.
          </p>

          <p class="nota">
            Debe ser el primer día del mes;
            para trimestrales: enero, abril,
            julio u octubre;
            semestrales: enero o julio;
            anuales: enero.
          </p>

          <label class="confirmacion">
            <input
              v-model="confirmar"
              type="checkbox"
              required
            />

            <span>
              Confirmo el inicio seleccionado
              y la metodología versión
              {{ preparacion.versionMetodologia }}.
              La activación quedará registrada
              con mi usuario.
            </span>
          </label>
        </fieldset>

        <!--
          ===================================================
          DIAGNÓSTICO TEMPORAL — SIIP SALAMANCA
          ELIMINAR AL FINALIZAR LA ETAPA DE PRUEBAS
          ===================================================
        -->

        <div class="diagnostico-activacion">
          <h3>Diagnóstico de activación</h3>

          <p>
            Administrador:
            {{ auth.isAdmin }}
          </p>

          <p>
            Carga completa:
            {{ cargaCompleta }}
          </p>

          <p>
            Cargando:
            {{ cargando }}
          </p>

          <p>
            Guardando:
            {{ guardando }}
          </p>

          <p>
            Indicador activo:
            {{ preparacion.activo }}
          </p>

          <p>
            Puede activar:
            {{ preparacion.puedeActivar }}
          </p>

          <p>
            Metodología:
            {{
              preparacion.metodologiaId ??
              'Sin guardar'
            }}
          </p>

          <p>
            Frecuencia:
            {{ preparacion.frecuencia }}
          </p>

          <p>
            Fecha mínima:
            {{ preparacion.minimoInicio }}
          </p>

          <p>
            Fecha seleccionada:
            {{
              primerPeriodo ||
              'Sin seleccionar'
            }}
          </p>

          <p>
            Fecha válida:
            {{ fechaValida }}
          </p>

          <p>
            Confirmación:
            {{ confirmar }}
          </p>

          <p>
            Puede enviar:
            {{ puedeEnviar }}
          </p>

          <h4>Requisitos pendientes</h4>

          <p v-if="!preparacion.pendientes.length">
            Ninguno.
          </p>

          <ul v-else>
            <li
              v-for="pendiente in preparacion.pendientes"
              :key="pendiente"
            >
              {{ pendiente }}
            </li>
          </ul>

          <h4>Condiciones que bloquean el botón</h4>

          <p v-if="!diagnosticoBloqueos.length">
            Ninguna. El botón debería estar habilitado.
          </p>

          <ul v-else>
            <li
              v-for="bloqueo in diagnosticoBloqueos"
              :key="bloqueo"
            >
              {{ bloqueo }}
            </li>
          </ul>
        </div>

        <!--
          ===================================================
          BOTÓN DE ACTIVACIÓN
          Conserva las validaciones originales.
          ===================================================
        -->

        <fieldset
          class="fieldset-accion"
          :disabled="guardando || !preparacion.puedeActivar || !puedeEnviar"
        >
          <button
            class="btn-principal"
            type="submit"
            :disabled="!puedeEnviar"
          >
            {{
              guardando
                ? 'Activando…'
                : 'Activar indicador'
            }}
          </button>
        </fieldset>
      </form>

      <section
        v-if="preparacion.historial.length"
        class="historial-activacion"
      >
        <h3>
          Historial de activaciones
        </h3>

        <article
          v-for="activacion in preparacion.historial"
          :key="activacion.id"
        >
          <strong>
            Inicio {{ activacion.primerPeriodo }}
            · Metodología versión
            {{ activacion.versionMetodologia }}
          </strong>

          <p>
            Activación:
            {{
              new Date(
                activacion.creadoEn
              ).toLocaleString('es-MX', {
                timeZone: 'America/Mexico_City'
              })
            }}
            · Administrador ID
            {{ activacion.creadoPor }}
          </p>

          <p>
            {{
              activacion.desactivadoEn
                ? `Desactivado: ${new Date(activacion.desactivadoEn).toLocaleString('es-MX', { timeZone: 'America/Mexico_City' })}`
                : 'Registro de activación abierto'
            }}
          </p>
        </article>
      </section>
    </template>
  </section>
</template>

<style scoped>
.activacion-indicador > .panel-header {
  margin-top: 24px;
}

.configuracion-nav {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  margin: 20px 0;
}

.configuracion-nav a {
  min-height: 44px;
}

.resumen-activacion {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
  padding: 16px;
  background: #faf9f7;
  border-radius: 9px;
}

.resumen-activacion dt {
  font-size: 13px;
  font-weight: 700;
}

.resumen-activacion dd {
  margin: 8px 0 0;
  overflow-wrap: anywhere;
}

.preparacion-detalle {
  margin-top: 28px;
}

.lista-preparacion {
  margin: 20px 0;
}

.lista-preparacion > div {
  display: grid;
  grid-template-columns:
    minmax(150px, 1fr)
    minmax(0, 3fr);
  gap: 16px;
  padding: 16px 0;
  border-top: 1px solid var(--line);
}

.lista-preparacion dt {
  font-weight: 700;
}

.lista-preparacion dd {
  margin: 0;
  line-height: 1.6;
  overflow-wrap: anywhere;
}

.lista-preparacion small {
  display: block;
  margin-top: 6px;
  color: #626871;
}

.detalle-variables summary {
  min-height: 44px;
  padding: 12px 0;
  cursor: pointer;
  font-weight: 700;
  color: var(--blue-dark);
}

.tabla-variables {
  overflow-x: auto;
  max-width: 100%;
}

.tabla-variables table {
  width: 100%;
  min-width: 660px;
  border-collapse: collapse;
  text-align: left;
}

.tabla-variables th,
.tabla-variables td {
  padding: 12px;
  border-bottom: 1px solid var(--line);
  vertical-align: top;
  overflow-wrap: anywhere;
  font-size: 13px;
}

.detalle-variables summary:focus-visible,
.tabla-variables:focus-visible {
  outline: 3px solid var(--siip-focus);
  outline-offset: 3px;
}

.activacion-indicador .nota,
.pendientes li {
  margin: 16px 0;
  line-height: 1.6;
}

.activacion-indicador .error p {
  margin: 0 0 12px;
}

.activacion-indicador fieldset {
  margin: 24px 0;
  min-width: 0;
  padding: var(--siip-panel-padding);
  border: 1px solid var(--line);
  border-radius: var(--siip-radius-panel);
}

.activacion-indicador legend {
  font-weight: 700;
  padding-inline: 6px;
}

.campo-fecha {
  display: grid;
  gap: 8px;
  max-width: 340px;
  font-size: 13px;
  font-weight: 700;
}

.campo-fecha input {
  width: 100%;
}

.confirmacion {
  display: flex;
  gap: 12px;
  align-items: center;
  min-height: 44px;
  line-height: 1.6;
  margin: 20px 0;
}

.confirmacion input {
  width: 20px;
  height: 20px;
  flex-shrink: 0;
}

.formulario-activacion .fieldset-accion {
  border: 0;
  padding: 0;
  margin: 20px 0 24px;
}

.error-fecha {
  margin: 10px 0;
  color: #a12d40;
  font-size: 13px;
  line-height: 1.5;
}

/* ======================================================
   DIAGNÓSTICO TEMPORAL
   ELIMINAR EN LA ETAPA FINAL DEL PROYECTO
   ====================================================== */

.diagnostico-activacion {
  margin: 24px 0;
  padding: 20px;
  border: 1px dashed #b89b60;
  border-radius: 12px;
  background: #fffdf7;
  color: #343434;
}

.diagnostico-activacion h3 {
  margin: 0 0 16px;
  color: #70273b;
  font-size: 18px;
}

.diagnostico-activacion h4 {
  margin: 20px 0 10px;
  color: #245a81;
  font-size: 15px;
}

.diagnostico-activacion p {
  margin: 7px 0;
  line-height: 1.5;
  overflow-wrap: anywhere;
}

.diagnostico-activacion ul {
  margin: 8px 0 0;
  padding-left: 22px;
}

.diagnostico-activacion li {
  margin: 8px 0;
  line-height: 1.5;
}

.historial-activacion article {
  border-top: 1px solid var(--line);
  padding: 16px 0;
  overflow-wrap: anywhere;
}

.historial-activacion p {
  margin: 12px 0;
}

@media (max-width: 650px) {
  .resumen-activacion {
    grid-template-columns: 1fr;
  }

  .activacion-indicador fieldset {
    padding: var(--siip-panel-padding);
  }

  .formulario-activacion .fieldset-accion {
    padding: 0;
  }

  .lista-preparacion > div {
    grid-template-columns: 1fr;
    gap: 8px;
  }

  .diagnostico-activacion {
    padding: 16px;
  }
}
</style>
