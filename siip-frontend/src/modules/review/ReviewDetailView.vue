
<script setup lang="ts">
import ListaPaginada from '../../components/ListaPaginada.vue';
import HistorialRevisiones from '../../components/HistorialRevisiones.vue';
import {
  computed,
  onMounted,
  onUnmounted,
  ref,
  watch
} from 'vue';
import {
  useRoute,
  useRouter
} from 'vue-router';
import axios from 'axios';
import api from '../../core/api';
import { useAuthStore } from '../../store/auth.store';
import FuentesAutomaticas from '../../components/FuentesAutomaticas.vue';
import ConciliarVariable,{type VariableConsolidada} from './ConciliarVariable.vue';
import type { FuentesLectura } from '../../core/fuentes.types';

type EstadoReporte =
  | 'enviado'
  | 'aprobado'
  | 'observado';

type ColorSemaforo =
  | 'verde'
  | 'amarillo'
  | 'rojo'
  | null;

interface ReporteDetalle {
  calendarioPrueba?:{fechaAlta:string;fechaActual:string;version:number};
  id: string;
  indicadorId: string;
  indicadorClave: string;
  indicadorNombre: string;
  dependenciaId: string;
  dependenciaNombre: string;
  periodoInicio: string;
  valores: Record<string, string>;
  observaciones: string;
  motivoRevision?: string | null;
  estado: EstadoReporte;
  creadoEn: string;
  version: number; puedeAprobar: boolean; puedeObservar: boolean; fechaServidor: string; periodoFin: string|null;
  variables: {id:string;codigo:string;descripcion:string;unidadMedida:string}[];
}

interface RespuestaRevision {
  id: string;
  estado: EstadoReporte;
  resultadoPublicado: boolean;
  mensaje: string;
}

interface Previsualizacion {
  unidadResultado?:string;
  variablesConsolidadas?:VariableConsolidada[];
  conciliaciones?:{variableId:string;valor:string;duplicados:string;documentoId:string}[];
  fuentes?: FuentesLectura;
  estado:
    | 'calculado'
    | 'incompleto'
    | 'no_disponible';
  oficial: false;
  valor: string | null;
  semaforo: ColorSemaforo;
  motivo: string | null;
  variablesFaltantes: string[];
  periodoInicio?: string;
  versionMetodologia?: number;
  versionesConjunto: Record<string,number>;
  aportaciones: ReporteDetalle[];
}

interface ResultadoOficial {
  versionPublicacion?:string|null;
  unidadResultado?:string;
  indicadorId: string;
  indicadorClave: string;
  indicadorNombre: string;
  periodoInicio: string;
  metodologiaVersion: number;
  valor: string | null;
  semaforo: ColorSemaforo;
  motivo: string | null;
  calculadoEn: string;
}

interface RespuestaResultados {
  resultados: ResultadoOficial[];
}

const auth = useAuthStore();
let solicitud = 0;
const route = useRoute();
const router = useRouter();

const reporte = ref<ReporteDetalle | null>(null);

const previsualizacion =
  ref<Previsualizacion | null>(null);

const resultadoOficial =
  ref<ResultadoOficial | null>(null);

const cargando = ref(true);
const cargandoCalculo = ref(false);
const cargandoOficial = ref(false);
const procesando = ref(false);

const motivo = ref('');
const error = ref('');
const errorCalculo = ref('');
const errorOficial = ref('');
const mensaje = ref('');

const reporteId = computed(() =>
  String(route.params.id ?? '')
);

const identidad = computed(() => [reporteId.value,auth.user?.id,auth.user?.rol,auth.user?.dependencia_id].join(':'));
const puedeRevisar = computed(() => auth.isRevisor && reporte.value?.estado === 'enviado' && reporte.value.puedeObservar);
const puedeAprobar = computed(() => puedeRevisar.value && reporte.value?.puedeAprobar && previsualizacion.value?.estado === 'calculado');

