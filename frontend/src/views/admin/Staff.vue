<script setup lang="ts">
import { computed, reactive, ref } from 'vue';
import { UserPlus } from '@lucide/vue';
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
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import EmptyState from '@/components/ui/EmptyState.vue';
import ErrorState from '@/components/ui/ErrorState.vue';
import Field from '@/components/ui/Field.vue';
import LoadingButton from '@/components/ui/LoadingButton.vue';
import NativeSelect from '@/components/ui/NativeSelect.vue';
import PageHeader from '@/components/ui/PageHeader.vue';
import ResponsiveModal from '@/components/ui/ResponsiveModal.vue';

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

const open = ref(false);
const sending = ref(false);
const formError = ref<string | null>(null);
const form = reactive({ fullName: '', email: '', phone: '', role: 'SELLER' as Role });

const invite = async () => {
  formError.value = null;
  sending.value = true;
  try {
    await usersApi.create({ fullName: form.fullName, email: form.email, phone: form.phone || undefined, role: form.role });
    open.value = false;
    Object.assign(form, { fullName: '', email: '', phone: '', role: 'SELLER' });
    notify.success('Invitación enviada');
    await reload();
  } catch (e) {
    formError.value = errorMessage(e);
  } finally {
    sending.value = false;
  }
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
  <PageHeader title="Personal" description="Vendedores, instaladores y administración. Cada persona entra con una invitación por correo.">
    <template #action>
      <Button @click="open = true"><UserPlus aria-hidden="true" /> Invitar persona</Button>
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

  <EmptyState v-else-if="isEmpty" :title="showDeleted ? 'No hay usuarios eliminados' : 'Aún no hay personal'" :description="showDeleted ? undefined : 'Invita a la primera persona para que entre al portal.'">
    <template v-if="!showDeleted" #action><Button @click="open = true">Invitar persona</Button></template>
  </EmptyState>

  <ul v-else class="grid gap-3 md:grid-cols-2">
    <li v-for="u in data" :key="u.id">
      <Card class="gap-3 p-4">
        <div class="flex items-start justify-between gap-3">
          <div class="min-w-0">
            <h2 class="t-h3 truncate">{{ u.fullName }}</h2>
            <p class="t-body-sm truncate text-muted-foreground">{{ u.email }}</p>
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
            <LoadingButton v-if="u.invitePending" variant="outline" writes @click="resend(u)">Reenviar invitación</LoadingButton>
            <LoadingButton :variant="u.status === 'ACTIVE' ? 'ghost' : 'outline'" writes @click="toggle(u)">{{ u.status === 'ACTIVE' ? 'Desactivar' : 'Reactivar' }}</LoadingButton>
            <LoadingButton variant="ghost" class="text-destructive" writes @click="remove(u)">Eliminar</LoadingButton>
          </template>
        </div>
      </Card>
    </li>
  </ul>

  <ResponsiveModal v-model:open="open" title="Invitar persona" description="Le llega un correo para crear su contraseña. El enlace vence en 72 horas.">
    <form id="invite-form" class="flex flex-col gap-4" novalidate @submit.prevent="invite">
      <p v-if="formError" role="alert" class="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-destructive">{{ formError }}</p>
      <Field v-slot="{ id }" label="Nombre completo" required><Input :id="id" v-model="form.fullName" autocomplete="off" required /></Field>
      <Field v-slot="{ id }" label="Correo" required><Input :id="id" v-model="form.email" type="email" inputmode="email" autocomplete="off" required /></Field>
      <Field v-slot="{ id }" label="Teléfono (opcional)"><Input :id="id" v-model="form.phone" type="tel" inputmode="tel" placeholder="+52 614 123 4567" /></Field>
      <Field v-slot="{ id }" label="Rol" required>
        <NativeSelect :id="id" v-model="form.role"><option v-for="r in manageable" :key="r" :value="r">{{ ROLE_LABEL[r] }}</option></NativeSelect>
      </Field>
    </form>
    <template #footer>
      <Button variant="outline" @click="open = false">Cancelar</Button>
      <LoadingButton type="submit" form="invite-form" :loading="sending" loading-text="Enviando…">Enviar invitación</LoadingButton>
    </template>
  </ResponsiveModal>
</template>
