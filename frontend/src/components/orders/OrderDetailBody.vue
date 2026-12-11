<script setup lang="ts">
import { computed, ref } from 'vue';
import { FileText, MessageCircle, Phone } from '@lucide/vue';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import ErrorState from '@/components/ui/ErrorState.vue';
import QuoteDialog from './QuoteDialog.vue';
import LoadingButton from '@/components/ui/LoadingButton.vue';
import Field from '@/components/ui/Field.vue';
import NativeSelect from '@/components/ui/NativeSelect.vue';
import StatusBadge from '@/components/ui/StatusBadge.vue';
import RejectionDialog from './RejectionDialog.vue';
import OrderPayments from '@/components/payments/OrderPayments.vue';
import CostStructure from '@/components/finance/CostStructure.vue';
import OrderSurvey from '@/components/survey/OrderSurvey.vue';
import OrderEvidence from '@/components/evidence/OrderEvidence.vue';
import FollowUpPanel from '@/components/followup/FollowUpPanel.vue';
import { describeHistory, type OrderDetail } from '@/composables/useOrderDetail';
import { ROLE_LABEL } from '@/router/nav';
import { formatDateTime, formatMXN } from '@/utils/format';
import { ORIGINS, SERVICE_TYPES, originLabel, rejectionLabel, serviceTypeLabel } from '@/utils/labels';
import { STAGES } from '@/utils/stages';
import { callLink, whatsappLink } from '@/utils/phone';

/**
 * Contenido del detalle de una orden (lo que ve cada rol, formulario de edición, etapa e historial).
 * Es solo presentación: el estado y las acciones vienen de `useOrderDetail`, que comparten el modal de
 * escritorio y la página de celular.
 */
