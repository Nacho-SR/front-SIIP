
<script setup lang="ts">
import ListaPaginada from '../../components/ListaPaginada.vue';
import {
  computed,
  onMounted,
  onUnmounted,
  watch,
  ref
} from 'vue';
import { useRouter } from 'vue-router';
import axios from 'axios';
import api from '../../core/api';
import { useAuthStore } from '../../store/auth.store';

interface ReporteSeguimiento {
  id: string;
  indicadorId: string;
  indicadorClave: string;
  indicadorNombre: string;
  dependenciaId: string;
  dependenciaNombre: string;
  periodoInicio: string;
  valores: Record<string, string>;
  observaciones: string;
  estado: 'enviado' | 'observado' | 'aprobado';
  creadoEn: string;
}

const router = useRouter(),auth = useAuthStore();
const identidad = computed(() => [auth.user?.id,auth.user?.rol,auth.user?.dependencia_id].join(':'));
const cursor=ref<string|null>(null);
let solicitud=0;

const reportes = ref<ReporteSeguimiento[]>([]);
const busqueda = ref('');
const estadoFiltro = ref('enviado');
const nombreEstado = (estado: string) => ({enviado:'En revisión',observado:'Con observaciones',aprobado:'Validado'})[estado as 'enviado'|'observado'|'aprobado'];
const cargando = ref(true);
const error = ref('');

const reportesFiltrados = computed(() => {
  const termino = busqueda.value
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

  return reportes.value.filter(reporte => {
    const contenido = [
      reporte.id,
      reporte.indicadorClave,
      reporte.indicadorNombre,
      reporte.dependenciaNombre,
      reporte.periodoInicio
    ]
      .join(' ')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();

    return contenido.includes(termino);
  });
});

function formatearFecha(fecha: string) {
  return new Intl.DateTimeFormat('es-MX', {
    dateStyle: 'medium',
    timeStyle: 'short'
  }).format(new Date(fecha));
}

async function cargarExpedientes(mas=false) {
  if (!auth.isRevisor) return;
  const actual=++solicitud,sesion=identidad.value;cargando.value=true;error.value='';
  if(!mas){reportes.value=[];cursor.value=null;}
  try{const {data}=await api.get<{reportes:ReporteSeguimiento[];siguienteCursor:string|null}>('/operacion/seguimiento/reportes',{params:{cursor:mas?cursor.value??undefined:undefined,estado:estadoFiltro.value}});
    if(actual!==solicitud||sesion!==identidad.value)return;
    if(!Array.isArray(data.reportes))throw new Error('Bandeja inválida.');
    reportes.value=mas?[...reportes.value,...data.reportes.filter(r=>!reportes.value.some(x=>x.id===r.id))]:data.reportes;cursor.value=data.siguienteCursor;
  }catch(cause){if(actual===solicitud&&sesion===identidad.value)error.value=axios.isAxiosError(cause)?cause.response?.data?.detail??'No se pudo cargar la bandeja.':'Bandeja inválida.';
  }finally{if(actual===solicitud)cargando.value=false;}
}
watch(estadoFiltro,()=>void cargarExpedientes(false));
watch(identidad,()=>{reportes.value=[];cursor.value=null;++solicitud;void cargarExpedientes();},{flush:'sync'});
onUnmounted(()=>{++solicitud;});

function abrirExpediente(id: string) {
  void router.push({
    name: 'SeguimientoDetalle',
    params: { id }
  });
}

onMounted(() => {
  void cargarExpedientes();
});
</script>

<template>
  <div class="seguimiento">
    <header class="page-header">
      <div>
        <span class="eyebrow">CONTROL Y CALIDAD</span>

        <h1>Seguimiento de capturas</h1>

        <p>
          Bandeja institucional de reportes
          municipales enviados para revisión.
        </p>
      </div>

      <span class="official-tag">
        Datos del backend
      </span>
    </header>

    <div class="stats-grid">
      <article class="stat-card">
        <span>Reportes cargados</span>
        <strong>{{ reportes.length }}</strong>
        <small>Según el estado seleccionado</small>
      </article>

      <article class="stat-card">
        <span>Coincidencias</span>
        <strong>{{ reportesFiltrados.length }}</strong>
        <small>Según el filtro actual</small>
      </article>
    </div>

    <section class="panel">
      <div class="panel-heading">
        <div>
          <span class="eyebrow">EXPEDIENTES</span>
          <h2>Bandeja de seguimiento</h2>

          <p>
            Revisa los reportes recibidos desde Captura.
          </p>
        </div>

        <button
          type="button"
          class="refresh-button"
          :disabled="cargando"
          @click="cargarExpedientes(false)"
        >
          {{
            cargando
              ? 'Actualizando…'
              : 'Actualizar bandeja'
          }}
        </button>
      </div>

      <p v-if="error" class="error" role="alert">
        {{ error }}
      </p>

      <div class="filters">
        <label>Estado<select v-model="estadoFiltro"><option value="enviado">Pendientes de revisión</option><option value="observado">Con observaciones</option><option value="aprobado">Validados</option><option value="todos">Todos los estados</option></select></label>
        <label>
          Buscar expediente

          <input
            v-model="busqueda"
            type="search"
            placeholder="Indicador, dependencia, período o folio"
          />
        </label>
      </div>

      <div class="results-count">
        {{ reportesFiltrados.length }}
        reportes cargados
      </div>

      <div class="table-wrapper" tabindex="0" role="region" aria-label="Reportes de seguimiento">
        <ListaPaginada :elementos="reportesFiltrados" v-slot="{ filas }"><table>
          <thead>
            <tr>
              <th>Folio</th>
              <th>Indicador</th>
              <th>Dependencia</th>
              <th>Período</th>
              <th>Estado</th>
              <th>Enviado</th>
              <th>Acción</th>
            </tr>
          </thead>

          <tbody>
            <tr
              v-for="reporte in filas"
              :key="reporte.id"
            >
              <td class="folio">
                {{ reporte.id }}
              </td>

              <td class="indicador">
                <strong>
                  {{ reporte.indicadorNombre }}
                </strong>

                <small>
                  {{ reporte.indicadorClave }}
                </small>
              </td>

              <td>{{ reporte.dependenciaNombre }}</td>

              <td>{{ reporte.periodoInicio }}</td>

              <td>
                <span class="status" :class="reporte.estado">{{ nombreEstado(reporte.estado) }}</span>
              </td>

              <td>
                {{ formatearFecha(reporte.creadoEn) }}
              </td>

              <td>
                <button
                  type="button"
                  class="open-button"
                  @click="abrirExpediente(reporte.id)"
                >
                  {{ reporte.estado === 'enviado' ? 'Revisar' : 'Ver revisiones' }}
                </button>
              </td>
            </tr>

            <tr v-if="!cargando && !reportesFiltrados.length">
              <td colspan="7" class="empty-state">
                <strong>
                  Sin reportes para este filtro
                </strong>

                <p>
                  No hay reportes del estado seleccionado
                  que coincidan con la búsqueda.
                </p>
              </td>
            </tr>

            <tr v-if="cargando">
              <td colspan="7" class="empty-state">
                Cargando reportes…
              </td>
            </tr>
          </tbody>
        </table></ListaPaginada>
      </div>
      <button v-if="cursor" type="button" class="btn-secundario" :disabled="cargando" @click="cargarExpedientes(true)">Cargar más reportes</button>
    </section>
  </div>
