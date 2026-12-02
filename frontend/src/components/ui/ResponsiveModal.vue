<script setup lang="ts">
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Drawer, DrawerContent, DrawerDescription, DrawerFooter, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { useBreakpoint } from '@/composables/useBreakpoint';

/**
 * Modal centrado en escritorio (672 px; 1024 px con `wide`) y hoja inferior en celular. Foco atrapado, Esc cierra, el cuerpo hace scroll.
 * Un clic (o toque) afuera NO lo cierra: así no se pierde lo capturado por accidente. Se cierra con la X, Esc,
 * los botones del pie o, en celular, deslizando la hoja hacia abajo.
 */
const open = defineModel<boolean>('open', { required: true });
defineProps<{ title: string; description?: string; wide?: boolean }>();
const { isTablet } = useBreakpoint();
const keepOpen = (e: Event) => e.preventDefault();
</script>

<template>
  <Dialog v-if="isTablet" v-model:open="open">
    <DialogContent :class="['max-h-[94dvh] grid-rows-[auto_minmax(0,1fr)_auto] overflow-hidden', wide ? 'sm:max-w-5xl' : 'sm:max-w-2xl']" @interact-outside="keepOpen">
      <DialogHeader>
        <DialogTitle>{{ title }}</DialogTitle>
        <DialogDescription>{{ description ?? '' }}</DialogDescription>
      </DialogHeader>
      <div class="min-h-0 overflow-y-auto"><slot /></div>
      <DialogFooter v-if="$slots.footer" class="gap-2"><slot name="footer" /></DialogFooter>
    </DialogContent>
  </Dialog>
  <Drawer v-else v-model:open="open">
    <DrawerContent class="data-[swipe-direction=down]:max-h-[94dvh]" @interact-outside="keepOpen">
      <div class="flex max-h-[92dvh] flex-col px-4 pb-6">
        <DrawerHeader class="px-0 text-left">
          <DrawerTitle>{{ title }}</DrawerTitle>
          <DrawerDescription>{{ description ?? '' }}</DrawerDescription>
        </DrawerHeader>
        <div class="min-h-0 flex-1 overflow-y-auto"><slot /></div>
        <DrawerFooter v-if="$slots.footer" class="mt-4 px-0 [&>*]:w-full"><slot name="footer" /></DrawerFooter>
      </div>
    </DrawerContent>
  </Drawer>
</template>
