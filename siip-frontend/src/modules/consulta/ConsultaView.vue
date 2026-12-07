<script setup lang="ts">
import {
  computed,
  onMounted,
  onUnmounted,
  ref,
  watch
} from 'vue';
import axios from 'axios';
import api from '../../core/api';
import { useAuthStore } from '../../store/auth.store';
import FichaTecnicaModal from './components/FichaTecnicaModal.vue';
import type {
  CatalogoConsulta,
  FichaConsulta
} from './data/consulta.types';
import type { ColorSemaforo } from './data/consulta';

interface ResultadoOficial {
  indicadorId: string;
  indicadorClave: string;
  indicadorNombre: string;
  periodoInicio: string;
  metodologiaVersion: number;
  metaEsperada?: string | null;
  umbralVerde?: string | null;
  valor: string | null;
  semaforo: 'verde' | 'amarillo' | 'rojo' | null;
  motivo: string | null;
  calculadoEn: string;
}

interface RespuestaResultados {
  resultados: ResultadoOficial[];
}

interface IndicadorConsulta extends FichaConsulta {
  semaforo: ColorSemaforo | null;
  valorValidado: number | null;
  periodoValidado: string | null;
  periodoEsperado: string | null;
  mensaje: string;
  versionPublicacion: string | null;
  versionRegla: string | null;
  metaEsperada: string | null;
  umbralVerde: string | null;
}

interface Conteos {
  verde: number;
  amarillo: number;
  rojo: number;
  gris: number;
  sinColor: number;
}

const auth = useAuthStore();

const indicadoresCatalogo = ref<FichaConsulta[]>([]);
const resultadosOficiales = ref<ResultadoOficial[]>([]);

const cargando = ref(true);
const error = ref('');
const errorResultados = ref('');

const identidad = computed(() =>
  `${auth.user?.id}:${auth.user?.rol}:${auth.user?.dependencia_id}`
);

const filtros = ref({
  busqueda: '',
  tipologia: 'Todas',
  ambito: 'Todos',
  desagregacion: 'Todas',
  semaforo: 'Todos'
});

// ========================================
// PERÍODO
// ========================================

function mesMexico(): string {
  const partes = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Mexico_City',
    year: 'numeric',
    month: '2-digit'
  }).formatToParts(new Date());

  const dato = (tipo: string) =>
    partes.find(parte => parte.type === tipo)?.value ?? '';

  return `${dato('year')}-${dato('month')}`;
}

const corteMaximo = ref(mesMexico());
const periodoElegido = ref(corteMaximo.value);

const periodoActivo = computed(() => {
  const periodo = periodoElegido.value;

  return /^\d{4}-(0[1-9]|1[0-2])$/.test(periodo) &&
    periodo <= corteMaximo.value
    ? periodo
    : '';
});

function inicioNatural(
  frecuencia: string,
  mes: string
): string | null {
  if (!mes) return null;

  const tamanos: Record<string, number> = {
    mensual: 1,
    trimestral: 3,
    semestral: 6,
    anual: 12
  };

  const tamano =
    tamanos[frecuencia.trim().toLowerCase()];

  if (!tamano) return null;

  const [anio, numeroMes] = mes.split('-').map(Number);

  const primero =
    Math.floor((numeroMes - 1) / tamano) * tamano + 1;

  return `${anio}-${String(primero).padStart(2, '0')}-01`;
}

// ========================================
// FICHA TÉCNICA
// ========================================

const gruposAbiertos = ref<string[]>([]);
const claveFichaSeleccionada = ref<string | null>(null);

const fichaSeleccionada = computed(() =>
  indicadores.value.find(
    indicador =>
      indicador.clave === claveFichaSeleccionada.value
  ) ?? null
);

function abrirFicha(indicador: IndicadorConsulta) {
  claveFichaSeleccionada.value = indicador.clave;
}

function cerrarFicha() {
  claveFichaSeleccionada.value = null;
}

// ========================================
// DATOS DEL BACKEND
// ========================================

let solicitud = 0;
let controlador: AbortController | undefined;

function detalleError(causa: unknown): string {
  if (
    axios.isAxiosError(causa) &&
    typeof causa.response?.data?.detail === 'string'
  ) {
    return causa.response.data.detail;
  }

  return causa instanceof Error
    ? causa.message
    : 'No se pudo consultar el servidor.';
}

