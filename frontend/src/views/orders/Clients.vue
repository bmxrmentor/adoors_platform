<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue';
import { useDebounceFn } from '@vueuse/core';
import { Plus, Search } from '@lucide/vue';
import clientsApi, { type ClientRow } from '@/api/clients';
import usersApi, { type StaffUser } from '@/api/users';
import { errorMessage } from '@/api/api';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import LocationPicker from '@/components/clients/LocationPicker.vue';
import { Skeleton } from '@/components/ui/skeleton';
import EmptyState from '@/components/ui/EmptyState.vue';
import ErrorState from '@/components/ui/ErrorState.vue';
import Field from '@/components/ui/Field.vue';
import LoadingButton from '@/components/ui/LoadingButton.vue';
import NativeSelect from '@/components/ui/NativeSelect.vue';
import PageHeader from '@/components/ui/PageHeader.vue';
import ResponsiveModal from '@/components/ui/ResponsiveModal.vue';
import NewProspectModal from '@/components/orders/NewProspectModal.vue';
import ClientQuotes from '@/components/clients/ClientQuotes.vue';
import { useAsync } from '@/composables/useAsync';
import { useNotify } from '@/composables/useNotify';
import { useSessionStore } from '@/stores/session';
import { ROLE_LABEL } from '@/router/nav';

/** Clientes: el vendedor solo ve y edita los suyos (el backend responde 404 con lo ajeno). */
const session = useSessionStore();
const notify = useNotify();

const query = ref('');
const { data, loading, error, isEmpty, reload } = useAsync(() => clientsApi.list({ q: query.value.trim() || undefined, limit: 100 }).then((r) => r.data));
const search = useDebounceFn(reload, 300);
watch(query, () => search());

const items = computed(() => data.value?.items ?? []);
const emptyList = computed(() => !loading.value && !error.value && items.value.length === 0);

// ───────────── alta y edición ─────────────
const open = ref(false);
const editing = ref<ClientRow | null>(null);
const sending = ref(false);
const formError = ref<string | null>(null);
const form = reactive({ businessName: '', phone: '', email: '', address: '', sellerId: '' });
const sellers = ref<StaffUser[]>([]);

const edit = async (c: ClientRow | null) => {
  editing.value = c;
  Object.assign(form, { businessName: c?.businessName ?? '', phone: c?.phone ?? '', email: c?.email ?? '', address: c?.address ?? '', sellerId: c?.seller?.id ?? '' });
  formError.value = null;
  open.value = true;
  if (session.isOperations && !sellers.value.length) {
    try {
      sellers.value = (await usersApi.list({ status: 'ACTIVE', limit: 100 })).data.items.filter((u) => u.role !== 'INSTALLER');
    } catch { /* sin la lista solo se pierde reasignar */ }
  }
};

const save = async () => {
  if (form.businessName.trim().length < 2) return (formError.value = 'Escribe el nombre del cliente.');
  sending.value = true;
  formError.value = null;
  const payload = { businessName: form.businessName.trim(), phone: form.phone.trim(), email: form.email.trim(), address: form.address.trim() };
  try {
    if (editing.value) await clientsApi.update(editing.value.id, { ...payload, ...(session.isOperations && form.sellerId !== (editing.value.seller?.id ?? '') && form.sellerId ? { sellerId: form.sellerId } : {}) });
    else await clientsApi.create({ ...payload, ...(session.isOperations && form.sellerId ? { sellerId: form.sellerId } : {}) });
    open.value = false;
    notify.success(editing.value ? 'Cliente actualizado' : 'Cliente creado');
    await reload();
  } catch (e) {
    formError.value = errorMessage(e);
  } finally {
    sending.value = false;
  }
};

// Nueva orden para un cliente existente
const prospectFor = ref<ClientRow | null>(null);
const prospectOpen = ref(false);
const quotesFor = ref<ClientRow | null>(null);
const quotesOpen = ref(false);
const showQuotes = (c: ClientRow) => {
  quotesFor.value = c;
  quotesOpen.value = true;
};
const newOrder = (c: ClientRow) => {
  prospectFor.value = c;
  prospectOpen.value = true;
};
</script>

