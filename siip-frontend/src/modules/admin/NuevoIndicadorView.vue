
<script setup lang="ts">
import axios from 'axios';
import CalendarioIndicadorPrueba from '../../components/CalendarioIndicadorPrueba.vue';
import {
  computed,
  onMounted,
  onUnmounted,
  reactive,
  ref,
  watch
} from 'vue';

import {
  useRoute,
  useRouter
} from 'vue-router';

import catalogo from '../consulta/data/indicadores-siip.json';
import api from '../../core/api';
import { useAuthStore } from '../../store/auth.store';

import {
  guardarIndicador,
  obtenerIndicadorAdmin,
  actualizarIndicador,
  type IndicadorAdmin
} from './data/admin.store';

type Seccion =
  | 'identificacion'
  | 'descripcion'
  | 'metodologia'
  | 'medicion'
  | 'evaluacion';

type TipoCampo =
  | 'text'
  | 'textarea'
  | 'select';

interface CampoDefinicion {
  clave: string;
  etiqueta: string;
  columna: number;
  tipo: TipoCampo;
  requerido?: boolean;
  opciones?: string[];
  ayuda?: string;
}

interface GrupoCampos {
  id: Seccion;
  numero: string;
  titulo: string;
  descripcion: string;
  campos: CampoDefinicion[];
}

const router = useRouter();
const route = useRoute();
const auth = useAuthStore();
const ficha = ref<IndicadorAdmin | null>(null);
const cargaCompleta = ref(false);

const seccionActiva = ref<Seccion>('identificacion');
const error = ref('');
const mensaje = ref('');
const guardando = ref(false);
const cargandoFicha = ref(false);
const esPrueba=ref(false),fechaAltaPrueba=ref('');
interface Agrupacion { id: string; codigo: string; nombre: string; activo: boolean; }
interface Familia extends Agrupacion { agrupacion_id: string; }
const agrupaciones = ref<Agrupacion[]>([]);
const familias = ref<Familia[]>([]);
const cargandoClasificaciones = ref(false);
const clasificacionesCargadas = ref(false);
const errorClasificaciones = ref('');
const etiqueta = (registro: Agrupacion) => `${registro.codigo}. ${registro.nombre}`;
const agrupacionesDisponibles = computed(() => agrupaciones.value
  .filter(grupo => grupo.activo).map(etiqueta).sort((a, b) => a.localeCompare(b, 'es')));

const idEdicion = computed(() =>
  typeof route.query.ver === 'string'
    ? route.query.ver
    : undefined
);
const contexto = computed(() => `${idEdicion.value ?? ''}:${auth.user?.id}:${auth.user?.rol}`);
const edicionDisponible = computed(() => !!idEdicion.value && cargaCompleta.value
  && ficha.value?.id === idEdicion.value && !ficha.value.activo);
const bloqueado = computed(() => !auth.isAdmin || guardando.value || cargandoFicha.value
  || (!!idEdicion.value && !edicionDisponible.value));

// ======================================================
// OPCIONES DEL CATÁLOGO EXISTENTE
// ======================================================

const catalogoBase = catalogo as Array<{
  clave: string;
  agrupacion: string;
  familia: string;
  tipologia: string;
  ambito: string;
  dimension: string;
  nivelObjetivo: string;
  desagregacion: string;
  frecuencia: string;
  sentido: string;
}>;

function opcionesUnicas(
  campo: keyof typeof catalogoBase[number]
) {
  return [...new Set(
    catalogoBase
      .map(item => item[campo])
      .filter(Boolean)
  )].sort((a, b) =>
    a.localeCompare(b, 'es')
  );
}

// ======================================================
// DEFINICIÓN DE LOS CAMPOS DEL EXCEL
// Hoja: IPSM
// ======================================================
//
// Columnas:
// 1 = Consecutivo
// 2 = IPSM
// 3 = ID_
// 4 a 34 = información metodológica
//
// Cada propiedad se identifica por una clave
// estable, utilizada también en admin.store.ts.

