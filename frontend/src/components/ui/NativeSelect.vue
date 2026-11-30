<script setup lang="ts">
import { ChevronDown } from '@lucide/vue'
import { cn } from '@/lib/utils'

/** <select> nativo con los tokens: en celular abre el selector del teléfono. */
const model = defineModel<string>()
defineProps<{ id?: string; disabled?: boolean; class?: string }>()
</script>

<template>
  <div class="relative">
    <select
      :id="id"
      v-model="model"
      :disabled="disabled"
      :class="cn('border-input h-11 w-full appearance-none rounded-md border bg-transparent pl-3 pr-9 text-base shadow-xs outline-none focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-3 disabled:cursor-not-allowed disabled:opacity-50', $props.class)"
    >
      <slot />
    </select>
    <ChevronDown class="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
  </div>
</template>
