<script setup lang="ts">
import { ref, watch } from 'vue';
import { Link2, Trash2 } from '@lucide/vue';
import documentsApi, { type QuoteRow } from '@/api/documents';
import { errorMessage } from '@/api/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import EmptyState from '@/components/ui/EmptyState.vue';
import ErrorState from '@/components/ui/ErrorState.vue';
import Field from '@/components/ui/Field.vue';
import LoadingButton from '@/components/ui/LoadingButton.vue';
import ResponsiveModal from '@/components/ui/ResponsiveModal.vue';
import { useAsync } from '@/composables/useAsync';
import { useConfirm } from '@/composables/useConfirm';
import { openFile, uploadFile } from '@/composables/useFiles';
import { useNotify } from '@/composables/useNotify';
import { formatDate } from '@/utils/format';

/**
 * Cotizaciones en PDF de un cliente (solo Administración). El cliente las abre con un enlace de 30 días:
 * generar uno nuevo deja sin efecto el anterior. El enlace en claro solo se ve aquí, una vez.
 */
const open = defineModel<boolean>('open', { required: true });
const props = defineProps<{ clientId: string; clientName: string }>();
const notify = useNotify();
const { confirmar } = useConfirm();

const { data, loading, error, reload } = useAsync(() => documentsApi.quotes(props.clientId).then((r) => r.data), { immediate: false });
watch([open, () => props.clientId], ([o]) => {
  if (o) {
    link.value = null;
    reload();
  }
});

const uploading = ref(false);
const link = ref<{ quoteId: string; url: string; expiresAt: string } | null>(null);
const sharing = ref<string | null>(null);

const onFile = async (e: Event) => {
  const input = e.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;
  if (file.type !== 'application/pdf') return notify.error('Solo se aceptan archivos PDF.');
  uploading.value = true;
  try {
    const { key } = await uploadFile({ file, purpose: 'CLIENT_QUOTE', ownerId: props.clientId });
    await documentsApi.createQuote(props.clientId, { fileKey: key, fileName: file.name });
    notify.success('Cotización subida');
    await reload();
  } catch (err) {
    notify.error(err instanceof Error && !('response' in err) ? err.message : errorMessage(err));
  } finally {
    uploading.value = false;
  }
};

const view = async (q: QuoteRow) => {
  try {
    await openFile(q.fileKey);
  } catch (e) {
    notify.error(errorMessage(e, 'No se pudo abrir la cotización'));
  }
};

const share = async (q: QuoteRow) => {
  if (q.shared) {
    const ok = await confirmar({ title: '¿Generar un enlace nuevo?', message: 'El enlace anterior deja de funcionar.', confirmText: 'Generar enlace nuevo' });
    if (!ok) return;
  }
  sharing.value = q.id;
  try {
    const { data: res } = await documentsApi.share(q.id);
    link.value = { quoteId: q.id, ...res };
    let copied = false;
    try {
      await navigator.clipboard.writeText(res.url);
      copied = true;
    } catch { /* sin permiso del portapapeles: el enlace queda a la vista para copiarlo a mano */ }
    notify.success(copied ? 'Enlace copiado' : 'Enlace generado');
    await reload();
  } catch (e) {
    notify.error(errorMessage(e));
  } finally {
    sharing.value = null;
  }
};

const remove = async (q: QuoteRow) => {
  const ok = await confirmar({ title: `¿Eliminar “${q.fileName}”?`, message: 'Se borra el archivo y su enlace deja de funcionar.', confirmText: 'Eliminar', danger: true });
  if (!ok) return;
  try {
    await documentsApi.removeQuote(q.id);
    if (link.value?.quoteId === q.id) link.value = null;
    notify.success('Cotización eliminada');
    await reload();
  } catch (e) {
    notify.error(errorMessage(e));
  }
};
</script>

<template>
  <ResponsiveModal v-model:open="open" title="Cotizaciones" :description="clientName" wide>
    <Field v-slot="{ id }" class="mb-4" label="Subir cotización (PDF)" :hint="uploading ? 'Subiendo…' : 'Hasta 20 MB. Puedes subir varias; cada una tiene su propio enlace.'">
      <input :id="id" type="file" accept="application/pdf" :disabled="uploading" class="block w-full text-base file:mr-3 file:rounded-md file:border-0 file:bg-secondary file:px-3 file:py-2 file:font-medium" @change="onFile" />
    </Field>

    <div v-if="loading" class="flex flex-col gap-2" aria-hidden="true"><Skeleton v-for="n in 3" :key="n" class="h-16 rounded-lg" /></div>
    <ErrorState v-else-if="error" :message="error" @retry="reload" />
    <EmptyState v-else-if="!data?.items.length" title="Este cliente no tiene cotizaciones" description="Sube el PDF y comparte un enlace con el cliente." />
    <ul v-else class="flex flex-col gap-2">
      <li v-for="q in data.items" :key="q.id" class="rounded-lg border p-3">
        <p class="break-words font-medium">{{ q.fileName }}</p>
        <p class="t-body-sm text-muted-foreground">Subida el {{ formatDate(q.createdAt) }} · {{ q.shared ? `Enlace vigente hasta el ${formatDate(q.shareExpiresAt)}` : q.shareExpiresAt ? 'Enlace vencido' : 'Sin enlace' }}</p>
        <div class="mt-2 flex flex-wrap gap-2">
          <Button size="sm" variant="outline" @click="view(q)">Ver</Button>
          <LoadingButton size="sm" :loading="sharing === q.id" loading-text="Generando…" @click="share(q)"><Link2 aria-hidden="true" /> {{ q.shared ? 'Enlace nuevo' : 'Copiar enlace' }}</LoadingButton>
          <Button size="sm" variant="ghost" :aria-label="`Eliminar ${q.fileName}`" @click="remove(q)"><Trash2 aria-hidden="true" /> Eliminar</Button>
        </div>
        <Field v-if="link?.quoteId === q.id" v-slot="{ id }" class="mt-3" label="Enlace para el cliente" :hint="`Vale hasta el ${formatDate(link.expiresAt)}. Solo se muestra ahora.`">
          <Input :id="id" :model-value="link.url" readonly @focus="($event.target as HTMLInputElement).select()" />
        </Field>
      </li>
    </ul>
  </ResponsiveModal>
</template>