const grupos: GrupoCampos[] = [
  {
    id: 'identificacion',
    numero: '01',
    titulo: 'Identificación y clasificación',
    descripcion:
      'Datos de identificación, naturaleza y clasificación del indicador.',
    campos: [
      {
        clave: 'consecutivo',
        etiqueta: 'Consecutivo',
        columna: 1,
        tipo: 'text',
        ayuda: 'Se asigna en el servidor al guardar. Puede haber saltos de numeración.'
      },
      {
        clave: 'ipsm',
        etiqueta: 'IPSM',
        columna: 2,
        tipo: 'text',
        ayuda: 'Clasificación indicada en la hoja IPSM.'
      },
      {
        clave: 'clave',
        etiqueta: 'ID_ / Clave del indicador',
        columna: 3,
        tipo: 'text',
        requerido: true,
        ayuda: 'Ejemplo: SIIP.01.F01.004'
      },
      {
        clave: 'nombre',
        etiqueta: 'Indicador',
        columna: 4,
        tipo: 'textarea',
        requerido: true
      },
      {
        clave: 'nivelObjetivo',
        etiqueta: 'Nivel de Objetivo',
        columna: 6,
        tipo: 'select',
        requerido: true,
        opciones: opcionesUnicas('nivelObjetivo')
      },
      {
        clave: 'tipologia',
        etiqueta: 'Tipo de Indicador',
        columna: 7,
        tipo: 'select',
        requerido: true,
        opciones: opcionesUnicas('tipologia')
      },
      {
        clave: 'ambito',
        etiqueta: 'Ámbito de Desempeño',
        columna: 8,
        tipo: 'select',
        requerido: true,
        opciones: opcionesUnicas('ambito')
      },
      {
        clave: 'dimension',
        etiqueta: 'Dimensión de desempeño',
        columna: 9,
        tipo: 'select',
        requerido: true,
        opciones: opcionesUnicas('dimension')
      },
      {
        clave: 'transversalidad',
        etiqueta: 'Transversalidad',
        columna: 10,
        tipo: 'textarea'
      },
      {
        clave: 'agrupacion',
        etiqueta: 'Agrupación temática',
        columna: 11,
        tipo: 'select',
        requerido: true,
      },
      {
        clave: 'familia',
        etiqueta: 'Familia',
        columna: 12,
        tipo: 'select',
        requerido: true
      }
    ]
  },
  {
    id: 'descripcion',
    numero: '02',
    titulo: 'Descripción y justificación',
    descripcion:
      'Definición, función, procedencia y propósito del indicador.',
    campos: [
      {
        clave: 'definicion',
        etiqueta: 'Definición del indicador',
        columna: 5,
        tipo: 'textarea',
        requerido: true
      },
      {
        clave: 'funcionIndicador',
        etiqueta: 'Función del indicador',
        columna: 13,
        tipo: 'textarea'
      },
      {
        clave: 'procedencia',
        etiqueta: 'Procedencia',
        columna: 14,
        tipo: 'text'
      },
      {
        clave: 'idsOrigen',
        etiqueta: 'ID(s) de origen',
        columna: 15,
        tipo: 'text'
      },
      {
        clave: 'justificacion',
        etiqueta: 'Justificación',
        columna: 16,
        tipo: 'textarea'
      },
      {
        clave: 'objetivo',
        etiqueta: 'Objetivo del Indicador',
        columna: 17,
        tipo: 'textarea',
        requerido: true
      }
    ]
  },
  {
    id: 'metodologia',
    numero: '03',
    titulo: 'Metodología de cálculo',
    descripcion:
      'Algoritmo, variables y criterios metodológicos para procesar la información.',
    campos: [
      {
        clave: 'algoritmo',
        etiqueta: 'Algoritmo',
        columna: 18,
        tipo: 'textarea',
        requerido: true,
        ayuda:
          'Registra la expresión de cálculo establecida para el indicador.'
      },
      {
        clave: 'variables',
        etiqueta: 'Variables',
        columna: 19,
        tipo: 'textarea',
        requerido: true,
        ayuda:
          'Define cada variable y su significado, dentro de la metodología del indicador.'
      },
      {
        clave: 'unidad',
        etiqueta: 'Unidad de Medida',
        columna: 20,
        tipo: 'text',
        requerido: true
      },
      {
        clave: 'condicionAcumulacion',
        etiqueta: 'Condición de acumulación',
        columna: 21,
        tipo: 'select',
        opciones: ['Acumulable', 'No acumulable'],
        ayuda: 'Define esta condición antes de activar el indicador.'
      },
      {
        clave: 'sentido',
        etiqueta: 'Sentido',
        columna: 22,
        tipo: 'select',
        requerido: true,
        opciones: opcionesUnicas('sentido')
      },
      {
        clave: 'desagregacion',
        etiqueta: 'Desagregación territorial',
        columna: 23,
        tipo: 'select',
        requerido: true,
        opciones: opcionesUnicas('desagregacion')
      },
      {
        clave: 'frecuencia',
        etiqueta: 'Frecuencia de medición',
        columna: 24,
        tipo: 'select',
        requerido: true,
        opciones: opcionesUnicas('frecuencia')
      }
    ]
  },
  {
    id: 'medicion',
    numero: '04',
    titulo: 'Medición, responsables y metas',
    descripcion:
      'Línea base, fuentes de información, responsables y compromisos de medición.',
    campos: [
      {
        clave: 'lineaBase',
        etiqueta: 'Línea base',
        columna: 25,
        tipo: 'text'
      },
      {
        clave: 'periodoLineaBase',
        etiqueta: 'Periodo de la línea base',
        columna: 26,
        tipo: 'text'
      },
      {
        clave: 'fuente',
        etiqueta: 'Medio de Verificación',
        columna: 27,
        tipo: 'textarea',
        requerido: true
      },
      {
        clave: 'unidadResponsable',
        etiqueta:
          'Unidad Responsable de Integrar y Validar el Dato',
        columna: 28,
        tipo: 'textarea',
        requerido: true
      },
      {
        clave: 'criterioInterpretacion',
        etiqueta: 'Criterio de interpretación',
        columna: 29,
        tipo: 'textarea',
        requerido: true
      },
      {
        clave: 'meta',
        etiqueta: 'Meta',
        columna: 30,
        tipo: 'text'
      },
      {
        clave: 'periodoCumplimiento',
        etiqueta: 'Periodo de Cumplimiento',
        columna: 31,
        tipo: 'text'
      }
    ]
  },
  {
    id: 'evaluacion',
    numero: '05',
    titulo: 'Semaforización y observaciones',
    descripcion:
      'Reglas de valoración, limitaciones y características territoriales.',
    campos: [
      {
        clave: 'semaforizacion',
        etiqueta: 'Semeforización',
        columna: 32,
        tipo: 'textarea',
        requerido: true,
        ayuda:
          'Transcribe las condiciones verde, amarillo y rojo que correspondan a este indicador.'
      },
      {
        clave: 'observaciones',
        etiqueta: 'Observaciones y limitaciones',
        columna: 33,
        tipo: 'textarea'
      },
      {
        clave: 'territorial',
        etiqueta: 'Territorial',
        columna: 34,
        tipo: 'text'
      }
    ]
  }
];

