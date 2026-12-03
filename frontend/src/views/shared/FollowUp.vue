<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue';
import { MessageCircle, Wrench } from '@lucide/vue';
import maintenanceApi, { type FollowUpRow } from '@/api/maintenance';
import type { ClientRow } from '@/api/clients';
import { errorMessage } from '@/api/api';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import EmptyState from '@/components/ui/EmptyState.vue';
import ErrorState from '@/components/ui/ErrorState.vue';
import Field from '@/components/ui/Field.vue';
import LoadingButton from '@/components/ui/LoadingButton.vue';
import PageHeader from '@/components/ui/PageHeader.vue';
import ResponsiveModal from '@/components/ui/ResponsiveModal.vue';
import NewProspectModal from '@/components/orders/NewProspectModal.vue';
import { useAsync } from '@/composables/useAsync';
import { useConfirm } from '@/composables/useConfirm';
import { useNotify } from '@/composables/useNotify';
import { useSessionStore } from '@/stores/session';
import { formatDate, formatDateTime } from '@/utils/format';
import { phoneMx } from '@/utils/phone';

/**
 * Seguimiento de mantenimiento: clientes con 5 o más meses desde la instalación. Lista permanente: al contactarlos
 * pasan al Historial (con quién y cuándo); al crear su mantenimiento también. Los meses y la ventana los calcula
 * el servidor (zona de México): aquí no hay ninguna cuenta de fechas.
 */
const session = useSessionStore();
const notify = useNotify();
const { confirmar } = useConfirm();
const isOps = computed(() => session.isOperations);

const tab = ref<'PENDING' | 'HISTORY'>('PENDING');
const { data, loading, error, reload } = useAsync(() => maintenanceApi.list({ tab: tab.value, limit: 100 }).then((r) => r.data));
watch(tab, () => reload());
const items = computed(() => data.value?.items ?? []);
const counts = computed(() => data.value?.counts ?? { pending: 0, history: 0 });

/** WhatsApp con el mensaje fijo. Sin teléfono válido no hay botón (el servidor no inventa datos). */
const MESSAGE = 'Hola, le saludamos de Adoors. Ya se cumplen 6 meses de su instalación; ¿le gustaría agendar su mantenimiento preventivo?';
const waLink = (phone: string | null) => {
  const ten = phoneMx(phone);
  return ten ? `https://wa.me/52${ten}?text=${encodeURIComponent(MESSAGE)}` : null;
};

// ───────────── marcar como contactado ─────────────
const contacting = ref<FollowUpRow | null>(null);
const contactOpen = computed({ get: () => !!contacting.value, set: (v) => !v && (contacting.value = null) });
const note = ref('');
const saving = ref(false);
const startContact = (r: FollowUpRow) => {
  contacting.value = r;
  note.value = '';
};
const saveContact = async () => {
  if (!contacting.value) return;
  saving.value = true;
  try {
    await maintenanceApi.contact(contacting.value.orderId, note.value.trim());
    notify.success('Marcado como contactado');
    contacting.value = null;
    await reload();
  } catch (e) {
    notify.error(errorMessage(e));
  } finally {
    saving.value = false;
  }
};

const undo = async (r: FollowUpRow) => {
  const ok = await confirmar({ title: `¿Deshacer el contacto con ${r.client.businessName}?`, message: 'Vuelve a Pendientes.', confirmText: 'Deshacer', danger: true });
  if (!ok) return;
  try {
    await maintenanceApi.undo(r.orderId);
    notify.success('Contacto deshecho');
    await reload();
  } catch (e) {
    notify.error(errorMessage(e));
  }
};

// ───────────── crear mantenimiento ─────────────
const prospectFor = ref<ClientRow | null>(null);
const prospectOpen = ref(false);
const createMaintenance = (r: FollowUpRow) => {
  prospectFor.value = { id: r.client.id, businessName: r.client.businessName, phone: r.client.phone, email: null, address: r.client.address, seller: null, createdAt: '', updatedAt: '' };
  prospectOpen.value = true;
};

// ───────────── corte inicial (Dirección) ─────────────
const since = reactive({ value: '', saving: false, editing: false });
const editSince = () => {
  since.value = data.value?.since ?? '';
  since.editing = true;
};
const saveSince = async () => {
  since.saving = true;
  try {
    await maintenanceApi.setSince(since.value || null);
    since.editing = false;
    notify.success(since.value ? 'Corte guardado' : 'Corte quitado');
    await reload();
  } catch (e) {
    notify.error(errorMessage(e));
  } finally {
    since.saving = false;
  }
};

const monthsText = (n: number) => `${n} ${n === 1 ? 'mes' : 'meses'}`;
</script>