async function cargarCatalogo() {
  const actual = ++solicitud;
  const sesion = identidad.value;

  controlador?.abort();
  controlador = new AbortController();

  indicadoresCatalogo.value = [];
  resultadosOficiales.value = [];
  cerrarFicha();

  error.value = '';
  errorResultados.value = '';
  cargando.value = Boolean(auth.user);

  if (!auth.user) {
    cargando.value = false;
    return;
  }

  corteMaximo.value = mesMexico();

  if (
    !periodoElegido.value ||
    periodoElegido.value > corteMaximo.value
  ) {
    periodoElegido.value = corteMaximo.value;
  }

  try {
    const [catalogo, publicaciones] =
      await Promise.allSettled([
        api.get<CatalogoConsulta>(
          '/consulta/indicadores',
          { signal: controlador.signal }
        ),
        api.get<RespuestaResultados>(
          '/operacion/resultados',
          { signal: controlador.signal }
        )
      ]);

    if (
      actual !== solicitud ||
      sesion !== identidad.value
    ) {
      return;
    }

    if (catalogo.status === 'rejected') {
      throw catalogo.reason;
    }

    if (!Array.isArray(catalogo.value.data.indicadores)) {
      throw new Error('Catálogo inválido.');
    }

    indicadoresCatalogo.value =
      catalogo.value.data.indicadores;

    if (publicaciones.status === 'rejected') {
      if (!axios.isCancel(publicaciones.reason)) {
        errorResultados.value =
          detalleError(publicaciones.reason);
      }
    } else if (
      !Array.isArray(publicaciones.value.data.resultados)
    ) {
      errorResultados.value =
        'La respuesta de resultados oficiales no es válida.';
    } else {
      resultadosOficiales.value =
        publicaciones.value.data.resultados;
    }
  } catch (causa) {
    if (
      actual === solicitud &&
      sesion === identidad.value &&
      !axios.isCancel(causa)
    ) {
      error.value = detalleError(causa);
    }
  } finally {
    if (actual === solicitud) {
      cargando.value = false;
    }
  }
}

function actualizarAlVolver() {
  if (document.visibilityState === 'visible') {
    void cargarCatalogo();
  }
}

watch(
  identidad,
  () => {
    limpiarFiltros();
    gruposAbiertos.value = [];
    void cargarCatalogo();
  },
  { flush: 'sync' }
);

onMounted(() => {
  void cargarCatalogo();

  window.addEventListener('focus', cargarCatalogo);

  document.addEventListener(
    'visibilitychange',
    actualizarAlVolver
  );
});

onUnmounted(() => {
  ++solicitud;
  controlador?.abort();

  window.removeEventListener('focus', cargarCatalogo);

  document.removeEventListener(
    'visibilitychange',
    actualizarAlVolver
  );
});

// ========================================
// RESULTADOS OFICIALES POR PERÍODO
// ========================================

const resultadosPorClavePeriodo = computed(() => {
  const mapa = new Map<string, ResultadoOficial>();

  for (const resultado of resultadosOficiales.value) {
    mapa.set(
      `${resultado.indicadorClave}|${resultado.periodoInicio}`,
      resultado
    );
  }

  return mapa;
});

const indicadores = computed<IndicadorConsulta[]>(() =>
  indicadoresCatalogo.value.map(indicador => {
    const esperado = inicioNatural(
      indicador.frecuencia,
      periodoActivo.value
    );

    const publicado = esperado
      ? resultadosPorClavePeriodo.value.get(
          `${indicador.clave}|${esperado}`
        )
      : undefined;

    const numero =
      publicado?.valor != null &&
      publicado.valor.trim() !== ''
        ? Number(publicado.valor)
        : null;

    const valor =
      numero !== null && Number.isFinite(numero)
        ? numero
        : null;

    const semaforo: ColorSemaforo | null =
      publicado?.semaforo ?? null;

    return {
      ...indicador,
      periodoEsperado: esperado,
      periodoValidado:
        publicado?.periodoInicio ?? null,
      valorValidado: valor,
      semaforo,
      mensaje: publicado
        ? publicado.motivo ||
          (
            semaforo
              ? 'Resultado oficial aprobado y publicado.'
              : 'Resultado oficial sin color asignado.'
          )
        : errorResultados.value
          ? 'No se pudo verificar la publicación oficial.'
          : 'Sin resultado oficial publicado para este período.',
      versionPublicacion: null,
      versionRegla: publicado
        ? String(publicado.metodologiaVersion)
        : null,
      metaEsperada:
        publicado?.metaEsperada ?? null,
      umbralVerde:
        publicado?.umbralVerde ?? null
    };
  })
);