// ======================================================
// FORMULARIO REACTIVO
// ======================================================

const todosLosCampos = grupos.flatMap(
  grupo => grupo.campos
);

const datosIniciales = Object.fromEntries(
  todosLosCampos.map(campo => [
    campo.clave,
    ''
  ])
) as Record<string, string>;

const formulario = reactive<Record<string, string>>({
  ...datosIniciales
});

const familiasDisponibles = computed(() => {
  const grupo = agrupaciones.value.find(item => item.activo && etiqueta(item) === formulario.agrupacion);
  return familias.value.filter(familia => familia.activo && familia.agrupacion_id === grupo?.id)
    .map(etiqueta).sort((a, b) => a.localeCompare(b, 'es'));
});
watch(() => formulario.agrupacion, () => {
  if ((!idEdicion.value || edicionDisponible.value) && !cargandoFicha.value
    && !familiasDisponibles.value.includes(formulario.familia ?? '')) formulario.familia = '';
}, { flush: 'sync' });

function opcionesCampo(campo: CampoDefinicion): string[] {
  if (campo.clave === 'agrupacion' || campo.clave === 'familia') {
    const disponibles = campo.clave === 'agrupacion' ? agrupacionesDisponibles.value : familiasDisponibles.value;
    const actual = formulario[campo.clave];
    return idEdicion.value && actual && !disponibles.includes(actual) ? [actual, ...disponibles] : disponibles;
  }
  return campo.opciones ?? [];
}

