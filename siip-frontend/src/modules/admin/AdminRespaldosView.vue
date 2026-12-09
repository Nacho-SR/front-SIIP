<script setup lang="ts">
import ListaPaginada from '../../components/ListaPaginada.vue';
import { computed, ref } from 'vue';

// ============================================
// TIPOS
// ============================================

type Frecuencia =
  | 'mensual'
  | 'trimestral'
  | 'semestral'
  | 'anual';

interface Periodo {
  clave: string;
  nombre: string;
  inicio: string;
  fin: string;
}

interface Respaldo {
  id: string;
  periodoClave: string;
  nombre: string;
  cantidadReportes: number;
  generadoEn: string;
  estado: 'disponible' | 'procesando' | 'error';
}

// ============================================
// CONFIGURACIÓN INICIAL
// ============================================

// No se consulta el backend en esta fase.
// No se crean respaldos ficticios.

const respaldos = ref<Respaldo[]>([]);

const ahora = new Date();

const anioActual = ahora.getFullYear();

const anio = ref(anioActual);
const frecuencia = ref<Frecuencia>('mensual');

const meses = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre'
];

// ============================================
// AÑOS DISPONIBLES
// ============================================

// La interfaz admite períodos futuros para
// planificación, pero no los considera
// respaldos existentes.

const aniosDisponibles = computed(() =>
  Array.from(
    { length: 7 },
    (_, indice) => anioActual - 5 + indice
  )
);

// ============================================
// FECHAS
// ============================================

function fechaISO(
  year: number,
  month: number,
  day: number
): string {
  return [
    String(year),
    String(month).padStart(2, '0'),
    String(day).padStart(2, '0')
  ].join('-');
}

function ultimoDia(
  year: number,
  month: number
): number {
  return new Date(year, month, 0).getDate();
}

function crearPeriodo(
  clave: string,
  nombre: string,
  year: number,
  mesInicio: number,
  mesFin: number
): Periodo {
  return {
    clave,
    nombre,
    inicio: fechaISO(year, mesInicio, 1),
    fin: fechaISO(
      year,
      mesFin,
      ultimoDia(year, mesFin)
    )
  };
}

// ============================================
// GENERAR PERÍODOS NATURALES
// ============================================

const periodos = computed<Periodo[]>(() => {
  const year = anio.value;

  if (frecuencia.value === 'mensual') {
    return meses.map((nombre, indice) =>
      crearPeriodo(
        `${year}-M${String(indice + 1).padStart(2, '0')}`,
        `${nombre} ${year}`,
        year,
        indice + 1,
        indice + 1
      )
    );
  }

  if (frecuencia.value === 'trimestral') {
    return Array.from(
      { length: 4 },
      (_, indice) => {
        const inicio = indice * 3 + 1;

        return crearPeriodo(
          `${year}-T${indice + 1}`,
          `Trimestre ${indice + 1} · ${year}`,
          year,
          inicio,
          inicio + 2
        );
      }
    );
  }

  if (frecuencia.value === 'semestral') {
    return [
      crearPeriodo(
        `${year}-S1`,
        `Primer semestre · ${year}`,
        year,
        1,
        6
      ),

      crearPeriodo(
        `${year}-S2`,
        `Segundo semestre · ${year}`,
        year,
        7,
        12
      )
    ];
  }

  return [
    crearPeriodo(
      `${year}-A1`,
      `Año ${year}`,
      year,
      1,
      12
    )
  ];
});

// ============================================
// PERÍODO SELECCIONADO
// ============================================

const periodoClave = ref('');

const periodoSeleccionado = computed(() =>
  periodos.value.find(
    periodo => periodo.clave === periodoClave.value
  ) ?? null
);

const respaldoSeleccionado = computed(() =>
  respaldos.value.find(
    respaldo =>
      respaldo.periodoClave ===
      periodoSeleccionado.value?.clave
  ) ?? null
);

// ============================================
// CONTADORES
// ============================================

const totalRespaldos = computed(() =>
  respaldos.value.length
);

const respaldosDisponibles = computed(() =>
  respaldos.value.filter(
    respaldo => respaldo.estado === 'disponible'
  ).length
);

const respaldosPendientes = computed(() =>
  respaldos.value.filter(
    respaldo => respaldo.estado !== 'disponible'
  ).length
);

// ============================================
// CAMBIO DE FILTROS
// ============================================

function cambiarFrecuencia(
  value: Event
) {
  const elemento =
    value.target as HTMLSelectElement;

  frecuencia.value =
    elemento.value as Frecuencia;

  periodoClave.value = '';
}

