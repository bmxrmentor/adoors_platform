<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue';
import { useDebounceFn } from '@vueuse/core';
import { FileText, Plus, Search, Trash2 } from '@lucide/vue';
import documentsApi, { type DocumentCategory, type DocumentRow } from '@/api/documents';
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
import NativeSelect from '@/components/ui/NativeSelect.vue';
import PageHeader from '@/components/ui/PageHeader.vue';
import ResponsiveModal from '@/components/ui/ResponsiveModal.vue';
import { useAsync } from '@/composables/useAsync';
import { useConfirm } from '@/composables/useConfirm';
import { openFile, uploadFile } from '@/composables/useFiles';
import { useNotify } from '@/composables/useNotify';
import { useSessionStore } from '@/stores/session';
import { formatBytes, formatDate } from '@/utils/format';
import { DOCUMENT_CATEGORIES, documentCategoryLabel } from '@/utils/labels';

/**
 * Documentos del equipo (catálogos, guías, precios). Los ve todo el equipo; solo Administración los sube y
 * borra. El archivo va directo al almacenamiento privado y se abre con una URL firmada de 5 minutos.
 */
const session = useSessionStore();
const notify = useNotify();
const { confirmar } = useConfirm();
const isOps = computed(() => session.isOperations);

const query = ref('');
const category = ref<DocumentCategory | ''>('');
const { data, loading, error, isEmpty, reload } = useAsync(() =>
  documentsApi.list({ q: query.value.trim() || undefined, category: category.value || undefined }).then((r) => r.data),
);
const search = useDebounceFn(reload, 300);
watch(query, () => search());
watch(category, () => reload());
const items = computed(() => data.value?.items ?? []);
const emptyList = computed(() => !loading.value && !error.value && items.value.length === 0);
const filtering = computed(() => !!query.value.trim() || !!category.value);

const view = async (d: DocumentRow) => {
  try {
    await openFile(d.fileKey);
  } catch (e) {
    notify.error(errorMessage(e, 'No se pudo abrir el documento'));
  }
};

const remove = async (d: DocumentRow) => {
  const ok = await confirmar({ title: `¿Eliminar “${d.title}”?`, message: 'El archivo se borra y ya no lo verá nadie del equipo.', confirmText: 'Eliminar', danger: true });
  if (!ok) return;
  try {
    await documentsApi.remove(d.id);
    notify.success('Documento eliminado');
    await reload();
  } catch (e) {
    notify.error(errorMessage(e));
  }
};

// ───────────── subir ─────────────
const open = ref(false);
const sending = ref(false);
const formError = ref<string | null>(null);
const form = reactive({ title: '', description: '', category: 'CATALOGS' as DocumentCategory });
const file = ref<File | null>(null);
const errors = reactive<{ title: string | null; file: string | null }>({ title: null, file: null });

const startUpload = () => {
  Object.assign(form, { title: '', description: '', category: 'CATALOGS' });
  file.value = null;
  errors.title = errors.file = formError.value = null;
  open.value = true;
};
const onFile = (e: Event) => {
  file.value = (e.target as HTMLInputElement).files?.[0] ?? null;
  if (file.value && !form.title) form.title = file.value.name.replace(/\.pdf$/i, '');
};
const upload = async () => {
  errors.title = form.title.trim().length < 2 ? 'Escribe un título.' : null;
  errors.file = !file.value ? 'Elige un PDF.' : file.value.type !== 'application/pdf' ? 'Solo se aceptan archivos PDF.' : null;
  if (errors.title || errors.file) return;
  sending.value = true;
  formError.value = null;
  try {
    const { key } = await uploadFile({ file: file.value!, purpose: 'DOCUMENT', ownerId: session.user!.id, category: form.category });
    await documentsApi.create({ title: form.title.trim(), description: form.description.trim() || undefined, category: form.category, fileKey: key, fileName: file.value!.name });
    open.value = false;
    notify.success('Documento subido');
    await reload();
  } catch (e) {
    formError.value = e instanceof Error && !('response' in e) ? e.message : errorMessage(e);
  } finally {
    sending.value = false;
  }
};
</script>

