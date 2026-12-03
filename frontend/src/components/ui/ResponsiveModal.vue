<script setup lang="ts">
import { ref, watch } from 'vue';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Drawer, DrawerContent, DrawerDescription, DrawerFooter, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { useBreakpoint } from '@/composables/useBreakpoint';
import { confirmar } from '@/composables/useConfirm';

/**
 * Modal centrado en escritorio (672 px; 1024 px con `wide`) y hoja inferior en celular. Foco atrapado, Esc cierra, el cuerpo hace scroll.
 * Un clic (o toque) afuera NO lo cierra: así no se pierde lo capturado por accidente. Se cierra con la X, Esc,
 * los botones del pie o, en celular, deslizando la hoja hacia abajo.
 *
 * `guard` (formularios): si se escribió o eligió algo, cerrar con la X, Esc, deslizando o con `close` (lo recibe el
 * slot `footer`, para el botón "Cancelar") pregunta antes de descartar, como el sistema anterior (`cierre-seguro.ts`).
 * Guardar cierra sin preguntar: el formulario pone `open` en false él mismo.
 */
const open = defineModel<boolean>('open', { required: true });
const props = defineProps<{ title: string; description?: string; wide?: boolean; guard?: boolean }>();
const { isTablet } = useBreakpoint();
const keepOpen = (e: Event) => e.preventDefault();

const touched = ref(false);
watch(open, (o) => o && (touched.value = false));
const onEdit = () => {
  if (props.guard) touched.value = true;
};

const requestClose = async () => {
  if (props.guard && touched.value) {
    const discard = await confirmar({
      title: '¿Descartar los cambios?',
      message: 'Lo que capturaste en esta ventana todavía no se guarda y se va a perder.',
      confirmText: 'Descartar',
      cancelText: 'Seguir editando',
      danger: true,
    });
    if (!discard) return;
  }
  open.value = false;
};
const onOpenChange = (v: boolean) => (v ? (open.value = true) : requestClose());
</script>

<template>
  <Dialog v-if="isTablet" :open="open" @update:open="onOpenChange">
    <DialogContent :class="['max-h-[94dvh] grid-rows-[auto_minmax(0,1fr)_auto] overflow-hidden', wide ? 'sm:max-w-5xl' : 'sm:max-w-2xl']" @interact-outside="keepOpen">
      <DialogHeader>
        <DialogTitle>{{ title }}</DialogTitle>
        <DialogDescription>{{ description ?? '' }}</DialogDescription>
      </DialogHeader>
      <div class="min-h-0 overflow-y-auto" @input="onEdit" @change="onEdit"><slot /></div>
      <DialogFooter v-if="$slots.footer" class="gap-2"><slot name="footer" :close="requestClose" /></DialogFooter>
    </DialogContent>
  </Dialog>
  <Drawer v-else :open="open" @update:open="onOpenChange">
    <DrawerContent class="data-[swipe-direction=down]:max-h-[94dvh]" @interact-outside="keepOpen">
      <div class="flex max-h-[92dvh] flex-col px-4 pb-6">
        <DrawerHeader class="px-0 text-left">
          <DrawerTitle>{{ title }}</DrawerTitle>
          <DrawerDescription>{{ description ?? '' }}</DrawerDescription>
        </DrawerHeader>
        <div class="min-h-0 flex-1 overflow-y-auto" @input="onEdit" @change="onEdit"><slot /></div>
        <DrawerFooter v-if="$slots.footer" class="mt-4 px-0 [&>*]:w-full"><slot name="footer" :close="requestClose" /></DrawerFooter>
      </div>
    </DrawerContent>
  </Drawer>
</template>