function cambiarAnio(value: Event) {
  const elemento =
    value.target as HTMLSelectElement;

  anio.value = Number(elemento.value);
  periodoClave.value = '';
}

// ============================================
// ESTADO FUTURO DE INTEGRACIÓN
// ============================================

// Las descargas quedan intencionalmente
// deshabilitadas hasta implementar:
// - Consulta de reportes por período.
// - Generación de paquete en backend.
// - Almacenamiento en Cloudflare.
// - Comprobación de integridad.
// - Auditoría de descargas.

// No se generan archivos simulados ni se
// afirma que ya existen respaldos reales.

const descargasHabilitadas = false;
</script>

<template>
  <section class="panel admin-respaldos">

    <!-- ENCABEZADO -->

    <div class="panel-header">
      <div>
        <span class="eyebrow">
          ADMINISTRACIÓN / SEGURIDAD DE DATOS
        </span>

        <h2>Respaldos por período</h2>

        <p>
          Consulta los períodos institucionales
          y administra la disponibilidad futura
          de sus paquetes de reportes.
        </p>
      </div>

      <span class="etapa">
        En preparación
      </span>
    </div>

    <!-- INFORMACIÓN -->

    <div class="informacion">
      <div class="informacion-icono">
        ♧
      </div>

      <div>
        <strong>
          Respaldo institucional de reportes
        </strong>

        <p>
          Cada período podrá disponer de una
          copia almacenada en la nube y otra
          descargable para el Administrador.
          Actualmente no se generan,
          almacenan ni descargan archivos.
        </p>
      </div>
    </div>

    <!-- RESUMEN -->

    <div class="resumen">
      <div class="resumen-item">
        <span>Paquetes registrados</span>

        <strong>
          {{ totalRespaldos }}
        </strong>
      </div>

      <div class="resumen-item">
        <span>Disponibles</span>

        <strong>
          {{ respaldosDisponibles }}
        </strong>
      </div>

      <div class="resumen-item">
        <span>Pendientes</span>

        <strong>
          {{ respaldosPendientes }}
        </strong>
      </div>
    </div>

    <!-- SERVICIOS -->

    <div class="servicios">
      <article class="servicio">
        <span class="servicio-icono">☁</span>

        <div>
          <h3>Almacenamiento en la nube</h3>

          <p>
            Integración futura con Cloudflare.
            Permitirá conservar los paquetes
            generados por período.
          </p>

          <span class="servicio-estado">
            No conectado
          </span>
        </div>
      </article>

      <article class="servicio">
        <span class="servicio-icono">↓</span>

        <div>
          <h3>Respaldo local</h3>

          <p>
            Permitirá descargar una segunda
            copia del paquete correspondiente
            al período seleccionado.
          </p>

          <span class="servicio-estado">
            No disponible
          </span>
        </div>
      </article>
    </div>

    <!-- FILTROS -->

    <section class="seleccion-periodo">
      <div class="seccion-header">
        <span class="etiqueta">
          CONSULTA DE PERÍODOS
        </span>

        <h3>Seleccionar período</h3>

        <p>
          Elige la frecuencia, el año
          y el intervalo natural que
          deseas consultar.
        </p>
      </div>

      <div class="filtros">

        <label>
          Frecuencia

          <select
            :value="frecuencia"
            @change="cambiarFrecuencia"
          >
            <option value="mensual">
              Mensual
            </option>

            <option value="trimestral">
              Trimestral
            </option>

            <option value="semestral">
              Semestral
            </option>

            <option value="anual">
              Anual
            </option>
          </select>
        </label>

        <label>
          Año

          <select
            :value="anio"
            @change="cambiarAnio"
          >
            <option
              v-for="year in aniosDisponibles"
              :key="year"
              :value="year"
            >
              {{ year }}
            </option>
          </select>
        </label>

        <label>
          Período

          <select v-model="periodoClave">
            <option value="">
              Seleccionar período
            </option>

            <option
              v-for="periodo in periodos"
              :key="periodo.clave"
              :value="periodo.clave"
            >
              {{ periodo.nombre }}
            </option>
          </select>
        </label>

      </div>

      <!-- PERÍODO SELECCIONADO -->

      <div
        v-if="periodoSeleccionado"
        class="detalle-periodo"
      >
        <div>
          <span class="etiqueta">
            PERÍODO SELECCIONADO
          </span>

          <h4>
            {{ periodoSeleccionado.nombre }}
          </h4>

          <p>
            Desde:
            <strong>
              {{ periodoSeleccionado.inicio }}
            </strong>
          </p>

          <p>
            Hasta:
            <strong>
              {{ periodoSeleccionado.fin }}
            </strong>
          </p>
        </div>

        <div class="estado-periodo">
          <span>
            Estado del paquete
          </span>

          <strong>
            {{
              respaldoSeleccionado
                ? respaldoSeleccionado.estado
                : 'Sin respaldo registrado'
            }}
          </strong>
        </div>
      </div>
    </section>

    <!-- LISTADO DE RESPALDOS -->

    <section class="listado">
      <div class="seccion-header">
        <span class="etiqueta">
          ARCHIVO INSTITUCIONAL
        </span>

        <h3>Paquetes de reportes</h3>

        <p>
          Aquí aparecerán los respaldos
          disponibles cuando el backend
          incorpore la generación y consulta
          de paquetes.
        </p>
      </div>

      <div
        v-if="!respaldos.length"
        class="estado-vacio"
      >
        <div class="vacio-icono">
          ▤
        </div>

        <h4>
          No hay respaldos registrados
        </h4>

        <p>
          La integración con reportes
          y almacenamiento está pendiente.
          Este listado permanecerá vacío
          hasta conectar los servicios reales.
        </p>
      </div>

      <div
        v-else
        class="tabla-scroll"
      >
        <ListaPaginada :elementos="respaldos" v-slot="{ filas }"><table>
          <thead>
            <tr>
              <th>Paquete</th>
              <th>Reportes</th>
              <th>Estado</th>
              <th>Generado</th>
            </tr>
          </thead>

          <tbody>
            <tr
              v-for="respaldo in filas"
              :key="respaldo.id"
            >
              <td>
                {{ respaldo.nombre }}
              </td>

              <td>
                {{ respaldo.cantidadReportes }}
              </td>

              <td>
                {{ respaldo.estado }}
              </td>

              <td>
                {{ respaldo.generadoEn }}
              </td>
            </tr>
          </tbody>
        </table></ListaPaginada>
      </div>

      <!-- DESCARGA FUTURA -->

      <div class="descarga">
        <div>
          <strong>
            Descargar copia de seguridad
          </strong>

          <p>
            Cuando exista un respaldo real,
            se habilitará la descarga
            del paquete completo del período.
          </p>
        </div>

        <button
          type="button"
          class="btn-principal"
          :disabled="
            !descargasHabilitadas ||
            respaldoSeleccionado?.estado !==
              'disponible'
          "
          title="La descarga estará disponible en una fase posterior"
        >
          ↓ Descargar respaldo
        </button>
      </div>
    </section>

    <!-- NOTA DE SEGURIDAD -->

    <p class="nota-final">
      Los respaldos futuros deberán conservar
      el período de referencia, los reportes
      incluidos, las versiones correspondientes,
      su integridad y el historial de operaciones.
      Solo el Administrador podrá descargar
      paquetes institucionales.
    </p>

  </section>
