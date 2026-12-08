
<script setup lang="ts">
import { computed, onMounted, onUnmounted, reactive, ref, watch } from 'vue';
import axios from 'axios';
import api from '../../core/api';
import { useAuthStore } from '../../store/auth.store';
import FuentesAutomaticas from '../../components/FuentesAutomaticas.vue';
import EvidenciasVariable from '../../components/EvidenciasVariable.vue';
import type { FuentesLectura } from '../../core/fuentes.types';
interface VariableAsignada {
    id: string;
    codigo: string;
    descripcion: string;
    unidadMedida: string;
    tipoDato: 'entero' | 'decimal';
    consolidacion?:'suma'|'rectificacion';modoAcumulacion?:'dato_periodo'|'total_acumulado';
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
interface MiReporte {
    evidencias?:Record<string,string>;
    id: string;
    indicadorId: string;
    indicadorClave: string;
    indicadorNombre: string;
    dependenciaId: string;
    periodoInicio: string;
    estado: 'enviado' | 'observado' | 'aprobado';
    version: number;
    valores: Record<string, string>;
    observaciones: string;
    motivoRevision: string | null;
    puedeCorregir: boolean;
    variables: VariableAsignada[];
    fuentes?: FuentesLectura | null;
}
interface Pagina {
    fechaServidor: string;
    reportes: MiReporte[];
    siguienteCursor: string | null;
}
interface EstadoEnvio {
    enviando: boolean;
    enviado: boolean;
    error: string;
    mensaje: string;
}
const auth = useAuthStore(), bandeja = ref<BandejaCaptura | null>(null), cargando = ref(true), error = ref('');
const busqueda = ref(''), agrupacion = ref(''), reportesComprobados = ref(false);
const misReportes = ref<MiReporte[]>([]), historial = ref<MiReporte[]>([]), cursor = ref<string | null>(null), cargandoHistorial = ref(false), errorHistorial = ref('');
const valores = reactive<Record<string, string>>({}), observaciones = reactive<Record<string, string>>({});
const evidencias=reactive<Record<string,string>>({});
const versiones = reactive<Record<string, number>>({}), estados = reactive<Record<string, EstadoEnvio>>({});
const fuentes = reactive<Record<string, { datos: FuentesLectura | null; conservadas: boolean; cargando: boolean; error: string }>>({});
const identidad = computed(() => [auth.user?.id, auth.user?.rol, auth.user?.dependencia_id].join(':'));
const agrupaciones = computed(() => [...new Set(bandeja.value?.indicadores.map(i => i.agrupacion) ?? [])]);
const indicadores = computed(() => {
    const t = busqueda.value.trim().toLocaleLowerCase('es');
    return (bandeja.value?.indicadores ?? []).filter(i => (!agrupacion.value || i.agrupacion === agrupacion.value) && (!t || [i.clave, i.nombre, i.familia, ...i.variables.flatMap(v => [v.codigo, v.descripcion])].some(x => x.toLocaleLowerCase('es').includes(t))));
});
const totalVariables = computed(() => bandeja.value?.indicadores.reduce((n, i) => n + i.variables.length, 0) ?? 0);
let solicitud = 0, generacion = 0, solicitudHistorial = 0;
let controlador: AbortController | undefined;
const periodo = (id: string) => bandeja.value?.indicadores.find(i => i.id === id)?.periodoActual.inicio ?? '';
const claveFormulario = (id: string) => id + ':' + periodo(id);
const claveValor = (id: string, variable: string) => claveFormulario(id) + ':' + variable;
const reporteActual = (id: string) => misReportes.value.find(r => r.indicadorId === id && r.periodoInicio === periodo(id));
const estado = (id: string): EstadoEnvio => estados[id] ?? { enviando: false, enviado: false, error: '', mensaje: '' };
const formatearFecha = (f: string) => f.split('-').reverse().join('/');
function puedeCapturar(i: IndicadorAsignado) {
    const r = reporteActual(i.id), hoy = bandeja.value?.fechaServidor;
    return reportesComprobados.value && !!hoy && i.activo && i.primerPeriodo !== null && i.periodoActual.inicio >= i.primerPeriodo
        && hoy >= i.periodoActual.inicio && hoy <= i.periodoActual.fin
        && (!r || (r.estado === 'observado' && r.puedeCorregir && versiones[claveFormulario(i.id)] === r.version));
}
function detalleError(e: unknown) { return axios.isAxiosError(e) && typeof e.response?.data?.detail === 'string' ? e.response.data.detail : 'No se pudo completar la solicitud.'; }
function limpiarFormulario() { generacion++; for (const map of [valores, observaciones, versiones, estados, fuentes,evidencias])
    for (const k of Object.keys(map))
        delete map[k]; }
function recuperarReporte(id: string) {
    const r = reporteActual(id);
    if (!r)
        return;
    for (const [variable, valor] of Object.entries(r.valores))
        valores[claveValor(id, variable)] = valor;
    observaciones[claveFormulario(id)] = r.observaciones;
    versiones[claveFormulario(id)] = r.version;
}
async function cargarFuentes(i: IndicadorAsignado) {
    const sesion = identidad.value, versionFormulario = generacion, key = claveFormulario(i.id);
    if (!auth.isCapturista || !reportesComprobados.value || fuentes[key]?.cargando) return;
    fuentes[key] = { datos: null, conservadas: false, cargando: true, error: '' };
    try {
        const { data } = await api.get<FuentesLectura & { indicadorId: string; periodoInicio: string; conservadas: boolean }>(
            `/operacion/indicadores/${encodeURIComponent(i.id)}/periodos/${encodeURIComponent(i.periodoActual.inicio)}/fuentes`);
        if (sesion !== identidad.value || versionFormulario !== generacion || key !== claveFormulario(i.id)) return;
        if (data.indicadorId !== i.id || data.periodoInicio !== i.periodoActual.inicio || !Array.isArray(data.referencias)
            || !Array.isArray(data.antecedentes) || !Array.isArray(data.historial)) throw new Error('Fuentes de otro periodo o respuesta incompleta');
        fuentes[key] = { datos: data, conservadas: data.conservadas, cargando: false, error: '' };
    } catch (e) {
        if (sesion === identidad.value && versionFormulario === generacion && key === claveFormulario(i.id))
            fuentes[key] = { datos: null, conservadas: false, cargando: false, error: axios.isAxiosError(e) ? e.response?.data?.detail || 'No se pudieron consultar las fuentes.' : 'No se pudieron comprobar las fuentes del periodo.' };
    }
}
async function cargarBandeja() {
    const actual = ++solicitud, sesion = identidad.value;
    controlador?.abort();
    controlador = new AbortController();
    error.value = '';
    cargando.value = auth.isCapturista;
    reportesComprobados.value = false;
    if (!auth.isCapturista) {
        bandeja.value = null;
        misReportes.value = [];
        historial.value = [];
        limpiarFormulario();
        return;
    }
    try {
        const [asignadas, propios] = await Promise.all([api.get<BandejaCaptura>('/captura/indicadores', { signal: controlador.signal }),
            api.get<Pagina>('/operacion/reportes', { params: { periodo: 'actual' }, signal: controlador.signal })]);
        if (actual !== solicitud || sesion !== identidad.value)
            return;
        if (!Array.isArray(asignadas.data.indicadores) || !Array.isArray(propios.data.reportes)
            || asignadas.data.fechaServidor !== propios.data.fechaServidor || asignadas.data.dependencia.id !== auth.user?.dependencia_id
            || propios.data.reportes.some(r => r.dependenciaId !== asignadas.data.dependencia.id))
            throw new Error('Contexto de captura no comprobado.');
        bandeja.value = asignadas.data;
        misReportes.value = propios.data.reportes;
        reportesComprobados.value = true;
        for (const i of bandeja.value.indicadores) {
            const r = reporteActual(i.id), key = claveFormulario(i.id), prev = estado(i.id);
            if (versiones[key] === undefined) {
                versiones[key] = r?.version ?? 0;
                for (const v of i.variables)
                    if (valores[claveValor(i.id, v.id)] === undefined)
                        valores[claveValor(i.id, v.id)] = r?.valores[v.id] ?? '';
                observaciones[key] ??= r?.observaciones ?? '';
            }
            estados[i.id] = { ...prev, enviado: !!r && r.estado !== 'observado' };
        }
    }
    catch (e) {
        if (actual === solicitud && sesion === identidad.value && !axios.isCancel(e)) {
            error.value = detalleError(e);
            bandeja.value = null;
            misReportes.value = [];
        }
    }
    finally {
        if (actual === solicitud) {
            cargando.value = false;
            if (sesion !== identidad.value) {
                bandeja.value = null;
                misReportes.value = [];
                historial.value = [];
                reportesComprobados.value = false;
                limpiarFormulario();
            }
        }
    }
}
async function cargarHistorial(mas = false) {
    if (cargandoHistorial.value || !auth.isCapturista)
        return;
    const actual = ++solicitudHistorial, sesion = identidad.value;
    cargandoHistorial.value = true;
    errorHistorial.value = '';
    try {
        const { data } = await api.get<Pagina>('/operacion/reportes', { params: { periodo: 'anteriores', cursor: mas ? cursor.value ?? undefined : undefined } });
        if (sesion !== identidad.value || actual !== solicitudHistorial)
            return;
        if (!Array.isArray(data.reportes) || data.reportes.some(r => r.dependenciaId !== auth.user?.dependencia_id))
            throw new Error('Histórico no comprobado.');
        historial.value = mas ? [...historial.value, ...data.reportes.filter(r => !historial.value.some(x => x.id === r.id))] : data.reportes;
        cursor.value = data.siguienteCursor;
    }
    catch (e) {
        if (sesion === identidad.value && actual === solicitudHistorial)
            errorHistorial.value = detalleError(e);
    }
    finally {
        if (actual === solicitudHistorial)
            cargandoHistorial.value = false;
    }
}
async function enviarReporte(i: IndicadorAsignado) {
    if (!auth.isCapturista || !puedeCapturar(i) || estado(i.id).enviando || estado(i.id).enviado)
        return;
    const datos: Record<string, string> = {};
    for (const v of i.variables) {
        const value = (valores[claveValor(i.id, v.id)] ?? '').trim();
        if (!/^-?(?:0|[1-9]\d*)(?:\.\d+)?$/.test(value) || value.length > 34 || value.replace(/[-.]/g, '').length > 32
            || (v.tipoDato === 'entero' && !/^-?(?:0|[1-9]\d*)$/.test(value))) {
            estados[i.id] = { enviando: false, enviado: false, error: 'Revisa el valor de ' + v.codigo + '.', mensaje: '' };
            return;
        }
        datos[v.id] = value;
    }
    const sesion = identidad.value, versionFormulario = generacion, key = claveFormulario(i.id);
    estados[i.id] = { enviando: true, enviado: false, error: '', mensaje: '' };
    try {
        const { data } = await api.post<MiReporte & {
            mensaje: string;
        }>('/operacion/reportes', { indicadorId: i.id, periodoInicio: i.periodoActual.inicio,
            version: versiones[key] ?? 0, valores: datos, observaciones: observaciones[key] ?? '',evidencias:Object.fromEntries(i.variables.filter(v=>v.consolidacion==='rectificacion').map(v=>[v.id,evidencias[claveValor(i.id,v.id)]??''])) });
        if (sesion !== identidad.value || versionFormulario !== generacion || key !== claveFormulario(i.id))
            return;
        if (data.indicadorId !== i.id || data.dependenciaId !== auth.user?.dependencia_id || data.periodoInicio !== i.periodoActual.inicio)
            throw new Error('Envío no comprobado.');
        misReportes.value = [...misReportes.value.filter(r => r.id !== data.id), data];
        versiones[key] = data.version;
        estados[i.id] = { enviando: false, enviado: true, error: '', mensaje: data.mensaje };
    }
    catch (e) {
        if (sesion === identidad.value && versionFormulario === generacion && key === claveFormulario(i.id))
            estados[i.id] = { enviando: false, enviado: false, error: detalleError(e), mensaje: '' };
    }
}
watch(identidad, () => {
    limpiarFormulario();
    bandeja.value = null;
    misReportes.value = [];
    historial.value = [];
    cursor.value = null;
    ++solicitudHistorial;
    cargandoHistorial.value = false;
    busqueda.value = '';
    agrupacion.value = '';
    void cargarBandeja();
}, { flush: 'sync' });
onMounted(() => { void cargarBandeja(); window.addEventListener('focus', cargarBandeja); });
onUnmounted(() => { ++solicitud; ++solicitudHistorial; controlador?.abort(); limpiarFormulario(); window.removeEventListener('focus', cargarBandeja); });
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