async function cargarClasificaciones() {
  if (cargandoClasificaciones.value || guardando.value) return;
  cargandoClasificaciones.value = true;
  clasificacionesCargadas.value = false;
  errorClasificaciones.value = '';
  const vista = contexto.value;
  try {
    const [grupos, entradas] = await Promise.all([
      api.get<Agrupacion[]>('/administracion/agrupaciones'),
      api.get<Familia[]>('/administracion/familias')
    ]);
    if (vista !== contexto.value) return;
    agrupaciones.value = grupos.data;
    familias.value = entradas.data;
    if (!idEdicion.value) {
      if (!agrupacionesDisponibles.value.includes(formulario.agrupacion ?? '')) formulario.agrupacion = '';
      if (!familiasDisponibles.value.includes(formulario.familia ?? '')) formulario.familia = '';
      cargaCompleta.value = true;
    }
    clasificacionesCargadas.value = true;
  } catch (cause) {
    if (vista !== contexto.value) return;
    errorClasificaciones.value = axios.isAxiosError(cause)
      ? cause.response?.data?.detail || 'No se pudieron cargar las agrupaciones y familias. Reintenta sin perder la ficha.'
      : 'No se pudieron cargar las agrupaciones y familias. Reintenta sin perder la ficha.';
  } finally { if (vista === contexto.value) cargandoClasificaciones.value = false; }
}

// ======================================================
// INICIALIZAR NUEVO O EDICIÓN
// ======================================================

let solicitud = 0;
async function cargarFicha() {
  const actual = ++solicitud, vista = contexto.value;
  cargaCompleta.value = false; ficha.value = null; error.value = ''; mensaje.value = '';
  clasificacionesCargadas.value = false; cargandoClasificaciones.value = false;
  Object.assign(formulario, datosIniciales);esPrueba.value=false;fechaAltaPrueba.value='';
  if (!auth.isAdmin) return;
  if (idEdicion.value) {
    cargandoFicha.value = true;
    try {
      const existente = await obtenerIndicadorAdmin(idEdicion.value);
      if (actual !== solicitud || vista !== contexto.value) return;
      if (existente.id !== idEdicion.value) throw new Error('La ficha recibida no corresponde al indicador solicitado.');
      ficha.value = existente;esPrueba.value=existente.esPrueba===true;fechaAltaPrueba.value=existente.calendarioPrueba?.fechaAlta??'';
      Object.assign(formulario, existente.campos);
      await cargarClasificaciones();
      if (actual === solicitud && vista === contexto.value) cargaCompleta.value = true;
    } catch (e) {
      if (actual !== solicitud || vista !== contexto.value) return;
      error.value = axios.isAxiosError(e)
        ? e.response?.data?.detail || 'No se pudo cargar la ficha. Recarga para reintentar.'
        : 'No se pudo cargar la ficha.';
    } finally { if (actual === solicitud) cargandoFicha.value = false; }
  } else { await cargarClasificaciones(); }
}
watch(contexto, () => { guardando.value = false; cargandoFicha.value = false; void cargarFicha(); }, { flush: 'sync' });
onMounted(() => { void cargarFicha(); });
onUnmounted(() => { ++solicitud; });

// ======================================================
// NAVEGACIÓN ENTRE APARTADOS
// ======================================================

function cambiarSeccion(seccion: Seccion) {
  seccionActiva.value = seccion;
  error.value = '';

  window.scrollTo({
    top: 0,
    behavior: 'smooth'
  });
}

// ======================================================
// VERIFICAR COMPLETITUD
// ======================================================

const camposRequeridos = todosLosCampos.filter(
  campo => campo.requerido
);

const completados = computed(() =>
  camposRequeridos.filter(campo =>
    String(formulario[campo.clave] ?? '').trim()
      .length > 0
  ).length
);