</template>

<style scoped>
.admin-respaldos {
  --wine: #70273b;
  --blue: #245a81;
  --gold: #c69a4b;
  --border: #e5e3e0;
  color: #30343a;
}

.panel-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 18px;
  margin-bottom: 24px;
}

.panel-header h2 {
  margin: 7px 0;
  color: var(--wine);
}

.panel-header p {
  margin: 0;
  color: #6c747e;
  line-height: 1.6;
}

.etapa,
.servicio-estado {
  display: inline-flex;
  width: fit-content;
  padding: 7px 11px;
  border-radius: 30px;
  background: #f4eee5;
  color: #8b6232;
  font-size: 11px;
  font-weight: 800;
}

.informacion {
  display: flex;
  align-items: flex-start;
  gap: 16px;
  padding: 20px;
  border: 1px solid #dce6ef;
  border-radius: 12px;
  background: #f4f8fb;
}

.informacion-icono {
  display: grid;
  place-items: center;
  width: 42px;
  height: 42px;
  flex-shrink: 0;
  border-radius: 11px;
  background: #e1edf6;
  color: var(--blue);
  font-size: 24px;
}

.informacion strong {
  color: var(--blue);
}

.informacion p {
  margin: 7px 0 0;
  color: #596b78;
  font-size: 13px;
  line-height: 1.7;
}

.resumen {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
  margin: 22px 0;
}

.resumen-item {
  display: grid;
  gap: 8px;
  padding: 18px;
  border: 1px solid var(--border);
  border-radius: 11px;
  background: #fff;
}