// ========================================
// FILTROS
// ========================================

function opciones(
  campo: 'tipologia' | 'ambito' | 'desagregacion'
): string[] {
  return [
    ...new Set(
      indicadoresCatalogo.value
        .map(indicador => indicador[campo]?.trim())
        .filter((valor): valor is string => Boolean(valor))
    )
  ].sort((a, b) => a.localeCompare(b, 'es'));
}

function normalizar(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

const indicadoresFiltrados = computed(() =>
  indicadores.value.filter(indicador => {
    const texto = normalizar([
      indicador.clave,
      indicador.nombre,
      indicador.agrupacion,
      indicador.familia
    ].join(' '));

    return (
      texto.includes(normalizar(filtros.value.busqueda)) &&
      (
        filtros.value.tipologia === 'Todas' ||
        indicador.tipologia === filtros.value.tipologia
      ) &&
      (
        filtros.value.ambito === 'Todos' ||
        indicador.ambito === filtros.value.ambito
      ) &&
      (
        filtros.value.desagregacion === 'Todas' ||
        indicador.desagregacion ===
          filtros.value.desagregacion
      ) &&
      (
        filtros.value.semaforo === 'Todos' ||
        (
          indicador.semaforo ?? 'sin_color'
        ) === filtros.value.semaforo
      )
    );
  })
);

function limpiarFiltros() {
  filtros.value = {
    busqueda: '',
    tipologia: 'Todas',
    ambito: 'Todos',
    desagregacion: 'Todas',
    semaforo: 'Todos'
  };
}

function estaAbierto(nombre: string): boolean {
  return gruposAbiertos.value.includes(nombre);
}

function toggleAgrupacion(nombre: string) {
  gruposAbiertos.value = estaAbierto(nombre)
    ? gruposAbiertos.value.filter(item => item !== nombre)
    : [...gruposAbiertos.value, nombre];
}

// ========================================
// AGRUPACIONES Y CONTEOS
// ========================================

function contar(lista: IndicadorConsulta[]): Conteos {
  const conteo: Conteos = {
    verde: 0,
    amarillo: 0,
    rojo: 0,
    gris: 0,
    sinColor: 0
  };

  for (const indicador of lista) {
    if (indicador.semaforo === 'verde') {
      conteo.verde++;
    } else if (indicador.semaforo === 'amarillo') {
      conteo.amarillo++;
    } else if (indicador.semaforo === 'rojo') {
      conteo.rojo++;
    } else if (indicador.semaforo === 'gris') {
      conteo.gris++;
    } else {
      conteo.sinColor++;
    }
  }

  return conteo;
}

const agrupaciones = computed(() => {
  const nombres = [
    ...new Set(
      indicadores.value.map(
        indicador => indicador.agrupacion
      )
    )
  ].sort((a, b) => a.localeCompare(b, 'es'));

  return nombres.map(nombreOriginal => {
    const todos = indicadores.value.filter(
      indicador =>
        indicador.agrupacion === nombreOriginal
    );

    const visibles = indicadoresFiltrados.value.filter(
      indicador =>
        indicador.agrupacion === nombreOriginal
    );

    return {
      clave:
        nombreOriginal.match(/^(\d+)[.\s-]*/)?.[1] ?? '',
      nombre: nombreOriginal
        .replace(/^\d+[.\s-]*/, '')
        .trim(),
      nombreOriginal,
      indicadores: visibles,
      total: todos.length,
      conteo: contar(todos),
      expandido: estaAbierto(nombreOriginal)
    };
  }).filter(grupo =>
    grupo.indicadores.length > 0
  );
});

const totalIndicadores = computed(() =>
  indicadores.value.length
);

const totalVisibles = computed(() =>
  indicadoresFiltrados.value.length
);

const alertasGenerales = computed(() =>
  contar(indicadores.value)
);

const totalPublicados = computed(() =>
  indicadores.value.filter(
    indicador => indicador.periodoValidado !== null
  ).length
);

function etiquetaSemaforo(
  color: ColorSemaforo | null
): string {
  if (color === null) return 'Sin color publicado';

  return {
    verde: 'Verde',
    amarillo: 'Amarillo',
    rojo: 'Rojo',
    gris: 'Gris · incumplimiento'
  }[color];
}
</script>

<template>
  <div class="consulta" :aria-busy="cargando">
    <!-- ENCABEZADO -->
    <header class="page-header">
      <div>
        <span class="eyebrow">
          CONSULTA INSTITUCIONAL
        </span>

        <h1>
          Consulta por agrupaciones temáticas e indicadores
        </h1>

        <p>
          Consulta las fichas técnicas registradas
          en el SIIP Salamanca.
          Las fichas sin activar también se identifican
          en el catálogo.
        </p>
      </div>

      <div class="total-general">
        <strong>{{ totalIndicadores }}</strong>
        <span>Indicadores disponibles para tu perfil</span>
      </div>
    </header>

    <!-- RESUMEN DE SEMÁFOROS -->
    <section class="resumen-general">
      <div class="resumen-item verde">
        <span class="dot"></span>
        <strong>{{ alertasGenerales.verde }}</strong>
        <span>Favorables</span>
      </div>

      <div class="resumen-item amarillo">
        <span class="dot"></span>
        <strong>{{ alertasGenerales.amarillo }}</strong>
        <span>Requieren atención</span>
      </div>

      <div class="resumen-item rojo">
        <span class="dot"></span>
        <strong>{{ alertasGenerales.rojo }}</strong>
        <span>Atención prioritaria</span>
      </div>

      <div class="resumen-item gris">
        <span class="dot"></span>
        <strong>{{ alertasGenerales.gris }}</strong>
        <span>Incumplimiento al cierre</span>
      </div>

      <div class="resumen-item sin-color">
        <span class="dot"></span>
        <strong>{{ alertasGenerales.sinColor }}</strong>
        <span>Sin color publicado</span>
      </div>
    </section>

    <!-- FILTROS -->
    <section class="filters-panel">
      <div class="filters">
        <label>
          Buscar indicador
          <input
            v-model="filtros.busqueda"
            type="search"
            placeholder="Clave, nombre, familia..."
          />
        </label>

        <label>
          Tipología
          <select v-model="filtros.tipologia">
            <option value="Todas">Todas</option>

            <option
              v-for="opcion in opciones('tipologia')"
              :key="opcion"
              :value="opcion"
            >
              {{ opcion }}
            </option>
          </select>
        </label>

        <label>
          Ámbito de desempeño
          <select v-model="filtros.ambito">
            <option value="Todos">Todos</option>

            <option
              v-for="opcion in opciones('ambito')"
              :key="opcion"
              :value="opcion"
            >
              {{ opcion }}
            </option>
          </select>
        </label>

        <label>
          Desagregación territorial
          <select v-model="filtros.desagregacion">
            <option value="Todas">Todas</option>

            <option
              v-for="opcion in opciones('desagregacion')"
              :key="opcion"
              :value="opcion"
            >
              {{ opcion }}
            </option>
          </select>
        </label>

        <label>
          Semáforo
          <select v-model="filtros.semaforo">
            <option value="Todos">Todos</option>
            <option value="verde">Verde</option>
            <option value="amarillo">Amarillo</option>
            <option value="rojo">Rojo</option>
            <option value="gris">
              Gris · incumplimiento
            </option>
            <option value="sin_color">
              Sin color publicado
            </option>
          </select>
        </label>

        <label>
          Mes y año de corte
          <input
            v-model="periodoElegido"
            type="month"
            :max="corteMaximo"
            required
          />
        </label>

        <button
          type="button"
          class="clear-button"
          @click="limpiarFiltros"
        >
          Limpiar filtros
        </button>
      </div>
    </section>

    <!-- RESUMEN DEL CORTE -->
    <div class="resultados-info">
      <div>
        Mostrando
        <strong>{{ totalVisibles }}</strong>
        de
        <strong>{{ totalIndicadores }}</strong>
        indicadores.

        <span v-if="periodoActivo" class="periodo-etiqueta">
          Corte seleccionado:
          {{ periodoActivo }}
          · America/Mexico_City
        </span>
      </div>

      <button
        type="button"
        class="actualizar-button"
        :disabled="cargando"
        @click="cargarCatalogo"
      >
        {{ cargando ? 'Actualizando…' : 'Actualizar catálogo' }}
      </button>
    </div>

    <p
      v-if="errorResultados"
      class="nota-metodologica"
      role="alert"
    >
      No fue posible consultar los resultados oficiales:
      {{ errorResultados }}.
      El catálogo continúa disponible; los valores vacíos
      no indican necesariamente ausencia de publicaciones.
    </p>

    <p
      v-else-if="totalPublicados === 0"
      class="nota-metodologica"
      role="status"
    >
      No hay resultados oficiales disponibles
      para el corte seleccionado.
      Esto no implica incumplimiento ni genera
      automáticamente un semáforo rojo o gris.
    </p>

    <p v-else class="nota-metodologica" role="status">
      <strong>{{ totalPublicados }}</strong>
      indicador(es) con publicación oficial
      correspondiente al corte elegido.
    </p>

    <p v-if="cargando" class="nota-metodologica" role="status">
      Cargando el catálogo…
    </p>

    <div
      v-else-if="error"
      class="nota-metodologica"
      role="alert"
    >
      <p>{{ error }}</p>

      <button
        type="button"
        class="actualizar-button"
        @click="cargarCatalogo"
      >
        Reintentar
      </button>
    </div>

    <p
      v-else-if="!auth.user"
      class="nota-metodologica"
      role="alert"
    >
      Inicia sesión para consultar el catálogo.
    </p>

    <p
      v-else-if="totalIndicadores === 0"
      class="nota-metodologica"
      role="status"
    >
      {{
        auth.isCapturista
          ? 'No hay indicadores asignados a tu dependencia.'
          : 'Todavía no hay indicadores registrados.'
      }}
    </p>

    <p
      v-if="!periodoActivo"
      role="alert"
      class="nota-metodologica"
    >
      Selecciona un mes válido, hasta {{ corteMaximo }}.
    </p>

    <!-- AGRUPACIONES TEMÁTICAS -->
    <section
      v-if="!cargando && !error && auth.user && totalIndicadores > 0"
      class="grupos"
    >
      <article
        v-for="grupo in agrupaciones"
        :key="grupo.nombreOriginal"
        class="grupo"
      >
        <button
          type="button"
          class="grupo-header"
          :class="{ abierto: grupo.expandido }"
          :aria-expanded="grupo.expandido"
          @click="toggleAgrupacion(grupo.nombreOriginal)"
        >
          <div class="grupo-titulo">
            <span class="chevron">
              {{ grupo.expandido ? '⌄' : '›' }}
            </span>

            <div>
              <h2>
                {{
                  grupo.clave
                    ? `${grupo.clave}. ${grupo.nombre}`
                    : grupo.nombre
                }}
              </h2>

              <small>{{ grupo.total }} indicadores</small>
            </div>
          </div>

          <div class="grupo-derecha">
            <span class="grupo-semaforo sin-color">
              <span class="dot"></span>
              {{
                grupo.conteo.verde +
                grupo.conteo.amarillo +
                grupo.conteo.rojo +
                grupo.conteo.gris
              }}
              con color oficial
            </span>

            <span class="grupo-conteo">
              {{ grupo.conteo.verde }} V ·
              {{ grupo.conteo.amarillo }} A ·
              {{ grupo.conteo.rojo }} R ·
              {{ grupo.conteo.gris }} gris ·
              {{ grupo.conteo.sinColor }} sin color
            </span>
          </div>
        </button>

        <div class="grupo-alerta sin-color">
          <span class="alerta-icono">i</span>

          <span>
            {{ grupo.conteo.verde }} verde ·
            {{ grupo.conteo.amarillo }} amarillo ·
            {{ grupo.conteo.rojo }} rojo ·
            {{ grupo.conteo.gris }} gris ·
            {{ grupo.conteo.sinColor }} sin color oficial.

            Este resumen es un conteo, no una
            semaforización temática agregada.
          </span>
        </div>

        <div
          v-if="grupo.expandido"
          class="tabla-contenedor"
        >
          <table>
            <thead>
              <tr>
                <th>Clave</th>
                <th>Nombre del indicador</th>
                <th>Tipología</th>
                <th>Ámbito</th>
                <th>Territorio</th>
                <th>Periodo de referencia</th>
                <th>Valor</th>
                <th>Semáforo</th>
                <th>Ficha técnica</th>
              </tr>
            </thead>

            <tbody>
              <tr
                v-for="ind in grupo.indicadores"
                :key="ind.clave"
              >
                <td class="clave">
                  {{ ind.clave }}
                </td>

                <td class="nombre">
                  <button
                    type="button"
                    class="indicador-enlace"
                    @click="abrirFicha(ind)"
                  >
                    {{ ind.nombre }}
                  </button>

                  <small class="indicador-ayuda">
                    {{ ind.activo ? 'Activado' : 'Sin activar' }}
                    · Consultar ficha técnica
                  </small>
                </td>

                <td>{{ ind.tipologia || '—' }}</td>
                <td>{{ ind.ambito || '—' }}</td>
                <td>{{ ind.desagregacion || '—' }}</td>

                <td class="periodo">
                  {{
                    ind.periodoEsperado ??
                    'Sin periodo definido'
                  }}
                </td>

                
                <!-- VALOR OFICIAL CON COLOR DEL SEMÁFORO -->
                <td class="valor">
                  <span
                    class="valor-indicador"
                    :class="ind.semaforo ?? 'sin-color'"
                  >
                    {{
                      ind.valorValidado === null
                        ? '—'
                        : `${ind.valorValidado.toLocaleString('es-MX')} ${ind.unidad}`
                    }}
                  </span>
                </td>

                <td>
                  <span
                    class="indicador-semaforo"
                    :class="ind.semaforo ?? 'sin-color'"
                  >
                    <span class="dot"></span>
                    {{ etiquetaSemaforo(ind.semaforo) }}
                  </span>

                  <small class="indicador-ayuda">
                    {{ ind.mensaje }}
                  </small>
                </td>

                <td class="celda-ficha">
                  <button
                    type="button"
                    class="ficha-button"
                    :aria-label="`Abrir ficha técnica de ${ind.nombre}`"
                    @click="abrirFicha(ind)"
                  >
                    Ver ficha ↗
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </article>

      <div
        v-if="agrupaciones.length === 0"
        class="sin-resultados"
      >
        <strong>No se encontraron indicadores</strong>

        <p>
          Modifica los filtros de búsqueda
          para consultar otros indicadores.
        </p>

        <button
          type="button"
          class="clear-button"
          @click="limpiarFiltros"
        >
          Mostrar todos
        </button>
      </div>
    </section>

    <footer class="nota-metodologica">
      <strong>Información metodológica</strong>

      <p>
        Las fichas técnicas muestran la información
        descriptiva de los indicadores del catálogo SIIP.

        Una ficha registrada o activada no equivale
        a un resultado publicado.

        La fórmula, línea base, meta y regla de semaforización
        son información documental; su presencia no acredita
        que la configuración operativa esté autorizada.
      </p>
    </footer>
  </div>

  <!-- MODAL DE FICHA TÉCNICA -->
  <FichaTecnicaModal
    v-if="fichaSeleccionada"
    :key="fichaSeleccionada.clave"
    :indicador="fichaSeleccionada"
    :semaforo="fichaSeleccionada.semaforo"
    :periodo-validado="fichaSeleccionada.periodoValidado"
    :periodo-esperado="fichaSeleccionada.periodoEsperado"
    :valor-validado="fichaSeleccionada.valorValidado"
    :mensaje-estado="fichaSeleccionada.mensaje"
    :version-publicacion="fichaSeleccionada.versionPublicacion"
    :version-regla="fichaSeleccionada.versionRegla"
    :meta-esperada="fichaSeleccionada.metaEsperada"
    :umbral-verde="fichaSeleccionada.umbralVerde"
    @cerrar="cerrarFicha"
  />
</template>

<style scoped>
.consulta {
  --wine: #70273b;
  --deep: #431c2a;
  --gold: #c69a4b;
  --line: var(--siip-line);
  --muted: var(--siip-muted);

  max-width: 1540px;
  margin: 0 auto;
  padding-bottom: 35px;
  color: #282c33;
}

.page-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 16px;
  margin-bottom: 22px;
}

