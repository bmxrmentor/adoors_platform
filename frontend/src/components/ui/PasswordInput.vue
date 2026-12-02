<script setup lang="ts">
import { ref } from 'vue';
import { Eye, EyeOff } from '@lucide/vue';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

/**
 * Campo de contraseña con "ojito" para verla u ocultarla. Los atributos (id, autocomplete, required,
 * aria-*) pasan directo al input para que `Field` y el gestor de contraseñas sigan funcionando igual.
 */
defineOptions({ inheritAttrs: false });
const model = defineModel<string>({ default: '' });
const visible = ref(false);
</script>

<template>
  <div class="relative">
    <Input v-bind="$attrs" v-model="model" :type="visible ? 'text' : 'password'" class="pr-12" />
    <Button
      type="button"
      variant="ghost"
      size="icon-sm"
      class="absolute inset-y-0 right-1 my-auto text-muted-foreground"
      :aria-label="visible ? 'Ocultar contraseña' : 'Mostrar contraseña'"
      :aria-pressed="visible"
      @click="visible = !visible"
    >
      <EyeOff v-if="visible" aria-hidden="true" />
      <Eye v-else aria-hidden="true" />
    </Button>
  </div>
</template>
