<script setup lang="ts">
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { buttonVariants } from '@/components/ui/button';
import { confirmState } from '@/composables/useConfirm';
import { cn } from '@/lib/utils';

const answer = (ok: boolean) => {
  const resolve = confirmState.resolve;
  if (!resolve) return; // ya se respondió: la primera respuesta gana
  confirmState.resolve = null;
  confirmState.open = false;
  resolve(ok);
};

/**
 * Reka cierra el diálogo (y avisa `update:open`) en el MISMO clic que confirma. Si respondiéramos "no" ahí mismo,
 * le ganaría al clic del botón y `confirmar()` siempre devolvería false. Se difiere un instante: el botón responde
 * primero; Escape y clic fuera (que solo cierran) llegan aquí y responden "no".
 */
const onOpenChange = (open: boolean) => {
  if (!open) setTimeout(() => answer(false), 0);
};
</script>

<template>
  <AlertDialog :open="confirmState.open" @update:open="onOpenChange">
    <AlertDialogContent>
      <AlertDialogHeader>
        <AlertDialogTitle>{{ confirmState.options.title }}</AlertDialogTitle>
        <AlertDialogDescription>{{ confirmState.options.message ?? '' }}</AlertDialogDescription>
      </AlertDialogHeader>
      <AlertDialogFooter class="gap-2">
        <AlertDialogCancel @click="answer(false)">{{ confirmState.options.cancelText ?? 'Cancelar' }}</AlertDialogCancel>
        <AlertDialogAction :class="cn(confirmState.options.danger && buttonVariants({ variant: 'destructive' }))" @click="answer(true)">
          {{ confirmState.options.confirmText ?? 'Confirmar' }}
        </AlertDialogAction>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>
</template>