.eyebrow {
  display: block;
  color: var(--siip-gold-ink);
  font-size: 13px;
  font-weight: 800;
  letter-spacing: .12em;
}

.page-header h1 {
  margin: 9px 0;
  color: var(--deep);
  font: 500 clamp(28px, 3vw, 38px) Georgia, serif;
}

.page-header p {
  margin: 0;
  color: var(--muted);
  font-size: 13px;
  line-height: 1.7;
}

.total-general {
  display: grid;
  justify-items: center;
  min-width: 135px;
  padding: 16px;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: white;
}

.total-general strong {
  color: var(--wine);
  font-size: 32px;
}

.total-general span {
  color: var(--muted);
  font-size: 13px;
}

.resumen-general {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 12px;
  margin-bottom: 20px;
}

.resumen-item {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  padding: 16px;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: white;
}

.resumen-item strong {
  font-size: 23px;
}

.resumen-item > span:last-child {
  color: #62636a;
  font-size: 13px;
}

.dot {
  display: inline-block;
  width: 12px;
  height: 12px;
  flex: 0 0 12px;
  border-radius: 50%;
  background: #a5adb5;
}

.verde .dot {
  background: #2ca25f;
}

.amarillo .dot {
  background: #efb72e;
}

.rojo .dot {
  background: #db4a4a;
}

