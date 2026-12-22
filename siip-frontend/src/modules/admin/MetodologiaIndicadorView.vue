<script setup lang="ts">
import axios from 'axios';
import { computed, nextTick, onMounted, onUnmounted, reactive, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import api from '../../core/api';
import { enfocarFormulario, useAvisosFormulario } from '../../core/avisosFormulario';
import { useAuthStore } from '../../store/auth.store';
import { obtenerIndicadorAdmin, type IndicadorAdmin } from './data/admin.store';

type TipoCalculo = 'porcentaje_parte_total' | 'cociente' | 'variacion' | 'complemento' | 'crecimiento_real' | 'directo' | 'suma';
type TipoSemaforo = 'bandas_ascendentes' | 'bandas_descendentes' | 'porcentaje_meta' | 'tendencia_meta' | 'comparacion_anterior';
interface Origen { origen: 'periodica' | 'historica' | 'referencia'; variableId?: string; periodo?: 'periodo_anterior' | 'mismo_periodo_anio_anterior'; clave?: string; }
interface Variable { id: string; codigo: string; descripcion: string; unidadMedida: string; tipoDato: string; dependenciaId: string | null; dependenciaNombre: string | null; dependenciaActiva: boolean | null; }
interface Referencia {id:string;clave:string;nombre:string;unidadMedida:string;}
interface ReglaConfigurable {
  tipo: 'configurable';
  acumulacion?:{meses:number;inicioBloque:string};
  calculo: { tipo: TipoCalculo; factor?: string; sumandos?: Origen[]; [campo: string]: unknown; };
  semaforo: { tipo: string; sentido?: string; amarillo?: string; verde?: string; incluyeAmarillo?: boolean; incluyeVerde?: boolean; meta?: string | null; incrementoMaximoAmarillo?: string; [campo: string]: unknown; };
}
interface ReglaAnterior { tipo: 'porcentaje_parte_total'; numeradorId: string; denominadorId: string; amarilloDesde: number; verdeDesde: number; }
interface Metodologia { id: string; version: number; regla: ReglaConfigurable | ReglaAnterior;
  contexto: { versionVariables: number; variables: Variable[]; ficha?: { clave: string; algoritmo: string; semaforizacion: string; } }; }
interface Configuracion { indicadorId: string; version: number; metodologias: Metodologia[]; }
interface Resultado { valor: string | null; semaforo: 'verde' | 'amarillo' | 'rojo' | null; motivo: string | null; }
const tiposCalculo: Record<TipoCalculo, { nombre: string; formula: string; campos: string[]; factor?: boolean }> = {
  porcentaje_parte_total: { nombre: 'Porcentaje parte / total', formula: 'N / D × 100 · conteos enteros, 0 ≤ N ≤ D', campos: ['numerador', 'denominador'] },
  cociente: { nombre: 'Cociente o tasa', formula: 'N / D × factor', campos: ['numerador', 'denominador'], factor: true },
  variacion: { nombre: 'Variación entre periodos', formula: '(Actual − anterior) / anterior × factor', campos: ['actual', 'anterior'], factor: true },
  complemento: { nombre: 'Complemento', formula: '(Base − parte) / base × factor', campos: ['base', 'parte'], factor: true },
  crecimiento_real: { nombre: 'Crecimiento real con inflación', formula: '((Actual / anterior) / (1 + inflación / 100) − 1) × 100', campos: ['actual', 'anterior', 'inflacion'] },
  directo: { nombre: 'Valor directo', formula: 'Valor de la variable seleccionada', campos: ['variable'] },
  suma: { nombre: 'Suma de entradas', formula: 'Suma de entradas evaluadas; la acumulación entre periodos se configura por separado', campos: [] },
};
const tiposSemaforo: Record<TipoSemaforo, string> = {
  bandas_ascendentes: 'Bandas: valores altos favorables', bandas_descendentes: 'Bandas: valores bajos favorables',
  porcentaje_meta: 'Porcentaje de cumplimiento de meta', tendencia_meta: 'Tendencia consecutiva o meta', comparacion_anterior: 'Comparación con el resultado anterior',
};
const etiquetas: Record<string, string> = { numerador: 'Numerador', denominador: 'Denominador', actual: 'Valor actual', anterior: 'Valor anterior', base: 'Base', parte: 'Parte', inflacion: 'Inflación (%)', variable: 'Variable' };
const motivos: Record<string, string> = { DENOMINADOR_CERO: 'Denominador cero.', BASE_CERO: 'Antecedente cero.', AJUSTE_INFLACION_CERO: 'Ajuste de inflación igual a cero.',
  HISTORIAL_INSUFICIENTE: 'No hay suficientes antecedentes de prueba.', REGLA_PENDIENTE: 'Secuencia mixta pendiente de conciliación.', META_NO_DEFINIDA: 'Meta pendiente.' };
const auth = useAuthStore(), route = useRoute();
const id = computed(() => String(route.params.id ?? ''));
const endpoint = computed(() => '/administracion/indicadores/' + encodeURIComponent(id.value) + '/metodologia');
const contexto = computed(() => `${id.value}:${auth.user?.id}:${auth.user?.rol}`);
const indicador = ref<IndicadorAdmin | null>(null), variables = ref<Variable[]>([]), versionVariables = ref(0);
const configuracion = ref<Configuracion>({ indicadorId: id.value, version: 0, metodologias: [] });
const tipoCalculo = ref<TipoCalculo | ''>(''), tipoSemaforo = ref<TipoSemaforo | ''>('');
const origenes = reactive<Record<string, Origen>>({}), pruebas = reactive<Record<string, string>>({});
const referencias=ref<Referencia[]>([]),filtrosReferencias=reactive<Record<string,string>>({});
const cargandoReferencias=ref(false),errorReferencias=ref('');
function referenciasFiltradas(campo:string){
  const filtro=(filtrosReferencias[campo]??'').trim().toLocaleUpperCase('es');
  return referencias.value.filter(r=>r.clave.toLocaleUpperCase('es').includes(filtro));
}
const numeroSumandos = ref(2), factor = ref('100'), amarillo = ref(''), verde = ref(''), meta = ref(''), incrementoMaximoAmarillo = ref('');
const incluyeAmarillo = ref(true), incluyeVerde = ref(true), historialTexto = ref('');
const intervaloAcumulacion=ref(''),aniosAcumulacion=ref(1),inicioBloque=ref('');
const esAcumulable=computed(()=>indicador.value?.campos.condicionAcumulacion==='Acumulable');
const cargando = ref(true), guardando = ref(false), simulando = ref(false), cargaCompleta = ref(false);
const error = ref(''), mensaje = ref(''), resultado = ref<Resultado | null>(null);
useAvisosFormulario(error, mensaje);
const enSemaforo = ref(false);
const tituloCalculo = ref<HTMLElement | null>(null);
const tituloSemaforo = ref<HTMLElement | null>(null);
const campos = computed(() => tipoCalculo.value === 'suma'
  ? Array.from({ length: Number.isInteger(numeroSumandos.value) ? Math.min(50, Math.max(2, numeroSumandos.value)) : 2 }, (_, i) => `sumando${i + 1}`)
  : tipoCalculo.value ? tiposCalculo[tipoCalculo.value].campos : []);
const tituloOperando = (campo: string) => etiquetas[campo] ?? campo.replace('sumando', 'Sumando ');
const ultima = computed(() => configuracion.value.metodologias[0]);
const unidadSemaforo = computed(() => tipoSemaforo.value === 'porcentaje_meta' ? '% de cumplimiento de meta' : indicador.value?.campos.unidad || 'unidad del resultado');
const bloqueado = computed(() => !auth.isAdmin || !cargaCompleta.value || cargando.value || guardando.value || simulando.value || !!indicador.value?.activo);
const fuenteVacia = (): Origen => ({ origen: 'periodica', variableId: '', periodo: 'periodo_anterior', clave: '' });
function prepararOperandos() { for (const campo of campos.value) { origenes[campo] ??= fuenteVacia(); pruebas[campo] ??= ''; } }
watch(campos, prepararOperandos, { flush: 'sync' });
function fuente(o: Origen): Origen {
  if (o.origen === 'referencia') return { origen: o.origen, clave: o.clave?.trim() ?? '' };
  if (o.origen === 'historica') return { origen: o.origen, variableId: o.variableId ?? '', periodo: o.periodo ?? 'periodo_anterior' };
  return { origen: o.origen, variableId: o.variableId ?? '' };
}
const regla = computed<ReglaConfigurable | null>(() => {
  if (!tipoCalculo.value || !tipoSemaforo.value) return null;
  const calculo: ReglaConfigurable['calculo'] = { tipo: tipoCalculo.value };
  if (tipoCalculo.value === 'suma') calculo.sumandos = campos.value.map(c => fuente(origenes[c] ?? fuenteVacia()));
  else for (const c of campos.value) calculo[c] = fuente(origenes[c] ?? fuenteVacia());
  if (tiposCalculo[tipoCalculo.value].factor) calculo.factor = factor.value.trim();
  let semaforo: ReglaConfigurable['semaforo'];
  const limites = { amarillo: amarillo.value.trim(), verde: verde.value.trim(), incluyeAmarillo: incluyeAmarillo.value, incluyeVerde: incluyeVerde.value };
  switch (tipoSemaforo.value) {
    case 'bandas_ascendentes': case 'bandas_descendentes': semaforo = { tipo: 'bandas', sentido: tipoSemaforo.value === 'bandas_ascendentes' ? 'ascendente' : 'descendente', ...limites }; break;
    case 'porcentaje_meta': semaforo = { tipo: 'porcentaje_meta', meta: meta.value.trim(), ...limites }; break;
    case 'tendencia_meta': semaforo = { tipo: 'tendencia_meta', meta: meta.value.trim() || null, incrementosVerde: 2, noIncrementosAmarillo: 2, noIncrementosRojo: 3, secuenciasMixtas: 'pendiente' }; break;
    case 'comparacion_anterior': semaforo = { tipo: 'comparacion_anterior', incrementoMaximoAmarillo: incrementoMaximoAmarillo.value.trim(), ceroEsVerde: true }; break;
  }
  return { tipo: 'configurable', calculo, semaforo,...(esAcumulable.value&&intervaloAcumulacion.value?{acumulacion:{meses:intervaloAcumulacion.value==='anios'?aniosAcumulacion.value*12:Number(intervaloAcumulacion.value),inicioBloque:inicioBloque.value}}:{}) };
});
const decimalValido = (v: string) => /^-?(?:0|[1-9]\d*)(?:\.\d+)?$/.test(v) && v.length <= 34 && v.replace(/[-.]/g, '').length <= 32;
const calculoValido = computed(() => {
  if (!tipoCalculo.value || !campos.value.length) return false;
  if (tipoCalculo.value === 'suma' && (!Number.isInteger(numeroSumandos.value) || numeroSumandos.value < 2 || numeroSumandos.value > 50)) return false;
  if (campos.value.some(c => { const o = fuente(origenes[c] ?? fuenteVacia()); return o.origen === 'referencia' ? cargandoReferencias.value || !!errorReferencias.value || !referencias.value.some(r=>r.clave===o.clave) : !variables.value.some(v => v.id === o.variableId); })) return false;
  return !tiposCalculo[tipoCalculo.value].factor || decimalValido(factor.value.trim());
});
const reglaValida = computed(() => {
  if (!regla.value || !calculoValido.value) return false;
  if(esAcumulable.value&&(!regla.value.acumulacion||!inicioBloque.value||(intervaloAcumulacion.value==='anios'&&(!Number.isInteger(aniosAcumulacion.value)||aniosAcumulacion.value<1||aniosAcumulacion.value>100))))return false;
  if ((tipoSemaforo.value.startsWith('bandas_') || tipoSemaforo.value === 'porcentaje_meta') && (!decimalValido(amarillo.value.trim()) || !decimalValido(verde.value.trim()))) return false;
  if (tipoSemaforo.value === 'porcentaje_meta' && !decimalValido(meta.value.trim())) return false;
  if (tipoSemaforo.value === 'tendencia_meta' && meta.value.trim() && !decimalValido(meta.value.trim())) return false;
  return tipoSemaforo.value !== 'comparacion_anterior' || decimalValido(incrementoMaximoAmarillo.value.trim());
});
function normalizar(r: ReglaAnterior | ReglaConfigurable): ReglaConfigurable {
  if (r.tipo === 'configurable') return r;
  return { tipo: 'configurable', calculo: { tipo: 'porcentaje_parte_total', numerador: { origen: 'periodica', variableId: r.numeradorId }, denominador: { origen: 'periodica', variableId: r.denominadorId } },
    semaforo: { tipo: 'bandas', sentido: 'ascendente', amarillo: String(r.amarilloDesde), verde: String(r.verdeDesde), incluyeAmarillo: true, incluyeVerde: true } };
}
function iguales(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false;
  const x = Object.entries(a), y = Object.entries(b);
  return x.length === y.length && x.every(([k, v]) => iguales(v, (b as Record<string, unknown>)[k]));
}
const hayCambios = computed(() => !ultima.value || !iguales(regla.value, normalizar(ultima.value.regla)) || versionVariables.value !== ultima.value.contexto.versionVariables
  || (['clave', 'algoritmo', 'semaforizacion'] as const).some(k => indicador.value?.campos[k] !== ultima.value?.contexto.ficha?.[k]));
const necesitaIntegracion = computed(() => !!regla.value && campos.value.every(c => origenes[c]?.origen !== 'periodica'));
function aplicar(data: Configuracion) {
  configuracion.value = data;
  for (const key of Object.keys(origenes)) delete origenes[key];
  for (const key of Object.keys(pruebas)) delete pruebas[key];
  for (const key of Object.keys(filtrosReferencias)) delete filtrosReferencias[key];
  historialTexto.value = ''; resultado.value = null;
  intervaloAcumulacion.value='';inicioBloque.value='';aniosAcumulacion.value=1;
  const saved = data.metodologias[0];
  if (!saved) { tipoCalculo.value = ''; tipoSemaforo.value = ''; factor.value = '100'; amarillo.value = ''; verde.value = ''; meta.value = ''; incrementoMaximoAmarillo.value = ''; return; }
  const r = normalizar(saved.regla);
  if(r.acumulacion){intervaloAcumulacion.value=r.acumulacion.meses%12===0?'anios':String(r.acumulacion.meses);aniosAcumulacion.value=r.acumulacion.meses/12;inicioBloque.value=r.acumulacion.inicioBloque;}
  tipoCalculo.value = r.calculo.tipo; numeroSumandos.value = r.calculo.sumandos?.length ?? 2;
  prepararOperandos();
  campos.value.forEach((c, i) => { const o = r.calculo.tipo === 'suma' ? r.calculo.sumandos?.[i] : r.calculo[c] as Origen | undefined; origenes[c] = { ...fuenteVacia(), ...o }; });
  factor.value = r.calculo.factor ?? '100';
  const s = r.semaforo;
  tipoSemaforo.value = s.tipo === 'bandas' ? (s.sentido === 'descendente' ? 'bandas_descendentes' : 'bandas_ascendentes') : s.tipo as TipoSemaforo;
  amarillo.value = s.amarillo ?? ''; verde.value = s.verde ?? ''; meta.value = s.meta ?? '';
  incluyeAmarillo.value = s.incluyeAmarillo ?? true; incluyeVerde.value = s.incluyeVerde ?? true;
  incrementoMaximoAmarillo.value = s.incrementoMaximoAmarillo ?? '';
}
function detalle(cause: unknown) { return axios.isAxiosError(cause) ? cause.response?.data?.detail || 'No se pudo completar la solicitud. Tus cambios se conservan.' : cause instanceof Error ? cause.message : 'No se pudo completar la operación.'; }
let solicitud = 0, controlador: AbortController | undefined;
let solicitudReferencias=0;
async function cargarReferencias(){
  const actual=++solicitudReferencias,vista=contexto.value;
  referencias.value=[];errorReferencias.value='';cargandoReferencias.value=auth.isAdmin;
  if(!auth.isAdmin)return;
  try{
    const {data}=await api.get<Referencia[]>('/administracion/variables-fijas',{signal:controlador?.signal});
    if(actual===solicitudReferencias&&vista===contexto.value)referencias.value=data;
  }catch(cause){if(actual===solicitudReferencias&&vista===contexto.value&&!axios.isCancel(cause))errorReferencias.value=detalle(cause);}
  finally{if(actual===solicitudReferencias)cargandoReferencias.value=false;}
}
async function cargar() {
  const actual = ++solicitud, vista = contexto.value;
  controlador?.abort(); controlador = new AbortController();
  cargaCompleta.value = false; indicador.value = null; variables.value = []; resultado.value = null; error.value = ''; mensaje.value = '';
  enSemaforo.value = false;
  ++solicitudReferencias;referencias.value=[];errorReferencias.value='';cargandoReferencias.value=false;
  cargando.value = auth.isAdmin;
  if (!auth.isAdmin) return;
  try {
    const [ficha, entradas, config] = await Promise.all([obtenerIndicadorAdmin(id.value),
      api.get<{ indicadorId: string; version: number; variables: Variable[] }>(endpoint.value.replace('/metodologia', '/variables'), { signal: controlador.signal }), api.get<Configuracion>(endpoint.value, { signal: controlador.signal }),cargarReferencias()]);
    if (actual !== solicitud || vista !== contexto.value) return;
    if (ficha.id !== id.value || entradas.data.indicadorId !== id.value || config.data.indicadorId !== id.value) throw new Error('La configuración recibida no corresponde al indicador. Recarga.');
    indicador.value = ficha; variables.value = entradas.data.variables; versionVariables.value = entradas.data.version;
    aplicar(config.data); cargaCompleta.value = true;
  } catch (cause) { if (actual === solicitud && vista === contexto.value && !axios.isCancel(cause)) error.value = detalle(cause); }
  finally { if (actual === solicitud) cargando.value = false; }
}
function continuar() {
  if (!indicador.value?.activo && (bloqueado.value || !calculoValido.value)) return;
  error.value = '';
  mensaje.value = '';
  enSemaforo.value = true;
  void nextTick(() => enfocarFormulario(tituloSemaforo.value));
}
function volverACalculo() {
  error.value = '';
  mensaje.value = '';
  enSemaforo.value = false;
  void nextTick(() => enfocarFormulario(tituloCalculo.value));
}
async function guardar() {
  if (bloqueado.value || !enSemaforo.value || !reglaValida.value) return;
  error.value = ''; mensaje.value = '';
  if (!hayCambios.value) {
    mensaje.value = 'Cálculo y semáforo confirmados con la configuración guardada.';
    return;
  }
  const actual = solicitud, vista = contexto.value;
  guardando.value = true;
  try {
    const { data } = await api.put<Configuracion>(endpoint.value, { version: configuracion.value.version, versionVariables: versionVariables.value, regla: regla.value });
    if (actual !== solicitud || vista !== contexto.value) return;
    if (data.indicadorId !== id.value) throw new Error('La respuesta de guardado no corresponde al indicador. Recarga.');
    aplicar(data); mensaje.value = `Versión ${data.version} guardada. El indicador sigue inactivo. Revisa los requisitos de activación.`;
  } catch (cause) { if (actual === solicitud && vista === contexto.value) error.value = detalle(cause); }
  finally { if (actual === solicitud) guardando.value = false; }
}
async function simular() {
  if (bloqueado.value || !enSemaforo.value || !reglaValida.value) return;
  resultado.value = null; error.value = '';
  const valores = Object.fromEntries(campos.value.map(c => [c, (pruebas[c] ?? '').trim()]));
  const historial = historialTexto.value.split(/\r?\n/).map(v => v.trim()).filter(Boolean);
  if (Object.values(valores).some(v => !decimalValido(v)) || historial.length > 3 || historial.some(v => !decimalValido(v))) { error.value = 'Completa los valores de prueba con punto decimal y hasta 32 dígitos; hasta tres antecedentes, uno por línea.'; return; }
  const actual = solicitud, vista = contexto.value, seleccion = JSON.stringify(regla.value);
  simulando.value = true;
  try {
    const { data } = await api.post<Resultado>(endpoint.value + '/simular', { versionVariables: versionVariables.value, regla: regla.value, valores, historial });
    if (actual === solicitud && vista === contexto.value && seleccion === JSON.stringify(regla.value)) resultado.value = data;
  } catch (cause) { if (actual === solicitud && vista === contexto.value) error.value = detalle(cause); }
  finally { if (actual === solicitud) simulando.value = false; }
}
watch(regla, () => { resultado.value = null; mensaje.value = ''; }, { flush: 'sync' });
watch([() => JSON.stringify(pruebas), historialTexto], () => { resultado.value = null; }, { flush: 'sync' });
watch(contexto, () => { guardando.value = false; simulando.value = false; void cargar(); }, { flush: 'sync' });
onMounted(() => { void cargar(); });
onUnmounted(() => { ++solicitud;++solicitudReferencias; controlador?.abort(); });
</script>

<template>
  <section class="panel metodologia-indicador" :aria-busy="cargando">
    <router-link :to="{ name: 'AdministradorIndicadores' }">← Regresar a Indicadores</router-link>
    <header><span class="eyebrow">CONFIGURACIÓN DEL INDICADOR</span><h2>Cálculo y semáforo</h2><p v-if="indicador"><strong>{{ indicador.campos.clave }}</strong> — {{ indicador.campos.nombre }}</p></header>
    <p v-if="!auth.isAdmin" role="alert">Esta sección es exclusiva de Administración.</p>
    <p v-if="cargando" role="status">Cargando metodología…</p>
    <div v-if="error" ref="avisoError" class="error ancla-formulario" role="alert" tabindex="-1"><p>{{ error }}</p><button type="button" class="btn-secundario" :disabled="cargando || guardando || simulando" @click="cargar">Recargar configuración y descartar cambios</button></div>
    <p v-if="mensaje" ref="avisoExito" role="status" class="mensaje ancla-formulario" tabindex="-1">
      {{ mensaje }}
      <router-link v-if="!hayCambios" :to="{ name: 'AdministradorActivacionIndicador', params: { id } }">Continuar a preparación y activación →</router-link>
    </p>
    <template v-if="indicador && cargaCompleta">
      <nav class="acciones" aria-label="Preparación del indicador"><router-link class="btn-secundario" :to="{ name: 'AdministradorVariablesIndicador', params: { id } }">Variables y dependencias</router-link><router-link class="btn-secundario" :to="{ name: 'AdministradorAntecedentesIndicador', params: { id } }">Antecedentes iniciales</router-link><router-link class="btn-secundario" :to="{ name: 'AdministradorActivacionIndicador', params: { id } }">Revisar preparación y activación</router-link></nav>
      <p v-if="indicador.activo" class="nota" role="status">El indicador está activo. Su cálculo y semáforo están en solo lectura.</p>
      <p v-if="!indicador.campos.condicionAcumulacion" class="nota" role="status">La ficha todavía no declara si el indicador es acumulable. Define esa condición en la ficha antes de activar.</p>
      <details class="referencia"><summary>Consultar la ficha documental</summary><h3>Algoritmo de la ficha</h3><pre>{{ indicador.campos.algoritmo }}</pre><h3>Semaforización de la ficha</h3><pre>{{ indicador.campos.semaforizacion }}</pre><p>Selecciona sus tipos y parámetros explícitos. El texto no se ejecuta ni se interpreta como aprobación.</p></details>
      <p class="nota">Cálculo y semáforo se configuran por separado y se guardan juntos como una nueva versión. Guardar no activa el indicador ni publica resultados.</p>
      <form @submit.prevent="enSemaforo ? guardar() : continuar()">
        <fieldset v-show="!enSemaforo" :disabled="bloqueado || enSemaforo">
          <legend ref="tituloCalculo" class="ancla-formulario" tabindex="-1">1. Cálculo del indicador</legend>
          <label>Tipo de cálculo<select v-model="tipoCalculo" required><option value="" disabled>Selecciona el cálculo</option><option v-for="(t, clave) in tiposCalculo" :key="clave" :value="clave">{{ t.nombre }}</option></select></label>
          <p v-if="tipoCalculo" class="formula">{{ tiposCalculo[tipoCalculo].formula }}</p>
          <label v-if="tipoCalculo && tiposCalculo[tipoCalculo].factor">Factor<input v-model="factor" type="text" inputmode="decimal" required maxlength="34" /><small>1 para cociente, 100 para porcentaje, 1000 por mil, 100000 por cien mil.</small></label>
          <label v-if="tipoCalculo === 'suma'">Número de sumandos<input v-model.number="numeroSumandos" type="number" min="2" max="50" required /></label>
          <div v-for="campo in campos" :key="campo" class="operando"><h4>{{ tituloOperando(campo) }}</h4>
            <div v-if="origenes[campo]" class="campos-grid">
              <label>Origen<select v-model="origenes[campo].origen"><option value="periodica">Captura periódica</option><option value="historica">Antecedente de entrada validada</option><option value="referencia">Referencia fija autorizada</option></select></label>
              <label v-if="origenes[campo].origen !== 'referencia'">Variable<select v-model="origenes[campo].variableId" required><option value="" disabled>Selecciona una variable registrada</option><option v-for="v in variables" :key="v.id" :value="v.id">{{ v.codigo }} — {{ v.descripcion }} ({{ v.unidadMedida }})</option></select></label>
              <template v-else>
                <label>Filtrar referencias por clave<input v-model="filtrosReferencias[campo]" type="search" maxlength="100" placeholder="Escribe una clave o parte de ella" :disabled="cargandoReferencias || !!errorReferencias" /></label>
                <label>Referencia fija autorizada<select v-model="origenes[campo].clave" required :disabled="cargandoReferencias || !!errorReferencias">
                  <option value="" disabled>Selecciona una referencia</option>
                  <option v-if="origenes[campo].clave && !referenciasFiltradas(campo).some(r=>r.clave===origenes[campo].clave)" :value="origenes[campo].clave" :disabled="!referencias.some(r=>r.clave===origenes[campo].clave)">{{ origenes[campo].clave }} — selección actual fuera de la lista</option>
                  <option v-for="r in referenciasFiltradas(campo)" :key="r.id" :value="r.clave">{{ r.clave }} — {{ r.nombre }} ({{ r.unidadMedida }})</option>
                </select></label>
                <p class="estado-referencias"><small>Sin filtro se muestran todas las referencias autorizadas de <router-link :to="{ name: 'AdministradorVariablesFijas' }">Variables fijas</router-link>. Se recuperará el valor vigente al inicio del periodo; seleccionar la referencia no modifica su valor.</small></p>
                <p v-if="errorReferencias" class="error estado-referencias" role="alert">No se pudieron cargar las referencias: {{ errorReferencias }} <button type="button" class="btn-secundario" :disabled="bloqueado || cargandoReferencias" @click="cargarReferencias">Reintentar referencias</button></p>
                <p v-else-if="cargandoReferencias" class="estado-referencias" role="status">Cargando referencias autorizadas…</p>
                <p v-else-if="!referencias.length" class="estado-referencias" role="status">Todavía no hay variables fijas autorizadas. Regístralas en Variables fijas.</p>
                <p v-else-if="!referenciasFiltradas(campo).length" class="estado-referencias" role="status">No hay referencias que coincidan con esa clave.</p>
              </template>
              <label v-if="origenes[campo].origen === 'historica'">Periodo del antecedente<select v-model="origenes[campo].periodo"><option value="periodo_anterior">Periodo natural anterior</option><option value="mismo_periodo_anio_anterior">Mismo periodo del año anterior</option></select></label>
            </div>
          </div>
          <p v-if="!variables.length" class="nota">Registra las variables en Variables y dependencias para vincular entradas periódicas o históricas.</p>
        </fieldset>
        <fieldset v-show="enSemaforo" :disabled="bloqueado || !enSemaforo">
          <legend ref="tituloSemaforo" class="ancla-formulario" tabindex="-1">2. Regla de semaforización</legend>
          <p v-if="!indicador.activo && !mensaje" class="nota">Cálculo confirmado. Completa la semaforización para guardar ambos apartados.</p>
          <label>Tipo de semáforo<select v-model="tipoSemaforo" required><option value="" disabled>Selecciona la regla de semáforo</option><option v-for="(nombre, clave) in tiposSemaforo" :key="clave" :value="clave">{{ nombre }}</option></select></label>
          <p>En el anexo: 36 fichas por bandas, 25 por tendencia/meta, una por porcentaje de meta y una por comparación anterior. Las bandas usan la unidad del resultado, no siempre porcentaje.</p>
          <template v-if="tipoSemaforo.startsWith('bandas_') || tipoSemaforo === 'porcentaje_meta'">
            <div class="campos-grid">
              <label>Umbral amarillo ({{ unidadSemaforo }})<input v-model="amarillo" type="text" inputmode="decimal" maxlength="34" required /></label>
              <label>Condición para amarillo<select v-model="incluyeAmarillo"><option :value="true">{{ tipoSemaforo === 'bandas_descendentes' ? 'Menor o igual al umbral' : 'Mayor o igual al umbral' }}</option><option :value="false">{{ tipoSemaforo === 'bandas_descendentes' ? 'Menor que el umbral' : 'Mayor que el umbral' }}</option></select></label>
              <label>Umbral verde ({{ unidadSemaforo }})<input v-model="verde" type="text" inputmode="decimal" maxlength="34" required /></label>
              <label>Condición para verde<select v-model="incluyeVerde"><option :value="true">{{ tipoSemaforo === 'bandas_descendentes' ? 'Menor o igual al umbral' : 'Mayor o igual al umbral' }}</option><option :value="false">{{ tipoSemaforo === 'bandas_descendentes' ? 'Menor que el umbral' : 'Mayor que el umbral' }}</option></select></label>
            </div><p>Se evalúa primero verde, después amarillo y, si no cumple ninguno, rojo. Ejemplo: amarillo &gt;75 y verde ≥90 conserva el 75 exacto en rojo. Usa los límites exactos de cada ficha.</p>
          </template>
          <label v-if="tipoSemaforo === 'porcentaje_meta' || tipoSemaforo === 'tendencia_meta'">Meta en la misma unidad del indicador<input v-model="meta" type="text" inputmode="decimal" maxlength="34" :required="tipoSemaforo === 'porcentaje_meta'" /><small>Porcentaje de meta = resultado / meta × 100; exige meta positiva. Para una meta de 90 % escribe 90, no 0.9. En tendencia puede quedar pendiente, sin inventar un valor.</small></label>
          <p v-if="tipoSemaforo === 'tendencia_meta'" class="nota">Verde por meta del resultado evaluado o dos incrementos consecutivos; amarillo tras dos cambios sin incremento; rojo tras tres. Secuencias mixtas pendientes: sin color. No se saltan periodos ausentes.</p>
          <template v-if="tipoSemaforo === 'comparacion_anterior'"><label>Incremento máximo para amarillo<input v-model="incrementoMaximoAmarillo" type="text" inputmode="decimal" maxlength="34" required /></label><p>Cero o disminución: verde. Sin cambio positivo o incremento hasta el límite: amarillo. Incremento mayor: rojo. Usa la unidad del resultado (por ejemplo, 2 quejas por mil).</p></template>
        </fieldset>
        <fieldset v-if="esAcumulable" v-show="enSemaforo" :disabled="bloqueado || !enSemaforo"><legend>Acumulación entre periodos</legend><div class="campos-grid">
          <label>¿Cada cuánto reinicia el acumulado?<select v-model="intervaloAcumulacion" required><option value="" disabled>Selecciona el intervalo</option><option value="2">Cada 2 meses</option><option value="3">Cada trimestre</option><option value="6">Cada semestre</option><option value="anios">Cada X años</option></select></label>
          <label v-if="intervaloAcumulacion==='anios'">Número de años<input v-model.number="aniosAcumulacion" type="number" min="1" max="100" required /></label>
          <label>Inicio del primer bloque<input v-model="inicioBloque" type="date" min="1900-01-01" max="9999-12-31" required /><small>Inicio de bimestre, trimestre o semestre natural; para X años, 1 de enero del año elegido. Debe contener periodos completos de captura.</small></label>
        </div><p>Se publica el avance acumulado al cierre de cada captura. Configura en Variables y dependencias si cada entrada es Dato del periodo o Total ya acumulado. Las referencias fijas no se suman. Si el bloque comienza antes de la activación, se requieren antecedentes documentados de los datos que deban sumarse.</p></fieldset>
        <p v-if="enSemaforo && necesitaIntegracion" class="nota" role="status">La evaluación sin ninguna aportación periódica sigue sin integración operativa. El servidor comprobará los pendientes antes de activar.</p>
        <p v-if="ultima" class="nota">Última versión: {{ ultima.version }}. Las anteriores se conservan; los responsables se revisan al activar.</p>
        <div class="acciones">
          <button v-if="!enSemaforo" class="btn-principal" type="submit" :disabled="!indicador.activo && (bloqueado || !calculoValido)">
            {{ indicador.activo ? 'Consultar semaforización' : 'Confirmar cálculo y continuar' }}
          </button>
          <button v-else-if="!indicador.activo" class="btn-principal" type="submit" :disabled="bloqueado || !reglaValida">
            {{ guardando ? 'Guardando…' : hayCambios ? 'Guardar cálculo y semáforo' : 'Confirmar cálculo y semáforo' }}
          </button>
          <button v-if="enSemaforo" class="btn-secundario" type="button" :disabled="guardando || simulando" @click="volverACalculo">Volver a cálculo</button>
          <button v-if="hayCambios" class="btn-secundario" type="button" :disabled="bloqueado" @click="aplicar(configuracion); volverACalculo()">Descartar cambios del formulario</button>
        </div>
      </form>
      <form v-if="enSemaforo && regla && !indicador.activo" class="prueba" @submit.prevent="simular"><fieldset :disabled="bloqueado"><legend>Probar la configuración seleccionada</legend>
        <p>Valores manuales exclusivamente de prueba. No se guardan ni se usan como antecedentes reales. El cálculo y semáforo son los seleccionados arriba. En un acumulable, introduce aquí el total acumulado que deseas simular; esta prueba aritmética no consulta periodos de la base.</p>
        <div class="campos-grid"><label v-for="campo in campos" :key="campo">{{ tituloOperando(campo) }} de prueba<input v-model="pruebas[campo]" type="text" inputmode="decimal" maxlength="34" required /></label></div>
        <label v-if="tipoSemaforo === 'tendencia_meta' || tipoSemaforo === 'comparacion_anterior'">Resultados anteriores de prueba<textarea v-model="historialTexto" rows="3" /><small>Hasta tres, uno por línea, del más antiguo al más reciente, simulando periodos contiguos validados. No se consulta el historial real.</small></label>
        <button class="btn-secundario" type="submit" :disabled="bloqueado || !reglaValida">{{ simulando ? 'Simulando…' : 'Simular cálculo y semáforo' }}</button>
      </fieldset><div v-if="resultado" class="resultado" role="status"><strong>{{ resultado.valor === null ? 'Sin resultado numérico' : `Resultado de prueba: ${resultado.valor}` }}</strong><p>Semáforo: {{ resultado.semaforo ?? 'sin color' }}.</p><p v-if="resultado.motivo">{{ motivos[resultado.motivo] ?? resultado.motivo }}</p><p>Sin publicación ni modificación de capturas. Sin color no equivale a incumplimiento gris.</p></div></form>
    </template>
  </section>
</template>

<style scoped>
.metodologia-indicador { color: var(--texto-principal, #22374a); }
header { margin: 1.5rem 0; }
fieldset, .referencia, .prueba { min-width: 0; border: 1px solid #d7e0e8; border-radius: var(--siip-radius-panel); padding: 1.25rem; margin: 1.5rem 0; }
legend, h4, summary { font-weight: 650; }
label { display: grid; gap: .5rem; margin: .75rem 0; font-weight: 600; }
input, select, textarea { width: 100%; box-sizing: border-box; }
.campos-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 250px), 1fr)); gap: .5rem 1rem; align-items:start; }
.operando { border-top: 1px solid #e1e7ed; margin-top: 1rem; padding-top: .25rem; }
.estado-referencias{grid-column:1 / -1;overflow-wrap:anywhere;}
.acciones { display: flex; flex-wrap: wrap; gap: .75rem; margin: 1rem 0; }
pre, .formula, .resultado { white-space: pre-wrap; overflow-wrap: anywhere; }
p, small { line-height: 1.6; }
small { font-weight: 400; }
.nota, .resultado { background: #f1f5f8; border-radius: 6px; padding: 1rem; }
.error { color: #8c2436; background: #fff1f2; padding: 1rem; border-radius: 6px; }
.mensaje { color: #185c35; background: #edf8f0; border-left: 4px solid #28834e; padding: 1rem; border-radius: 6px; }
.mensaje a { text-decoration: underline; }
button:disabled { opacity: .65; }
</style>
