<script setup lang="ts">
import { ref, watch } from 'vue';
import { useDebounceFn } from '@vueuse/core';
import clientsApi, { type ClientRow } from '@/api/clients';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import Field from '@/components/ui/Field.vue';
import { useNotify } from '@/composables/useNotify';

/** Busca un cliente existente (el servidor limita al vendedor a los suyos). Debounce de 300 ms. */
const emit = defineEmits<{ pick: [client: ClientRow]; 'not-found': [] }>();
const props = defineProps<{ sellerId?: string }>();
const notify = useNotify();

const query = ref('');
const results = ref<ClientRow[]>([]);
const loading = ref(false);
const searched = ref(false);
let ticket = 0;

const run = useDebounceFn(async () => {
  const q = query.value.trim();
  if (q.length < 2) { results.value = []; searched.value = false; loading.value = false; return; }
  const mine = ++ticket;
  loading.value = true;
  try {
    const { data } = await clientsApi.list({ q, limit: 8, ...(props.sellerId ? { sellerId: props.sellerId } : {}) });
    if (mine !== ticket) return;
    results.value = data.items;
    searched.value = true;
  } catch {
    if (mine !== ticket) return;
    results.value = [];
    searched.value = false;
    notify.error('No se pudo buscar. Captura el cliente nuevo.');
  } finally {
    if (mine === ticket) loading.value = false;
  }
}, 300);

watch(query, (q) => { loading.value = q.trim().length >= 2; run(); });
</script>

<template>
  <div class="space-y-3">
    <Field v-slot="{ id }" label="Buscar cliente" hint="Nombre, teléfono, correo o dirección">
      <Input :id="id" v-model="query" type="search" autocomplete="off" />
    </Field>
    <div v-if="loading" class="space-y-2" aria-busy="true" aria-label="Buscando clientes"><Skeleton v-for="n in 3" :key="n" class="h-14 w-full" /></div>
    <ul v-else-if="results.length" class="divide-y rounded-md border">
      <li v-for="c in results" :key="c.id">
        <button type="button" class="flex min-h-11 w-full flex-col px-3 py-2 text-left hover:bg-muted" @click="emit('pick', c)">
          <span class="font-semibold">{{ c.businessName }}</span>
          <span class="t-body-sm text-muted-foreground">{{ [c.phone, c.address].filter(Boolean).join(' · ') }}</span>
        </button>
      </li>
    </ul>
    <p v-else-if="searched" class="t-body-sm text-muted-foreground">
      No hay clientes con ese dato — <button type="button" class="font-semibold text-primary underline underline-offset-2" @click="emit('not-found')">captura uno nuevo</button>.
    </p>
  </div>
</template>