const calculoDisponible = computed(() =>
  previsualizacion.value?.estado === 'calculado'
);

const faltanVariables = computed(() =>
  previsualizacion.value?.estado === 'incompleto'
);

const nombreColor = (
  color: ColorSemaforo
): string => {
  if (color === 'verde') return 'Verde';
  if (color === 'amarillo') return 'Amarillo';
  if (color === 'rojo') return 'Rojo';
  return 'Sin clasificación';
};

const formatearValor = (
  valor: string | null | undefined
): string => {
  if (valor == null || valor === '') {
    return 'No disponible';
  }

  return valor;
};

function detalleError(cause: unknown): string {
  if (
    axios.isAxiosError(cause) &&
    typeof cause.response?.data?.detail === 'string'
  ) {
    return cause.response.data.detail;
  }

  if (cause instanceof Error) {
    return cause.message;
  }

  return 'No se pudo completar la operación.';
}

// ======================================================
// CARGAR PREVISUALIZACIÓN
// Solo lectura. No publica ni aprueba resultados.
// ======================================================

async function cargarPrevisualizacion(
  idActual: string
) {
  const generacionActual = solicitud, sesionActual = identidad.value;
  cargandoCalculo.value = true;
  errorCalculo.value = '';
  previsualizacion.value = null;

  try {
    const { data } = await api.get<Previsualizacion>(
      `/operacion/seguimiento/reportes/` +
      `${encodeURIComponent(idActual)}/previsualizacion`
    );

    if (idActual !== reporteId.value || generacionActual !== solicitud || sesionActual !== identidad.value) return;

    previsualizacion.value = data;
  } catch (cause) {
    if (idActual !== reporteId.value || generacionActual !== solicitud || sesionActual !== identidad.value) return;

    errorCalculo.value = detalleError(cause);
  } finally {
    if (idActual === reporteId.value && generacionActual === solicitud && sesionActual === identidad.value) {
      cargandoCalculo.value = false;
    }
  }
}

// ======================================================
// CONSULTAR RESULTADO OFICIAL
// Solo muestra resultados publicados por el backend.
// ======================================================

async function cargarResultadoOficial(
  indicadorId: string,
  periodoInicio: string,
  idActual: string
) {
  const generacionActual = solicitud, sesionActual = identidad.value;
  cargandoOficial.value = true;
  errorOficial.value = '';
  resultadoOficial.value = null;
  if (!reporte.value?.periodoFin || reporte.value.fechaServidor <= reporte.value.periodoFin) { cargandoOficial.value=false; return; }

  try {
    const { data } =
      await api.get<RespuestaResultados>(
        '/operacion/resultados', { params: { corte: reporte.value?.periodoFin?.slice(0,7) } }
      );

    if (idActual !== reporteId.value || generacionActual !== solicitud || sesionActual !== identidad.value) return;

    resultadoOficial.value =
      data.resultados.find(
        resultado =>
          resultado.indicadorId === indicadorId &&
          resultado.periodoInicio === periodoInicio && resultado.versionPublicacion != null
      ) ?? null;
  } catch (cause) {
    if (idActual !== reporteId.value || generacionActual !== solicitud || sesionActual !== identidad.value) return;

    errorOficial.value = detalleError(cause);
  } finally {
    if (idActual === reporteId.value && generacionActual === solicitud && sesionActual === identidad.value) {
      cargandoOficial.value = false;
    }
  }
}

// ======================================================
// CARGAR EXPEDIENTE
// ======================================================

