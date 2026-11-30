<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { RouterLink, useRouter } from 'vue-router';
import authApi from '@/api/auth';
import { errorMessage } from '@/api/api';
import { Input } from '@/components/ui/input';
import Field from '@/components/ui/Field.vue';
import LoadingButton from '@/components/ui/LoadingButton.vue';

const router = useRouter();

// El token viene después del "#" del link: nunca llega al servidor ni a los logs
const token = ref('');
const password = ref('');
const confirm = ref('');
const sending = ref(false);
const done = ref(false);
const error = ref<string | null>(null);

onMounted(() => {
  token.value = location.hash.slice(1);
  // Se quita de la barra de direcciones para que no se quede en el historial
  history.replaceState(null, '', location.pathname);
});

const mismatch = computed(() => (confirm.value && confirm.value !== password.value ? 'Las contraseñas no coinciden' : null));

const submit = async () => {
  if (mismatch.value) return;
  error.value = null;
  sending.value = true;
  try {
    await authApi.reset(token.value, password.value);
    done.value = true;
    setTimeout(() => router.replace({ name: 'login' }), 2500);
  } catch (e) {
    error.value = errorMessage(e, 'El enlace ya no sirve. Pide uno nuevo');
  } finally {
    sending.value = false;
  }
};
</script>

<template>
  <h1 class="t-h2 mb-1">Crear contraseña</h1>

  <div v-if="done" role="status" class="mt-4 flex flex-col gap-4">
    <p>Listo, tu contraseña quedó guardada. Te llevamos al acceso…</p>
  </div>

  <div v-else-if="!token" role="alert" class="mt-4 flex flex-col gap-4">
    <p class="text-destructive">Este enlace no es válido.</p>
    <RouterLink :to="{ name: 'forgot' }" class="text-primary underline underline-offset-4">Pedir uno nuevo</RouterLink>
  </div>

  <form v-else class="mt-4 flex flex-col gap-4" novalidate @submit.prevent="submit">
    <p v-if="error" role="alert" class="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-destructive">
      {{ error }} <RouterLink :to="{ name: 'forgot' }" class="underline underline-offset-4">Pedir uno nuevo</RouterLink>
    </p>
    <Field v-slot="{ id, describedBy }" label="Contraseña nueva" hint="De 8 a 72 caracteres, con al menos una letra y un número" required>
      <Input :id="id" v-model="password" type="password" autocomplete="new-password" :aria-describedby="describedBy" required />
    </Field>
    <Field v-slot="{ id, describedBy, invalid }" label="Repite la contraseña" :error="mismatch" required>
      <Input :id="id" v-model="confirm" type="password" autocomplete="new-password" :aria-invalid="invalid || undefined" :aria-describedby="describedBy" required />
    </Field>
    <LoadingButton type="submit" size="lg" block :loading="sending" loading-text="Guardando…">Guardar contraseña</LoadingButton>
  </form>
</template>
