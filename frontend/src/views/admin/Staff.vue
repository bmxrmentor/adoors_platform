<script setup lang="ts">
import { computed, ref } from 'vue';
import { Pencil, UserPlus } from '@lucide/vue';
import usersApi, { type StaffUser } from '@/api/users';
import { errorMessage } from '@/api/api';
import type { Role } from '@/api/types';
import { useAsync } from '@/composables/useAsync';
import { useConfirm } from '@/composables/useConfirm';
import { useNotify } from '@/composables/useNotify';
import { useSessionStore } from '@/stores/session';
import { ROLE_LABEL } from '@/router/nav';
import { formatRelative } from '@/utils/format';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import EmptyState from '@/components/ui/EmptyState.vue';
import ErrorState from '@/components/ui/ErrorState.vue';
import LoadingButton from '@/components/ui/LoadingButton.vue';
import PageHeader from '@/components/ui/PageHeader.vue';
import StaffFormModal from '@/components/staff/StaffFormModal.vue';

const session = useSessionStore();
const notify = useNotify();
const { confirmar } = useConfirm();

const showDeleted = ref(false);
const { data, loading, error, isEmpty, reload } = useAsync(() => usersApi.list({ limit: 100, deleted: showDeleted.value }).then((r) => r.data.items));

// Qué roles puede dar cada uno (la regla real la valida el backend: role-rules.ts)
const MANAGEABLE: Record<Role, Role[]> = {
  SUPERADMIN: ['SUPERADMIN', 'DIRECTOR', 'ADMIN', 'SELLER', 'INSTALLER'],
  DIRECTOR: ['DIRECTOR', 'ADMIN', 'SELLER', 'INSTALLER'],
  ADMIN: ['ADMIN', 'SELLER', 'INSTALLER'],
  SELLER: [],
  INSTALLER: [],
};
const manageable = computed(() => MANAGEABLE[session.role ?? 'SELLER']);
const canManage = (u: StaffUser) => manageable.value.includes(u.role) && u.id !== session.user?.id;

// Un solo formulario para alta (user = null) y edición
const formOpen = ref(false);
const editingUser = ref<StaffUser | null>(null);
const openCreate = () => {
  editingUser.value = null;
  formOpen.value = true;
};
const openEdit = (u: StaffUser) => {
  editingUser.value = u;
  formOpen.value = true;
};

const act = async (fn: () => Promise<unknown>, ok: string) => {
  try {
    await fn();
    notify.success(ok);
    await reload();
  } catch (e) {
    notify.error(errorMessage(e));
  }
};

const resend = (u: StaffUser) => act(() => usersApi.resendInvite(u.id), `Invitación reenviada a ${u.email}`);

const toggle = async (u: StaffUser) => {
  const disable = u.status === 'ACTIVE';
  const ok = await confirmar({
    title: disable ? `¿Desactivar a ${u.fullName}?` : `¿Reactivar a ${u.fullName}?`,
    message: disable ? 'Su sesión se cierra al momento y no podrá entrar. Sus órdenes y su historial se conservan.' : undefined,
    confirmText: disable ? 'Desactivar' : 'Reactivar',
    danger: disable,
  });
  if (ok) await act(() => usersApi.update(u.id, { status: disable ? 'DISABLED' : 'ACTIVE' }), disable ? 'Cuenta desactivada' : 'Cuenta reactivada');
};

const remove = async (u: StaffUser) => {
  const ok = await confirmar({
    title: `¿Eliminar a ${u.fullName}?`,
    message: 'No se borra nada: queda fuera de las listas y sin acceso, y sus órdenes e historial conservan su nombre. Se puede restaurar.',
    confirmText: 'Eliminar',
    danger: true,
  });
  if (ok) await act(() => usersApi.remove(u.id), 'Usuario eliminado');
};

const restore = (u: StaffUser) => act(() => usersApi.restore(u.id), 'Usuario restaurado (queda desactivado hasta que lo reactives)');
const toggleDeleted = async (value: boolean) => {
  showDeleted.value = value;
  await reload();
};
</script>

<template>
  <PageHeader title="Personal" description="Vendedores, instaladores y administración. Tú les pones su contraseña o les mandas una invitación por correo.">
    <template #action>
      <Button @click="openCreate"><UserPlus aria-hidden="true" /> Nueva persona</Button>
    </template>
  </PageHeader>

  <label class="mb-4 flex items-center gap-2 text-sm">
    <Switch :model-value="showDeleted" aria-label="Ver eliminados" @update:model-value="toggleDeleted" />
    Ver eliminados
  </label>

  <!-- loading: skeleton con la misma forma que el contenido -->
  <div v-if="loading" class="grid gap-3 md:grid-cols-2">
    <Skeleton v-for="n in 4" :key="n" class="h-32 rounded-xl" aria-hidden="true" />
  </div>

  <ErrorState v-else-if="error" :message="error" @retry="reload" />

  <EmptyState v-else-if="isEmpty" :title="showDeleted ? 'No hay usuarios eliminados' : 'Aún no hay personal'" :description="showDeleted ? undefined : 'Agrega a la primera persona para que entre al portal.'">
    <template v-if="!showDeleted" #action><Button @click="openCreate">Nueva persona</Button></template>
  </EmptyState>

  <ul v-else class="grid gap-3 md:grid-cols-2">
    <li v-for="u in data" :key="u.id">
      <Card class="gap-3 p-4">
        <div class="flex items-start justify-between gap-3">
          <div class="min-w-0">
            <h2 class="t-h3 truncate">{{ u.fullName }}</h2>
            <p class="t-body-sm truncate text-muted-foreground">{{ u.email }}</p>
            <p v-if="u.phone" class="t-body-sm text-muted-foreground"><a :href="`tel:${u.phone}`" class="underline-offset-4 hover:underline">{{ u.phone }}</a></p>
          </div>
          <Badge variant="secondary" class="shrink-0">{{ ROLE_LABEL[u.role] }}</Badge>
        </div>
        <p class="t-body-sm text-muted-foreground">
          <template v-if="u.deletedAt">Eliminado</template>
          <template v-else-if="u.status === 'DISABLED'">Cuenta desactivada</template>
          <template v-else-if="u.invitePending">Invitación pendiente</template>
          <template v-else>Último acceso: <time :datetime="u.lastLoginAt ?? undefined">{{ formatRelative(u.lastLoginAt) }}</time></template>
        </p>
        <div v-if="canManage(u)" class="flex flex-wrap gap-2">
          <template v-if="u.deletedAt">
            <LoadingButton variant="outline" writes @click="restore(u)">Restaurar</LoadingButton>
          </template>
          <template v-else>
            <Button variant="outline" @click="openEdit(u)"><Pencil aria-hidden="true" /> Editar</Button>
            <LoadingButton v-if="u.invitePending" variant="outline" writes @click="resend(u)">Reenviar invitación</LoadingButton>
            <LoadingButton :variant="u.status === 'ACTIVE' ? 'ghost' : 'outline'" writes @click="toggle(u)">{{ u.status === 'ACTIVE' ? 'Desactivar' : 'Reactivar' }}</LoadingButton>
            <LoadingButton variant="ghost" class="text-destructive" writes @click="remove(u)">Eliminar</LoadingButton>
          </template>
        </div>
      </Card>
    </li>
  </ul>

  <StaffFormModal v-model:open="formOpen" :user="editingUser" :roles="manageable" :self-id="session.user?.id" @saved="reload" />
</template>
