<script setup lang="ts">
import ListaPaginada from '../../components/ListaPaginada.vue';
import { computed, onMounted, ref } from 'vue';
import axios from 'axios';
import { useRouter } from 'vue-router';

import api from '../../core/api';

import EstadoRegistroModal from
  './components/EstadoRegistroModal.vue';

import {
  adminState,
  refrescarAdmin,
  type IndicadorAdmin
} from './data/admin.store';

// ============================================
// ESTADO DEL COMPONENTE
// ============================================

const router = useRouter();
const props = withDefaults(defineProps<{ vista?: 'catalogo' | 'consolidacion' | 'activacion' }>(), { vista: 'catalogo' });
const encabezados = {
  catalogo: {
    titulo: 'Gestión de indicadores',
    descripcion: 'Consulta, edita y administra las fichas metodológicas registradas en SIIP Salamanca.'
  },
  consolidacion: {
    titulo: 'Variables consolidadas',
    descripcion: 'Elige el indicador para consultar sus variables o configurar el método de consolidación y las dependencias aportantes.'
  },
  activacion: {
    titulo: 'Preparación y activación',
    descripcion: 'Elige el indicador para revisar sus requisitos, configurar la activación o consultar el período de inicio registrado.'
  }
};
const encabezado = computed(() => encabezados[props.vista]);

const busqueda = ref('');

const filtro = ref<'todos' | 'activos' | 'inactivos'>(
  'todos'
);

const seleccionado = ref<IndicadorAdmin | null>(null);

const procesando = ref(false);
const errorEstado = ref('');
const exito = ref('');

// ============================================
// CONTADORES DE INDICADORES
// ============================================

// Se calculan sobre el catálogo completo,
// independientemente de la búsqueda y filtros.

const totalIndicadores = computed(() =>
  adminState.indicadores.length
);

const totalActivos = computed(() =>
  adminState.indicadores.filter(
    indicador => indicador.activo
  ).length
);

const totalInactivos = computed(() =>
  adminState.indicadores.filter(
    indicador => !indicador.activo
  ).length
);

// ============================================
// FILTRADO DE INDICADORES
// ============================================

const filtrados = computed(() => {
  const termino = busqueda.value
    .trim()
    .toLocaleLowerCase('es');

  return adminState.indicadores.filter(indicador => {
    const campos = indicador.campos;

    const coincideBusqueda = [
      campos.clave,
      campos.nombre,
      campos.agrupacion,
      campos.familia
    ].some(valor =>
      (valor ?? '')
        .toLocaleLowerCase('es')
        .includes(termino)
    );

    const coincideEstado =
      filtro.value === 'todos' ||
      indicador.activo === (filtro.value === 'activos');

    return coincideBusqueda && coincideEstado;
  });
});

// ============================================
// NAVEGACIÓN
// ============================================

function nuevoIndicador() {
  void router.push({
    name: 'AdministradorNuevoIndicador'
  });
}

function editarIndicador(id: string) {
  void router.push({
    name: 'AdministradorNuevoIndicador',
    query: { ver: id }
  });
}

function configurarVariables(id: string) {
  void router.push({
    name: 'AdministradorVariablesIndicador',
    params: { id }
  });
}

function configurarActivacion(id: string) {
  void router.push({
    name: 'AdministradorActivacionIndicador',
    params: { id }
  });
}

// ============================================
// MANEJO DE ERRORES
// ============================================

function mensajeError(error: unknown): string {
  if (axios.isAxiosError(error)) {
    const data = error.response?.data as {
      detail?: string;
      message?: string;
    } | undefined;

    return (
      data?.detail ||
      data?.message ||
      'No se pudo completar la operación.'
    );
  }

  return 'Ocurrió un error inesperado.';
}

// ============================================
// CARGAR INDICADORES
// ============================================

async function cargarIndicadores() {
  try {
    await refrescarAdmin();
  } catch (error) {
    adminState.error = mensajeError(error);
  }
}

// ============================================
// ACTIVAR / DESACTIVAR
// ============================================

function abrirEstado(indicador: IndicadorAdmin) {
  if (procesando.value) return;

  // Los indicadores inactivos requieren
  // configuración de metodología y periodo.

  if (!indicador.activo) {
    configurarActivacion(indicador.id);
    return;
  }

  // Los activos pueden desactivarse
  // mediante el modal de confirmación.

  seleccionado.value = indicador;
  errorEstado.value = '';
  exito.value = '';
}

