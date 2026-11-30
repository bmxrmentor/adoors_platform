<script setup lang="ts">
import { Toaster } from '@/components/ui/sonner';
import ConfirmDialog from '@/components/ui/ConfirmDialog.vue';
</script>

<template>
  <RouterView />
  <!-- Globales: un solo diálogo de confirmación y una sola región de avisos (aria-live) -->
  <ConfirmDialog />
  <Toaster position="top-center" />
</template>
