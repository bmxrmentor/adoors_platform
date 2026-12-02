<script setup lang="ts">
import { ConfigProvider } from 'reka-ui';
import { Toaster } from '@/components/ui/sonner';
import ConfirmDialog from '@/components/ui/ConfirmDialog.vue';
</script>

<template>
  <!-- Al abrir un modal Reka bloquea el scroll del body y le suma al `padding-right` el ancho del scrollbar
       (innerWidth − clientWidth). En celular, en una ventana angosta o en la vista móvil emulada ese cálculo
       puede dar cientos de px y aprieta la página; sin compensar, a lo más se mueve ~15 px detrás del fondo. -->
  <ConfigProvider :scroll-body="{ padding: false }">
    <RouterView />
    <!-- Globales: un solo diálogo de confirmación y una sola región de avisos (aria-live) -->
    <ConfirmDialog />
    <Toaster position="top-center" />
  </ConfigProvider>
</template>