.resumen-item span {
  color: #747b85;
  font-size: 12px;
}

.resumen-item strong {
  color: var(--blue);
  font-size: 25px;
  font-weight: 800;
}

.servicios {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px;
  margin-bottom: 26px;
}

.servicio {
  display: flex;
  gap: 14px;
  padding: 20px;
  border: 1px solid var(--border);
  border-radius: 12px;
  background: #fff;
}

.servicio-icono {
  display: grid;
  place-items: center;
  flex-shrink: 0;
  width: 44px;
  height: 44px;
  border-radius: 10px;
  background: #edf4f9;
  color: var(--blue);
  font-size: 23px;
}

.servicio h3 {
  margin: 0 0 8px;
  color: var(--wine);
  font-size: 15px;
}

.servicio p {
  color: #68717d;
  font-size: 12px;
  line-height: 1.7;
}

.seleccion-periodo,
.listado {
  margin: 23px 0;
  padding: 23px;
  border: 1px solid var(--border);
  border-radius: 12px;
  background: #fff;
}

.seccion-header {
  margin-bottom: 19px;
}

.etiqueta {
  color: var(--blue);
  font-size: 10px;
  font-weight: 800;
  letter-spacing: .12em;
}

.seccion-header h3 {
  margin: 7px 0;
  color: var(--wine);
  font-size: 18px;
}

.seccion-header p {
  margin: 0;
  color: #707985;
  font-size: 13px;
  line-height: 1.7;
}

.filtros {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 14px;
}

.filtros label {
  display: grid;
  gap: 8px;
  font-size: 12px;
  font-weight: 800;
}

.filtros select {
  width: 100%;
  min-width: 0;
  padding: 12px;
  border: 1px solid #d7dfe6;
  border-radius: 9px;
  background: #fff;
  color: #353b44;
  font: inherit;
  font-weight: 400;
}

.filtros select:focus-visible {
  outline: 3px solid var(--gold);
  outline-offset: 2px;
}

.detalle-periodo {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 18px;
  margin-top: 20px;
  padding: 18px;
  border: 1px solid #dce6ef;
  border-radius: 10px;
  background: #f5f8fb;
}

.detalle-periodo h4 {
  margin: 8px 0;
  color: var(--wine);
  font-size: 16px;
}

.detalle-periodo p {
  margin: 6px 0;
  font-size: 12px;
}

.estado-periodo {
  display: grid;
  gap: 7px;
  font-size: 12px;
}

.estado-periodo span {
  color: #697782;
}

.estado-periodo strong {
  color: var(--blue);
}

.estado-vacio {
  display: grid;
  justify-items: center;
  padding: 45px 18px;
  text-align: center;
  border: 1px dashed #d4dce4;
  border-radius: 10px;
  background: #fafbfd;
}

.vacio-icono {
  display: grid;
  place-items: center;
  width: 60px;
  height: 60px;
  border-radius: 16px;
  background: #ecf2f7;
  color: var(--blue);
  font-size: 30px;
}

.estado-vacio h4 {
  margin: 17px 0 8px;
  color: var(--wine);
}

.estado-vacio p {
  max-width: 470px;
  margin: 0;
  color: #73808d;
  font-size: 12px;
  line-height: 1.8;
}

.tabla-scroll {
  overflow-x: auto;
}

.descarga {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 20px;
  margin-top: 20px;
  padding-top: 19px;
  border-top: 1px solid var(--border);
}

.descarga strong {
  color: var(--wine);
  font-size: 14px;
}

.descarga p {
  color: #707985;
  font-size: 12px;
  line-height: 1.6;
}

.descarga button {
  flex-shrink: 0;
}

.descarga button:disabled {
  opacity: .5;
  cursor: not-allowed;
}

.nota-final {
  color: #858993;
  font-size: 11px;
  line-height: 1.8;
}

@media (max-width: 800px) {
  .servicios {
    grid-template-columns: 1fr;
  }

  .filtros {
    grid-template-columns: 1fr;
  }

  .descarga {
    flex-direction: column;
    align-items: stretch;
  }
}

@media (max-width: 600px) {
  .resumen {
    gap: 8px;
  }

  .resumen-item {
    padding: 12px 9px;
  }

  .resumen-item strong {
    font-size: 19px;
  }

  .resumen-item span {
    font-size: 10px;
  }

  .seleccion-periodo,
  .listado {
    padding: 16px;
  }

  .panel-header {
    flex-direction: column;
  }
}
</style>