<template>
  <PageHeader title="Clientes" :description="session.isOperations ? 'Todos los clientes.' : 'Tus clientes.'">
    <template #action><Button @click="edit(null)"><Plus aria-hidden="true" /> Nuevo cliente</Button></template>
  </PageHeader>

  <div class="relative mb-4 max-w-sm">
    <Search class="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
    <Input v-model="query" type="search" class="pl-9" placeholder="Nombre, teléfono, correo o dirección" aria-label="Buscar clientes" />
  </div>

  <div v-if="loading" class="grid gap-3 md:grid-cols-2 xl:grid-cols-3" aria-hidden="true"><Skeleton v-for="n in 6" :key="n" class="h-32 rounded-xl" /></div>
  <ErrorState v-else-if="error" :message="error" @retry="reload" />
  <EmptyState v-else-if="isEmpty || emptyList" :title="query ? 'Sin resultados' : 'Aún no hay clientes'" :description="query ? 'Ningún cliente coincide con tu búsqueda.' : 'Crea el primer cliente o registra un prospecto nuevo.'">
    <template v-if="!query" #action><Button @click="edit(null)">Nuevo cliente</Button></template>
  </EmptyState>

  <ul v-else class="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
    <li v-for="c in items" :key="c.id">
      <Card class="gap-2 p-4">
        <h2 class="t-h3 truncate">{{ c.businessName }}</h2>
        <p v-if="c.phone || c.email" class="t-body-sm text-muted-foreground">{{ [c.phone, c.email].filter(Boolean).join(' · ') }}</p>
        <p v-if="c.address" class="t-body-sm line-clamp-2">{{ c.address }}</p>
        <p v-if="session.isOperations" class="t-body-sm text-muted-foreground">Vendedor: {{ c.seller?.fullName ?? 'Sin asignar' }}</p>
        <div class="mt-1 flex flex-wrap gap-2">
          <Button variant="outline" size="sm" @click="edit(c)">Editar</Button>
          <Button v-if="session.isOperations" variant="outline" size="sm" @click="showQuotes(c)">Cotizaciones</Button>
          <Button size="sm" @click="newOrder(c)">Nuevo prospecto</Button>
        </div>
      </Card>
    </li>
  </ul>

  <ResponsiveModal v-model:open="open" :title="editing ? 'Editar cliente' : 'Nuevo cliente'" description="Los datos de contacto y ubicación del cliente." guard>
    <form id="client-form" class="flex flex-col gap-4" novalidate @submit.prevent="save">
      <p v-if="formError" role="alert" class="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-destructive">{{ formError }}</p>
      <Field v-slot="{ id }" label="Nombre o razón social" required><Input :id="id" v-model="form.businessName" autocomplete="off" /></Field>
      <Field v-slot="{ id }" label="Teléfono"><Input :id="id" v-model="form.phone" type="tel" inputmode="tel" autocomplete="off" /></Field>
      <Field v-slot="{ id }" label="Correo"><Input :id="id" v-model="form.email" type="email" inputmode="email" autocomplete="off" /></Field>
      <LocationPicker v-model="form.address" />
      <Field v-if="session.isOperations" v-slot="{ id }" label="Vendedor asignado">
        <NativeSelect :id="id" v-model="form.sellerId">
          <option value="">Sin asignar</option>
          <option v-for="s in sellers" :key="s.id" :value="s.id">{{ s.fullName }} · {{ ROLE_LABEL[s.role] }}</option>
        </NativeSelect>
      </Field>
    </form>
    <template #footer="{ close }">
      <Button variant="outline" @click="close">Cancelar</Button>
      <LoadingButton type="submit" form="client-form" :loading="sending" loading-text="Guardando…">Guardar</LoadingButton>
    </template>
  </ResponsiveModal>

  <ClientQuotes v-if="quotesFor" v-model:open="quotesOpen" :client-id="quotesFor.id" :client-name="quotesFor.businessName" />
  <NewProspectModal v-model:open="prospectOpen" :preset-client="prospectFor" :personal="!session.isOperations" />
</template>