</template>

<style scoped>
.seguimiento {
  --wine: #70273b;
  --deep: #431c2a;
  --gold: #c69a4b;
  --muted: #777d85;
  --line: #e8e4dd;

  max-width: 1540px;
  margin: 0 auto;
  color: #272b32;
}

.page-header,
.panel-heading {
  display: flex;
  justify-content: space-between;
  align-items: flex-end;
  flex-wrap: wrap;
  gap: 16px;
}

.page-header {
  margin-bottom: 25px;
}

.eyebrow {
  color: #a17738;
  font-size: 11px;
  font-weight: 800;
  letter-spacing: .12em;
}

h1,
h2 {
  font-family: Georgia, serif;
  color: var(--deep);
  font-weight: 500;
}

h1 {
  font-size: clamp(30px, 3.5vw, 42px);
  margin: 8px 0;
}

h2 {
  font-size: 25px;
  margin: 8px 0;
}

.page-header p,
.panel-heading p {
  color: var(--muted);
  font-size: 13px;
  line-height: 1.7;
}

.official-tag {
  padding: 9px 13px;
  border-radius: 9px;
  background: #edf4f8;
  color: #245a81;
  font-size: 11px;
  font-weight: 750;
}

.stats-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 17px;
  margin-bottom: 22px;
}

.stat-card,
.panel {
  background: white;
  border: 1px solid var(--line);
  border-radius: 15px;
  box-shadow: 0 12px 35px #382c260a;
}

.stat-card {
  position: relative;
  overflow: hidden;
  padding: 23px;
}

.stat-card::before {
  content: '';
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 3px;
  background: var(--gold);
}

.stat-card span,
.stat-card small {
  display: block;
  color: var(--muted);
  font-size: 12px;
}

.stat-card strong {
  display: block;
  margin: 12px 0 5px;
  font-size: 36px;
  color: var(--deep);
}

.panel {
  padding: 25px;
}

.refresh-button,
.open-button {
  border: 0;
  border-radius: 9px;
  background: #f3eee6;
  color: var(--wine);
  font-size: 12px;
  font-weight: 750;
  padding: 11px 14px;
  cursor: pointer;
}

.refresh-button:hover,
.open-button:hover {
  background: #e9ded1;
}

.filters {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  max-width: 440px;
  gap: 16px;
  margin: 24px 0;
}

.filters label {
  display: grid;
  gap: 8px;
  font-size: 13px;
  font-weight: 700;
}

.filters input {
  box-sizing: border-box;
  width: 100%;
  padding: 11px 12px;
  border: 1px solid #d7dde3;
  border-radius: 8px;
  font: inherit;
}

.results-count {
  color: var(--muted);
  font-size: 13px;
  margin-bottom: 12px;
}

.table-wrapper {
  overflow-x: auto;
}

table {
  width: 100%;
  border-collapse: collapse;
  min-width: 850px;
}

th,
td {
  padding: 15px 12px;
  border-bottom: 1px solid var(--line);
  text-align: left;
  font-size: 13px;
}

th {
  color: var(--muted);
  font-weight: 700;
}

.folio {
  color: var(--wine);
  font-weight: 800;
}

.indicador strong,
.indicador small {
  display: block;
}

.indicador small {
  margin-top: 5px;
  color: var(--muted);
}

.status {
  display: inline-block;
  padding: 6px 10px;
  border-radius: 20px;
  font-size: 11px;
  font-weight: 800;
}

.status.enviado { color: #245a81; background: #eaf3f9; }
.status.observado { color: #805312; background: #fff1db; }
.status.aprobado { color: #286345; background: #e9f3ed; }

.empty-state {
  padding: 30px;
  text-align: center;
  color: var(--muted);
}

.error {
  padding: 14px;
  color: #a92e45;
  background: #fcf1f3;
  border-radius: 9px;
}

@media (max-width: 700px) {
  .stats-grid {
    grid-template-columns: 1fr;
  }

  .panel {
    padding: 14px;
  }
}
</style>
