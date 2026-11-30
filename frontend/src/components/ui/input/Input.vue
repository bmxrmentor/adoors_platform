<script setup lang="ts">
import type { HTMLAttributes } from "vue"
import { computed } from "vue"
import { useVModel } from "@vueuse/core"
import { cn } from "@/lib/utils"

const props = defineProps<{
  defaultValue?: string | number
  modelValue?: string | number
  type?: string
  class?: HTMLAttributes["class"]
}>()

const emits = defineEmits<{
  (e: "update:modelValue", payload: string | number): void
}>()

const modelValue = useVModel(props, "modelValue", emits, {
  passive: true,
  defaultValue: props.defaultValue,
})

const isNumber = computed(() => props.type === "number")
/** Números: el valor 0 se ve vacío con placeholder "0" y el teléfono abre el teclado decimal. */
const shown = computed({
  get: () => (isNumber.value && (modelValue.value === 0 || modelValue.value === "0") ? "" : modelValue.value),
  set: (v) => (modelValue.value = v as string | number),
})
const onFocus = (e: FocusEvent) => {
  if (isNumber.value) (e.target as HTMLInputElement).select()
}
</script>

<template>
  <input
    v-model="shown"
    data-slot="input"
    :type="type"
    :inputmode="isNumber ? 'decimal' : undefined"
    :placeholder="isNumber ? '0' : undefined"
    :class="cn(
      'file:text-foreground placeholder:text-muted-foreground selection:bg-primary selection:text-primary-foreground border-input h-11 w-full min-w-0 rounded-md border bg-transparent px-3 py-1 text-base shadow-xs transition-[color,box-shadow] outline-none file:inline-flex file:h-7 file:border-0 file:bg-transparent file:text-sm file:font-medium disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50',
      'focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-3',
      'aria-invalid:ring-destructive/20 aria-invalid:border-destructive',
      props.class,
    )"
    @focus="onFocus"
  >
</template>
