<script setup lang="ts">
import type { DashRow } from '@/api/dashboard';
import { Badge } from '@/components/ui/badge';
import ResponsiveModal from '@/components/ui/ResponsiveModal.vue';
import StatusBadge from '@/components/ui/StatusBadge.vue';
import { formatMXN } from '@/utils/format';
import { serviceTypeLabel } from '@/utils/labels';

/** Desglose de una cifra: las MISMAS filas que la componen (el total y la tabla nunca difieren). */
const open = defineModel<boolean>('open', { required: true });
defineProps<{ title: string; rows: DashRow[]; showAmount?: 'amount' | 'downPayment' }>();
</script>

<template>
  <ResponsiveModal v-model:open="open" :title="title" :description="`${rows.length} ${rows.length === 1 ? 'orden' : 'órdenes'}`" wide>
    <p v-if="!rows.length" class="py-6 text-center text-muted-foreground">Sin órdenes en esta cifra.</p>
    <ul v-else class="divide-y">
      <li v-for="r in rows" :key="r.id" class="flex flex-col gap-1 py-3 sm:grid sm:grid-cols-[8rem_minmax(0,1fr)_auto] sm:items-center sm:gap-3">
        <span class="t-label text-muted-foreground">{{ r.folio }}</span>
        <div class="min-w-0">
          <p class="truncate font-semibold">{{ r.clientName }}</p>
          <div class="mt-1 flex flex-wrap items-center gap-1.5">
            <Badge variant="outline" :class="r.serviceType === 'MAINTENANCE' ? 'border-service-maintenance text-service-maintenance' : 'border-primary text-primary'">{{ serviceTypeLabel(r.serviceType) }}</Badge>
            <Badge v-if="r.isMerik" class="bg-merik text-primary-foreground">MERIK</Badge>
            <StatusBadge :stage="r.status" />
            <span :class="['t-body-sm', r.installerName ? 'text-foreground' : 'text-muted-foreground']">Técnico: {{ r.installerName ?? 'Sin asignar' }}</span>
          </div>
        </div>
        <span v-if="showAmount" class="font-numero text-lg font-semibold tabular-nums">{{ formatMXN(showAmount === 'downPayment' ? r.downPayment : r.amount) }}</span>
        <span v-else-if="r.amount !== null" class="font-numero text-lg font-semibold tabular-nums">{{ formatMXN(r.amount) }}</span>
      </li>
    </ul>
  </ResponsiveModal>
</template>