const progreso = computed(() =>
  camposRequeridos.length
    ? Math.round(
        (completados.value /
          camposRequeridos.length) * 100
      )
    : 100
);

// ======================================================
// VALIDACIONES
// ======================================================

function validarFormulario(): boolean {
  error.value = '';

  for (const grupo of grupos) {
    for (const campo of grupo.campos) {
      const valor = String(
        formulario[campo.clave] ?? ''
      ).trim();

      if (campo.requerido && !valor) {
        seccionActiva.value = grupo.id;

        error.value =
          `El campo "${campo.etiqueta}" es obligatorio.`;

        window.scrollTo({
          top: 0,
          behavior: 'smooth'
        });

        return false;
      }
    }
  }

  const duplicadoBase = catalogoBase.some(
    indicador =>
      indicador.clave.toLowerCase() ===
      formulario.clave.trim().toLowerCase()
      && indicador.clave !== ficha.value?.campos.clave
  );

  if (duplicadoBase) {
    error.value =
      'La clave ya existe en los 63 indicadores originales del SIIP.';
    seccionActiva.value = 'identificacion';
    return false;
  }

  if (!familiasDisponibles.value.includes(formulario.familia ?? '')) {
    seccionActiva.value = 'identificacion';
    error.value = 'Selecciona una familia que pertenezca a la agrupación temática.';
    return false;
  }

  return true;
}

// ======================================================
// GUARDAR INDICADOR
// ======================================================

async function guardar() {
  if (bloqueado.value || !cargaCompleta.value || !clasificacionesCargadas.value) return;
  if (!validarFormulario()) return;

  guardando.value = true;
  error.value = '';
  const vista = contexto.value, id = idEdicion.value, actual = solicitud;

  try {
    if(esPrueba.value&&!/^\d{4}-\d{2}-\d{2}$/.test(fechaAltaPrueba.value))throw new Error('Indica la fecha de alta del indicador de prueba.');
    const prueba=esPrueba.value?{esPrueba:true,fechaAltaPrueba:fechaAltaPrueba.value}:undefined;
    const creado = id ? await actualizarIndicador(id, { ...formulario },prueba) : await guardarIndicador({ ...formulario },prueba);
    if (vista !== contexto.value || actual !== solicitud) return;
    ficha.value = creado;
    Object.assign(formulario, creado.campos);
    if (!id) await router.push({ name: 'AdministradorNuevoIndicador', query: { ver: creado.id } });
    mensaje.value = id ? `Cambios de ${creado.campos.clave} guardados. El indicador sigue inactivo.`
      : `Indicador ${creado.campos.clave} guardado en la base. Estado: inactivo.`;

  } catch (e) {
    if (vista !== contexto.value || actual !== solicitud) return;
    error.value = axios.isAxiosError(e)
      ? e.response?.data?.detail || 'No se pudo conectar con el servidor. Puedes reintentar sin perder la ficha.'
      : e instanceof Error
      ? e.message
      : 'No se pudo guardar el indicador.';
  } finally {
    if (vista === contexto.value && actual === solicitud) guardando.value = false;
  }
}

function volver() {
  router.push({
    name: 'AdministradorIndicadores'
  });
}
</script>

