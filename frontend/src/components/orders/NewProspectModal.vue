<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue';
import { type ClientRow } from '@/api/clients';
import ordersApi, { type CreateOrderInput, type Order } from '@/api/orders';
import usersApi, { type StaffUser } from '@/api/users';
import { errorMessage } from '@/api/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import Field from '@/components/ui/Field.vue';
import LoadingButton from '@/components/ui/LoadingButton.vue';
import NativeSelect from '@/components/ui/NativeSelect.vue';
import ResponsiveModal from '@/components/ui/ResponsiveModal.vue';
import ClientSearch from '@/components/clients/ClientSearch.vue';
import ContactImport from '@/components/clients/ContactImport.vue';
import ChannelPicker from '@/components/followup/ChannelPicker.vue';
import LocationPicker from '@/components/clients/LocationPicker.vue';
import { useNotify } from '@/composables/useNotify';
import type { PickedContact } from '@/utils/contacts';
import { useSessionStore } from '@/stores/session';
import { ORIGINS, SERVICE_TO_DEFINE, SERVICE_TYPES, type ProspectChannel, type ProspectOrigin, type ServiceType } from '@/utils/labels';
import { ROLE_LABEL } from '@/router/nav';

/**
 * Nuevo prospecto: cliente existente (búsqueda) o nuevo + la orden, en una sola petición.
 * `personal` = es MI prospecto (Mi tablero): Administración/Dirección se asignan a sí mismos como vendedor.
 */
const open = defineModel<boolean>('open', { required: true });
const props = defineProps<{ personal?: boolean; presetClient?: ClientRow | null; presetServiceType?: ServiceType; presetService?: string }>();
const emit = defineEmits<{ created: [order: Order] }>();

const session = useSessionStore();
const notify = useNotify();

const mode = ref<'existing' | 'new'>('new');
const picked = ref<ClientRow | null>(null);

const form = reactive({
  businessName: '', phone: '', email: '', address: '',
  requiredService: '', serviceType: 'EQUIPMENT_SALE' as ServiceType, notes: '', isMerik: false,
  sellerId: '', prospectOrigin: 'OWN' as ProspectOrigin, quotedAmount: '', prospectChannel: null as ProspectChannel | null,
});
const sending = ref(false);
const error = ref<string | null>(null);
const sellers = ref<StaffUser[]>([]);

const isOps = computed(() => session.isOperations);
// Las ventas de equipo se dan de alta solo con cliente y ubicación: el servicio se define en el levantamiento
const serviceRequired = computed(() => form.serviceType !== 'EQUIPMENT_SALE');
// Reporte Semanal: todo prospecto de venta dice por qué canal llegó (los mantenimientos no)
const channelRequired = computed(() => form.serviceType !== 'MAINTENANCE');

const reset = () => {
  Object.assign(form, { businessName: '', phone: '', email: '', address: '', requiredService: '', serviceType: 'EQUIPMENT_SALE', notes: '', isMerik: false, sellerId: '', prospectOrigin: 'OWN', quotedAmount: '', prospectChannel: null });
  mode.value = 'new';
  picked.value = null;
  error.value = null;
};

watch(open, async (o) => {
  if (!o) return;
  reset();
  if (props.presetClient) {
    mode.value = 'existing';
    picked.value = props.presetClient;
  }
  // Desde "Seguimiento 6 meses": el prospecto nace como mantenimiento
  if (props.presetServiceType) form.serviceType = props.presetServiceType;
  if (props.presetService) form.requiredService = props.presetService;
  if (isOps.value && !props.personal) {
    try {
      sellers.value = (await usersApi.list({ status: 'ACTIVE', limit: 100 })).data.items.filter((u) => u.role !== 'INSTALLER');
    } catch { /* la lista de vendedores es opcional: se puede dejar sin asignar */ }
  }
});

const fillFromContact = (c: PickedContact) => {
  if (c.name) form.businessName = c.company ? `${c.company} — ${c.name}` : c.name;
  else if (c.company) form.businessName = c.company;
  if (c.phone) form.phone = c.phone;
  if (c.email) form.email = c.email;
};

const submit = async () => {
  error.value = null;
  if (mode.value === 'existing' && !picked.value) return (error.value = 'Elige un cliente de la lista o captura uno nuevo.');
  if (mode.value === 'new' && form.businessName.trim().length < 2) return (error.value = 'Escribe el nombre del cliente.');
  if (serviceRequired.value && form.requiredService.trim().length < 2) return (error.value = 'Describe el servicio requerido.');
  if (channelRequired.value && !form.prospectChannel) return (error.value = 'Elige cómo llegó el cliente.');

  const payload: CreateOrderInput = {
    requiredService: form.requiredService.trim() || SERVICE_TO_DEFINE,
    serviceType: form.serviceType,
    notes: form.notes.trim() || undefined,
    isMerik: form.isMerik || undefined,
    prospectChannel: channelRequired.value ? form.prospectChannel ?? undefined : undefined,
  };
  if (mode.value === 'existing') payload.clientId = picked.value!.id;
  else payload.client = { businessName: form.businessName.trim(), phone: form.phone.trim() || undefined, email: form.email.trim() || undefined, address: form.address.trim() || undefined };

  if (isOps.value) {
    // En Mi tablero el vendedor soy yo; en el pipeline general lo elige Administración (o queda sin asignar)
    if (props.personal && session.user) payload.sellerId = session.user.id;
    else if (form.sellerId) payload.sellerId = form.sellerId;
    if (form.prospectOrigin !== 'OWN') payload.prospectOrigin = form.prospectOrigin;
    if (form.quotedAmount !== '') payload.quotedAmount = Number(form.quotedAmount);
  }

  sending.value = true;
  try {
    const { data } = await ordersApi.create(payload);
    notify.success(`Prospecto ${data.folio} creado`);
    open.value = false;
    emit('created', data);
  } catch (e) {
    error.value = errorMessage(e);
  } finally {
    sending.value = false;
  }
};
</script>

