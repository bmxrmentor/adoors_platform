<script setup lang="ts">
import { ref } from 'vue';
import { Download, Share, X } from '@lucide/vue';
import { Button } from '@/components/ui/button';
import { useBreakpoint } from '@/composables/useBreakpoint';
import { useInstallPrompt } from '@/composables/useInstallPrompt';

/**
 * Invita a poner Adoors en la pantalla de inicio del celular (PWA), pensado sobre todo para los instaladores en
 * campo. Android: botón "Instalar". iPhone: Safari no permite instalar por código, así que se muestran los pasos.
 * Se oculta al instalar, en escritorio y 30 días después de "Ahora no".
 */
const { mode, install, dismiss } = useInstallPrompt();
const { isDesktop } = useBreakpoint();
const steps = ref(false);
</script>

<template>
  <section v-if="mode !== 'none' && !isDesktop" aria-label="Instalar la app" class="mb-4 rounded-lg border border-primary/30 bg-primary/5 p-4">
    <div class="flex items-start gap-3">
      <Download class="mt-0.5 size-5 shrink-0 text-primary" aria-hidden="true" />
      <div class="min-w-0 flex-1">
        <p class="font-semibold">Instala Adoors en tu celular</p>
        <p class="t-body-sm text-muted-foreground">Ábrela desde tu pantalla de inicio como una app, sin buscarla en el navegador.</p>
        <div class="mt-3 flex flex-wrap gap-2">
          <Button v-if="mode === 'native'" size="sm" @click="install">Instalar</Button>
          <Button v-else size="sm" :aria-expanded="steps" @click="steps = !steps"><Share aria-hidden="true" /> Cómo instalarla</Button>
        </div>
        <ol v-if="mode === 'ios' && steps" class="t-body-sm mt-3 list-decimal space-y-1 pl-5">
          <li>Abre esta página en <strong>Safari</strong>.</li>
          <li>Toca el botón <strong>Compartir</strong> (el cuadro con una flecha hacia arriba).</li>
          <li>Elige <strong>Agregar a pantalla de inicio</strong>.</li>
          <li>Toca <strong>Agregar</strong>. Ya puedes abrirla desde el ícono de Adoors.</li>
        </ol>
      </div>
      <Button variant="ghost" size="icon-sm" class="shrink-0" aria-label="Ahora no" @click="dismiss"><X aria-hidden="true" /></Button>
    </div>
  </section>
</template>