<template>
  <div class="nuevo-indicador">

    <!-- ENCABEZADO -->
    <header class="encabezado">
      <button
        type="button"
        class="volver"
        @click="volver"
      >
        ← Regresar a Indicadores
      </button>

      <span class="eyebrow">
        ADMINISTRACIÓN / CATÁLOGO METODOLÓGICO
      </span>

      <h1>
        {{
          idEdicion
            ? (edicionDisponible ? 'Editar ficha del indicador' : 'Consultar ficha del indicador')
            : 'Crear indicador'
        }}
      </h1>

      <p>
        Completa la información correspondiente a la ficha
        metodológica del indicador conforme a los
        lineamientos del SIIP Salamanca.
      </p>
    </header>

    <p class="nota" role="status">
      Los indicadores nuevos se guardan como inactivos. Guardar la ficha no activa la captura
      ni publica resultados. Puedes editar fichas inactivas. Los indicadores activos se consultan
      sin modificar su ficha. Cambiar la fórmula documental no configura el cálculo operativo;
      revisa después su metodología antes de activar.
    </p>

    <p v-if="mensaje" class="nota" role="status">{{ mensaje }}</p>
    <p v-if="cargandoFicha" class="nota" role="status">Cargando ficha…</p>
    <p v-if="ficha?.activo" class="nota" role="status">Este indicador está activo: su ficha está en solo lectura.</p>
    <nav v-if="ficha && cargaCompleta" class="acciones" aria-label="Configuración operativa de la ficha">
      <router-link class="btn-secundario" :to="{ name: 'AdministradorVariablesIndicador', params: { id: ficha.id } }">1. Variables y responsables</router-link>
      <router-link class="btn-secundario" :to="{ name: 'AdministradorMetodologiaIndicador', params: { id: ficha.id } }">2. Configurar cálculo y semáforo</router-link>
    </nav>
    <button v-if="idEdicion && error && !cargaCompleta" type="button" class="btn-secundario" :disabled="cargandoFicha" @click="cargarFicha">Reintentar carga de ficha</button>
    <p v-if="cargandoClasificaciones" class="nota" role="status">Cargando agrupaciones y familias…</p>
    <div v-if="errorClasificaciones" class="error" role="alert">
      <p>{{ errorClasificaciones }}</p>
      <button type="button" class="btn-secundario" @click="cargarClasificaciones">Reintentar carga de agrupaciones y familias</button>
    </div>

    <!-- PROGRESO -->
    <section class="progreso-panel">
      <div class="progreso-datos">
        <div>
          <strong>
            Avance de la ficha
          </strong>

          <span>
            {{ completados }} de
            {{ camposRequeridos.length }}
            campos obligatorios
          </span>
        </div>

        <strong class="porcentaje">
          {{ progreso }} %
        </strong>
      </div>

      <div class="progreso-barra">
        <div
          :style="{ width: `${progreso}%` }"
        ></div>
      </div>
    </section>

    <!-- PASOS -->
    <nav
      class="secciones"
      aria-label="Apartados de la ficha"
    >
      <button
        v-for="grupo in grupos"
        :key="grupo.id"
        type="button"
        class="paso"
        :class="{
          activo: seccionActiva === grupo.id
        }"
        @click="cambiarSeccion(grupo.id)"
      >
        <span>{{ grupo.numero }}</span>
        {{ grupo.titulo }}
      </button>
    </nav>

    <!-- ERROR -->
    <div
      v-if="error"
      class="error"
      role="alert"
    >
      <strong>No se pudo continuar</strong>
      <p>{{ error }}</p>
    </div>

    <!-- FORMULARIO -->
    <form
      class="panel"
      novalidate
      @submit.prevent="guardar"
    >
      <CalendarioIndicadorPrueba v-if="ficha?.calendarioPrueba" :indicador-id="ficha.id" :calendario="ficha.calendarioPrueba" :disabled="guardando||cargandoFicha" @actualizar="cargarFicha" />
      <section v-if="seccionActiva==='identificacion'" class="opciones-prueba">
        <label><input v-model="esPrueba" type="checkbox" :disabled="bloqueado || !!idEdicion" /> Indicador de prueba · temporal</label>
        <template v-if="esPrueba"><label>Fecha de alta de prueba<input v-model="fechaAltaPrueba" type="date" min="1900-01-01" max="9999-12-31" :disabled="bloqueado || !!idEdicion" required /></label><p>Este indicador tendrá un calendario compartido, modificable desde Captura. La fecha no cambia la auditoría real. Marca y alta quedan fijas al guardar; retirar estos datos antes de producción.</p></template>
      </section>
      <template
        v-for="grupo in grupos"
        :key="grupo.id"
      >
        <section
          v-if="seccionActiva === grupo.id"
          class="seccion"
        >
          <div class="seccion-titulo">
            <span class="eyebrow">
              APARTADO {{ grupo.numero }}
            </span>

            <h2>{{ grupo.titulo }}</h2>

            <p>
              {{ grupo.descripcion }}
            </p>
          </div>

          <div class="campos-grid">
            <label
              v-for="campo in grupo.campos"
              :key="campo.clave"
              class="campo"
              :class="{
                ancho: campo.tipo === 'textarea'
              }"
            >
              <span class="campo-etiqueta">
                {{ campo.etiqueta }}

                <span
                  v-if="campo.requerido"
                  class="requerido"
                >
                  *
                </span>
              </span>

              <small class="columna">
                Columna {{ campo.columna }}
              </small>

              <textarea
                v-if="campo.tipo === 'textarea'"
                :name="campo.clave"
                v-model="formulario[campo.clave]"
                rows="4"
                :disabled="bloqueado"
                :placeholder="
                  `Captura ${campo.etiqueta.toLowerCase()}`
                "
              ></textarea>

              <select
                v-else-if="campo.tipo === 'select'"
                :name="campo.clave"
                v-model="formulario[campo.clave]"
                :disabled="bloqueado || ((campo.clave === 'agrupacion' || campo.clave === 'familia') && !clasificacionesCargadas) || (campo.clave === 'familia' && !formulario.agrupacion)"
              >
                <option value="">
                  Selecciona una opción
                </option>

                <option
                  v-for="opcion in opcionesCampo(campo)"
                  :key="opcion"
                  :value="opcion"
                >
                  {{ opcion }}
                </option>
              </select>

              <input
                v-else
                :name="campo.clave"
                v-model="formulario[campo.clave]"
                type="text"
                :readonly="campo.clave === 'consecutivo'"
                :disabled="bloqueado"
                :placeholder="
                  `Captura ${campo.etiqueta.toLowerCase()}`
                "
              />

              <small
                v-if="campo.ayuda"
                class="campo-ayuda"
              >
                {{ campo.ayuda }}
              </small>
            </label>
          </div>
        </section>
      </template>

      <!-- ACCIONES -->
      <footer class="acciones">
        <button
          type="button"
          class="btn-secundario"
          @click="volver"
        >
          {{ idEdicion ? 'Regresar' : 'Cancelar' }}
        </button>

        <button
          v-if="!idEdicion || edicionDisponible"
          type="submit"
          class="btn-principal"
          :disabled="bloqueado || !cargaCompleta || !clasificacionesCargadas"
        >
          {{
            guardando
              ? 'Guardando...'
              : idEdicion ? 'Guardar cambios' : 'Guardar indicador'
          }}
        </button>
      </footer>
    </form>

    <p class="nota">
      La información registrada forma parte de la
      documentación metodológica del indicador.
      El registro de un nuevo algoritmo no significa
      que ya esté implementado en el motor de
      cálculo de Captura.
    </p>
  </div>