<template>
  <ResponsiveModal v-model:open="open" title="Nuevo prospecto" description="Cliente y servicio. El folio se genera solo." wide guard>
    <form id="prospect-form" class="flex flex-col gap-4" novalidate @submit.prevent="submit">
      <p v-if="error" role="alert" class="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-destructive">{{ error }}</p>

      <div class="flex gap-2" role="group" aria-label="Cliente">
        <Button type="button" :variant="mode === 'new' ? 'default' : 'outline'" size="sm" class="min-h-11" @click="mode = 'new'">Cliente nuevo</Button>
        <Button type="button" :variant="mode === 'existing' ? 'default' : 'outline'" size="sm" class="min-h-11" @click="mode = 'existing'">Cliente existente</Button>
      </div>

      <template v-if="mode === 'existing'">
        <p v-if="picked" class="flex items-center justify-between gap-2 rounded-md border bg-muted px-3 py-2">
          <span class="min-w-0 truncate"><strong>{{ picked.businessName }}</strong> <span class="text-muted-foreground">{{ picked.phone }}</span></span>
          <Button type="button" variant="ghost" size="sm" @click="picked = null">Cambiar</Button>
        </p>
        <template v-else>
          <ClientSearch :seller-id="personal && session.user ? session.user.id : undefined" @pick="picked = $event" @not-found="mode = 'new'" />
        </template>
      </template>

      <template v-else>
        <ContactImport @picked="fillFromContact" />
        <Field v-slot="{ id }" label="Nombre o razón social" required><Input :id="id" v-model="form.businessName" autocomplete="off" /></Field>
        <div class="grid gap-4 sm:grid-cols-2">
          <Field v-slot="{ id }" label="Teléfono"><Input :id="id" v-model="form.phone" type="tel" inputmode="tel" autocomplete="off" /></Field>
          <Field v-slot="{ id }" label="Correo"><Input :id="id" v-model="form.email" type="email" inputmode="email" autocomplete="off" /></Field>
        </div>
        <LocationPicker v-model="form.address" />
      </template>

      <Field v-slot="{ id }" label="Tipo de servicio" required>
        <NativeSelect :id="id" v-model="form.serviceType"><option v-for="t in SERVICE_TYPES" :key="t.value" :value="t.value">{{ t.label }}</option></NativeSelect>
      </Field>
      <fieldset v-if="channelRequired">
        <legend class="t-label mb-2">¿Cómo llegó el cliente? <span class="text-destructive" aria-hidden="true">*</span></legend>
        <ChannelPicker v-model="form.prospectChannel" :invalid="!!error && !form.prospectChannel" />
      </fieldset>
      <Field v-slot="{ id }" label="Servicio requerido" :required="serviceRequired" :hint="serviceRequired ? undefined : 'Opcional: se define en el levantamiento técnico'">
        <Textarea :id="id" v-model="form.requiredService" rows="2" />
      </Field>
      <Field v-slot="{ id }" label="Notas"><Textarea :id="id" v-model="form.notes" rows="2" /></Field>
      <label class="flex min-h-11 items-center gap-2 text-sm"><Switch v-model="form.isMerik" aria-label="Trabajo MERIK CUU" /> Trabajo MERIK CUU</label>

      <template v-if="isOps">
        <div class="grid gap-4 sm:grid-cols-2">
          <Field v-if="!personal" v-slot="{ id }" label="Vendedor">
            <NativeSelect :id="id" v-model="form.sellerId">
              <option value="">Sin asignar</option>
              <option v-for="s in sellers" :key="s.id" :value="s.id">{{ s.fullName }} · {{ ROLE_LABEL[s.role] }}</option>
            </NativeSelect>
          </Field>
          <Field v-slot="{ id }" label="Origen del prospecto">
            <NativeSelect :id="id" v-model="form.prospectOrigin"><option v-for="o in ORIGINS" :key="o.value" :value="o.value">{{ o.label }}</option></NativeSelect>
          </Field>
        </div>
        <Field v-slot="{ id }" label="Monto cotizado (MXN)"><Input :id="id" v-model="form.quotedAmount" type="number" inputmode="decimal" step="0.01" min="0" /></Field>
      </template>
    </form>
    <template #footer="{ close }">
      <Button variant="outline" @click="close">Cancelar</Button>
      <LoadingButton type="submit" form="prospect-form" :loading="sending" loading-text="Guardando…">Crear prospecto</LoadingButton>
    </template>
  </ResponsiveModal>
</template>