.gris .dot {
  background: #a5adb5;
}

.sin-color .dot {
  background: transparent;
  border: 2px dashed #245a81;
}

.grupo-semaforo.sin-color,
.grupo-alerta.sin-color,
.indicador-semaforo.sin-color {
  background: #eaf3f9;
  color: #245a81;
}

.filters-panel {
  padding: var(--siip-panel-padding);
  margin-bottom: 15px;
  border: 1px solid var(--line);
  border-radius: var(--siip-radius-panel);
  background: white;
}

.filters {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
}

.filters label {
  display: grid;
  gap: 8px;
  min-width: 0;
  color: #48444a;
  font-size: 13px;
  font-weight: 750;
}

.filters input,
.filters select {
  width: 100%;
  height: 42px;
}

.resultados-info {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px;
  margin-bottom: 15px;
  color: var(--muted);
  font-size: 13px;
}

.resultados-info strong {
  color: var(--wine);
}

.periodo-etiqueta {
  display: inline-block;
  margin-left: 10px;
  padding: 4px 8px;
  border-radius: 7px;
  background: #f4ecee;
  color: var(--wine);
  font-size: 13px;
  font-weight: 750;
}

.clear-button,
.actualizar-button,
.ficha-button {
  padding: 10px 14px;
  border: 1px solid var(--gold);
  border-radius: 8px;
  background: #fff;
  color: var(--wine);
  font: inherit;
  font-size: 13px;
  font-weight: 800;
  cursor: pointer;
  transition: background .2s;
}