</template>

<style scoped>
.opciones-prueba{padding:16px;border:1px solid var(--siip-line);border-radius:var(--siip-radius-panel);margin-bottom:24px}.opciones-prueba label{display:flex;flex-wrap:wrap;align-items:center;gap:12px;margin:12px 0}.opciones-prueba input[type=checkbox]{width:20px;min-height:20px}.opciones-prueba input[type=date]{width:180px;max-width:100%;flex-shrink:0}.opciones-prueba p{font-size:13px;line-height:1.6;color:var(--siip-muted)}
.nuevo-indicador {
  --wine: #70273b;
  --deep: #431c2a;
  --gold: #c69a4b;
  --muted: var(--siip-muted);
  --line: var(--siip-line);

  max-width: 1250px;
  margin: 0 auto;
  padding-bottom: 40px;
  color: #282c33;
}

.encabezado {
  margin-bottom: 22px;
}

.volver {
  display: block;
  margin-bottom: 20px;
}

.eyebrow {
  display: block;
  color: var(--siip-gold-ink);
  font-size: 13px;
  font-weight: 800;
  letter-spacing: .12em;
}

h1,
h2 {
  color: var(--deep);
  font-family: Georgia, serif;
  font-weight: 500;
}

h1 {
  margin: 8px 0;
  font-size: clamp(29px, 3.5vw, 40px);
}

h2 {
  margin: 9px 0;
  font-size: 26px;
}

.encabezado p,
.seccion-titulo p {
  margin: 0;
  color: var(--muted);
  font-size: 13px;
  line-height: 1.7;
}