        <section class="panel" aria-label="Mis envíos">
          <h2>Mis envíos</h2>
          <article v-for="r in [...misReportes, ...historial]" :key="r.id" class="indicator-card">
            <h3>{{ r.indicadorClave }} · {{ r.indicadorNombre }}</h3>
            <p>{{ r.periodoInicio }} · {{ r.estado }} · versión {{ r.version }}</p>
            <p v-if="r.observaciones">Observaciones del envío: {{ r.observaciones }}</p>
            <p v-if="r.motivoRevision" role="status">Motivo de la observación: {{ r.motivoRevision }}</p>
            <dl><div v-for="v in r.variables" :key="v.id"><dt>{{ v.codigo }} — {{ v.descripcion }} ({{ v.unidadMedida }})</dt><dd>{{ r.valores[v.id] }}</dd></div></dl>
            <p v-if="r.estado === 'observado' && !r.puedeCorregir">Corrección bloqueada. El plazo venció o el contexto no está habilitado; la autorización posterior al cierre sigue pendiente.</p>
          </article>
          <p v-if="errorHistorial" role="alert">{{ errorHistorial }}</p>
          <button class="btn-secundario" type="button" :disabled="cargandoHistorial" @click="cargarHistorial(false)">Consultar envíos anteriores</button>
          <button v-if="cursor" class="btn-secundario" type="button" :disabled="cargandoHistorial" @click="cargarHistorial(true)">Cargar más envíos anteriores</button>
        </section>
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