.clear-button:hover,
.actualizar-button:hover,
.ficha-button:hover {
  background: #faf5f0;
}

.actualizar-button:disabled {
  opacity: .55;
  cursor: not-allowed;
}

.grupos {
  display: grid;
  gap: 12px;
}

.grupo {
  overflow: hidden;
  background: white;
  border: 1px solid var(--line);
  border-radius: 13px;
  box-shadow: 0 8px 22px #382c2608;
}

.grupo-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  gap: 16px;
  padding: 16px;
  border: 0;
  background: white;
  color: var(--deep);
  text-align: left;
  cursor: pointer;
  transition: background .2s, box-shadow .2s;
}

.grupo-header:hover {
  background: #faf7f6;
}

.grupo-header.abierto {
  background: linear-gradient(110deg, #70273b, #8b3650);
  color: white;
  box-shadow: inset 0 1px #ffffff20;
}

.grupo-titulo {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
}

.grupo-titulo h2 {
  margin: 0;
  font-size: 14px;
  font-weight: 800;
  line-height: 1.5;
}

.grupo-titulo small {
  display: block;
  margin-top: 5px;
  font-size: 13px;
  opacity: .8;
}

.chevron {
  flex-shrink: 0;
  font-size: 24px;
  line-height: 1;
}

.grupo-derecha {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  flex-wrap: wrap;
  gap: 12px;
}

.grupo-conteo {
  font-size: 13px;
  white-space: nowrap;
  opacity: .8;
}

.grupo-semaforo {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
  border-radius: 20px;
  background: #f0f1f3;
  color: #606b78;
  font-size: 13px;
  font-weight: 800;
  white-space: nowrap;
}

.grupo-alerta {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  padding: 12px 16px;
  border-bottom: 1px solid var(--line);
  font-size: 13px;
  font-weight: 800;
}

.alerta-icono {
  display: grid;
  place-items: center;
  width: 19px;
  height: 19px;
  border-radius: 50%;
  border: 1px solid currentColor;
  font-size: 13px;
  font-weight: 900;
}

.tabla-contenedor {
  width: 100%;
  max-width: 100%;
  overflow-x: auto;
  scrollbar-gutter: stable;
}

.tabla-contenedor table {
  width: 100%;
  min-width: 1260px;
  border-collapse: collapse;
  text-align: left;
}

.tabla-contenedor th,
.tabla-contenedor td {
  padding: 12px;
  border-bottom: 1px solid #eeeae6;
  font-size: 13px;
  vertical-align: middle;
}

.tabla-contenedor th {
  background: #faf9f7;
  color: #67707a;
  font-weight: 800;
  text-transform: uppercase;
  letter-spacing: .03em;
}

.tabla-contenedor tbody tr:hover {
  background: #fcfaf8;
}

.tabla-contenedor tbody tr:last-child td {
  border-bottom: 0;
}

td.clave {
  color: var(--wine);
  font-weight: 800;
  white-space: nowrap;
}

td.nombre {
  min-width: 250px;
  line-height: 1.6;
}

td.periodo,
td.valor {
  white-space: nowrap;
}

.indicador-enlace {
  min-height: var(--siip-control-height);
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--wine);
  font: inherit;
  font-weight: 800;
  line-height: 1.6;
  text-align: left;
  cursor: pointer;
  transition: color .2s;
}