async function cargar() {
  ++solicitud;
  const generacionActual = solicitud, sesionActual = identidad.value;
  const idActual = reporteId.value;

  cargando.value = true;

  reporte.value = null;
  previsualizacion.value = null;
  resultadoOficial.value = null;

  error.value = '';
  errorCalculo.value = '';
  errorOficial.value = '';
  mensaje.value = '';
  motivo.value = '';
  if (!auth.isRevisor) { cargando.value=false; return; }

  try {
    const { data } = await api.get<ReporteDetalle>(
      `/operacion/seguimiento/reportes/` +
      encodeURIComponent(idActual)
    );

    if (idActual !== reporteId.value || generacionActual !== solicitud || sesionActual !== identidad.value) return;

    reporte.value = data;

    // Las dos consultas son independientes:
    // una falla no debe ocultar el expediente.
    await Promise.all([
      cargarPrevisualizacion(idActual),
      cargarResultadoOficial(
        data.indicadorId,
        data.periodoInicio,
        idActual
      )
    ]);
  } catch (cause) {
    if (idActual !== reporteId.value || generacionActual !== solicitud || sesionActual !== identidad.value) return;

    error.value = detalleError(cause);
  } finally {
    if (idActual === reporteId.value && generacionActual === solicitud && sesionActual === identidad.value) {
      cargando.value = false;
    }
  }
}

// ======================================================
// REVISIÓN: APROBAR / OBSERVAR
// ======================================================

async function revisar(
  decision: 'aprobar' | 'observar'
) {
  const generacionActual = solicitud, sesionActual = identidad.value;
  if (
    !reporte.value ||
    !puedeRevisar.value ||
    procesando.value
  ) {
    return;
  }

  if (decision === 'aprobar' && !puedeAprobar.value) return;
  if (
    decision === 'observar' &&
    !motivo.value.trim()
  ) {
    error.value =
      'Es obligatorio indicar el motivo de la observación.';

    return;
  }

  procesando.value = true;
  error.value = '';
  mensaje.value = '';

  const idActual = reporteId.value;
  const indicadorId = reporte.value.indicadorId;
  const periodoInicio = reporte.value.periodoInicio;

  try {
    const { data } =
      await api.post<RespuestaRevision>(
        `/operacion/seguimiento/reportes/` +
        `${encodeURIComponent(idActual)}/revision`,
        {
          decision,
          version: reporte.value.version,
          versionesConjunto: previsualizacion.value?.versionesConjunto ?? {},
          motivo: motivo.value.trim()
        }
      );

    if (idActual !== reporteId.value || generacionActual !== solicitud || sesionActual !== identidad.value) return;

    mensaje.value = data.mensaje;

    if (reporte.value) {
      reporte.value.motivoRevision = motivo.value.trim() || null;
      reporte.value.estado = data.estado;
      reporte.value.version++;
      reporte.value.puedeAprobar=false; reporte.value.puedeObservar=false;
    }

    motivo.value = '';

    // Después de aprobar, comprobar si el
    // backend publicó el resultado oficial.
    // No se genera ningún semáforo en Vue.
    if (data.estado === 'aprobado') {
      await cargarResultadoOficial(
        indicadorId,
        periodoInicio,
        idActual
      );
    }

    // Al observar, la simulación deja de
    // representar un expediente revisable.
    if (data.estado === 'observado') {
      previsualizacion.value = null;
    }
  } catch (cause) {
    if (idActual !== reporteId.value || generacionActual !== solicitud || sesionActual !== identidad.value) return;

    error.value = detalleError(cause);
  } finally {
    if (idActual === reporteId.value && generacionActual === solicitud && sesionActual === identidad.value) {
      procesando.value = false;
    }
  }
}

function volver() {
  void router.push({
    name: 'Seguimiento'
  });
}

watch(identidad, () => { procesando.value=false; void cargar(); }, {flush:'sync'});
onUnmounted(() => {++solicitud;});

onMounted(() => {
  void cargar();
});
</script>