.progreso-panel,
.panel {
  padding: var(--siip-panel-padding);
  border: 1px solid var(--line);
  border-radius: var(--siip-radius-panel);
  background: white;
  box-shadow: 0 12px 35px #382c260a;
}

.progreso-panel {
  margin-bottom: 18px;
}

.progreso-datos {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 16px;
  margin-bottom: 13px;
}

.progreso-datos strong {
  display: block;
  color: var(--deep);
  font-size: 13px;
}

.progreso-datos span {
  display: block;
  margin-top: 5px;
  color: var(--muted);
  font-size: 13px;
}

.progreso-datos .porcentaje {
  color: var(--wine);
  font-size: 22px;
}

.progreso-barra {
  height: 9px;
  border-radius: 20px;
  background: #f1e9e9;
  overflow: hidden;
}

.progreso-barra > div {
  height: 100%;
  border-radius: inherit;
  background: linear-gradient(
    90deg,
    #70273b,
    #c69a4b
  );
  transition: width .2s;
}

/* NAVEGACIÓN */

.secciones {
  display: grid;
  grid-template-columns:
    repeat(5, minmax(0, 1fr));
  gap: 8px;
  margin-bottom: 20px;
}

.paso {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 61px;
  padding: 12px;
  border: 1px solid var(--line);
  border-radius: 10px;
  background: white;
  color: #6e6570;
  text-align: left;
  font-size: 13px;
  font-weight: 800;
  cursor: pointer;
}

.paso span {
  flex-shrink: 0;
  display: grid;
  place-items: center;
  width: 25px;
  height: 25px;
  border-radius: 7px;
  background: #f3e9ec;
  color: var(--wine);
  font-size: 13px;
}

.paso.activo {
  border-color: #d4a4b4;
  color: var(--wine);
  background: #fbf0f4;
  box-shadow: 0 0 16px #70273b18;
}

/* SECCIÓN */

.seccion-titulo {
  margin-bottom: 25px;
  padding-bottom: 17px;
  border-bottom: 1px solid var(--line);
}

.campos-grid {
  display: grid;
  grid-template-columns:
    repeat(2, minmax(0, 1fr));
  gap: 16px;
}

.campo {
  display: grid;
  align-content: start;
  gap: 8px;
  min-width: 0;
}

.campo.ancho {
  grid-column: 1 / -1;
}

.campo-etiqueta {
  color: #48444a;
  font-size: 13px;
  font-weight: 800;
}

.requerido {
  color: #b83a4c;
}

.columna {
  color: #9b969c;
  font-size: 13px;
}

.campo input,
.campo select,
.campo textarea {
  width: 100%;
}

.campo textarea {
  resize: vertical;
}

.campo-ayuda {
  color: var(--muted);
  font-size: 13px;
  line-height: 1.6;
}

.acciones {
  display: flex;
  justify-content: flex-end;
  flex-wrap: wrap;
  gap: 12px;
  margin-top: 30px;
  padding-top: 20px;
  border-top: 1px solid var(--line);
}

.btn-principal:disabled {
  opacity: .6;
}

.error {
  padding: 16px;
  margin-bottom: 18px;
  border: 1px solid #eab4bb;
  border-left: 4px solid #bd4556;
  border-radius: 10px;
  background: #fff0f2;
}

.error strong {
  color: #972c41;
  font-size: 13px;
}

.error p {
  margin: 6px 0 0;
  color: #8e3444;
  font-size: 13px;
}

.nota {
  margin-top: 18px;
  color: var(--muted);
  font-size: 13px;
  line-height: 1.8;
}

@media (max-width: 1050px) {
  .secciones {
    grid-template-columns:
      repeat(3, minmax(0, 1fr));
  }
}

@media (max-width: 650px) {
  .secciones {
    grid-template-columns:
      repeat(2, minmax(0, 1fr));
  }

  .campos-grid {
    grid-template-columns: 1fr;
  }

  .panel,
  .progreso-panel {
    padding: var(--siip-panel-padding);
  }

  .acciones button {
    flex: 1;
  }
}

@media (prefers-reduced-motion: reduce) {
  .progreso-barra > div {
    transition: none;
  }
}
</style>