.indicador-enlace:hover {
  color: var(--siip-gold-ink);
  text-decoration: underline;
}

.indicador-ayuda {
  display: block;
  margin-top: 5px;
  color: #929098;
  font-size: 13px;
  line-height: 1.5;
}

/* BOTÓN COMPLETO Y COLUMNA VISIBLE */
.ficha-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 112px;
  box-sizing: border-box;
  padding: 10px 12px;
  white-space: nowrap;
}

.tabla-contenedor th:last-child,
.tabla-contenedor td:last-child {
  position: sticky;
  right: 0;
  z-index: 1;
  min-width: 154px;
  width: 154px;
  background: #faf9f7;
  box-shadow: -7px 0 12px rgba(67, 28, 42, .055);
}

.tabla-contenedor td:last-child {
  background: #fff;
}

.tabla-contenedor tbody tr:hover td:last-child {
  background: #fcfaf8;
}

.indicador-semaforo {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 8px;
  border-radius: 20px;
  font-size: 13px;
  font-weight: 800;
  white-space: nowrap;
}

.indicador-semaforo.verde {
  background: #e8f5ed;
  color: #217447;
}

.indicador-semaforo.amarillo {
  background: #fff4d5;
  color: #906821;
}

.indicador-semaforo.rojo {
  background: #fde6e6;
  color: #a62b2b;
}

