
<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, reactive, ref, watch } from 'vue';
import axios from 'axios';
import api from '../../core/api';
import CalendarioIndicadorPrueba from '../../components/CalendarioIndicadorPrueba.vue';
import type {CalendarioPrueba} from '../admin/data/admin.store';
import ListaPaginada from '../../components/ListaPaginada.vue';
import HistorialRevisiones from '../../components/HistorialRevisiones.vue';
import { useDialogFocus } from '../../core/useDialogFocus';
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
    calendarioPrueba?:CalendarioPrueba;
    tieneReferenciasFijas?: boolean;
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
const busquedaHistorial=ref(''), estadoHistorial=ref(''), desdeHistorial=ref(''), hastaHistorial=ref('');
const rangoHistorialInvalido=computed(()=>!!desdeHistorial.value && !!hastaHistorial.value && desdeHistorial.value>hastaHistorial.value);
const normalizar=(texto:string)=>texto.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('es');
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
type Pestana = 'por-enviar' | 'anteriores';
const pestana = ref<Pestana>('por-enviar');
const pestanas = [{ id: 'por-enviar', nombre: 'Por enviar' }, { id: 'anteriores', nombre: 'Envíos anteriores' }] as const;
const historialConsultado = ref(false), mensajeEnvio = ref('');
const indicadorAbierto = ref<string | null>(null), dialogo = ref<HTMLElement | null>(null);
const capturaSeleccionada = computed(() => bandeja.value?.indicadores.find(i => i.id === indicadorAbierto.value) ?? null);
const modalAbierto = computed(() => capturaSeleccionada.value !== null);
function cerrarModal() { if (capturaSeleccionada.value && estado(capturaSeleccionada.value.id).enviando) return; indicadorAbierto.value = null; ++solicitudFicha; }
useDialogFocus(dialogo, modalAbierto, cerrarModal);
type Ficha = {id: string; definicion: string; objetivo: string; unidad: string; fuente: string; desagregacion: string; meta: string; periodoCumplimiento: string};
const fichas = ref<Record<string, Ficha>>({}), cargandoFicha = ref(false), errorFicha = ref('');
const fichaSeleccionada = computed(() => capturaSeleccionada.value ? fichas.value[capturaSeleccionada.value.id] : undefined);
const camposFicha = [
    ['definicion', 'Definición'],
    ['fuente', 'Medio de verificación'],
    ['objetivo', 'Objetivo'],
    ['unidad', 'Unidad de medida'],
    ['desagregacion', 'Desagregación'],
    ['meta', 'Meta'],
    ['periodoCumplimiento', 'Periodo de cumplimiento'],
] as const;
const pdfTemporales = reactive<Record<string, File>>({}), erroresPdf = reactive<Record<string, string>>({}), lecturasPdf = reactive<Record<string, number>>({});
let solicitudFicha = 0;
async function cargarFicha(id: string) {
    const n = ++solicitudFicha, sesion = identidad.value;
    errorFicha.value = ''; cargandoFicha.value = !fichas.value[id];
    if (fichas.value[id]) return;
    try {
        const {data} = await api.get<{indicadores: Ficha[]}>('/consulta/indicadores');
        if (n !== solicitudFicha || sesion !== identidad.value || indicadorAbierto.value !== id) return;
        const ficha = data.indicadores?.find(f => f.id === id);
        if (!ficha) throw new Error('Ficha no disponible');
        fichas.value[id] = ficha;
    } catch {
        if (n === solicitudFicha && sesion === identidad.value) errorFicha.value = 'No se pudo consultar la ficha documental. Puedes reintentar sin perder los datos escritos.';
    } finally { if (n === solicitudFicha) cargandoFicha.value = false; }
}
async function elegirPdf(i: IndicadorAsignado, event: Event) {
    if (!puedeCapturar(i) || estado(i.id).enviando) return;
    const input = event.target as HTMLInputElement, archivo = input.files?.[0], key = claveFormulario(i.id), version = generacion;
    const lectura = lecturasPdf[key] = (lecturasPdf[key] ?? 0) + 1;
    delete pdfTemporales[key]; erroresPdf[key] = '';
    if (!archivo) return;
    if (!archivo.size || archivo.size > 20 * 1024 * 1024 || !archivo.name.toLowerCase().endsWith('.pdf')) {
        erroresPdf[key] = 'Selecciona un PDF con contenido de hasta 20 MiB.'; input.value = ''; return;
    }
    try {
        const cabecera = new TextDecoder().decode(await archivo.slice(0, 5).arrayBuffer());
        if (version !== generacion || lectura !== lecturasPdf[key]) return;
        if (cabecera !== '%PDF-') { erroresPdf[key] = 'El archivo seleccionado no tiene cabecera PDF.'; input.value = ''; return; }
        pdfTemporales[key] = archivo;
    } catch { if (version === generacion) erroresPdf[key] = 'No se pudo leer el archivo.'; }
}