<template>
  <div class="detail-page">
    <header class="page-header">
      <div>
        <p class="eyebrow">
          SEGUIMIENTO · EXPEDIENTE
        </p>

        <h1>Revisión del reporte</h1>

        <p>
          Verifica los datos y consulta su resultado
          preliminar antes de emitir una resolución.
        </p>
      </div>

      <button
        type="button"
        class="back-button"
        @click="volver"
      >
        Volver a Seguimiento
      </button>
    </header>

    <p
      v-if="cargando && !reporte"
      role="status"
      class="message"
    >
      Cargando expediente…
    </p>

    <p
      v-else-if="error && !reporte"
      role="alert"
      class="message error"
    >
      {{ error }}
    </p>

    <template v-else-if="reporte">
      <!-- ====================================
           INFORMACIÓN DEL REPORTE
           ==================================== -->

      <section class="panel">
        <div class="panel-heading">
          <div>
            <p class="eyebrow">
              {{ reporte.indicadorClave }}
            </p>

            <h2>
              {{ reporte.indicadorNombre }}
            </h2>
          </div>

          <span
            class="status"
            :class="reporte.estado"
          >
            {{
              reporte.estado === 'enviado'
                ? 'En revisión'
                : reporte.estado === 'aprobado'
                  ? 'Aprobado'
                  : 'Observado'
            }}
          </span>
        </div>

        <dl class="metadata">
          <div>
            <dt>Folio</dt>
            <dd>{{ reporte.id }}</dd>
          </div>

          <div>
            <dt>Dependencia</dt>
            <dd>
              {{ reporte.dependenciaNombre }}
            </dd>
          </div>

          <div>
            <dt>Período</dt>
            <dd>
              {{ reporte.periodoInicio }}
            </dd>
          </div>

          <div>
            <dt>Enviado</dt>

            <dd>
              {{
                new Intl.DateTimeFormat('es-MX', {
                  dateStyle: 'medium',
                  timeStyle: 'short',
                  timeZone: 'America/Mexico_City'
                }).format(
                  new Date(reporte.creadoEn)
                )
              }}
            </dd>
          </div>
        </dl>
      </section>

      <!-- ====================================
           VALORES CAPTURADOS
           ==================================== -->

      <section class="panel">
        <p class="eyebrow">
          DATOS DE CAPTURA
        </p>

        <h2>Valores reportados</h2>

        <div class="table-wrapper">
          <ListaPaginada :elementos="Object.entries(reporte.valores)" v-slot="{ filas }"><table>
            <thead>
              <tr>
                <th>Identificador de variable</th>
                <th>Valor declarado</th>
              </tr>
            </thead>

            <tbody>
              <tr
                v-for="[variableId, valor] in filas"
                :key="variableId"
              >
                <td>{{ variableId }}</td>

                <td class="value">
                  {{ valor }}
                </td>
              </tr>
            </tbody>
          </table></ListaPaginada>
        </div>

        <h3>Observaciones de Captura</h3>

        <p class="notes">
          {{
            reporte.observaciones ||
            'Sin observaciones adicionales.'
          }}
        </p>
      </section>

      <section class="panel" aria-labelledby="titulo-revisiones">
        <h2 id="titulo-revisiones">Observaciones de Revisión</h2>
        <p v-if="reporte.motivoRevision" class="notes">{{ reporte.motivoRevision }}</p>
        <p v-else class="help-text">Sin comentario vigente de Revisión. Consulta el historial para ver decisiones anteriores a un reenvío.</p>
        <HistorialRevisiones :reporte-id="reporte.id" :version="reporte.version" />
      </section>

      <!-- ====================================
           SEMAFORIZACIÓN PRELIMINAR
           ==================================== -->

      <section
        v-if="reporte.estado === 'enviado'"
        class="panel"
        aria-labelledby="titulo-preliminar"
      >
        <p class="eyebrow">
          EVALUACIÓN AUTOMÁTICA
        </p>

        <div class="evaluation-heading">
          <div>
            <h2 id="titulo-preliminar">
              Resultado preliminar
            </h2>

            <p class="help-text">
              Cálculo basado en los datos enviados
              por Captura y en la metodología
              configurada para este indicador.
            </p>
          </div>

          <span class="unofficial-label">
            No oficial
          </span>
        </div>

        <p
          v-if="cargandoCalculo"
          class="message"
          role="status"
        >
          Calculando resultado preliminar…
        </p>

        <div
          v-else-if="errorCalculo"
          class="message error"
          role="alert"
        >
          <strong>
            No se pudo obtener la simulación.
          </strong>

          <p>{{ errorCalculo }}</p>

          <button
            type="button"
            class="retry-button"
            :disabled="procesando"
            @click="cargarPrevisualizacion(reporteId)"
          >
            Reintentar cálculo
          </button>
        </div>

        <template
          v-else-if="
            previsualizacion &&
            calculoDisponible
          "
        >
          <div class="evaluation-result">
            <div>
              <p class="result-label">
                Valor calculado
              </p>

              <strong class="result-value">
                {{
                  formatearValor(
                    previsualizacion.valor
                  )
                }}
                <span
                  v-if="
                    previsualizacion.valor !== null && previsualizacion.unidadResultado
                  "
                  class="result-unit"
                >
                  {{ previsualizacion.unidadResultado }}
                </span>
              </strong>
            </div>

            <div
              class="semaphore-result"
              :class="
                previsualizacion.semaforo ||
                'sin-clasificacion'
              "
            >
              <span
                class="semaphore-dot"
                aria-hidden="true"
              />

              <div>
                <span class="result-label">
                  Semáforo probable
                </span>

                <strong>
                  {{
                    nombreColor(
                      previsualizacion.semaforo
                    )
                  }}
                </strong>
              </div>
            </div>
          </div>

          <p
            v-if="previsualizacion.motivo"
            class="help-text"
          >
            {{ previsualizacion.motivo }}
          </p>

          <p class="preview-warning">
            Este resultado es una simulación
            de apoyo a Seguimiento.
            No representa una aprobación,
            no modifica la captura y
            no se publica oficialmente.
          </p>
        </template>

        <div
          v-else-if="
            previsualizacion &&
            faltanVariables
          "
          class="pending-calculation"
        >
          <h3>
            Cálculo preliminar incompleto
          </h3>

          <p>
            {{ previsualizacion.motivo }}
          </p>

          <p
            v-if="
              previsualizacion.variablesFaltantes.length
            "
          >
            Variables pendientes:
            {{
              previsualizacion.variablesFaltantes.join(', ')
            }}
          </p>

          <p class="help-text">
            Se requieren los valores de otras
            dependencias o reportes aprobados
            del mismo período.
          </p>
        </div>

        <div
          v-else-if="previsualizacion"
          class="pending-calculation"
        >
          <h3>
            Simulación no disponible
          </h3>

          <p>
            {{
              previsualizacion.motivo ||
              'No es posible calcular el resultado con la metodología actual.'
            }}
          </p>
        </div>

        <p
          v-else
          class="help-text"
        >
          Todavía no se ha recibido
          una previsualización.
        </p>
      </section>

      <!-- ====================================
           SEMAFORIZACIÓN OFICIAL
           ==================================== -->

      <section
        v-if="reporte.estado === 'aprobado'"
        class="panel"
        aria-labelledby="titulo-oficial"
      >
        <p class="eyebrow">
          RESULTADO DEL INDICADOR
        </p>

        <h2 id="titulo-oficial">
          Semaforización oficial
        </h2>

        <p
          v-if="cargandoOficial"
          class="message"
          role="status"
        >
          Consultando resultado oficial…
        </p>

        <div
          v-else-if="errorOficial"
          class="message error"
          role="alert"
        >
          <p>
            No se pudo consultar el resultado oficial.
          </p>

          <p>
            {{ errorOficial }}
          </p>
        </div>

        <template v-else-if="resultadoOficial">
          <div class="evaluation-result">
            <div>
              <p class="result-label">
                Valor oficial
              </p>

              <strong class="result-value">
                {{
                  formatearValor(
                    resultadoOficial.valor
                  )
                }}
                <span
                  v-if="resultadoOficial.valor !== null && resultadoOficial.unidadResultado"
                  class="result-unit"
                >
                  {{ resultadoOficial.unidadResultado }}
                </span>
              </strong>
            </div>

            <div
              class="semaphore-result"
              :class="
                resultadoOficial.semaforo ||
                'sin-clasificacion'
              "
            >
              <span
                class="semaphore-dot"
                aria-hidden="true"
              />

              <div>
                <span class="result-label">
                  Semáforo oficial
                </span>

                <strong>
                  {{
                    nombreColor(
                      resultadoOficial.semaforo
                    )
                  }}
                </strong>
              </div>
            </div>
          </div>

          <p
            v-if="resultadoOficial.motivo"
            class="help-text"
          >
            {{ resultadoOficial.motivo }}
          </p>

          <p class="official-note">
            Resultado registrado por el sistema
            después de la aprobación de Seguimiento.
          </p>

          <p class="help-text">
            Metodología versión
            {{ resultadoOficial.metodologiaVersion }}.
          </p>
        </template>

        <div
          v-else
          class="pending-calculation"
        >
          <h3>
            Resultado oficial pendiente
          </h3>

          <p>
            El reporte está aprobado, pero
            todavía no se encontró un resultado
            oficial publicado para este indicador
            y período.
          </p>

          <p class="help-text">
            Puede haber variables pendientes de
            aprobación o un problema en el proceso
            de generación del resultado oficial.
          </p>

          <button
            type="button"
            class="retry-button"
            :disabled="cargandoOficial"
            @click="
              cargarResultadoOficial(
                reporte.indicadorId,
                reporte.periodoInicio,
                reporteId
              )
            "
          >
            Actualizar resultado
          </button>
        </div>
      </section>

      <!-- ====================================
           RESOLUCIÓN DE SEGUIMIENTO
           ==================================== -->

      <section class="panel">
        <p class="eyebrow">
          RESOLUCIÓN
        </p>

        <h2>Revisar reporte</h2><p v-if="reporte.calendarioPrueba" class="help-text" role="status">Indicador de prueba. Fecha compartida: {{ reporte.calendarioPrueba.fechaActual }}. Alta: {{ reporte.calendarioPrueba.fechaAlta }}.</p>

        <p class="help-text">
          Validar comprueba y aprueba todas las aportaciones del indicador y periodo en una sola operación, en cuanto estén completas, sin esperar al cierre.
          El resultado oficial se calcula cuando
          todas las variables necesarias para
          el período están aprobadas.
        </p>

        <p v-if="reporte.estado === 'enviado' && !reporte.puedeAprobar" role="status">La aprobación queda bloqueada si el periodo aún no inicia o el contexto no está habilitado.</p>
        <FuentesAutomaticas v-if="previsualizacion?.fuentes" :fuentes="previsualizacion.fuentes" conservadas />
        <ConciliarVariable v-for="v in previsualizacion?.variablesConsolidadas??[]" :key="v.id+':'+v.versionConciliacion" :indicador-id="reporte.indicadorId" :periodo-inicio="reporte.periodoInicio" :variable="v" :versiones-conjunto="previsualizacion!.versionesConjunto" :conciliacion="previsualizacion?.conciliaciones?.find(c=>c.variableId===v.id)" :disabled="!puedeRevisar||!reporte.puedeAprobar||cargandoCalculo||procesando" @actualizar="cargarPrevisualizacion(reporteId)" />
        <section v-if="previsualizacion?.aportaciones?.length" aria-label="Aportaciones para la validación conjunta">
          <h3>Conjunto que se validará</h3>
          <article v-for="r in previsualizacion.aportaciones" :key="r.id" class="notes">
            <h4>{{ r.dependenciaNombre }} · versión {{ r.version }} · {{ r.estado }}</h4>
            <p v-if="r.observaciones">Observaciones del envío: {{ r.observaciones }}</p>
            <dl><div v-for="v in r.variables" :key="v.id"><dt>{{ v.codigo }} — {{ v.descripcion }} ({{ v.unidadMedida }})</dt><dd>{{ r.valores[v.id] }}</dd></div></dl>
          </article>
        </section>
        <label v-if="puedeRevisar">
          Comentario de Revisión para Captura

          <textarea
            v-model="motivo"
            rows="4"
            maxlength="2000"
            placeholder="Explica qué debe corregirse. Obligatorio al devolver el reporte."
            :disabled="procesando"
          />
        </label>

        <p
          v-if="error"
          role="alert"
          class="message error"
        >
          {{ error }}
        </p>

        <p
          v-if="mensaje"
          role="status"
          class="message success"
        >
          {{ mensaje }}
        </p>

        <div
          v-if="puedeRevisar"
          class="actions"
        >
          <button
            type="button"
            class="observe"
            :disabled="procesando"
            @click="revisar('observar')"
          >
            Enviar observación a Captura
          </button>

          <button
            type="button"
            class="approve"
            :disabled="procesando || !puedeAprobar"
            @click="revisar('aprobar')"
          >
            {{
              procesando
                ? 'Procesando…'
                : 'Validar conjunto y publicar'
            }}
          </button>
        </div>

        <p
          v-else
          class="help-text"
        >
          Este reporte ya tiene una resolución
          y no puede volver a aprobarse
          desde esta pantalla.
        </p>
      </section>
    </template>
  </div>