<template>
  <PageHeader title="Seguimiento 6 meses" description="Clientes con 5 o más meses desde su instalación, para ofrecerles mantenimiento preventivo." />

  <div class="mb-4 flex flex-wrap items-center gap-3">
    <div class="flex gap-1" role="group" aria-label="Vista">
      <Button size="sm" :variant="tab === 'PENDING' ? 'default' : 'outline'" :aria-pressed="tab === 'PENDING'" @click="tab = 'PENDING'">Pendientes ({{ counts.pending }})</Button>
      <Button size="sm" :variant="tab === 'HISTORY' ? 'default' : 'outline'" :aria-pressed="tab === 'HISTORY'" @click="tab = 'HISTORY'">Historial ({{ counts.history }})</Button>
    </div>
    <div v-if="session.isDirection" class="ml-auto">
      <form v-if="since.editing" class="flex flex-wrap items-end gap-2" novalidate @submit.prevent="saveSince">
        <Field v-slot="{ id }" label="Contar instalaciones desde" hint="Vacío = sin corte"><Input :id="id" v-model="since.value" type="date" class="w-44" /></Field>
        <Button type="button" variant="outline" @click="since.editing = false">Cancelar</Button>
        <LoadingButton type="submit" :loading="since.saving" loading-text="Guardando…">Guardar</LoadingButton>
      </form>
      <Button v-else variant="outline" size="sm" @click="editSince">{{ data?.since ? `Corte: ${formatDate(data.since)}` : 'Definir corte inicial' }}</Button>
    </div>
  </div>

  <div v-if="loading" class="grid gap-3 md:grid-cols-2 xl:grid-cols-3" aria-hidden="true"><Skeleton v-for="n in 6" :key="n" class="h-56 rounded-xl" /></div>
  <ErrorState v-else-if="error" :message="error" @retry="reload" />
  <EmptyState v-else-if="!items.length" :title="tab === 'PENDING' ? 'Todo al día' : 'Aún no hay seguimientos atendidos'" :description="tab === 'PENDING' ? 'No hay clientes por contactar.' : 'Aquí aparecen los clientes que ya contactaste o que ya tienen un mantenimiento agendado.'" />

  <ul v-else class="grid items-start gap-3 md:grid-cols-2 xl:grid-cols-3">
    <li v-for="r in items" :key="r.orderId">
      <Card class="gap-2 p-4">
        <div class="flex items-start justify-between gap-2">
          <p class="t-label text-muted-foreground">{{ r.folio }}</p>
          <Badge variant="secondary" class="shrink-0">{{ monthsText(r.monthsSince) }}</Badge>
        </div>
        <h2 class="t-h3">{{ r.client.businessName }}</h2>
        <dl class="grid grid-cols-[6rem_minmax(0,1fr)] gap-x-2 gap-y-1 text-sm">
          <dt class="text-muted-foreground">Producto</dt><dd>{{ r.requiredService }}</dd>
          <dt class="text-muted-foreground">Instalado el</dt><dd>{{ formatDate(r.installedAt) }}</dd>
          <dt class="text-muted-foreground">Teléfono</dt><dd>{{ r.client.phone || 'Sin teléfono' }}</dd>
        </dl>

        <template v-if="r.state === 'PENDING'">
          <div class="mt-2 flex flex-wrap gap-2">
            <Button v-if="waLink(r.client.phone)" as-child size="sm" class="bg-whatsapp text-foreground hover:bg-whatsapp/90">
              <a :href="waLink(r.client.phone)!" target="_blank" rel="noopener noreferrer"><MessageCircle aria-hidden="true" /> WhatsApp</a>
            </Button>
            <Button size="sm" variant="outline" @click="createMaintenance(r)"><Wrench aria-hidden="true" /> Crear mantenimiento</Button>
            <Button size="sm" @click="startContact(r)">Marcar como contactado</Button>
          </div>
        </template>
        <template v-else>
          <p v-if="r.state === 'CONTACTED'" class="t-body-sm rounded-md bg-muted p-2">
            <strong>Contactado</strong> {{ formatDateTime(r.contactedAt) }} por {{ r.contactedBy?.fullName ?? 'alguien del equipo' }}<template v-if="r.note"><br />“{{ r.note }}”</template>
          </p>
          <p v-else class="t-body-sm rounded-md bg-muted p-2"><strong>Mantenimiento agendado</strong>: ya se creó una orden de mantenimiento para este cliente.</p>
          <div v-if="isOps && r.state === 'CONTACTED'" class="mt-1"><Button size="sm" variant="ghost" @click="undo(r)">Deshacer</Button></div>
        </template>
      </Card>
    </li>
  </ul>

  <ResponsiveModal v-model:open="contactOpen" title="Marcar como contactado" :description="contacting ? `${contacting.client.businessName} · ${contacting.folio}` : ''" guard>
    <form id="contact-form" class="flex flex-col gap-4" novalidate @submit.prevent="saveContact">
      <Field v-slot="{ id }" label="Nota (opcional)" hint="Por ejemplo: qué dijo o cuándo volver a llamar">
        <Textarea :id="id" v-model="note" rows="3" />
      </Field>
    </form>
    <template #footer="{ close }">
      <Button variant="outline" @click="close">Cancelar</Button>
      <LoadingButton type="submit" form="contact-form" :loading="saving" loading-text="Guardando…">Marcar como contactado</LoadingButton>
    </template>
  </ResponsiveModal>

  <NewProspectModal v-model:open="prospectOpen" :preset-client="prospectFor" preset-service-type="MAINTENANCE" preset-service="Mantenimiento preventivo" :personal="!isOps" @created="reload" />
</template>
