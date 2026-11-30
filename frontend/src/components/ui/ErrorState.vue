<script setup lang="ts">
import { Button } from '@/components/ui/button';

withDefaults(defineProps<{ message: string; variant?: 'inline' | 'page' }>(), { variant: 'inline' });
defineEmits<{ retry: [] }>();
</script>

<template>
  <div role="alert" :class="['flex flex-col items-center gap-3 rounded-xl border border-destructive/30 bg-card text-center', variant === 'page' ? 'px-6 py-16' : 'px-6 py-8']">
    <p class="font-semibold text-destructive">{{ message }}</p>
    <Button variant="outline" @click="$emit('retry')">Reintentar</Button>
  </div>
</template>