</template>

<style scoped>
.detail-page {
  max-width: 1200px;
  margin: 0 auto;
  color: #292d34;
}

.page-header,
.panel-heading {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 18px;
}

.page-header {
  margin-bottom: 25px;
}

.eyebrow {
  color: #946b32;
  font-size: 11px;
  font-weight: 800;
  letter-spacing: .12em;
}

h1,
h2 {
  font-family: Georgia, serif;
  color: #431c2a;
  font-weight: 500;
}

h1 {
  font-size: clamp(29px, 4vw, 40px);
  margin: 6px 0;
}

h2 {
  font-size: 23px;
  margin: 5px 0 18px;
}

h3 {
  font-size: 15px;
  margin-top: 25px;
}

.page-header p,
.help-text,
.notes {
  color: #6d7580;
  line-height: 1.7;
}

.panel {
  margin-bottom: 18px;
  padding: 26px;
  border: 1px solid #e8e4dd;
  border-radius: 14px;
  background: #fff;
  box-shadow: 0 5px 20px #431c2a05;
}

.metadata {
  display: grid;
  grid-template-columns: repeat(
    2,
    minmax(0, 1fr)
  );
  gap: 20px;
}

.metadata dt {
  color: #737983;
  font-size: 12px;
}

.metadata dd {
  margin: 5px 0 0;
  font-size: 14px;
  font-weight: 700;
  overflow-wrap: anywhere;
}

