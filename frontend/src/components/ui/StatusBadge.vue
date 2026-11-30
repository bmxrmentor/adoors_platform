<script setup lang="ts">
import { computed } from 'vue';
import { STAGES, type StageKey } from '@/utils/stages';

const props = defineProps<{ stage: StageKey }>();
const meta = computed(() => STAGES[props.stage]);
</script>

<template>
  <!-- Ícono + texto siempre: nunca solo color -->
  <span :class="['inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[13px] font-semibold leading-4', meta.classes]">
    <component :is="meta.icon" class="size-4 shrink-0" aria-hidden="true" />
    {{ meta.label }}
  </span>
</template>
