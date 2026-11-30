<script setup lang="ts">
import { computed } from 'vue';
import { Button, type ButtonVariants } from '@/components/ui/button';
import { useOnline } from '@/composables/useOnline';

/**
 * Botón de shadcn con estado "guardando": mantiene su ancho y cambia el texto (sin spinner).
 * Un botón que escribe datos (`type="submit"` o `writes`) se deshabilita sin conexión.
 */
const props = withDefaults(
  defineProps<{
    variant?: ButtonVariants['variant'];
    size?: ButtonVariants['size'];
    type?: 'button' | 'submit' | 'reset';
    loading?: boolean;
    loadingText?: string;
    disabled?: boolean;
    block?: boolean;
    writes?: boolean;
  }>(),
  { type: 'button', loadingText: 'Un momento…' },
);

const online = useOnline();
const offline = computed(() => (props.type === 'submit' || props.writes) && !online.value);
const isDisabled = computed(() => props.disabled || props.loading || offline.value);
</script>

<template>
  <Button
    :variant="variant"
    :size="size"
    :type="type"
    :disabled="isDisabled"
    :aria-busy="loading || undefined"
    :title="offline ? 'Sin conexión' : undefined"
    :class="block && 'w-full'"
  >
    <slot v-if="!loading" />
    <template v-else>{{ loadingText }}</template>
  </Button>
</template>