.status {
  padding: 7px 11px;
  border-radius: 18px;
  font-size: 12px;
  font-weight: 700;
}

.status.enviado {
  background: #fff4dc;
  color: #93691d;
}

.status.aprobado {
  background: #e6f5eb;
  color: #267449;
}

.status.observado {
  background: #fcebef;
  color: #ac3249;
}

.table-wrapper {
  overflow-x: auto;
}

table {
  width: 100%;
  border-collapse: collapse;
}

th,
td {
  padding: 14px;
  border-bottom: 1px solid #ece8e3;
  text-align: left;
  font-size: 13px;
}

.value {
  font-weight: 800;
  color: #70273b;
}

label {
  display: grid;
  gap: 10px;
  margin-top: 18px;
  font-size: 13px;
  font-weight: 700;
}

textarea {
  box-sizing: border-box;
  width: 100%;
  padding: 12px;
  border: 1px solid #d6dce2;
  border-radius: 9px;
  font: inherit;
}

.actions {
  display: flex;
  justify-content: flex-end;
  gap: 12px;
  margin-top: 20px;
}

button {
  padding: 11px 16px;
  border-radius: 9px;
  font-weight: 800;
  cursor: pointer;
}

button:disabled {
  opacity: .55;
  cursor: not-allowed;
}