function cerrarEstado() {
  if (procesando.value) return;

  seleccionado.value = null;
  errorEstado.value = '';
}

// ============================================
// CONFIRMAR DESACTIVACIÓN
// ============================================

async function confirmarEstado(
  datos: { activo: boolean }
) {
  if (
    !seleccionado.value ||
    procesando.value ||
    datos.activo
  ) {
    return;
  }

  const id = seleccionado.value.id;

  procesando.value = true;
  errorEstado.value = '';
  exito.value = '';

  try {
    const { data } = await api.patch<IndicadorAdmin>(
      `/administracion/indicadores/${encodeURIComponent(id)}/estado`,
      { activo: false }
    );

    const index = adminState.indicadores.findIndex(
      indicador => indicador.id === data.id
    );

    if (index >= 0) {
      adminState.indicadores.splice(index, 1, data);
    }

    exito.value = 'Indicador desactivado correctamente.';

    seleccionado.value = null;

  } catch (error) {
    errorEstado.value = mensajeError(error);

  } finally {
    procesando.value = false;
  }
}

// ============================================
// INICIALIZACIÓN
// ============================================

onMounted(() => {
  void cargarIndicadores();
});
</script>

<template>
  <section class="panel indicadores-admin">

    <!-- =====================================
         ENCABEZADO
    ====================================== -->

    <div class="panel-header">
      <div>
        <span class="eyebrow">
          CATÁLOGO METODOLÓGICO
        </span>

        <h2>{{ encabezado.titulo }}</h2>

        <p>
          {{ encabezado.descripcion }}
        </p>
      </div>

      <button
        v-if="vista === 'catalogo'"
        type="button"
        class="btn-principal"
        @click="nuevoIndicador"
      >
        + Nuevo indicador
      </button>
    </div>

    <!-- =====================================
         MENSAJES
    ====================================== -->

    <p
      v-if="exito"
      class="mensaje"
      role="status"
    >
      {{ exito }}
    </p>

    <!-- =====================================
         CONTADORES DE INDICADORES
    ====================================== -->

    <div
      class="contadores-indicadores"
      aria-label="Resumen de indicadores"
    >

      <!-- TOTAL -->

      <div class="contador-indicador">
        <span>Total</span>

        <strong>
          {{ totalIndicadores }}
        </strong>
      </div>

      <!-- ACTIVOS -->

      <div class="contador-indicador">
        <span>Activos</span>

        <strong>
          {{ totalActivos }}
        </strong>
      </div>

      <!-- INACTIVOS -->

      <div class="contador-indicador">
        <span>Inactivos</span>

        <strong>
          {{ totalInactivos }}
        </strong>
      </div>

    </div>

    <!-- =====================================
         FILTROS
    ====================================== -->

    <div class="filtros-indicadores">

      <label class="busqueda-indicadores">Buscar indicador
        <input
          v-model="busqueda"
          type="search"
          aria-label="Buscar indicadores"
          placeholder="Buscar clave, nombre, agrupación o familia..."
        />
      </label>

      <label>Estado
        <select
          v-model="filtro"
          aria-label="Filtrar indicadores por estado"
        >
          <option value="todos">Todos</option>
          <option value="activos">Activos</option>
          <option value="inactivos">Inactivos</option>
        </select>
      </label>

      <button
        type="button"
        class="btn-secundario"
        :disabled="adminState.cargando || procesando"
        @click="cargarIndicadores"
      >
        Actualizar
      </button>

    </div>

    <!-- =====================================
         ESTADO DE CARGA
    ====================================== -->

    <p
      v-if="adminState.cargando"
      class="nota"
      role="status"
    >
      Cargando indicadores...
    </p>

    <div v-else-if="adminState.error">
      <p class="error" role="alert">
        {{ adminState.error }}
      </p>

      <button
        type="button"
        class="btn-secundario"
        @click="cargarIndicadores"
      >
        Reintentar
      </button>
    </div>

    <!-- =====================================
         TABLA DE INDICADORES
    ====================================== -->

    <div v-else>
    <p class="tabla-ayuda">Desplaza la tabla hacia los lados para ver todas las columnas y acciones.</p>
    <div class="tabla-scroll" tabindex="0" role="region" aria-label="Tabla de indicadores; desplazamiento horizontal disponible">
      <ListaPaginada :elementos="filtrados" v-slot="{ filas }"><table>
        <thead>
          <tr>
            <th>Clave</th>
            <th>Nombre</th>
            <th>Agrupación</th>
            <th>Familia</th>
            <th>Frecuencia</th>
            <th>Estado</th>
            <th>Acciones</th>
          </tr>
        </thead>

        <tbody>
          <tr
            v-for="indicador in filas"
            :key="indicador.id"
          >

            <td>
              <strong>
                {{ indicador.campos.clave }}
              </strong>
            </td>

            <td>
              {{ indicador.campos.nombre }}<small v-if="indicador.esPrueba" class="estado">Prueba · retirar antes de producción</small>
            </td>

            <td>
              {{ indicador.campos.agrupacion }}
            </td>

            <td>
              {{ indicador.campos.familia }}
            </td>

            <td>
              {{ indicador.campos.frecuencia }}
            </td>

            <!-- ESTADO -->

            <td>
              <span
                class="estado"
                :class="
                  indicador.activo
                    ? 'activo'
                    : 'inactivo'
                "
              >
                {{
                  indicador.activo
                    ? 'Activo'
                    : 'Inactivo'
                }}
              </span>
              <router-link
                v-if="vista === 'catalogo'"
                class="preparacion-link"
                :to="{ name: 'AdministradorActivacionIndicador', params: { id: indicador.id } }"
                :aria-label="`Ver preparación de ${indicador.campos.nombre}`"
              >Ver preparación</router-link>
            </td>

            <!-- ACCIONES -->

            <td>
              <router-link
                v-if="vista === 'consolidacion'"
                class="preparacion-link"
                :to="{ name: 'AdministradorVariablesIndicador', params: { id: indicador.id }, query: { desde: 'consolidacion' } }"
                :aria-label="`${indicador.activo ? 'Consultar' : 'Configurar'} consolidación de ${indicador.campos.nombre}`"
              >{{ indicador.activo ? 'Consultar consolidación' : 'Configurar consolidación' }}</router-link>
              <router-link
                v-else-if="vista === 'activacion'"
                class="preparacion-link"
                :to="{ name: 'AdministradorActivacionIndicador', params: { id: indicador.id }, query: { desde: 'activacion' } }"
                :aria-label="`${indicador.activo ? 'Ver activación' : 'Revisar preparación'} de ${indicador.campos.nombre}`"
              >{{ indicador.activo ? 'Ver activación' : 'Revisar preparación' }}</router-link>
              <div v-else class="acciones-iconos">

                <!-- CONFIGURAR VARIABLES -->

                <button
                  type="button"
                  class="accion-icono variables"
                  title="Variables y dependencias"
                  :aria-label="`Configurar variables de ${indicador.campos.nombre}`"
                  :disabled="procesando"
                  @click="configurarVariables(indicador.id)"
                >
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    aria-hidden="true"
                  >
                    <circle cx="12" cy="12" r="3" />

                    <path
                      d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06-1.91 1.91-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V20h-2.7v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06-1.91-1.91.06-.06A1.65 1.65 0 0 0 7.9 15a1.65 1.65 0 0 0-1.51-1H6.3v-2.7h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06 1.91-1.91.06.06a1.65 1.65 0 0 0 1.82.33 1.65 1.65 0 0 0 1-1.51V5.3H15v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06 1.91 1.91-.06.06a1.65 1.65 0 0 0-.33 1.82 1.65 1.65 0 0 0 1.51 1H21v2.7h-.09A1.65 1.65 0 0 0 19.4 15Z"
                    />
                  </svg>
                </button>

                <!-- EDITAR INDICADOR -->

                <button
                  type="button"
                  class="accion-icono editar"
                  title="Editar indicador"
                  :aria-label="`Editar ${indicador.campos.nombre}`"
                  :disabled="procesando"
                  @click="editarIndicador(indicador.id)"
                >
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M12 20h9" />

                    <path
                      d="M16.5 3.5a2.12 2.12 0 0 1 3 3L9 17l-4 1 1-4Z"
                    />
                  </svg>
                </button>

                <!-- DESACTIVAR / CONFIGURAR ACTIVACIÓN -->

                <button
                  type="button"
                  class="accion-icono"
                  :class="
                    indicador.activo
                      ? 'desactivar'
                      : 'reactivar'
                  "
                  :title="
                    indicador.activo
                      ? 'Desactivar indicador'
                      : 'Configurar activación'
                  "
                  :aria-label="
                    `${indicador.activo ? 'Desactivar' : 'Configurar activación de'} ${indicador.campos.nombre}`
                  "
                  :disabled="procesando"
                  @click="abrirEstado(indicador)"
                >

                  <!-- ICONO DESACTIVAR -->

                  <svg
                    v-if="indicador.activo"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    aria-hidden="true"
                  >
                    <path
                      d="M18.36 6.64a9 9 0 1 1-12.73 0"
                    />
                    <path d="M12 2v10" />
                  </svg>

                  <!-- ICONO ACTIVACIÓN -->

                  <svg
                    v-else
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    aria-hidden="true"
                  >
                    <path
                      d="M3 12a9 9 0 1 0 3-6.7L3 8"
                    />
                    <path d="M3 3v5h5" />
                  </svg>

                </button>

              </div>
            </td>

          </tr>

          <!-- SIN RESULTADOS -->

          <tr v-if="filtrados.length === 0">
            <td colspan="7" class="vacio">
              No hay indicadores que coincidan
              con la búsqueda.
            </td>
          </tr>

        </tbody>
      </table></ListaPaginada>
    </div>
    </div>

    <!-- =====================================
         MODAL DE DESACTIVACIÓN
    ====================================== -->

    <EstadoRegistroModal
      v-if="seleccionado"
      :abierto="true"
      entidad="indicador"
      :nombre="seleccionado.campos.nombre"
      :activo="seleccionado.activo"
      :procesando="procesando"
      :error="errorEstado"
      @cerrar="cerrarEstado"
      @confirmar="confirmarEstado"
    />

  </section>
