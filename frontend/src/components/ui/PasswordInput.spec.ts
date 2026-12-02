import { beforeEach, describe, expect, it } from 'vitest';
import { createApp, h, nextTick, ref } from 'vue';
import PasswordInput from './PasswordInput.vue';

const value = ref('secreta-123');
const input = () => document.querySelector<HTMLInputElement>('input')!;
const eye = () => document.querySelector<HTMLButtonElement>('button')!;

beforeEach(() => {
  document.body.innerHTML = '';
  const el = document.createElement('div');
  document.body.appendChild(el);
  value.value = 'secreta-123';
  createApp({
    render: () =>
      h(PasswordInput, {
        id: 'pw',
        autocomplete: 'current-password',
        required: true,
        modelValue: value.value,
        'onUpdate:modelValue': (v: string) => (value.value = v),
      }),
  }).mount(el);
});

describe('PasswordInput (ojito)', () => {
  it('arranca oculta y conserva los atributos del input (id, autocomplete, required)', () => {
    expect(input().type).toBe('password');
    expect(input().id).toBe('pw');
    expect(input().autocomplete).toBe('current-password');
    expect(input().required).toBe(true);
    expect(input().value).toBe('secreta-123');
  });

  it('el ojito alterna entre mostrar y ocultar, sin perder lo escrito', async () => {
    expect(eye().getAttribute('aria-label')).toBe('Mostrar contraseña');
    expect(eye().getAttribute('aria-pressed')).toBe('false');

    eye().click();
    await nextTick();
    expect(input().type).toBe('text');
    expect(input().value).toBe('secreta-123');
    expect(eye().getAttribute('aria-label')).toBe('Ocultar contraseña');
    expect(eye().getAttribute('aria-pressed')).toBe('true');

    eye().click();
    await nextTick();
    expect(input().type).toBe('password');
  });

  it('el botón no envía el formulario (type="button") y escribir actualiza el modelo', async () => {
    expect(eye().type).toBe('button');
    input().value = 'otra-clave-9';
    input().dispatchEvent(new Event('input'));
    await nextTick();
    expect(value.value).toBe('otra-clave-9');
  });
});