            <dl v-if="!puedeCapturar(indicador)" class="indicator-details">
              <div v-for="v in indicador.variables" :key="v.id">
                <dt>{{ v.codigo }} — {{ v.descripcion }}</dt>
                <dd>{{ v.unidadMedida }} · {{ v.tipoDato === 'entero' ? 'Entero' : 'Decimal' }}</dd>
              </div>
            </dl>
            <button v-if="reporteActual(indicador.id)?.estado === 'observado' && reporteActual(indicador.id)?.puedeCorregir"
              type="button" class="btn-secundario" @click="recuperarReporte(indicador.id)">
              Descartar cambios y cargar el envío observado
            </button>
            <form
              v-if="puedeCapturar(indicador)"
              class="capture-form"
              @submit.prevent="enviarReporte(indicador)"
            >
              <p v-if="reporteActual(indicador.id)" class="notes" role="status">
                Estado: {{ reporteActual(indicador.id)?.estado }} · versión {{ reporteActual(indicador.id)?.version }}.
                {{ reporteActual(indicador.id)?.motivoRevision }}
              </p>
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
                  {{ variable.modoAcumulacion==='total_acumulado'?'Total ya acumulado en el bloque':'Valor del período' }}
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
                <EvidenciasVariable v-if="variable.consolidacion==='rectificacion'" :key="claveValor(indicador.id,variable.id)" :indicador-id="indicador.id" :periodo-inicio="indicador.periodoActual.inicio" :variable-id="variable.id" :seleccion-inicial="reporteActual(indicador.id)?.evidencias?.[variable.id]" :disabled="estado(indicador.id).enviando||estado(indicador.id).enviado" @seleccionar="evidencias[claveValor(indicador.id,variable.id)]=$event" />
              </div>

