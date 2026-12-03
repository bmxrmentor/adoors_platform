<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue';
import { Dices } from '@lucide/vue';
import usersApi, { type StaffUser } from '@/api/users';
import { errorMessage } from '@/api/api';
import type { Role } from '@/api/types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import Field from '@/components/ui/Field.vue';
import LoadingButton from '@/components/ui/LoadingButton.vue';
import NativeSelect from '@/components/ui/NativeSelect.vue';
import PasswordInput from '@/components/ui/PasswordInput.vue';
import ResponsiveModal from '@/components/ui/ResponsiveModal.vue';
import { useNotify } from '@/composables/useNotify';
import { ROLE_LABEL } from '@/router/nav';
import { generatePassword } from '@/utils/password';
import { toE164Mx } from '@/utils/phone';

/**
 * Alta y edición de una persona del equipo (Administración). Alta: Administración le pone la contraseña (entra de
 * inmediato, no depende del correo) o activa la invitación por correo. Edición: nombre, teléfono, rol y, si hace
 * falta, una contraseña nueva (cierra su sesión). El correo no se edita. Los permisos por rol los valida el servidor.
 */
const open = defineModel<boolean>('open', { required: true });
const props = defineProps<{ user: StaffUser | null; roles: Role[]; selfId?: string | null }>();
const emit = defineEmits<{ saved: [] }>();
const notify = useNotify();

const editing = computed(() => !!props.user);
const isSelf = computed(() => !!props.user && props.user.id === props.selfId);
const saving = ref(false);
const formError = ref<string | null>(null);
const form = reactive({ fullName: '', email: '', phone: '', role: 'SELLER' as Role, password: '', invite: false });

watch(open, (o) => {
  if (!o) return;
  formError.value = null;
  const u = props.user;
  Object.assign(form, u
    ? { fullName: u.fullName, email: u.email, phone: u.phone ?? '', role: u.role, password: '', invite: false }
    : { fullName: '', email: '', phone: '', role: props.roles.includes('INSTALLER') ? 'INSTALLER' : (props.roles[0] ?? 'SELLER'), password: '', invite: false });
});

const fill = () => (form.password = generatePassword());

const submit = async () => {
  formError.value = null;
  if (!editing.value && !form.invite && !form.password) {
    formError.value = 'Escribe una contraseña para esta persona o activa la invitación por correo.';
    return;
  }
  saving.value = true;
  try {
    const phone = toE164Mx(form.phone);
    if (props.user) {
      const u = props.user;
      await usersApi.update(u.id, {
        fullName: form.fullName,
        phone,
        ...(form.role !== u.role ? { role: form.role } : {}),
        ...(form.password ? { password: form.password } : {}),
      });
      notify.success(form.password ? `Cambios guardados. ${u.fullName} debe entrar con su contraseña nueva.` : 'Cambios guardados');
    } else {
      await usersApi.create({
        fullName: form.fullName,
        email: form.email,
        phone: phone || undefined,
        role: form.role,
        ...(form.invite ? {} : { password: form.password }),
      });
      notify.success(form.invite ? 'Invitación enviada' : `Cuenta creada. Dile a ${form.fullName} su contraseña para que entre.`);
    }
    open.value = false;
    emit('saved');
  } catch (e) {
    formError.value = errorMessage(e);
  } finally {
    saving.value = false;
  }
};
</script>

<template>
  <ResponsiveModal
    v-model:open="open"
    :title="editing ? 'Editar persona' : 'Nueva persona'"
    :description="editing ? 'El correo no se puede cambiar. Si pones una contraseña nueva, se cierra su sesión.' : 'Tú le pones su contraseña y se la dices, o le mandas una invitación por correo.'"
   guard>
    <form id="staff-form" class="flex flex-col gap-4" novalidate @submit.prevent="submit">
      <p v-if="formError" role="alert" class="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-destructive">{{ formError }}</p>
      <Field v-slot="{ id }" label="Nombre completo" required><Input :id="id" v-model="form.fullName" autocomplete="off" required /></Field>
      <Field v-slot="{ id }" label="Correo" :hint="editing ? 'Es su usuario para entrar: no se puede cambiar.' : undefined" required>
        <Input :id="id" v-model="form.email" type="email" inputmode="email" autocomplete="off" :disabled="editing" required />
      </Field>
      <Field v-slot="{ id }" label="Teléfono (opcional)" hint="Con o sin +52, por ejemplo 614 123 4567">
        <Input :id="id" v-model="form.phone" type="tel" inputmode="tel" placeholder="614 123 4567" />
      </Field>
      <Field v-slot="{ id, describedBy }" label="Rol" :hint="isSelf ? 'No puedes cambiar tu propio rol.' : undefined" required>
        <NativeSelect :id="id" v-model="form.role" :disabled="isSelf" :aria-describedby="describedBy">
          <option v-for="r in roles" :key="r" :value="r">{{ ROLE_LABEL[r] }}</option>
        </NativeSelect>
      </Field>

      <label v-if="!editing" class="flex items-center gap-2 text-sm">
        <Switch v-model="form.invite" aria-label="Enviar invitación por correo en lugar de poner contraseña" />
        Mandar invitación por correo (en vez de ponerle contraseña)
      </label>

      <Field
        v-if="editing || !form.invite"
        v-slot="{ id, describedBy }"
        :label="editing ? 'Contraseña nueva (opcional)' : 'Contraseña'"
        :hint="editing ? 'Déjala vacía para no cambiarla. De 8 a 72 caracteres, con al menos una letra y un número.' : 'De 8 a 72 caracteres, con al menos una letra y un número.'"
        :required="!editing"
      >
        <div class="flex gap-2">
          <PasswordInput :id="id" v-model="form.password" autocomplete="new-password" :aria-describedby="describedBy" />
          <Button type="button" variant="outline" class="shrink-0" @click="fill"><Dices aria-hidden="true" /> Generar</Button>
        </div>
      </Field>
    </form>
    <template #footer="{ close }">
      <Button variant="outline" @click="close">Cancelar</Button>
      <LoadingButton type="submit" form="staff-form" :loading="saving" loading-text="Guardando…">
        {{ editing ? 'Guardar cambios' : form.invite ? 'Enviar invitación' : 'Crear cuenta' }}
      </LoadingButton>
    </template>
  </ResponsiveModal>
</template>
