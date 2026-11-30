<script setup lang="ts">
import { ref, watch } from 'vue';
import financeApi, { type OrderCosts } from '@/api/finance';
import { errorMessage } from '@/api/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import Field from '@/components/ui/Field.vue';
import LoadingButton from '@/components/ui/LoadingButton.vue';
import { useNotify } from '@/composables/useNotify';
import { formatDateTime, formatMXN } from '@/utils/format';

/**
 * Estructura de costos de la orden (solo Administración y Dirección). Aquí NO se calcula nada: la utilidad y el
 * margen vienen del servidor. "Comisión" es el costo de comisión de la orden, no la comisión pactada del vendedor.
 */
const props = defineProps<{ orderId: string }>();
const emit = defineEmits<{ changed: [] }>();
const notify = useNotify();

const costs = ref<OrderCosts | null>(null);
const loadError = ref<string | null>(null);
const editing = ref(false);
const saving = ref(false);
const formError = ref<string | null>(null);
const form = ref({ materials: '', labor: '', commission: '' });

const load = async () => {
  loadError.value = null;
  try {
    costs.value = (await financeApi.costs(props.orderId)).data;
  } catch (e) {
    loadError.value = errorMessage(e);
  }
};
watch(() => props.orderId, () => { editing.value = false; costs.value = null; load(); }, { immediate: true });

const edit = () => {
  const c = costs.value!;
  form.value = { materials: String(c.materials), labor: String(c.labor), commission: String(c.commission) };
  formError.value = null;
  editing.value = true;
};

const save = async () => {
  const n = { materials: Number(form.value.materials), labor: Number(form.value.labor), commission: Number(form.value.commission) };
  const bad = Object.values(n).some((v) => !Number.isFinite(v) || v < 0) || Object.values(form.value).map(String).some((v) => v.trim() === '' || /\.\d{3,}/.test(v));
  if (bad) return (formError.value = 'Captura costos válidos: números de 0 en adelante, con máximo 2 decimales.');
  saving.value = true;
  formError.value = null;
  try {
    costs.value = (await financeApi.saveCosts(props.orderId, n)).data;
    editing.value = false;
    notify.success('Costos guardados');
    emit('changed');
  } catch (e) {
    formError.value = errorMessage(e);
  } finally {
    saving.value = false;
  }
};
</script>

<template>
  <section aria-labelledby="sec-costs">
    <div class="mb-2 flex items-center justify-between gap-2">
      <h3 id="sec-costs" class="t-label uppercase tracking-wide text-muted-foreground">Costos y utilidad</h3>
      <Button v-if="costs && !editing" size="sm" variant="outline" @click="edit">{{ costs.recorded ? 'Editar costos' : 'Capturar costos' }}</Button>
    </div>

    <p v-if="loadError" class="t-body-sm text-muted-foreground">{{ loadError }} <button type="button" class="underline" @click="load">Reintentar</button></p>
    <Skeleton v-else-if="!costs" class="h-24 w-full" aria-hidden="true" />

    <form v-else-if="editing" id="costs-form" class="flex flex-col gap-3" novalidate @submit.prevent="save">
      <p v-if="formError" role="alert" class="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-destructive">{{ formError }}</p>
      <div class="grid gap-3 sm:grid-cols-3">
        <Field v-slot="{ id }" label="Materiales (MXN)"><Input :id="id" v-model="form.materials" type="number" inputmode="decimal" step="0.01" min="0" /></Field>
        <Field v-slot="{ id }" label="Mano de obra (MXN)"><Input :id="id" v-model="form.labor" type="number" inputmode="decimal" step="0.01" min="0" /></Field>
        <Field v-slot="{ id }" label="Comisión (costo, MXN)"><Input :id="id" v-model="form.commission" type="number" inputmode="decimal" step="0.01" min="0" /></Field>
      </div>
      <div class="flex justify-end gap-2">
        <Button type="button" variant="outline" @click="editing = false">Cancelar</Button>
        <LoadingButton type="submit" :loading="saving" loading-text="Guardando…">Guardar costos</LoadingButton>
      </div>
    </form>

    <p v-else-if="!costs.recorded" class="t-body-sm text-muted-foreground">Aún sin costos capturados. Sin ellos la orden no puede marcarse como pagada ni cuenta en la utilidad.</p>

    <dl v-else class="grid grid-cols-[9rem_minmax(0,1fr)] gap-x-3 gap-y-1.5">
      <dt class="text-muted-foreground">Materiales</dt><dd>{{ formatMXN(costs.materials) }}</dd>
      <dt class="text-muted-foreground">Mano de obra</dt><dd>{{ formatMXN(costs.labor) }}</dd>
      <dt class="text-muted-foreground">Comisión (costo)</dt><dd>{{ formatMXN(costs.commission) }}</dd>
      <dt class="text-muted-foreground">Costo total</dt><dd class="font-medium">{{ formatMXN(costs.cost) }}</dd>
      <dt class="text-muted-foreground">Utilidad</dt>
      <dd :class="['font-numero text-lg font-semibold', (costs.profit ?? 0) < 0 ? 'text-destructive' : 'text-profit-positive']">{{ formatMXN(costs.profit) }} <span class="t-body-sm font-normal text-muted-foreground">· margen {{ (costs.margin ?? 0).toFixed(1) }}%</span></dd>
      <dt class="text-muted-foreground">Capturó</dt><dd class="t-body-sm">{{ costs.recordedByName ?? '—' }} · {{ formatDateTime(costs.updatedAt) }}</dd>
    </dl>
  </section>
</template>
