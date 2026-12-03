<script setup lang="ts">
import type { StaffUser } from '@/api/users';
import { formatRelative } from '@/utils/format';

/** Estado de una persona: eliminada, desactivada, invitación pendiente o su último acceso. */
defineProps<{ user: StaffUser }>();
</script>

<template>
  <template v-if="user.deletedAt">Eliminado</template>
  <template v-else-if="user.status === 'DISABLED'">Cuenta desactivada</template>
  <template v-else-if="user.invitePending">Invitación pendiente</template>
  <template v-else>Último acceso: <time :datetime="user.lastLoginAt ?? undefined">{{ formatRelative(user.lastLoginAt) }}</time></template>
</template>