function pendienteDeEnvio(i: IndicadorAsignado) {
    const r = reporteActual(i.id), hoy = i.calendarioPrueba?.fechaActual??bandeja.value?.fechaServidor;
    if (r?.estado === 'observado') return true;
    return !!hoy && i.activo && i.primerPeriodo !== null && i.periodoActual.inicio >= i.primerPeriodo
        && hoy >= i.periodoActual.inicio && hoy <= i.periodoActual.fin
        && !r;
}
const porEnviar = computed(() => indicadores.value.filter(pendienteDeEnvio));
const indicadoresPrueba=computed(()=>bandeja.value?.indicadores.filter(i=>i.activo&&i.calendarioPrueba)??[]);
const reportesConocidos = computed(() => [...new Map([...historial.value, ...misReportes.value].map(r=>[r.id,r])).values()]);
const observadosAnteriores = computed(() => reportesConocidos.value.filter(r=>r.estado==='observado' && !bandeja.value?.indicadores.some(i=>i.id===r.indicadorId&&i.periodoActual.inicio===r.periodoInicio)));
const observadosFiltrados = computed(()=>observadosAnteriores.value.filter(r=>(!busqueda.value || normalizar([r.indicadorClave,r.indicadorNombre,...r.variables.map(v=>v.descripcion)].join(' ')).includes(normalizar(busqueda.value))) && (!agrupacion.value || bandeja.value?.indicadores.find(i=>i.id===r.indicadorId)?.agrupacion===agrupacion.value)));
const totalPorEnviar = computed(() => (bandeja.value?.indicadores.filter(pendienteDeEnvio).length ?? 0)+observadosAnteriores.value.length);
const enPreparacion = computed(() => indicadores.value.filter(i => !pendienteDeEnvio(i) && !reporteActual(i.id)));
const enviosRegistrados = computed(() => reportesConocidos.value.filter(r=>r.estado!=='observado').sort((a,b)=>b.periodoInicio.localeCompare(a.periodoInicio)));
const enviosFiltrados=computed(()=>rangoHistorialInvalido.value?[]:enviosRegistrados.value.filter(r=>
    (!busquedaHistorial.value || normalizar([r.id,r.indicadorClave,r.indicadorNombre].join(' ')).includes(normalizar(busquedaHistorial.value.trim())))
    && (!estadoHistorial.value || r.estado===estadoHistorial.value)
    && (!desdeHistorial.value || r.periodoInicio.slice(0,7)>=desdeHistorial.value)
    && (!hastaHistorial.value || r.periodoInicio.slice(0,7)<=hastaHistorial.value)));
function limpiarFiltrosHistorial(){busquedaHistorial.value='';estadoHistorial.value='';desdeHistorial.value='';hastaHistorial.value='';}
const estadoReporte = (r: MiReporte) => ({ enviado: 'En revisión', observado: 'Con observaciones', aprobado: 'Validado' })[r.estado];
async function seleccionarPestana(id: Pestana) {
    pestana.value = id;
    if (id === 'anteriores' && !historialConsultado.value) { clearTimeout(esperaHistorial); await cargarHistorial(); }
}
function moverPestanas(event: KeyboardEvent) {
    const destino = event.key === 'Home' ? 'por-enviar' : event.key === 'End' ? 'anteriores'
        : ['ArrowLeft', 'ArrowRight'].includes(event.key) ? (pestana.value === 'por-enviar' ? 'anteriores' : 'por-enviar') : null;
    if (!destino) return;
    event.preventDefault();
    void seleccionarPestana(destino);
    (event.currentTarget as HTMLElement).querySelector<HTMLButtonElement>(`#captura-tab-${destino}`)?.focus();
}
async function abrirCaptura(id: string) {
    if (!porEnviar.value.some(i => i.id === id)) { busqueda.value = ''; agrupacion.value = ''; }
    await seleccionarPestana('por-enviar');
    indicadorAbierto.value = id;
    await cargarFicha(id);
}
async function actualizarVista() {
    await cargarBandeja();
    if (pestana.value === 'anteriores' && reportesComprobados.value) await cargarHistorial();
}
let solicitud = 0, generacion = 0, solicitudHistorial = 0;
let controlador: AbortController | undefined, controladorHistorial: AbortController | undefined;
let esperaHistorial: ReturnType<typeof setTimeout> | undefined;
const periodo = (id: string) => bandeja.value?.indicadores.find(i => i.id === id)?.periodoActual.inicio ?? '';
const claveFormulario = (id: string) => id + ':' + periodo(id);
const claveValor = (id: string, variable: string) => claveFormulario(id) + ':' + variable;
const reporteActual = (id: string) => misReportes.value.find(r => r.indicadorId === id && r.periodoInicio === periodo(id));
const estado = (id: string): EstadoEnvio => estados[id] ?? { enviando: false, enviado: false, error: '', mensaje: '' };
const formatearFecha = (f: string) => f.split('-').reverse().join('/');
function puedeCapturar(i: IndicadorAsignado) {
    const r = reporteActual(i.id), hoy = i.calendarioPrueba?.fechaActual??bandeja.value?.fechaServidor;
    return reportesComprobados.value && !!hoy && i.activo && i.primerPeriodo !== null && i.periodoActual.inicio >= i.primerPeriodo
        && hoy >= i.periodoActual.inicio && hoy <= i.periodoActual.fin
        && (!r || (r.estado === 'observado' && r.puedeCorregir && versiones[claveFormulario(i.id)] === r.version));
}
function detalleError(e: unknown) { return axios.isAxiosError(e) && typeof e.response?.data?.detail === 'string' ? e.response.data.detail : 'No se pudo completar la solicitud.'; }
function limpiarFormulario() { generacion++; indicadorAbierto.value = null; ++solicitudFicha; fichas.value = {}; errorFicha.value = ''; for (const map of [valores, observaciones, versiones, estados, fuentes,evidencias,pdfTemporales,erroresPdf,lecturasPdf])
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
            api.get<Pagina>('/operacion/reportes', { params: { periodo: 'bandeja' }, signal: controlador.signal })]);
        if (actual !== solicitud || sesion !== identidad.value)
            return;
        if (!Array.isArray(asignadas.data.indicadores) || !Array.isArray(propios.data.reportes)
            || asignadas.data.fechaServidor !== propios.data.fechaServidor || asignadas.data.dependencia.id !== auth.user?.dependencia_id
            || propios.data.reportes.some(r => r.dependenciaId !== asignadas.data.dependencia.id))
            throw new Error('Contexto de captura no comprobado.');
        let reportes = propios.data.reportes, siguiente = propios.data.siguienteCursor;
        const cursores = new Set<string>();
        while (siguiente) {
            if (cursores.has(siguiente)) throw new Error('Paginación de envíos no comprobada.');
            cursores.add(siguiente);
            const { data } = await api.get<Pagina>('/operacion/reportes', { params: { periodo: 'bandeja', cursor: siguiente }, signal: controlador.signal });
            if (actual !== solicitud || sesion !== identidad.value) return;
            if (!Array.isArray(data.reportes) || data.fechaServidor !== propios.data.fechaServidor || data.reportes.some(r => r.dependenciaId !== asignadas.data.dependencia.id)) throw new Error('Contexto de captura no comprobado.');
            reportes = [...reportes, ...data.reportes.filter(r => !reportes.some(prev => prev.id === r.id))];
            siguiente = data.siguienteCursor;
        }
        bandeja.value = asignadas.data;
        misReportes.value = reportes;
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
    if ((cargandoHistorial.value && mas) || !auth.isCapturista || rangoHistorialInvalido.value)
        return;
    controladorHistorial?.abort();controladorHistorial=new AbortController();
    const actual = ++solicitudHistorial, sesion = identidad.value;
    cargandoHistorial.value = true;
    errorHistorial.value = '';
    try {
        const { data } = await api.get<Pagina>('/operacion/reportes', { signal:controladorHistorial.signal, params: { periodo: 'anteriores', cursor: mas ? cursor.value ?? undefined : undefined, busqueda:busquedaHistorial.value.trim()||undefined, estado:estadoHistorial.value||undefined, desde:desdeHistorial.value||undefined, hasta:hastaHistorial.value||undefined } });
        if (sesion !== identidad.value || actual !== solicitudHistorial)
            return;
        if (!Array.isArray(data.reportes) || data.reportes.some(r => r.dependenciaId !== auth.user?.dependencia_id))
            throw new Error('Histórico no comprobado.');
        historial.value = mas ? [...historial.value, ...data.reportes.filter(r => !historial.value.some(x => x.id === r.id))] : data.reportes;
        cursor.value = data.siguienteCursor;
        historialConsultado.value = true;
    }
    catch (e) {
        if (sesion === identidad.value && actual === solicitudHistorial && !axios.isCancel(e))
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
        mensajeEnvio.value = `${i.clave}: ${data.mensaje}`;
        delete pdfTemporales[key];
        cerrarModal();
        await nextTick();
        if (typeof document !== 'undefined') document.getElementById('captura-tab-por-enviar')?.focus();
    }
    catch (e) {
        if (sesion === identidad.value && versionFormulario === generacion && key === claveFormulario(i.id))
            estados[i.id] = { enviando: false, enviado: false, error: detalleError(e), mensaje: '' };
    }
}
watch([busquedaHistorial,estadoHistorial,desdeHistorial,hastaHistorial],()=>{
    clearTimeout(esperaHistorial);controladorHistorial?.abort();++solicitudHistorial;
    cargandoHistorial.value=false;historialConsultado.value=false;historial.value=[];cursor.value=null;errorHistorial.value='';
    if(pestana.value==='anteriores'&&!rangoHistorialInvalido.value)esperaHistorial=setTimeout(()=>void cargarHistorial(),250);
});
watch(identidad, () => {
    clearTimeout(esperaHistorial);controladorHistorial?.abort();limpiarFiltrosHistorial();
    limpiarFormulario();
    bandeja.value = null;
    misReportes.value = [];
    historial.value = [];
    cursor.value = null;
    pestana.value = 'por-enviar';
    historialConsultado.value = false;
    errorHistorial.value = '';
    mensajeEnvio.value = '';
    ++solicitudHistorial;
    cargandoHistorial.value = false;
    busqueda.value = '';
    agrupacion.value = '';
    void cargarBandeja();
}, { flush: 'sync' });
onMounted(() => { void actualizarVista(); window.addEventListener('focus', actualizarVista); });
onUnmounted(() => { ++solicitud; ++solicitudHistorial; controlador?.abort(); controladorHistorial?.abort(); clearTimeout(esperaHistorial); limpiarFormulario(); window.removeEventListener('focus', actualizarVista); });
</script>