const props = defineProps<{ detail: OrderDetail }>();
const order = computed(() => props.detail.order);
const form = props.detail.form;
const mapsLink = (address: string) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`;
const quoteOpen = ref(false);
</script>

<template>
  <!-- loading -->
  <div v-if="detail.loading || (!order && !detail.error)" class="flex flex-col gap-3" aria-hidden="true">
    <Skeleton class="h-8 w-2/3" /><Skeleton class="h-24 w-full" /><Skeleton class="h-24 w-full" />
  </div>
  <!-- error: 404 si la orden no existe o no es suya -->
  <ErrorState v-else-if="detail.error" :message="detail.error" @retry="detail.reload" />

  <div v-else-if="order" class="flex flex-col gap-5">
    <div class="flex flex-wrap items-center gap-2">
      <StatusBadge :stage="order.status" />
      <Badge variant="outline">{{ serviceTypeLabel(order.serviceType) }}</Badge>
      <Badge v-if="order.isMerik" class="bg-merik text-primary-foreground">MERIK</Badge>
      <Badge v-if="order.isWarranty" variant="secondary">Garantía</Badge>
      <Badge v-if="order.stalledDays" variant="destructive">Detenida {{ order.stalledDays }} d</Badge>
    </div>

    <!-- ─────────── formulario de edición ─────────── -->
    <form v-if="detail.editing" id="order-form" class="flex flex-col gap-4" novalidate @submit.prevent="detail.save">
      <p v-if="detail.formError" role="alert" class="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-destructive">{{ detail.formError }}</p>
      <Field v-slot="{ id }" label="Servicio requerido" required><Textarea :id="id" v-model="form.requiredService" rows="2" /></Field>
      <Field v-slot="{ id }" label="Tipo de servicio">
        <NativeSelect :id="id" v-model="form.serviceType"><option v-for="t in SERVICE_TYPES" :key="t.value" :value="t.value">{{ t.label }}</option></NativeSelect>
      </Field>
      <Field v-slot="{ id }" label="Notas" hint="También le aparecen al instalador en su agenda."><Textarea :id="id" v-model="form.notes" rows="2" /></Field>
      <label class="flex items-center gap-2 text-sm"><Switch v-model="form.isMerik" aria-label="Trabajo MERIK CUU" /> Trabajo MERIK CUU</label>

      <template v-if="detail.isOps">
        <div class="grid gap-4 sm:grid-cols-2">
          <Field v-slot="{ id }" label="Vendedor">
            <NativeSelect :id="id" v-model="form.sellerId">
              <option value="">Sin asignar</option>
              <option v-for="s in detail.sellers" :key="s.id" :value="s.id">{{ s.fullName }} · {{ ROLE_LABEL[s.role] }}</option>
            </NativeSelect>
          </Field>
          <Field v-slot="{ id }" label="Instalador">
            <NativeSelect :id="id" v-model="form.installerId">
              <option value="">Sin asignar</option>
              <option v-for="s in detail.installers" :key="s.id" :value="s.id">{{ s.fullName }}</option>
            </NativeSelect>
          </Field>
          <Field v-slot="{ id }" label="Monto cotizado (MXN)"><Input :id="id" v-model="form.quotedAmount" type="number" inputmode="decimal" step="0.01" min="0" /></Field>
          <Field v-slot="{ id }" label="Anticipo (MXN)"><Input :id="id" v-model="form.downPayment" type="number" inputmode="decimal" step="0.01" min="0" /></Field>
          <Field v-slot="{ id }" label="Comisión pactada (MXN)"><Input :id="id" v-model="form.sellerCommission" type="number" inputmode="decimal" step="0.01" min="0" /></Field>
          <Field v-slot="{ id }" label="Origen del prospecto">
            <NativeSelect :id="id" v-model="form.prospectOrigin"><option v-for="o in ORIGINS" :key="o.value" :value="o.value">{{ o.label }}</option></NativeSelect>
          </Field>
          <Field v-slot="{ id }" label="Cotización enviada el"><Input :id="id" v-model="form.quoteSentAt" type="datetime-local" /></Field>
          <Field v-slot="{ id }" label="Instalación programada"><Input :id="id" v-model="form.scheduledAt" type="datetime-local" /></Field>
        </div>
        <Field v-slot="{ id }" label="Notas de asignación"><Textarea :id="id" v-model="form.assignmentNotes" rows="2" /></Field>
        <Field v-slot="{ id }" label="Indicaciones para el instalador" hint="Le aparecen al instalador en su agenda."><Textarea :id="id" v-model="form.installerNotes" rows="2" /></Field>
        <div class="flex flex-wrap gap-6">
          <label class="flex items-center gap-2 text-sm"><Switch v-model="form.isWarranty" aria-label="Garantía" /> Garantía (sin cobro)</label>
          <label class="flex items-center gap-2 text-sm"><Switch v-model="form.commissionPaid" aria-label="Comisión pagada" /> Comisión pagada</label>
        </div>
      </template>
    </form>

    <!-- ─────────── detalle (solo lectura) ─────────── -->
    <template v-else>
      <section aria-labelledby="sec-client">
        <h3 id="sec-client" class="t-label mb-2 uppercase tracking-wide text-muted-foreground">Cliente</h3>
        <dl class="grid grid-cols-[7rem_minmax(0,1fr)] gap-x-3 gap-y-1.5">
          <dt class="text-muted-foreground">Nombre</dt><dd class="font-medium">{{ order.client.businessName }}</dd>
          <dt class="text-muted-foreground">Teléfono</dt>
          <dd class="flex flex-wrap items-center gap-2">
            {{ order.client.phone || '—' }}
            <template v-if="detail.phone">
              <Button as-child size="sm" variant="outline"><a :href="callLink(detail.phone)"><Phone aria-hidden="true" /> Llamar</a></Button>
              <Button as-child size="sm" class="bg-whatsapp text-foreground hover:bg-whatsapp/90"><a :href="whatsappLink(detail.phone)" target="_blank" rel="noopener noreferrer"><MessageCircle aria-hidden="true" /> WhatsApp</a></Button>
            </template>
          </dd>
          <template v-if="order.client.email"><dt class="text-muted-foreground">Correo</dt><dd class="break-all">{{ order.client.email }}</dd></template>
          <dt class="text-muted-foreground">Ubicación</dt>
          <dd>
            <a v-if="order.client.address" :href="mapsLink(order.client.address)" target="_blank" rel="noopener noreferrer" class="text-primary underline underline-offset-4">{{ order.client.address }}</a>
            <template v-else>—</template>
          </dd>
        </dl>
      </section>

      <section aria-labelledby="sec-service">
        <h3 id="sec-service" class="t-label mb-2 uppercase tracking-wide text-muted-foreground">Servicio</h3>
        <dl class="grid grid-cols-[7rem_minmax(0,1fr)] gap-x-3 gap-y-1.5">
          <dt class="text-muted-foreground">Requerido</dt><dd class="whitespace-pre-line">{{ order.requiredService }}</dd>
          <!-- Administración los ve y cambia en la sección "Asignación" de abajo; aquí solo para los demás roles -->
          <template v-if="order.notes && !detail.canAssign"><dt class="text-muted-foreground">Notas</dt><dd class="whitespace-pre-line">{{ order.notes }}</dd></template>
          <template v-if="order.installerNotes && !detail.canAssign"><dt class="text-muted-foreground">Indicaciones</dt><dd class="whitespace-pre-line">{{ order.installerNotes }}</dd></template>
          <template v-if="order.assignmentNotes"><dt class="text-muted-foreground">Asignación</dt><dd class="whitespace-pre-line">{{ order.assignmentNotes }}</dd></template>
          <template v-if="order.seller && !detail.canAssign"><dt class="text-muted-foreground">Vendedor</dt><dd>{{ order.seller.fullName }}</dd></template>
          <template v-if="order.installer && !detail.canAssign"><dt class="text-muted-foreground">Instalador</dt><dd>{{ order.installer.fullName }}</dd></template>
          <template v-if="order.prospectOrigin"><dt class="text-muted-foreground">Origen</dt><dd>{{ originLabel(order.prospectOrigin) }}</dd></template>
          <template v-if="order.scheduledAt && !detail.canAssign"><dt class="text-muted-foreground">Programada</dt><dd>{{ formatDateTime(order.scheduledAt) }}</dd></template>
          <template v-if="order.arrivedAt"><dt class="text-muted-foreground">Llegada</dt><dd>{{ formatDateTime(order.arrivedAt) }}</dd></template>
        </dl>
      </section>

      <!-- Asignación: Administración asigna/reasigna y programa sin entrar a "Editar" (como en Lovable) -->
      <section v-if="detail.canAssign" aria-labelledby="sec-assign" class="flex flex-col gap-4">
        <h3 id="sec-assign" class="t-label uppercase tracking-wide text-muted-foreground">Asignación</h3>
        <div class="grid gap-4 sm:grid-cols-2">
          <Field v-slot="{ id }" label="Vendedor">
            <NativeSelect :id="id" v-model="detail.quick.sellerId" :disabled="detail.quickSaving">
              <option value="">Sin asignar</option>
              <option v-for="s in detail.sellers" :key="s.id" :value="s.id">{{ s.fullName }}</option>
              <option v-if="order.seller && !detail.sellers.some((s) => s.id === order!.seller!.id)" :value="order.seller.id">{{ order.seller.fullName }}</option>
            </NativeSelect>
          </Field>
          <Field v-slot="{ id }" label="Instalador">
            <NativeSelect :id="id" v-model="detail.quick.installerId" :disabled="detail.quickSaving">
              <option value="">Sin asignar</option>
              <option v-for="s in detail.installers" :key="s.id" :value="s.id">{{ s.fullName }}</option>
              <option v-if="order.installer && !detail.installers.some((s) => s.id === order!.installer!.id)" :value="order.installer.id">{{ order.installer.fullName }}</option>
            </NativeSelect>
          </Field>
          <Field v-slot="{ id }" label="Instalación programada">
            <Input :id="id" v-model="detail.quick.scheduledAt" type="datetime-local" :disabled="detail.quickSaving" />
          </Field>
        </div>
        <Field v-slot="{ id }" label="Indicaciones para el instalador" hint="Le aparecen al instalador en su agenda."><Textarea :id="id" v-model="detail.quick.installerNotes" rows="2" placeholder="Qué debe saber el instalador…" :disabled="detail.quickSaving" /></Field>
        <Field v-slot="{ id }" label="Notas" hint="También le aparecen al instalador en su agenda."><Textarea :id="id" v-model="detail.quick.notes" rows="2" placeholder="Agrega una nota…" :disabled="detail.quickSaving" /></Field>
        <div v-if="detail.quickDirty" class="flex flex-wrap justify-end gap-2">
          <Button variant="outline" :disabled="detail.quickSaving" @click="detail.resetQuick">Descartar</Button>
          <LoadingButton writes :loading="detail.quickSaving" loading-text="Guardando…" @click="detail.saveQuick">Guardar asignación</LoadingButton>
        </div>
      </section>

      <!-- Reporte Semanal: canal y contactos (solo ventas; el instalador no recibe estos campos) -->
      <FollowUpPanel v-if="order.prospectChannel !== undefined && order.serviceType !== 'MAINTENANCE'" :order="order" :can-edit="detail.canEdit" @changed="detail.refresh" />

      <OrderSurvey :order-id="order.id" :folio="order.folio" :can-edit="detail.canEditSurvey" :can-change-type="detail.canEditSurvey" @changed="detail.refresh" />
      <OrderEvidence :order-id="order.id" />

      <section v-if="order.status === 'REJECTED'" class="rounded-lg bg-rechazada-soft p-3 text-rechazada-ink" aria-label="Rechazo">
        <p class="font-semibold">Rechazada: {{ rejectionLabel(order.rejectionReason) ?? '—' }}</p>
        <p v-if="order.rejectionNote" class="t-body-sm mt-1">{{ order.rejectionNote }}</p>
      </section>

      <!-- Montos: el instalador no los recibe del servidor, así que ni se pinta el bloque -->
      <section v-if="order.quotedAmount !== undefined" aria-labelledby="sec-money">
        <h3 id="sec-money" class="t-label mb-2 uppercase tracking-wide text-muted-foreground">Montos</h3>
        <dl class="grid grid-cols-[7rem_minmax(0,1fr)] gap-x-3 gap-y-1.5">
          <dt class="text-muted-foreground">Cotizado</dt><dd class="font-numero text-lg font-semibold">{{ order.quotedAmount === null ? 'Sin monto' : formatMXN(order.quotedAmount) }}</dd>
          <dt class="text-muted-foreground">Anticipo</dt><dd class="font-numero text-lg">{{ formatMXN(order.downPayment) }}</dd>
          <template v-if="order.balance !== null && order.balance !== undefined"><dt class="text-muted-foreground">Saldo</dt><dd class="font-numero text-lg text-primary">{{ formatMXN(order.balance) }}</dd></template>
          <template v-if="order.sellerCommission !== null && order.sellerCommission !== undefined">
            <dt class="text-muted-foreground">Comisión</dt><dd>{{ formatMXN(order.sellerCommission) }} · {{ order.commissionPaid ? 'Pagada' : 'Pendiente' }}</dd>
          </template>
          <template v-if="detail.isOps"><dt class="text-muted-foreground">Costos</dt><dd>{{ order.costsRecorded ? 'Capturados' : 'Faltan por capturar' }}</dd></template>
          <template v-if="order.quotePdfKey">
            <dt class="text-muted-foreground">Cotización</dt>
            <dd><Button size="sm" variant="outline" @click="detail.viewQuote"><FileText aria-hidden="true" /> Ver cotización (PDF)</Button></dd>
          </template>
        </dl>
        <!-- "Cotizar" como en Lovable: PDF + monto + fecha de envío → Cotización enviada -->
        <template v-if="detail.canAssign && ['NEW_CONTACT', 'WAITING_QUOTE', 'QUOTE_SENT'].includes(order.status)">
          <Button size="sm" class="mt-3" :variant="order.status === 'QUOTE_SENT' ? 'outline' : 'default'" @click="quoteOpen = true">
            <FileText aria-hidden="true" /> {{ order.status === 'QUOTE_SENT' ? 'Reemplazar cotización' : 'Cotizar' }}
          </Button>
          <QuoteDialog v-model:open="quoteOpen" :order="order" @saved="detail.refresh" />
        </template>
      </section>

      <CostStructure v-if="detail.isOps" :order-id="order.id" @changed="detail.refresh" />

      <OrderPayments
        v-if="order.quotedAmount !== undefined"
        :order-id="order.id"
        :folio="order.folio"
        :balance="order.balance"
        :can-report="!detail.readonly && !['REJECTED', 'PAID'].includes(order.status)"
        @changed="detail.refresh"
      />

      <section aria-labelledby="sec-dates">
        <h3 id="sec-dates" class="t-label mb-2 uppercase tracking-wide text-muted-foreground">Fechas</h3>
        <dl class="grid grid-cols-[7rem_minmax(0,1fr)] gap-x-3 gap-y-1.5">
          <dt class="text-muted-foreground">Creada</dt><dd>{{ formatDateTime(order.createdAt) }}</dd>
          <template v-if="order.quoteSentAt"><dt class="text-muted-foreground">Cotización</dt><dd>{{ formatDateTime(order.quoteSentAt) }}</dd></template>
          <template v-if="order.approvedAt"><dt class="text-muted-foreground">Aprobada</dt><dd>{{ formatDateTime(order.approvedAt) }}</dd></template>
          <template v-if="order.completedAt"><dt class="text-muted-foreground">Terminada</dt><dd>{{ formatDateTime(order.completedAt) }}</dd></template>
          <template v-if="order.paidAt"><dt class="text-muted-foreground">Pagada</dt><dd>{{ formatDateTime(order.paidAt) }}</dd></template>
        </dl>
      </section>

      <section v-if="detail.targets.length" aria-labelledby="sec-stage">
        <h3 id="sec-stage" class="t-label mb-2 uppercase tracking-wide text-muted-foreground">Etapa</h3>
        <label class="sr-only" for="order-stage">Mover a</label>
        <NativeSelect :id="`order-stage`" :key="detail.moveKey" :disabled="detail.moving" :model-value="''" @update:model-value="detail.onMove">
          <option value="">Mover a…</option>
          <option v-for="s in detail.targets" :key="s" :value="s">{{ STAGES[s].label }}</option>
        </NativeSelect>
      </section>

      <section v-if="detail.isOps" aria-labelledby="sec-history">
        <h3 id="sec-history" class="t-label mb-2 uppercase tracking-wide text-muted-foreground">Historial</h3>
        <Button v-if="!detail.history" variant="outline" size="sm" @click="detail.showHistory">{{ detail.loadingHistory ? 'Cargando…' : 'Ver historial' }}</Button>
        <ol v-else-if="detail.history.length" class="flex flex-col gap-2">
          <li v-for="h in detail.history" :key="h.id" class="t-body-sm">
            <span class="text-muted-foreground">{{ formatDateTime(h.createdAt) }} · {{ h.userName ?? 'Sistema' }}</span><br />{{ describeHistory(h) }}
          </li>
        </ol>
        <p v-else class="t-body-sm text-muted-foreground">Sin movimientos todavía.</p>
      </section>
    </template>
  </div>

  <RejectionDialog v-if="order" v-model:open="detail.rejecting" :folio="order.folio" :busy="detail.moving" @confirm="(r, n) => detail.applyStage('REJECTED', { rejectionReason: r, rejectionNote: n })" />
</template>