</template>

<style scoped>
.preparacion-link {
  display: flex;
  align-items: center;
  min-height: 44px;
  margin-top: 4px;
  color: var(--blue-dark);
  font-size: 13px;
  font-weight: 700;
  text-decoration: underline;
  text-underline-offset: 3px;
}
.preparacion-link:focus-visible { outline: 3px solid var(--siip-focus); outline-offset: 3px; }
/* ============================================
   CONTADORES DE INDICADORES
============================================ */

.contadores-indicadores {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
  margin: 17px 0;
}

.contador-indicador {
  display: grid;
  gap: 8px;
  min-width: 0;
  padding: 12px;

  border: 1px solid #e6ebef;
  border-radius: 10px;

  background: #f5f7fa;

  transition:
    border-color 0.2s ease,
    box-shadow 0.2s ease,
    transform 0.2s ease;
}

.contador-indicador span {
  color: var(--siip-muted);
  font-size: 13px;
}

.contador-indicador strong {
  color: #245a81;
  font-size: 20px;
  font-weight: 800;
  line-height: 1.2;
}

/* ============================================
   FILTROS
============================================ */

.filtros-indicadores {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin: 20px 0;
  align-items: end;
}

.filtros-indicadores label { display: grid; gap: 8px; min-width: 0; font-size: 13px; font-weight: 700; }
.filtros-indicadores .busqueda-indicadores {
  flex: 1 1 260px;
}
.filtros-indicadores input { width: 100%; }

/* ============================================
   TABLA
============================================ */

th:last-child {
  text-align: center;
}
table { min-width: 1040px; }

/* ============================================
   ACCIONES
============================================ */

.acciones-iconos {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
}

.accion-icono {
  display: grid;
  place-items: center;
  width: 36px;
  height: 36px;
}

.accion-icono svg {
  width: 17px;
  height: 17px;
}

.accion-icono:disabled {
  opacity: 0.5;
}

/* ============================================
   DISEÑO RESPONSIVO
============================================ */

@media (max-width: 480px) {
  .contadores-indicadores {
    gap: 8px;
  }

  .contador-indicador {
    padding: 12px 8px;
    border-radius: 9px;
  }

  .contador-indicador span {
    font-size: 13px;
  }

  .contador-indicador strong {
    font-size: 18px;
  }
}
</style>