<template>
  <div class="capture-page">
    <header class="page-heading">
      <div>
        <p class="eyebrow">Captura de tu dependencia</p>
        <h1>Captura de indicadores</h1>
        <p class="intro">Registra los valores del periodo y envíalos a Seguimiento.</p>
      </div>
      <button v-if="auth.isCapturista" type="button" class="btn-secundario" :disabled="cargando" @click="actualizarVista">
        {{ cargando ? 'Actualizando…' : 'Actualizar asignaciones' }}
      </button>
    </header>

    <p v-if="!auth.isCapturista" role="alert" class="message">Esta sección está disponible para cuentas de Captura.</p>
    <section v-else :aria-busy="cargando">
      <p v-if="cargando && !bandeja" role="status" class="message">Cargando asignaciones…</p>
      <div v-else-if="error" role="alert" class="message error">
        <p>{{ error }}</p>
        <button type="button" class="btn-secundario" @click="actualizarVista">Reintentar consulta</button>
      </div>

      <template v-else-if="bandeja">
        <div class="dependency-summary">
          <div>
            <p class="dependency-key">{{ bandeja.dependencia.clave }}</p>
            <h2>{{ bandeja.dependencia.nombre }}</h2>
            <p>{{ bandeja.indicadores.length }} indicadores asignados · {{ totalVariables }} variables propias</p>
          </div>
          <p class="calendar-reference">Referencia: <strong>{{ formatearFecha(bandeja.fechaServidor) }}</strong> · {{ bandeja.zonaHoraria }}</p>
        </div>

        <details v-if="indicadoresPrueba.length" class="test-calendars">
          <summary>Calendarios de prueba · {{ indicadoresPrueba.length }}</summary>
          <p>También puedes cambiar la fecha después de enviar o cerrar un periodo. Los datos guardados se conservan.</p>
          <div><button v-for="i in indicadoresPrueba" :key="i.id" type="button" class="btn-secundario" @click="abrirCaptura(i.id)">{{ i.clave }} · {{ i.calendarioPrueba?.fechaActual }} · Cambiar fecha</button></div>
        </details>
        <div class="capture-tabs" role="tablist" aria-label="Envíos de indicadores" @keydown="moverPestanas">
          <button v-for="tab in pestanas" :id="'captura-tab-' + tab.id" :key="tab.id" type="button" role="tab"
            :aria-selected="pestana === tab.id" :aria-controls="'captura-panel-' + tab.id" :tabindex="pestana === tab.id ? 0 : -1"
            @click="seleccionarPestana(tab.id)">
            {{ tab.nombre }}
            <span class="tab-count">{{ tab.id === 'por-enviar' ? totalPorEnviar : enviosRegistrados.length }}</span>
          </button>
        </div>

        <div v-if="mensajeEnvio" class="send-confirmation" role="status">
          <p>{{ mensajeEnvio }}</p>
          <button v-if="pestana === 'por-enviar'" class="btn-secundario" type="button" @click="seleccionarPestana('anteriores')">Ver envíos realizados</button>
        </div>

        <section v-show="pestana === 'por-enviar'" id="captura-panel-por-enviar" role="tabpanel" aria-labelledby="captura-tab-por-enviar" tabindex="0" class="tab-panel">
          <div class="filters">
            <label>Buscar indicador o variable<input v-model="busqueda" type="search" placeholder="Clave, nombre o descripción" /></label>
            <label>Agrupación temática<select v-model="agrupacion"><option value="">Todas las agrupaciones</option><option v-for="opcion in agrupaciones" :key="opcion" :value="opcion">{{ opcion }}</option></select></label>
          </div>
          <p class="result-count">{{ porEnviar.length+observadosFiltrados.length }} registros por atender<span v-if="busqueda || agrupacion"> con estos filtros</span></p>
          <p v-if="!bandeja.indicadores.length && !observadosAnteriores.length" class="message">No hay variables asignadas a tu dependencia.</p>
          <p v-else-if="!porEnviar.length && !observadosFiltrados.length" class="empty-state">{{ busqueda || agrupacion ? 'No hay registros pendientes con estos filtros.' : 'No tienes envíos pendientes para este periodo.' }}<span>Consulta tus entregas en Envíos anteriores.</span></p>

          <ListaPaginada :elementos="porEnviar" nombre="capturas disponibles" v-slot="{ filas }">
            <div class="indicator-list">
              <button v-for="indicador in filas" :id="'captura-indicador-' + indicador.id" :key="indicador.id" type="button" class="indicator-card indicator-summary capture-row" aria-haspopup="dialog" @click="abrirCaptura(indicador.id)">
                <div class="indicator-title"><span class="indicator-key">{{ indicador.clave }}</span><span v-if="indicador.calendarioPrueba" class="status-badge pendiente">Prueba · {{ indicador.calendarioPrueba.fechaActual }}</span><h3>{{ indicador.nombre }}</h3><p>{{ indicador.frecuencia }} · {{ indicador.variables.length }} variables</p><p v-if="reporteActual(indicador.id)?.motivoRevision">{{ reporteActual(indicador.id)?.motivoRevision }}</p></div>
                <div class="summary-action"><span class="status-badge" :class="reporteActual(indicador.id)?.estado === 'observado' ? 'observado' : 'pendiente'">{{ reporteActual(indicador.id)?.estado === 'observado' ? 'Con observaciones' : 'Por capturar' }}</span><span class="period-label">Cierra el {{ formatearFecha(indicador.periodoActual.fin) }}</span><span v-if="reporteActual(indicador.id)?.estado==='observado' && !reporteActual(indicador.id)?.puedeCorregir" class="period-label">Corrección bloqueada</span><span class="open-label">{{ reporteActual(indicador.id)?.estado==='observado' && !reporteActual(indicador.id)?.puedeCorregir ? 'Ver observación' : 'Abrir captura' }} →</span></div>
              </button>
            </div>
          </ListaPaginada>

          <section v-if="observadosFiltrados.length" class="observed-previous" aria-label="Observaciones de otros periodos">
            <h2>Observaciones de otros periodos o asignaciones</h2>
            <p>Estos envíos siguen pendientes de atención. Se conservan las cifras originales; el plazo de corrección no se amplía.</p>
            <ListaPaginada :elementos="observadosFiltrados" nombre="envíos con observaciones" v-slot="{filas}">
              <details v-for="r in filas" :key="r.id" class="indicator-card observed-card"><summary class="indicator-summary"><div class="indicator-title"><span class="indicator-key">{{ r.indicadorClave }}</span><h3>{{ r.indicadorNombre }}</h3><p>Inicio del periodo: {{ formatearFecha(r.periodoInicio) }}</p></div><span class="status-badge observado">Con observaciones</span></summary>
                <div class="indicator-content"><p class="observation-note"><strong>Observación de Revisión</strong><br />{{ r.motivoRevision || 'Consulta el hilo de comentarios.' }}</p><p class="blocked-note">Corrección bloqueada. El plazo venció o no hay una captura habilitada para este contexto.</p>
                  <p v-if="r.observaciones"><strong>Observaciones de Captura</strong><br />{{ r.observaciones }}</p><HistorialRevisiones :reporte-id="r.id" :version="r.version" />
                  <dl class="submitted-values"><div v-for="v in r.variables" :key="v.id"><dt>{{ v.codigo }} · {{ v.descripcion }}</dt><dd>{{ r.valores[v.id] }} {{ v.unidadMedida }}</dd></div></dl>
                </div>
              </details>
            </ListaPaginada>
          </section>
          <details v-if="enPreparacion.length" class="preparation">
            <summary>Próximas capturas y asignaciones sin habilitar <span class="tab-count">{{ enPreparacion.length }}</span></summary>
            <p>Estas asignaciones todavía no permiten enviar datos. Su disponibilidad depende de la activación y del periodo autorizado.</p>
            <ListaPaginada :elementos="enPreparacion" nombre="asignaciones en preparación" v-slot="{ filas }"><article v-for="i in filas" :key="i.id" class="preparation-row">
              <span class="indicator-key">{{ i.clave }}</span><h3>{{ i.nombre }}</h3>
              <p>{{ !i.activo ? 'Sin activar' : i.primerPeriodo ? 'Inicio de aplicación: ' + formatearFecha(i.primerPeriodo) : 'Sin inicio registrado' }} · {{ i.frecuencia }}</p>
              <dl><div v-for="v in i.variables" :key="v.id"><dt>{{ v.codigo }} — {{ v.descripcion }}</dt><dd>{{ v.unidadMedida }} · {{ v.tipoDato === 'entero' ? 'Entero' : 'Decimal' }}</dd></div></dl>
            </article></ListaPaginada>
          </details>
        </section>

        <section v-show="pestana === 'anteriores'" id="captura-panel-anteriores" role="tabpanel" aria-labelledby="captura-tab-anteriores" tabindex="0" class="tab-panel" :aria-busy="cargandoHistorial">
          <div class="panel-heading"><h2>Registro de envíos</h2><p>Consulta los envíos en revisión o validados de tu dependencia. Los que tienen observaciones están en Por enviar.</p></div>
          <div class="filters history-filters">
            <label>Buscar envío<input v-model="busquedaHistorial" type="search" maxlength="200" placeholder="Folio, clave o nombre del indicador" /></label>
            <label>Estado<select v-model="estadoHistorial"><option value="">En revisión y validados</option><option value="enviado">En revisión</option><option value="aprobado">Validados</option></select></label>
            <label>Inicio del periodo · desde<input v-model="desdeHistorial" type="month" :max="hastaHistorial || undefined" /></label>
            <label>Inicio del periodo · hasta<input v-model="hastaHistorial" type="month" :min="desdeHistorial || undefined" /></label>
          </div>
          <button v-if="busquedaHistorial || estadoHistorial || desdeHistorial || hastaHistorial" class="btn-secundario" type="button" @click="limpiarFiltrosHistorial">Limpiar filtros</button>
          <p v-if="rangoHistorialInvalido" class="error" role="alert">El periodo final debe ser igual o posterior al inicial.</p>
          <p class="result-count" role="status">{{ enviosFiltrados.length }} coincidencias cargadas<span v-if="cursor"> · Hay más envíos por cargar con estos filtros.</span></p>
          <div v-if="errorHistorial" class="message error" role="alert"><p>{{ errorHistorial }}</p><button class="btn-secundario" type="button" :disabled="cargandoHistorial" @click="cargarHistorial()">Reintentar historial</button></div>
          <p v-if="cargandoHistorial" role="status" class="result-count">Consultando envíos anteriores…</p>
          <p v-else-if="historialConsultado && !enviosFiltrados.length && !errorHistorial" class="empty-state">No hay envíos en revisión o validados que coincidan con estos filtros.</p>
          <div class="indicator-list">
            <ListaPaginada :elementos="enviosFiltrados" nombre="envíos anteriores" v-slot="{ filas }"><details v-for="r in filas" :key="r.id" name="captura-historial" class="indicator-card history-card">
              <summary class="indicator-summary">
                <div class="indicator-title"><span class="indicator-key">{{ r.indicadorClave }}</span><h3>{{ r.indicadorNombre }}</h3><p>Inicio del periodo: {{ formatearFecha(r.periodoInicio) }} · versión {{ r.version }}</p></div>
                <div class="summary-action"><span class="status-badge" :class="r.estado">{{ estadoReporte(r) }}</span><span class="summary-chevron" aria-hidden="true"></span></div>
              </summary>
              <div class="indicator-content">
                <p v-if="r.observaciones" class="report-note"><strong>Observaciones de Captura</strong><br />{{ r.observaciones }}</p>
                <p v-if="r.motivoRevision" class="observation-note" role="status"><strong>Última observación de Revisión</strong><br />{{ r.motivoRevision }}</p>
                <HistorialRevisiones :reporte-id="r.id" :version="r.version" />
                <dl class="submitted-values"><div v-for="v in r.variables" :key="v.id"><dt><span class="variable-code">{{ v.codigo }}</span> {{ v.descripcion }}</dt><dd>{{ r.valores[v.id] }} <span>{{ v.unidadMedida }}</span></dd></div></dl>
                <details v-if="r.fuentes?.referencias.length" class="source-disclosure"><summary>Fuentes automáticas utilizadas</summary><FuentesAutomaticas :fuentes="r.fuentes" conservadas /></details>
              </div>
            </details></ListaPaginada>
          </div>
          <div v-if="historialConsultado" class="history-footer"><p>{{ enviosRegistrados.length }} envíos cargados</p><button v-if="cursor" class="btn-secundario" type="button" :disabled="cargandoHistorial" @click="cargarHistorial(true)">Cargar más envíos anteriores</button></div>
        </section>
      </template>
    </section>
    <div v-if="capturaSeleccionada" class="modal-backdrop" @click.self="cerrarModal">
      <section ref="dialogo" class="capture-dialog" role="dialog" aria-modal="true" aria-labelledby="titulo-captura" tabindex="-1">
        <header class="modal-heading"><div><p class="indicator-key">{{ capturaSeleccionada.clave }}</p><h2 id="titulo-captura">{{ capturaSeleccionada.nombre }}</h2><p>{{ capturaSeleccionada.frecuencia }} · {{ bandeja?.dependencia.nombre }}</p></div><button type="button" class="btn-secundario" aria-label="Cerrar captura" :disabled="estado(capturaSeleccionada.id).enviando" @click="cerrarModal">Cerrar</button></header>
        <CalendarioIndicadorPrueba v-if="capturaSeleccionada.calendarioPrueba" :indicador-id="capturaSeleccionada.id" :calendario="capturaSeleccionada.calendarioPrueba" :disabled="cargando||estado(capturaSeleccionada.id).enviando" @actualizar="actualizarVista" />
        <section class="documentary-info" aria-label="Ficha del indicador">
          <p v-if="cargandoFicha" role="status">Consultando ficha del indicador…</p>
          <div v-if="errorFicha" role="alert"><p>{{ errorFicha }}</p><button type="button" class="btn-secundario" @click="cargarFicha(capturaSeleccionada.id)">Reintentar ficha</button></div>
          <dl v-if="fichaSeleccionada">
            <template v-for="[campo, titulo] in camposFicha" :key="campo">
              <div v-if="fichaSeleccionada[campo]?.trim()"
                :class="{ 'documentary-text': campo === 'definicion' || campo === 'fuente' || campo === 'objetivo' }">
                <dt>{{ titulo }}</dt>
                <dd>{{ fichaSeleccionada[campo] }}</dd>
              </div>
            </template>
          </dl>
        </section>
        <template v-for="indicador in [capturaSeleccionada]" :key="claveFormulario(indicador.id)">
              <div class="indicator-content modal-content">
                <p class="classification">{{ indicador.agrupacion }} / {{ indicador.familia }}</p>
                <p class="period-reference">Periodo: <strong>{{ formatearFecha(indicador.periodoActual.inicio) }} al {{ formatearFecha(indicador.periodoActual.fin) }}</strong></p>
                <div v-if="reporteActual(indicador.id)?.estado === 'observado'" class="observation-note" role="status">
                  <p><strong>Observación de Seguimiento</strong><br />{{ reporteActual(indicador.id)?.motivoRevision }}</p>
                  <button type="button" class="btn-secundario" :disabled="cargando || estado(indicador.id).enviando" @click="recuperarReporte(indicador.id)">Restaurar valores enviados</button>
                  <p v-if="!reporteActual(indicador.id)?.puedeCorregir">Corrección bloqueada. El plazo venció o el contexto no está habilitado.</p><p v-else-if="versiones[claveFormulario(indicador.id)] !== reporteActual(indicador.id)?.version && !cargando">El envío cambió de versión. Restaura sus valores antes de corregir.</p>
                </div>
                <HistorialRevisiones v-if="reporteActual(indicador.id)" :reporte-id="reporteActual(indicador.id)!.id" :version="reporteActual(indicador.id)!.version" />
                <form class="capture-form" @submit.prevent="enviarReporte(indicador)">
                  <fieldset :disabled="!puedeCapturar(indicador) || estado(indicador.id).enviando || estado(indicador.id).enviado">
                    <legend><h4>Variables asignadas ({{ indicador.variables.length }})</h4></legend>
                    <div v-for="variable in indicador.variables" :key="variable.id" class="variable-row">
                      <div class="variable-info"><span class="variable-code">{{ variable.codigo }}</span><p>{{ variable.descripcion }}</p><small>{{ variable.unidadMedida }} · {{ variable.tipoDato === 'entero' ? 'Entero' : 'Decimal' }}</small></div>
                      <label class="value-field">{{ variable.modoAcumulacion === 'total_acumulado' ? 'Total ya acumulado en el bloque' : 'Valor del periodo' }}
                        <input v-model="valores[claveValor(indicador.id, variable.id)]" type="text" :inputmode="variable.tipoDato === 'entero' ? 'numeric' : 'decimal'" autocomplete="off" placeholder="Sin capturar" required />
                      </label>
                      <EvidenciasVariable v-if="variable.consolidacion === 'rectificacion'" :key="claveValor(indicador.id, variable.id)"
                        :indicador-id="indicador.id" :periodo-inicio="indicador.periodoActual.inicio" :variable-id="variable.id"
                        :seleccion-inicial="evidencias[claveValor(indicador.id, variable.id)] || reporteActual(indicador.id)?.evidencias?.[variable.id]" :disabled="!puedeCapturar(indicador) || estado(indicador.id).enviando || estado(indicador.id).enviado"
                        @seleccionar="evidencias[claveValor(indicador.id, variable.id)] = $event" />
                    </div>
                    <label class="observations-field">Observaciones de Captura <span class="optional">Opcional</span><textarea v-model="observaciones[claveFormulario(indicador.id)]" rows="3" maxlength="2000" placeholder="Información adicional del reporte" /></label>
                    <section class="pdf-temporal" aria-label="PDF opcional">
                      <label>Seleccionar PDF de respaldo · opcional, máximo 20 MiB<input :key="claveFormulario(indicador.id) + ':pdf:' + (pdfTemporales[claveFormulario(indicador.id)]?.name ?? '')" type="file" accept="application/pdf,.pdf" @change="elegirPdf(indicador, $event)" /></label>
                      <p>Por ahora el archivo solo se selecciona en este dispositivo: no se guarda ni se envía al servidor y no interviene en el cálculo o la validación.</p>
                      <p v-if="pdfTemporales[claveFormulario(indicador.id)]" role="status">Seleccionado: {{ pdfTemporales[claveFormulario(indicador.id)]!.name }} <button type="button" class="btn-secundario" @click="delete pdfTemporales[claveFormulario(indicador.id)]">Quitar archivo</button></p>
                      <p v-if="erroresPdf[claveFormulario(indicador.id)]" role="alert" class="error">{{ erroresPdf[claveFormulario(indicador.id)] }}</p>
                    </section>
                    <p v-if="estado(indicador.id).error" class="error" role="alert">{{ estado(indicador.id).error }}</p>
                    <div class="form-footer"><p>Seguimiento validará el conjunto antes de publicar el resultado.</p><button type="submit" class="btn-principal">{{ estado(indicador.id).enviando ? 'Enviando…' : 'Enviar a Seguimiento' }}</button></div>
                  </fieldset>
                </form>
                <details v-if="indicador.tieneReferenciasFijas || reporteActual(indicador.id)?.fuentes?.referencias.length" class="source-disclosure"><summary>Consultar fuentes automáticas</summary>
                  <p>Los antecedentes y las referencias se consultan en solo lectura.</p>
                  <button type="button" class="btn-secundario" :disabled="!reportesComprobados || fuentes[claveFormulario(indicador.id)]?.cargando" @click="cargarFuentes(indicador)">{{ fuentes[claveFormulario(indicador.id)]?.cargando ? 'Consultando fuentes…' : 'Actualizar fuentes del periodo' }}</button>
                  <p v-if="fuentes[claveFormulario(indicador.id)]?.error" role="alert">{{ fuentes[claveFormulario(indicador.id)]?.error }}</p>
                  <FuentesAutomaticas v-if="reporteActual(indicador.id)?.fuentes || fuentes[claveFormulario(indicador.id)]?.datos" :fuentes="(reporteActual(indicador.id)?.fuentes || fuentes[claveFormulario(indicador.id)]?.datos)!" :conservadas="!!reporteActual(indicador.id)?.fuentes || fuentes[claveFormulario(indicador.id)]?.conservadas" />
                </details>
              </div>
        </template>
      </section>
    </div>

  </div>
