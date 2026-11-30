<script setup lang="ts">
import { ref } from 'vue';
import { Contact } from '@lucide/vue';
import { Button } from '@/components/ui/button';
import { useNotify } from '@/composables/useNotify';
import { canPickContacts, parseVcard, pickPhoneContact, type PickedContact } from '@/utils/contacts';

/**
 * "Elegir de mis contactos": Android (Chrome) abre la agenda; iPhone y escritorio leen un .vcf.
 * El archivo se lee aquí mismo: nunca se sube al servidor.
 */
const emit = defineEmits<{ picked: [contact: PickedContact] }>();
const notify = useNotify();
const fileInput = ref<HTMLInputElement | null>(null);
const native = canPickContacts();

const apply = (c: PickedContact | null, count = 1) => {
  if (!c) return notify.error('No se encontró información en ese contacto');
  emit('picked', c);
  notify.success(`Contacto agregado: ${c.name || c.phone}`);
  if (count > 1) notify.info('El archivo traía varios contactos: se usó el primero');
};

const open = async () => {
  if (!native) return fileInput.value?.click();
  try {
    const c = await pickPhoneContact();
    if (c) apply(c);
  } catch {
    notify.error('No se pudieron abrir tus contactos');
  }
};

const onFile = async (e: Event) => {
  const input = e.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;
  try {
    const parsed = await parseVcard(await file.text());
    apply(parsed, parsed?.count);
  } catch {
    notify.error('No se pudo leer el archivo');
  }
};
</script>

<template>
  <div class="rounded-lg border border-dashed border-primary/40 bg-primary/5 p-3">
    <Button type="button" variant="outline" class="min-h-11 w-full" @click="open"><Contact aria-hidden="true" /> {{ native ? 'Elegir de mis contactos' : 'Importar contacto del celular' }}</Button>
    <p v-if="!native" class="mt-2 t-body-sm text-muted-foreground">iPhone: en Contactos abre el contacto → <strong>Compartir contacto</strong> → <strong>Guardar en Archivos</strong>, y elígelo aquí.</p>
    <input ref="fileInput" type="file" accept=".vcf,text/vcard,text/x-vcard" class="hidden" aria-label="Archivo de contacto (.vcf)" @change="onFile" />
  </div>
</template>