              <label class="observations-field">
                Observaciones
                <textarea
                  v-model="observaciones[claveFormulario(indicador.id)]"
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
            <p v-if="estado(indicador.id).mensaje" class="success" role="status">{{ estado(indicador.id).mensaje }}</p>

            <p class="scope-note">
              Solo se muestran las variables de tu dependencia.
              Los valores no se consideran aprobados hasta
              que Seguimiento resuelva el reporte.
            </p>
            <button type="button" class="btn-secundario" :disabled="!reportesComprobados || !indicador.activo || !indicador.primerPeriodo || indicador.periodoActual.inicio < indicador.primerPeriodo || fuentes[claveFormulario(indicador.id)]?.cargando" @click="cargarFuentes(indicador)">
              {{ fuentes[claveFormulario(indicador.id)]?.cargando ? 'Consultando fuentes…' : 'Consultar fuentes automáticas' }}
            </button>
            <p v-if="fuentes[claveFormulario(indicador.id)]?.error" role="alert">{{ fuentes[claveFormulario(indicador.id)]?.error }}</p>
            <FuentesAutomaticas v-if="reporteActual(indicador.id)?.fuentes || fuentes[claveFormulario(indicador.id)]?.datos"
              :fuentes="(reporteActual(indicador.id)?.fuentes || fuentes[claveFormulario(indicador.id)]?.datos)!"
              :conservadas="!!reporteActual(indicador.id)?.fuentes || fuentes[claveFormulario(indicador.id)]?.conservadas" />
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

.variable-row > .evidencia {grid-column:1/-1;}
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
