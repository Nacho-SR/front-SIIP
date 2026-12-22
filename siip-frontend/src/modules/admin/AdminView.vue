
<script setup lang="ts">
import { useRoute } from 'vue-router';
import './admin.css';

const route = useRoute();
</script>

<template>
  <div class="admin">

    <!-- =====================================
         ENCABEZADO
    ====================================== -->

    <header
      v-if="route.name !== 'AdministradorNuevoIndicador'"
      class="encabezado"
    >
      <div>
        <span class="eyebrow">
          GESTIÓN Y CONFIGURACIÓN
        </span>

        <h1>Administración</h1>

      </div>

      <span class="etiqueta">
        Acceso administrativo
      </span>
    </header>

    <!-- =====================================
         CONTENIDO DE LA RUTA
    ====================================== -->

    <router-view :key="route.path" />

  </div>
</template>
