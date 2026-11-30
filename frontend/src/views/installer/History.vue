<script setup lang="ts">
import { computed } from 'vue';
import evidenceApi from '@/api/evidence';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import EmptyState from '@/components/ui/EmptyState.vue';
import ErrorState from '@/components/ui/ErrorState.vue';
import PageHeader from '@/components/ui/PageHeader.vue';
import { useAsync } from '@/composables/useAsync';
import { formatDateTime } from '@/utils/format';

/** Historial: instalaciones que ya terminaste, la más reciente primero. */
const { data, loading, error, reload } = useAsync(() => evidenceApi.history().then((r) => r.data));
const items = computed(() => data.value?.items ?? []);
</script>

<template>
  <PageHeader title="Historial" description="Instalaciones que ya terminaste." />
  <div v-if="loading" class="grid gap-3 md:grid-cols-2 xl:grid-cols-3" aria-hidden="true"><Skeleton v-for="n in 3" :key="n" class="h-28 rounded-xl" /></div>
  <ErrorState v-else-if="error" :message="error" @retry="reload" />
  <EmptyState v-else-if="!items.length" title="Aún no has terminado instalaciones" description="Aquí aparecerán las que cierres con su evidencia." />
  <ul v-else class="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
    <li v-for="i in items" :key="i.id">
      <Card class="gap-1 p-4">
        <p class="t-label text-muted-foreground">{{ i.folio }}</p>
        <h2 class="t-h3">{{ i.client.businessName }}</h2>
        <p class="text-sm">{{ i.requiredService }}</p>
        <p v-if="i.client.address" class="t-body-sm text-muted-foreground">{{ i.client.address }}</p>
        <p class="t-body-sm text-muted-foreground">Terminada {{ formatDateTime(i.completedAt) }}</p>
      </Card>
    </li>
  </ul>
</template>