<template>
  <PageHeader title="Documentos" description="Catálogos, guías y listas de precios para todo el equipo.">
    <template v-if="isOps" #action><Button @click="startUpload"><Plus aria-hidden="true" /> Subir documento</Button></template>
  </PageHeader>

  <div class="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center">
    <div class="relative w-full sm:max-w-sm">
      <Search class="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
      <Input v-model="query" type="search" class="pl-9" placeholder="Buscar por título o descripción" aria-label="Buscar documentos" />
    </div>
    <div class="flex flex-wrap gap-1" role="group" aria-label="Categoría">
      <Button size="sm" :variant="category === '' ? 'default' : 'outline'" :aria-pressed="category === ''" @click="category = ''">Todos</Button>
      <Button v-for="c in DOCUMENT_CATEGORIES" :key="c.value" size="sm" :variant="category === c.value ? 'default' : 'outline'" :aria-pressed="category === c.value" @click="category = c.value as DocumentCategory">{{ c.label }}</Button>
    </div>
  </div>

  <div v-if="loading" class="grid gap-3 md:grid-cols-2 xl:grid-cols-3" aria-hidden="true"><Skeleton v-for="n in 6" :key="n" class="h-40 rounded-xl" /></div>
  <ErrorState v-else-if="error" :message="error" @retry="reload" />
  <EmptyState v-else-if="isEmpty || emptyList" :title="filtering ? 'Sin resultados' : 'Aún no hay documentos'" :description="filtering ? 'Ningún documento coincide con tu búsqueda.' : isOps ? 'Sube el primer catálogo o guía para el equipo.' : 'Cuando Administración suba documentos aparecerán aquí.'">
    <template v-if="isOps && !filtering" #action><Button @click="startUpload">Subir documento</Button></template>
  </EmptyState>

  <ul v-else class="grid items-start gap-3 md:grid-cols-2 xl:grid-cols-3">
    <li v-for="d in items" :key="d.id">
      <Card class="gap-2 p-4">
        <div class="flex items-start justify-between gap-2">
          <FileText class="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
          <Badge variant="secondary" class="shrink-0">{{ documentCategoryLabel(d.category) }}</Badge>
        </div>
        <h2 class="t-h3 break-words">{{ d.title }}</h2>
        <p v-if="d.description" class="t-body-sm line-clamp-3">{{ d.description }}</p>
        <p class="t-body-sm text-muted-foreground">{{ formatBytes(d.sizeBytes) }} · {{ formatDate(d.createdAt) }}<template v-if="d.uploadedByName"> · {{ d.uploadedByName }}</template></p>
        <div class="mt-1 flex flex-wrap gap-2">
          <Button size="sm" @click="view(d)">Abrir</Button>
          <Button v-if="isOps" size="sm" variant="ghost" :aria-label="`Eliminar ${d.title}`" @click="remove(d)"><Trash2 aria-hidden="true" /> Eliminar</Button>
        </div>
      </Card>
    </li>
  </ul>

  <ResponsiveModal v-model:open="open" title="Subir documento" description="PDF de hasta 20 MB (catálogos, hasta 50 MB)." guard>
    <form id="doc-form" class="flex flex-col gap-4" novalidate @submit.prevent="upload">
      <p v-if="formError" role="alert" class="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-destructive">{{ formError }}</p>
      <Field v-slot="{ id, describedBy, invalid }" label="Archivo PDF" :error="errors.file" required>
        <input :id="id" type="file" accept="application/pdf" :aria-describedby="describedBy" :aria-invalid="invalid" class="block w-full text-base file:mr-3 file:rounded-md file:border-0 file:bg-secondary file:px-3 file:py-2 file:font-medium" @change="onFile" />
      </Field>
      <Field v-slot="{ id, describedBy, invalid }" label="Título" :error="errors.title" required><Input :id="id" v-model="form.title" :aria-describedby="describedBy" :aria-invalid="invalid" autocomplete="off" /></Field>
      <Field v-slot="{ id }" label="Categoría"><NativeSelect :id="id" v-model="form.category"><option v-for="c in DOCUMENT_CATEGORIES" :key="c.value" :value="c.value">{{ c.label }}</option></NativeSelect></Field>
      <Field v-slot="{ id }" label="Descripción (opcional)"><Textarea :id="id" v-model="form.description" rows="2" /></Field>
    </form>
    <template #footer="{ close }">
      <Button variant="outline" @click="close">Cancelar</Button>
      <LoadingButton type="submit" form="doc-form" :loading="sending" loading-text="Subiendo…">Subir</LoadingButton>
    </template>
  </ResponsiveModal>
</template>
