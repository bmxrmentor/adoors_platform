<script setup lang="ts">
import { computed, ref } from 'vue';
import { ClipboardList, MapPin, MessageCircle, Phone } from '@lucide/vue';
import evidenceApi, { type AgendaItem } from '@/api/evidence';
import ordersApi from '@/api/orders';
import { errorMessage } from '@/api/api';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import EmptyState from '@/components/ui/EmptyState.vue';
import ErrorState from '@/components/ui/ErrorState.vue';
import PageHeader from '@/components/ui/PageHeader.vue';
import FinishInstallModal from '@/components/evidence/FinishInstallModal.vue';
import SurveyForm from '@/components/survey/SurveyForm.vue';
import { useAsync } from '@/composables/useAsync';
import { useNotify } from '@/composables/useNotify';
import { formatDate, formatTime } from '@/utils/format';
import { serviceTypeLabel } from '@/utils/labels';
import { callLink, phoneMx, whatsappLink } from '@/utils/phone';
import { scheduleLabel } from '@/utils/survey';

/** Mi agenda: las asignaciones nuevas primero (etiqueta "Nueva"), luego por fecha (las sin fecha al final). Sin montos ni costos. */
const notify = useNotify();
const { data, loading, error, reload } = useAsync(() => evidenceApi.agenda().then((r) => r.data));
const items = computed(() => data.value?.items ?? []);
const busy = ref<string | null>(null);

const mapsLink = (address: string) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`;
const label = (i: AgendaItem) => scheduleLabel(i.bucket, i.scheduledAt, formatTime, formatDate);

const run = async (i: AgendaItem, fn: () => Promise<unknown>, ok: string) => {
  busy.value = i.id;
  try {
    await fn();
    notify.success(ok);
    await reload();
  } catch (e) {
    notify.error(errorMessage(e));
  } finally {
    busy.value = null;
  }
};
const onRoute = (i: AgendaItem) => run(i, () => ordersApi.stage(i.id, { status: 'ON_ROUTE' }), 'Marcada En ruta');
const arrived = (i: AgendaItem) => run(i, () => ordersApi.update(i.id, { arrivedAt: new Date().toISOString() }), 'Llegada registrada');

const finishing = ref<AgendaItem | null>(null);
const finishOpen = computed({ get: () => !!finishing.value, set: (v) => !v && (finishing.value = null) });
const surveyFor = ref<AgendaItem | null>(null);
const surveyOpen = computed({ get: () => !!surveyFor.value, set: (v) => !v && (surveyFor.value = null) });
</script>

<template>
  <PageHeader title="Mi agenda" description="Tus instalaciones asignadas: las nuevas primero y luego por fecha." />

  <div v-if="loading" class="grid gap-3 md:grid-cols-2 xl:grid-cols-3" aria-hidden="true"><Skeleton v-for="n in 3" :key="n" class="h-64 rounded-xl" /></div>
  <ErrorState v-else-if="error" :message="error" @retry="reload" />
  <EmptyState v-else-if="!items.length" title="No tienes instalaciones asignadas" description="Cuando Administración te asigne una orden aprobada aparecerá aquí." />

  <ul v-else class="grid items-start gap-3 md:grid-cols-2 xl:grid-cols-3">
    <li v-for="i in items" :key="i.id">
      <Card :class="['gap-2 p-4', i.isNew && 'border-primary']">
        <div class="flex items-start justify-between gap-2">
          <div class="flex items-center gap-2">
            <p class="t-label text-muted-foreground">{{ i.folio }}</p>
            <Badge v-if="i.isNew" class="bg-arena text-foreground">Nueva</Badge>
          </div>
          <Badge :variant="i.bucket === 'LATE' ? 'destructive' : i.bucket === 'TODAY' ? 'default' : 'secondary'" class="shrink-0">{{ label(i) }}</Badge>
        </div>
        <h2 class="t-h3">{{ i.client.businessName }}</h2>
        <p class="text-sm"><span class="text-muted-foreground">{{ serviceTypeLabel(i.serviceType) }}:</span> {{ i.requiredService }}</p>
        <p v-if="i.client.address" class="flex items-start gap-1 text-sm"><MapPin class="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <a :href="mapsLink(i.client.address)" target="_blank" rel="noopener noreferrer" class="text-primary underline underline-offset-4">{{ i.client.address }}</a></p>
        <div v-if="phoneMx(i.client.phone)" class="flex flex-wrap gap-2">
          <Button as-child size="sm" variant="outline"><a :href="callLink(phoneMx(i.client.phone)!)"><Phone aria-hidden="true" /> Llamar</a></Button>
          <Button as-child size="sm" class="bg-whatsapp text-foreground hover:bg-whatsapp/90"><a :href="whatsappLink(phoneMx(i.client.phone)!)" target="_blank" rel="noopener noreferrer"><MessageCircle aria-hidden="true" /> WhatsApp</a></Button>
        </div>

        <div v-if="i.installerNotes || i.notes || i.sellerNotes" class="rounded-md bg-muted p-3 text-sm">
          <p class="mb-1 font-semibold">Indicaciones para ti</p>
          <p v-if="i.installerNotes" class="whitespace-pre-line">{{ i.installerNotes }}</p>
          <p v-if="i.notes" class="whitespace-pre-line" :class="i.installerNotes && 'mt-2'"><span class="text-muted-foreground">Notas: </span>{{ i.notes }}</p>
          <p v-if="i.sellerNotes" class="whitespace-pre-line" :class="(i.installerNotes || i.notes) && 'mt-2'"><span class="text-muted-foreground">Del vendedor: </span>{{ i.sellerNotes }}</p>
        </div>

        <div class="mt-1 flex flex-wrap gap-2">
          <Button size="sm" variant="outline" @click="surveyFor = i"><ClipboardList aria-hidden="true" /> Levantamiento</Button>
          <Button v-if="i.status === 'APPROVED'" size="sm" variant="outline" :disabled="busy === i.id" @click="onRoute(i)">Salir en ruta</Button>
          <Button v-if="i.status === 'ON_ROUTE' && !i.arrivedAt" size="sm" variant="outline" :disabled="busy === i.id" @click="arrived(i)">Ya llegué</Button>
          <Button size="sm" @click="finishing = i">Terminar</Button>
        </div>
      </Card>
    </li>
  </ul>

  <FinishInstallModal v-model:open="finishOpen" :item="finishing" @finished="reload" />
  <SurveyForm v-if="surveyFor" v-model:open="surveyOpen" :order-id="surveyFor.id" :folio="surveyFor.folio" readonly />
</template>
