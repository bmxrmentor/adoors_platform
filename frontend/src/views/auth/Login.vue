<script setup lang="ts">
import { ref } from 'vue';
import { RouterLink, useRoute, useRouter } from 'vue-router';
import { errorMessage, statusOf } from '@/api/api';
import { useSessionStore } from '@/stores/session';
import { HOME } from '@/router/nav';
import { safeNext } from '@/router';
import { Input } from '@/components/ui/input';
import Field from '@/components/ui/Field.vue';
import LoadingButton from '@/components/ui/LoadingButton.vue';
import PasswordInput from '@/components/ui/PasswordInput.vue';

const session = useSessionStore();
const router = useRouter();
const route = useRoute();

const email = ref('');
const password = ref('');
const sending = ref(false);
const error = ref<string | null>(null);

const submit = async () => {
  error.value = null;
  sending.value = true;
  try {
    await session.login(email.value, password.value);
    await router.replace(safeNext(route.query.next) ?? HOME[session.role!]);
  } catch (e) {
    // 401 y 423 traen el mensaje exacto del backend (mismo texto si el correo no existe)
    error.value = [401, 423].includes(statusOf(e) ?? 0) ? errorMessage(e) : errorMessage(e, 'No se pudo iniciar sesión');
  } finally {
    sending.value = false;
  }
};
</script>

<template>
  <h1 class="t-h2 mb-1">Acceso al portal</h1>
  <p class="mb-6 text-muted-foreground">Entra con tu correo y contraseña.</p>

  <form class="flex flex-col gap-4" novalidate @submit.prevent="submit">
    <!-- Resumen de errores arriba al enviar -->
    <p v-if="error" role="alert" class="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-destructive">{{ error }}</p>

    <Field v-slot="{ id }" label="Correo" required>
      <Input :id="id" v-model="email" type="email" autocomplete="username" inputmode="email" required />
    </Field>
    <Field v-slot="{ id }" label="Contraseña" required>
      <PasswordInput :id="id" v-model="password" autocomplete="current-password" required />
    </Field>

    <LoadingButton type="submit" size="lg" block :loading="sending" loading-text="Entrando…">Entrar</LoadingButton>
    <RouterLink :to="{ name: 'forgot' }" class="t-body-sm self-center text-primary underline underline-offset-4">Olvidé mi contraseña</RouterLink>
  </form>
</template>
