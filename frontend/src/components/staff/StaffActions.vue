<script setup lang="ts">
import { computed } from 'vue';
import { MailPlus, Pencil, Power, RotateCcw, Trash2 } from '@lucide/vue';
import type { StaffUser } from '@/api/users';
import { Button } from '@/components/ui/button';
import LoadingButton from '@/components/ui/LoadingButton.vue';

/**
 * Botones de una persona en Personal (los comparten la tabla de escritorio y las tarjetas del celular).
 * En la tabla (`compact`) son solo íconos con su nombre en `aria-label` y `title`, para que quepan en una fila.
 */
const props = defineProps<{ user: StaffUser; compact?: boolean }>();
defineEmits<{ edit: []; resend: []; toggle: []; remove: []; restore: [] }>();

const size = computed(() => (props.compact ? 'icon-sm' : 'default'));
const toggleLabel = computed(() => (props.user.status === 'ACTIVE' ? 'Desactivar' : 'Reactivar'));
/** En compacto el texto se vuelve etiqueta accesible; en tarjetas se ve */
const named = (label: string) => (props.compact ? { 'aria-label': `${label}: ${props.user.fullName}`, title: label } : {});
</script>

<template>
  <div :class="['flex gap-2', compact ? 'flex-nowrap justify-end gap-1' : 'flex-wrap']">
    <template v-if="user.deletedAt">
      <LoadingButton variant="outline" :size="size" writes v-bind="named('Restaurar')" @click="$emit('restore')">
        <RotateCcw v-if="compact" aria-hidden="true" /><template v-else>Restaurar</template>
      </LoadingButton>
    </template>
    <template v-else>
      <Button variant="outline" :size="size" v-bind="named('Editar')" @click="$emit('edit')">
        <Pencil aria-hidden="true" /><template v-if="!compact"> Editar</template>
      </Button>
      <LoadingButton v-if="user.invitePending" variant="outline" :size="size" writes v-bind="named('Reenviar invitación')" @click="$emit('resend')">
        <MailPlus v-if="compact" aria-hidden="true" /><template v-else>Reenviar invitación</template>
      </LoadingButton>
      <LoadingButton :variant="user.status === 'ACTIVE' ? 'ghost' : 'outline'" :size="size" writes v-bind="named(toggleLabel)" @click="$emit('toggle')">
        <Power v-if="compact" aria-hidden="true" /><template v-else>{{ toggleLabel }}</template>
      </LoadingButton>
      <LoadingButton variant="ghost" :size="size" class="text-destructive" writes v-bind="named('Eliminar')" @click="$emit('remove')">
        <Trash2 v-if="compact" aria-hidden="true" /><template v-else>Eliminar</template>
      </LoadingButton>
    </template>
  </div>
</template>