.back-button,
.observe,
.retry-button {
  border: 1px solid #c69a4b;
  background: #fff;
  color: #87632f;
}

.approve {
  border: 1px solid #70273b;
  background: #70273b;
  color: #fff;
}

.message {
  padding: 13px 16px;
  border-radius: 9px;
  background: #f7f7f7;
}

.message.error,
.error {
  background: #fcebef;
  color: #ac3249;
}

.message.success,
.success {
  background: #e8f5ed;
  color: #267449;
}

/* ======================================
   PREVISUALIZACIÓN Y RESULTADOS
   ====================================== */

.evaluation-heading {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 20px;
}

.unofficial-label {
  padding: 7px 12px;
  border: 1px solid #c69a4b;
  border-radius: 20px;
  color: #87632f;
  background: #fffaf0;
  font-size: 12px;
  font-weight: 800;
  white-space: nowrap;
}

.evaluation-result {
  display: grid;
  grid-template-columns:
    repeat(2, minmax(0, 1fr));
  align-items: center;
  gap: 20px;
  margin: 22px 0;
  padding: 22px;
  border: 1px solid #eee8e1;
  border-radius: 12px;
  background: #fbfaf8;
}

.result-label {
  margin: 0 0 8px;
  color: #6d7580;
  font-size: 12px;
  font-weight: 700;
}