.indicador-semaforo.gris {
  background: #edf0f3;
  color: #626e7a;
}

.indicador-semaforo .dot {
  width: 10px;
  height: 10px;
  flex-basis: 10px;
}

.sin-resultados {
  display: grid;
  justify-items: center;
  gap: 8px;
  padding: 32px;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: white;
  color: var(--muted);
  text-align: center;
  font-size: 13px;
}

.sin-resultados strong {
  color: var(--deep);
  font-size: 15px;
}

.sin-resultados p {
  margin: 0;
  line-height: 1.7;
}

.nota-metodologica {
  margin: 24px 0;
  padding: 16px;
  border-left: 4px solid var(--wine);
  border-radius: 0 10px 10px 0;
  background: #faf8f5;
  color: #6c6a70;
  font-size: 13px;
  line-height: 1.8;
}

.nota-metodologica strong {
  color: var(--wine);
}

.nota-metodologica p {
  margin: 8px 0 0;
}

@media (max-width: 1150px) {
  .filters {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 800px) {
  .resumen-general {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .grupo-header {
    align-items: flex-start;
    flex-direction: column;
  }

  .grupo-derecha {
    width: 100%;
    justify-content: space-between;
  }
}

@media (max-width: 550px) {
  .filters {
    grid-template-columns: 1fr;
  }

  .resumen-general {
    gap: 8px;
  }

  .resumen-item {
    padding: 12px;
  }

  .grupo-header {
    padding: 12px;
  }

  .grupo-alerta {
    padding: 8px 12px;
  }

  .periodo-etiqueta {
    margin: 8px 0 0;
  }
}

@media (prefers-reduced-motion: reduce) {
  .grupo-header,
  .indicador-enlace,
  .ficha-button,
  .clear-button,
  .actualizar-button {
    transition: none;
  }
}


/* ==========================================
   VALOR DEL INDICADOR SEGÚN SEMÁFORO
   ========================================== */

.valor-indicador {
  display: inline-block;
  font-size: 16px;
  font-weight: 900;
  white-space: nowrap;
  letter-spacing: -0.02em;
}

.valor-indicador.rojo {
  color: #c32f3f;
}

.valor-indicador.amarillo {
  color: #9a6a10;
}

.valor-indicador.verde {
  color: #217447;
}

.valor-indicador.gris {
  color: #626e7a;
}

.valor-indicador.sin-color {
  color: #777d85;
}

</style>