</template>

<style scoped>
.test-calendars{margin:0 0 24px;padding:16px;border:1px solid var(--siip-line);border-radius:var(--siip-radius-panel);background:var(--siip-surface)}
.test-calendars summary{cursor:pointer;font-weight:600}.test-calendars p{font-size:13px;line-height:1.6;color:var(--siip-muted);margin:12px 0}.test-calendars>div{display:flex;flex-wrap:wrap;gap:12px}.test-calendars button{max-width:100%;white-space:normal;text-align:left;overflow-wrap:anywhere}
.observed-previous{margin-top:24px}.observed-previous>p{color:var(--siip-muted);font-size:14px;line-height:1.6}.observed-card{margin:12px 0}.history-filters{margin-bottom:16px}
.capture-row{width:100%;font:inherit;text-align:left;color:inherit;background:var(--siip-surface)}.open-label{font-size:13px;color:var(--siip-action)}
.modal-backdrop{position:fixed;inset:0;z-index:1000;background:#18222b88;display:flex;align-items:center;justify-content:center;padding:24px}.capture-dialog{width:min(900px,100%);max-height:calc(100dvh - 48px);overflow-y:auto;background:var(--siip-surface);border-radius:var(--siip-radius-modal);box-shadow:0 20px 70px #0003;overflow-wrap:anywhere}.modal-heading{position:sticky;top:0;z-index:1;background:var(--siip-surface);display:flex;align-items:flex-start;justify-content:space-between;gap:24px;padding:24px;border-bottom:1px solid var(--siip-line)}.modal-heading>button{flex-shrink:0;white-space:nowrap}.modal-heading p{margin:4px 0;font-size:14px}.documentary-info{padding:20px 24px}.documentary-info dl{display:grid;grid-template-columns:1fr 1fr;gap:16px}.documentary-info dt{font-size:13px;font-weight:650}.documentary-info dd{font-size:14px;line-height:1.6;margin:4px 0 0;color:var(--siip-muted)}.documentary-info .documentary-text{grid-column:1/-1}.documentary-info .documentary-text dd{white-space:pre-wrap}.pdf-temporal{margin-top:20px;border:1px solid var(--siip-line);border-radius:var(--siip-radius-control);padding:16px}.pdf-temporal label{display:grid;gap:8px;font-size:14px}.pdf-temporal p{font-size:13px;color:var(--siip-muted)}.pdf-temporal input{max-width:100%}.modal-content{border-top:0}
@media(max-width:700px){.modal-backdrop{padding:8px}.capture-dialog{max-height:calc(100dvh - 16px)}.modal-heading{padding:16px;gap:12px}.documentary-info{padding:16px}.documentary-info dl{grid-template-columns:1fr}.modal-heading h2{font-size:17px}}
.capture-page { max-width: 1240px; margin: 0 auto; color: var(--siip-ink); padding-bottom: 32px; overflow-wrap: anywhere; }
.page-heading, .dependency-summary, .form-footer, .history-footer, .send-confirmation { display: flex; justify-content: space-between; align-items: center; gap: 24px; }
.page-heading { margin-bottom: 24px; align-items: flex-start; }
.eyebrow, .dependency-key { margin: 0 0 8px; font-size: 13px; font-weight: 650; color: var(--siip-action); }
h1 { font-size: clamp(28px, 3vw, 36px); margin: 0; color: var(--siip-action-hover); }
h2 { font-size: 18px; margin: 0; }
h3 { font-size: 16px; margin: 4px 0; line-height: 1.5; }
h4 { font-size: 16px; margin: 0; }
p { line-height: 1.6; }
.intro, .dependency-summary p, .calendar-reference, .panel-heading p, .indicator-title p, .classification, .period-reference, .result-count, .history-footer p, .form-footer p, .preparation p { color: var(--siip-muted); font-size: 14px; }
.intro { margin: 8px 0 0; color: var(--siip-ink); font-size: 16px; }
.dependency-summary { padding: 20px 0; border-top: 1px solid var(--siip-line); }
.dependency-summary p { margin: 4px 0 0; }
.dependency-summary .dependency-key { color: var(--siip-action); }
.calendar-reference { text-align: right; font-size: 13px; }
.calendar-reference strong { color: var(--siip-ink); font-weight: 600; }
.capture-tabs { display: flex; gap: 24px; border-bottom: 1px solid var(--siip-line); margin-bottom: 24px; }
.capture-tabs button { display: inline-flex; align-items: center; justify-content: center; gap: 8px; min-height: 52px; padding: 12px 4px; border: 0; border-bottom: 3px solid transparent; background: transparent; color: var(--siip-muted); font: inherit; font-size: 14px; font-weight: 600; cursor: pointer; }
.capture-tabs button[aria-selected=true] { border-bottom-color: var(--siip-action); color: var(--siip-action); }
.capture-tabs button:hover { color: var(--siip-action); background: var(--siip-surface-soft); }
.tab-count { display: inline-flex; align-items: center; justify-content: center; min-width: 24px; padding: 2px 6px; border-radius: var(--siip-radius-control); background: var(--siip-surface-soft); color: var(--siip-ink); font-size: 13px; line-height: 1.5; font-variant-numeric: tabular-nums; }
.tab-panel { min-width: 0; }
.tab-panel:focus-visible { outline-offset: 6px; }
.panel-heading { margin-bottom: 20px; }
.panel-heading p { margin: 8px 0 0; max-width: 72ch; color: var(--siip-ink); font-size: 16px; }
.filters { display: grid; grid-template-columns: minmax(0, 1.5fr) minmax(0, 1fr); gap: 16px; }
.filters label, .value-field, .observations-field { display: grid; gap: 8px; min-width: 0; font-size: 13px; font-weight: 600; }
.filters input, .filters select, .value-field input, .observations-field textarea { width: 100%; }
.result-count { margin: 16px 0 12px; }
.indicator-list { display: grid; gap: 12px; }
.indicator-card { min-width: 0; border: 1px solid var(--siip-line); border-radius: var(--siip-radius-panel); background: var(--siip-surface); }
.indicator-summary { display: flex; align-items: center; justify-content: space-between; gap: 24px; padding: 20px 24px; cursor: pointer; list-style: none; border-radius: var(--siip-radius-panel); }
.indicator-summary::-webkit-details-marker { display: none; }
.indicator-summary:hover { background: var(--siip-surface-soft); }
.indicator-title { min-width: 0; }
.indicator-title p { margin: 4px 0 0; font-size: 13px; }
.indicator-key { color: var(--siip-action); font-size: 13px; font-weight: 650; overflow-wrap: anywhere; }
.indicator-title h3 { overflow-wrap: anywhere; }
.summary-action { display: flex; flex-wrap: wrap; justify-content: flex-end; align-items: center; gap: 8px 12px; flex: 0 0 228px; }
.summary-chevron { width: 8px; height: 8px; margin-left: 4px; border-right: 2px solid var(--siip-muted); border-bottom: 2px solid var(--siip-muted); transform: rotate(45deg); }
.indicator-card[open] > summary .summary-chevron { transform: rotate(225deg); }
.period-label { font-size: 13px; color: var(--siip-muted); white-space: nowrap; }
.status-badge { padding: 4px 8px; border-radius: var(--siip-radius-control); font-size: 13px; font-weight: 600; white-space: nowrap; }
.status-badge.pendiente { background: #f4f0e8; color: #73501f; }
.status-badge.enviado { background: #eaf3f9; color: #245a81; }
.status-badge.observado { background: #fff1db; color: #805312; }
.status-badge.aprobado { background: #e9f3ed; color: #286345; }
.indicator-content { padding: 0 24px 24px; border-top: 1px solid var(--siip-line); }
.classification { margin: 20px 0 4px; }
.period-reference { margin: 0 0 24px; }
.period-reference strong { color: var(--siip-ink); font-weight: 600; }
.capture-form fieldset { border: 0; padding: 0; margin: 0; min-width: 0; }
.capture-form legend { padding: 0; margin-bottom: 16px; }
.variable-row { display: grid; grid-template-columns: minmax(0, 1fr) minmax(160px, 224px); align-items: center; gap: 16px 24px; padding: 16px 0; border-bottom: 1px solid var(--siip-line); }
.variable-row:first-of-type { padding-top: 0; }
.variable-row > .evidencia { grid-column: 1 / -1; }
.variable-info p { display: inline; margin-left: 8px; font-size: 16px; }
.variable-info small { display: block; color: var(--siip-muted); font-size: 13px; margin-top: 8px; }
.variable-code { display: inline-block; padding: 2px 6px; border-radius: 4px; background: var(--siip-surface-soft); color: var(--siip-action); font-size: 13px; font-weight: 650; }
.observations-field { position: relative; margin-top: 20px; }
.optional { position: absolute; right: 0; color: var(--siip-muted); font-weight: 400; }
.form-footer { margin-top: 20px; }
.form-footer p { margin: 0; font-size: 13px; }
.form-footer .btn-principal { flex-shrink: 0; }
.source-disclosure { margin-top: 20px; border-top: 1px solid var(--siip-line); font-size: 14px; }
.source-disclosure > summary { padding: 12px 0; min-height: 44px; cursor: pointer; color: var(--siip-action); font-weight: 600; }
.source-disclosure > p { font-size: 13px; color: var(--siip-muted); }
.preparation { margin-top: 24px; border-top: 1px solid var(--siip-line); font-size: 14px; }
.preparation > summary { display: flex; align-items: center; gap: 8px; padding: 16px 0; min-height: 52px; cursor: pointer; font-weight: 600; }
.preparation > summary::before { content: '+'; font-size: 20px; color: var(--siip-muted); }
.preparation[open] > summary::before { content: '−'; }
.preparation-row { padding: 16px 0; border-top: 1px solid var(--siip-line); }
.preparation-row dl { display: grid; gap: 12px; margin-bottom: 0; font-size: 13px; }
.preparation-row dd { margin: 4px 0 0; color: var(--siip-muted); }
.preparation-row p { margin: 4px 0 12px; }
.report-note, .observation-note, .blocked-note { font-size: 14px; overflow-wrap: anywhere; }
.observation-note { padding: 16px; margin: 20px 0; border-left: 3px solid #c69a4b; background: #fbf7ee; }
.observation-note p { margin-top: 0; }
.observation-note p:last-child { margin-bottom: 0; }
.blocked-note { padding: 12px 0; color: var(--siip-muted); }
.submitted-values { display: grid; gap: 0; margin: 20px 0; }
.submitted-values > div { display: flex; gap: 16px; justify-content: space-between; padding: 12px 0; border-bottom: 1px solid var(--siip-line); }
.submitted-values dt { font-size: 14px; line-height: 1.6; }
.submitted-values dd { margin: 0; font-size: 15px; text-align: right; font-weight: 650; }
.submitted-values dd span { font-size: 13px; color: var(--siip-muted); font-weight: 400; }
.history-footer { margin-top: 20px; flex-wrap: wrap; }
.empty-state { padding: 24px; margin: 12px 0; background: var(--siip-surface-soft); border-radius: var(--siip-radius-control); color: var(--siip-ink); font-size: 14px; }
.empty-state span { display: block; color: var(--siip-muted); margin-top: 8px; }
.message { padding: 20px; border: 1px solid var(--siip-line); border-radius: var(--siip-radius-panel); background: var(--siip-surface); }
.error { color: var(--siip-danger); }
.send-confirmation { padding: 16px; background: #edf6f0; color: #286345; border-radius: var(--siip-radius-control); margin-bottom: 20px; flex-wrap: wrap; font-size: 14px; }
.send-confirmation p { margin: 0; }
@media (max-width: 700px) {
  .page-heading, .dependency-summary, .form-footer { flex-direction: column; align-items: stretch; gap: 16px; }
  .calendar-reference { text-align: left; }
  .dependency-summary { padding: 16px 0; gap: 8px; }
  .capture-tabs { gap: 8px; }
  .capture-tabs button { flex: 1; padding-inline: 4px; font-size: 13px; }
  .filters, .variable-row { grid-template-columns: 1fr; }
  .indicator-summary { align-items: flex-start; padding: 16px; gap: 16px; flex-direction: column; }
  .summary-action { flex: auto; justify-content: flex-start; width: 100%; }
  .summary-chevron { margin-left: auto; }
  .indicator-content { padding: 0 16px 16px; }
  .classification { margin-top: 16px; }
  .submitted-values > div { flex-direction: column; gap: 8px; }
  .submitted-values dd { text-align: left; }
  .form-footer .btn-principal, .page-heading > .btn-secundario { width: 100%; }
}
</style>