.result-value {
  display: block;
  color: #431c2a;
  font-family: Georgia, serif;
  font-size: clamp(28px, 4vw, 42px);
  font-weight: 600;
  overflow-wrap: anywhere;
}

.result-unit {
  margin-left: 5px;
  font-family: inherit;
  font-size: 20px;
}

.semaphore-result {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 16px;
  border: 1px solid #e8e4dd;
  border-radius: 12px;
  background: #fff;
}

.semaphore-result strong {
  display: block;
  font-size: 19px;
  color: #333;
}

.semaphore-dot {
  width: 22px;
  height: 22px;
  border-radius: 50%;
  flex-shrink: 0;
  background: #999;
  box-shadow: 0 0 0 5px #99999918;
}

.semaphore-result.verde .semaphore-dot {
  background: #27965b;
  box-shadow: 0 0 0 5px #27965b18;
}

.semaphore-result.amarillo .semaphore-dot {
  background: #d9a52c;
  box-shadow: 0 0 0 5px #d9a52c1c;
}

.semaphore-result.rojo .semaphore-dot {
  background: #cb4141;
  box-shadow: 0 0 0 5px #cb41411c;
}

.preview-warning {
  margin: 18px 0 0;
  padding: 12px 16px;
  border-left: 3px solid #c69a4b;
  background: #fffaf0;
  color: #765f39;
  font-size: 13px;
  line-height: 1.65;
}

.official-note {
  margin: 18px 0 0;
  padding: 12px 16px;
  border-left: 3px solid #27965b;
  background: #f2faf5;
  color: #267449;
  font-size: 13px;
  line-height: 1.65;
}

.pending-calculation {
  margin-top: 18px;
  padding: 18px;
  border: 1px solid #ebe2d2;
  border-radius: 10px;
  background: #fcfaf6;
}

.pending-calculation h3 {
  margin-top: 0;
  color: #70273b;
}

.pending-calculation p {
  line-height: 1.65;
}

.retry-button {
  margin-top: 12px;
}

@media (max-width: 700px) {
  .page-header,
  .panel-heading,
  .actions,
  .evaluation-heading {
    flex-direction: column;
  }

  .metadata,
  .evaluation-result {
    grid-template-columns: 1fr;
  }

  .panel {
    padding: 17px;
  }

  .evaluation-result {
    padding: 16px;
  }
}
</style>
