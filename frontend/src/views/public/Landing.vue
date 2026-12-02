<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { RouterLink } from 'vue-router';
import { ArrowRight, Check, Clock, Gem, Headset, Mail, MapPin, Menu, Phone, ShieldCheck, X } from '@lucide/vue';
import adoorsLogoBlue from '@/assets/landing/adoors-logo-blue.webp';
import adoorsLogoWhite from '@/assets/landing/adoors-logo-white.webp';
import heroIndustrial from '@/assets/landing/hero-industrial.webp';
import residencialImg from '@/assets/landing/residencial.webp';
import industrialImg from '@/assets/landing/industrial.webp';
import logoJabil from '@/assets/landing/logo-jabil.webp';
import logoSafran from '@/assets/landing/logo-safran.webp';
import logoRuba from '@/assets/landing/logo-ruba.webp';
import logoTextron from '@/assets/landing/logo-textron.webp';
import logoRenyPicot from '@/assets/landing/logo-renypicot.webp';
import logoMeadJohnson from '@/assets/landing/logo-meadjohnson.webp';
import catPuertas from '@/assets/landing/cat-puertas.webp';
import catPistones from '@/assets/landing/cat-pistones.webp';
import catMotores from '@/assets/landing/cat-motores.webp';
import catBarreras from '@/assets/landing/cat-barreras.webp';
import catRampas from '@/assets/landing/cat-rampas.webp';
import catCortinas from '@/assets/landing/cat-cortinas.webp';
import catSellos from '@/assets/landing/cat-sellos.webp';
import catGanchos from '@/assets/landing/cat-ganchos.webp';
import catSeccionadas from '@/assets/landing/cat-seccionadas.webp';
import catMotoresIndustriales from '@/assets/landing/cat-motores-industriales.webp';
import catPicos from '@/assets/landing/cat-picos.webp';
import catAutomatismo from '@/assets/landing/cat-automatismo.webp';
import catEmergencia from '@/assets/landing/cat-emergencia.webp';
import catMiniDocks from '@/assets/landing/cat-minidocks.webp';

/**
 * Sitio público de Adoors (adoors.com.mx). Es el mismo contenido y la misma estructura del sitio anterior; el portal
 * del personal vive en /portal. Usa breakpoints propios (640/768/1024, los de Tailwind por omisión) porque el portal redefine
 * `sm`/`md`/`lg` (600/1024/1440): así la landing responde igual que el sitio anterior. Es la única pantalla pública que debe indexarse: el resto del portal lleva `noindex`.
 */

// ───────────── SEO: solo mientras esta pantalla está abierta ─────────────
const TITLE = 'Adoors | Puertas de Garage y Accesos Automatizados Chihuahua';
const DESCRIPTION = 'Más de 15 años en venta e instalación de accesos automatizados, puertas de garage, equipamiento de andén y controles de acceso en Chihuahua. Solicita tu cotización.';
const setMeta = (attr: 'name' | 'property', key: string, content: string) => {
  let el = document.head.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  const previous = el.getAttribute('content');
  el.setAttribute('content', content);
  return () => (previous === null ? el!.remove() : el!.setAttribute('content', previous));
};
const restore: Array<() => void> = [];
const previousTitle = document.title;
onMounted(() => {
  document.title = TITLE;
  restore.push(
    setMeta('name', 'robots', 'index, follow'),
    setMeta('name', 'description', DESCRIPTION),
    setMeta('property', 'og:title', 'Adoors | Accesos Automatizados'),
    setMeta('property', 'og:description', 'Soluciones en accesos automatizados para la industria y el hogar. Más de 15 años de experiencia.'),
    setMeta('property', 'og:type', 'website'),
    setMeta('name', 'twitter:card', 'summary_large_image'),
  );
});
onBeforeUnmount(() => {
  document.title = previousTitle;
  restore.forEach((undo) => undo());
});

// ───────────── contenido ─────────────
const WHATSAPP_NUMBER = '5216141702542';
const waLink = (message: string) => `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`;
const whatsappGeneral = waLink('Hola, me gustaría solicitar una cotización.');
const whatsappIndustrial = waLink('Hola, me interesan sus soluciones en accesos industriales.');
const whatsappResidencial = waLink('Hola, me interesan sus soluciones para puertas de garage residenciales.');
const whatsappInfo = waLink('Hola, me gustaría solicitar información.');
const whatsappFloat = waLink('Hola, visité su sitio web y me gustaría solicitar información.');

const navLinks = [
  { label: 'Inicio', href: '#inicio' },
  { label: 'Catálogo', href: '#catalogo' },
  { label: 'Residencial', href: '#residencial' },
  { label: 'Industrial', href: '#industrial' },
  { label: 'Contacto', href: '#contacto' },
];

const benefits = [
  { icon: ShieldCheck, title: 'Garantía Total', description: 'Todos nuestros equipos e instalaciones cuentan con garantía completa por escrito.' },
  { icon: Gem, title: 'Alta Calidad', description: 'Trabajamos con equipos de las mejores marcas y estándares internacionales.' },
  { icon: Headset, title: 'Servicio Extraordinario', description: 'Atención personalizada antes, durante y después de cada instalación.' },
  { icon: Clock, title: 'Más de 15 Años', description: 'Experiencia comprobada en proyectos industriales y residenciales.' },
];

const trustBrands = [
  { name: 'Jabil', logo: logoJabil },
  { name: 'Safran', logo: logoSafran },
  { name: 'Ruba', logo: logoRuba },
  { name: 'Textron', logo: logoTextron },
  { name: 'Reny Picot', logo: logoRenyPicot },
  { name: 'Mead Johnson', logo: logoMeadJohnson },
];

const residentialProducts = [
  { image: catPuertas, title: 'Puertas', description: 'Variedad de colores, estilos y la más alta calidad.' },
  { image: catPistones, title: 'Pistones', description: 'Seguridad y tecnología para hojas de 1.5 a 2.5 mts.' },
  { image: catMotores, title: 'Motores', description: 'Vanguardia con tecnología MyQ y respaldo de batería.' },
];

const industrialProducts = [
  { image: catBarreras, title: 'Barreras', description: 'Sistemas hidráulicos y plumas de 4 a 7 mts.' },
  { image: catRampas, title: 'Rampas Niveladoras', description: 'Capacidades de 30,000 lb a 35,000 lb.' },
  { image: catCortinas, title: 'Cortinas Rápidas', description: 'División de áreas y ahorro de energía.' },
  { image: catSellos, title: 'Sellos de Andén', description: 'Protección a estructuras con foamy de alta densidad.' },
  { image: catGanchos, title: 'Ganchos Retenedores', description: 'Seguridad en maniobras de carga y descarga.' },
  { image: catSeccionadas, title: 'Puertas Seccionadas y Enrollables', description: 'Alto flujo y acabados anticorrosión.' },
  { image: catMotoresIndustriales, title: 'Motores Industriales', description: 'Operadores de cadena para uso rudo y continuo.' },
  { image: catPicos, title: 'Picos / Ponchallantas', description: 'Sistemas de acero de alta calidad para tráfico continuo.' },
  { image: catAutomatismo, title: 'Automatismo', description: 'Sistemas de cremallera y alto empuje.' },
  { image: catEmergencia, title: 'Puertas de Emergencia', description: 'Instalación interior/exterior con certificación contra fuego.' },
  { image: catMiniDocks, title: 'Mini Docks', description: 'Operación mecánica e hidráulica para andenes.' },
];

const residentialFeatures = [
  'Puertas de garage seccionales y enrollables',
  'Motores y sistemas de automatización',
  'Pistones y puertas batientes',
  'Controles de acceso y seguridad',
];
const industrialFeatures = [
  'Barreras de acceso vehicular',
  'Rampas niveladoras de andén',
  'Cortinas rápidas de alta velocidad',
  'Sellos y refacciones de andén',
];

const menuOpen = ref(false);
const tab = ref<'industrial' | 'residencial'>('industrial');
const tabs = [
  { id: 'industrial', label: 'Soluciones Industriales' },
  { id: 'residencial', label: 'Soluciones Residenciales' },
] as const;
const products = computed(() => (tab.value === 'industrial' ? industrialProducts : residentialProducts));
const catalogCta = computed(() => (tab.value === 'industrial' ? whatsappIndustrial : whatsappResidencial));
const year = new Date().getFullYear();
</script>

<template>
  <div class="min-h-dvh bg-background">
    <header class="sticky top-0 z-50 border-b border-border/70 bg-background/90 backdrop-blur-md">
      <nav class="mx-auto flex max-w-7xl items-center justify-between gap-4 px-5 py-3.5 min-[1024px]:px-8" aria-label="Principal">
        <a href="#inicio" class="flex shrink-0 items-center"><img :src="adoorsLogoBlue" alt="Adoors" class="h-12 w-auto min-[640px]:h-14" /></a>
        <div class="hidden items-center gap-8 min-[768px]:flex">
          <a v-for="l in navLinks" :key="l.href" :href="l.href" class="text-sm font-medium text-muted-foreground transition-colors hover:text-foreground">{{ l.label }}</a>
        </div>
        <div class="flex items-center gap-3">
          <a :href="whatsappGeneral" target="_blank" rel="noopener noreferrer" class="hidden rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90 min-[640px]:inline-flex">Solicitar Cotización</a>
          <button type="button" :aria-label="menuOpen ? 'Cerrar menú' : 'Abrir menú'" :aria-expanded="menuOpen" class="inline-flex size-11 items-center justify-center rounded-lg border border-border text-foreground min-[768px]:hidden" @click="menuOpen = !menuOpen">
            <X v-if="menuOpen" class="size-5" aria-hidden="true" /><Menu v-else class="size-5" aria-hidden="true" />
          </button>
        </div>
      </nav>
      <div v-if="menuOpen" class="border-t border-border bg-background px-5 pb-5 pt-3 min-[768px]:hidden">
        <div class="flex flex-col gap-1">
          <a v-for="l in navLinks" :key="l.href" :href="l.href" class="rounded-lg px-3 py-2.5 text-sm font-medium text-muted-foreground hover:bg-secondary hover:text-foreground" @click="menuOpen = false">{{ l.label }}</a>
          <a :href="whatsappGeneral" target="_blank" rel="noopener noreferrer" class="mt-2 inline-flex items-center justify-center rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground" @click="menuOpen = false">Solicitar Cotización</a>
        </div>
      </div>
    </header>

    <main>
      <!-- Hero -->
      <section id="inicio" class="relative isolate overflow-hidden">
        <img :src="heroIndustrial" alt="Instalación industrial de accesos automatizados Adoors" class="absolute inset-0 -z-10 size-full object-cover" />
        <div class="absolute inset-0 -z-10 bg-gradient-to-r from-navy-deep/95 via-navy-deep/85 to-navy/60" />
        <div class="mx-auto max-w-7xl px-5 py-20 min-[640px]:py-28 min-[1024px]:px-8 min-[1024px]:py-32">
          <div class="flex flex-col gap-8 min-[1024px]:flex-row min-[1024px]:items-center min-[1024px]:gap-14">
            <img :src="adoorsLogoWhite" alt="Adoors" class="h-28 w-auto shrink-0 self-start drop-shadow-xl min-[640px]:h-32 min-[1024px]:h-44" />
            <div class="max-w-2xl min-[1024px]:border-l min-[1024px]:border-on-navy/25 min-[1024px]:pl-14">
              <p class="text-sm font-semibold uppercase tracking-widest text-steel">Chihuahua, Chih.</p>
              <h1 class="mt-5 text-balance text-4xl font-bold leading-tight text-on-navy min-[640px]:text-5xl min-[1024px]:text-6xl">Soluciones en Accesos Automatizados para la Industria y el Hogar</h1>
              <p class="mt-6 text-lg leading-relaxed text-steel-light min-[640px]:text-xl">Más de 15 años brindando seguridad, tecnología y resistencia con los estándares más exigentes.</p>
              <div class="mt-10 flex flex-col gap-4 min-[640px]:flex-row">
                <a href="#industrial" class="inline-flex items-center justify-center gap-2 rounded-lg bg-primary px-7 py-3.5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90">Soluciones Industriales <ArrowRight class="size-4" aria-hidden="true" /></a>
                <a href="#residencial" class="inline-flex items-center justify-center rounded-lg border border-on-navy/30 bg-on-navy/5 px-7 py-3.5 text-sm font-semibold text-on-navy backdrop-blur-sm transition-colors hover:bg-on-navy/15">Soluciones Residenciales</a>
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- Empresas que confían -->
      <section class="border-b border-border bg-secondary">
        <div class="mx-auto max-w-7xl px-5 py-10 min-[1024px]:px-8">
          <p class="text-center text-xs font-semibold uppercase tracking-widest text-muted-foreground">Empresas que confían en nosotros</p>
          <div class="mt-8 grid grid-cols-2 items-center justify-items-center gap-x-10 gap-y-8 min-[640px]:grid-cols-3 min-[1024px]:grid-cols-6">
            <div v-for="b in trustBrands" :key="b.name" class="flex h-12 w-full items-center justify-center">
              <img :src="b.logo" :alt="`Logo de ${b.name}`" loading="lazy" class="max-h-12 w-auto max-w-full object-contain opacity-60 grayscale transition-all duration-300 hover:opacity-100 hover:grayscale-0" />
            </div>
          </div>
        </div>
      </section>

      <!-- Beneficios -->
      <section class="mx-auto max-w-7xl px-5 py-20 min-[640px]:py-24 min-[1024px]:px-8">
        <div class="grid grid-cols-1 gap-x-8 gap-y-10 min-[640px]:grid-cols-2 min-[1024px]:grid-cols-4">
          <div v-for="b in benefits" :key="b.title" class="text-center min-[640px]:text-left">
            <div class="mx-auto flex size-12 items-center justify-center rounded-xl bg-primary/10 text-primary min-[640px]:mx-0"><component :is="b.icon" class="size-6" aria-hidden="true" /></div>
            <h3 class="mt-5 text-lg font-semibold text-foreground">{{ b.title }}</h3>
            <p class="mt-2 text-sm leading-relaxed text-muted-foreground">{{ b.description }}</p>
          </div>
        </div>
      </section>

      <!-- Residencial / Industrial -->
      <section class="bg-secondary py-20 min-[640px]:py-24">
        <div class="mx-auto max-w-7xl px-5 min-[1024px]:px-8">
          <div class="mx-auto max-w-2xl text-center">
            <p class="text-xs font-semibold uppercase tracking-widest text-primary">Nuestras soluciones</p>
            <h2 class="mt-3 text-balance text-3xl font-bold text-foreground min-[640px]:text-4xl">Un solo proveedor para el hogar y la planta</h2>
          </div>
          <div class="mt-12 grid grid-cols-1 gap-8 min-[1024px]:grid-cols-2">
            <div id="residencial" class="group overflow-hidden rounded-2xl border border-border bg-card shadow-sm transition-shadow hover:shadow-lg">
              <div class="aspect-[4/3] overflow-hidden"><img :src="residencialImg" alt="Puerta de garage residencial automatizada" loading="lazy" class="size-full object-cover transition-transform duration-500 group-hover:scale-105" /></div>
              <div class="p-7 min-[640px]:p-9">
                <p class="text-xs font-semibold uppercase tracking-widest text-primary">Residencial</p>
                <h3 class="mt-2 text-2xl font-bold text-foreground">Residencial</h3>
                <ul class="mt-5 space-y-3"><li v-for="f in residentialFeatures" :key="f" class="flex items-start gap-3"><Check class="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" /><span class="text-sm text-muted-foreground">{{ f }}</span></li></ul>
                <a :href="whatsappResidencial" target="_blank" rel="noopener noreferrer" class="mt-7 inline-flex items-center gap-2 text-sm font-semibold text-primary transition-colors hover:text-primary/80">Solicitar cotización por WhatsApp <ArrowRight class="size-4" aria-hidden="true" /></a>
              </div>
            </div>
            <div id="industrial" class="group overflow-hidden rounded-2xl border border-border bg-card shadow-sm transition-shadow hover:shadow-lg">
              <div class="aspect-[4/3] overflow-hidden"><img :src="industrialImg" alt="Cortinas rápidas y equipamiento de andén industrial" loading="lazy" class="size-full object-cover transition-transform duration-500 group-hover:scale-105" /></div>
              <div class="p-7 min-[640px]:p-9">
                <p class="text-xs font-semibold uppercase tracking-widest text-primary">Industrial</p>
                <h3 class="mt-2 text-2xl font-bold text-foreground">Industrial</h3>
                <ul class="mt-5 space-y-3"><li v-for="f in industrialFeatures" :key="f" class="flex items-start gap-3"><Check class="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" /><span class="text-sm text-muted-foreground">{{ f }}</span></li></ul>
                <a :href="whatsappIndustrial" target="_blank" rel="noopener noreferrer" class="mt-7 inline-flex items-center gap-2 text-sm font-semibold text-primary transition-colors hover:text-primary/80">Solicitar cotización por WhatsApp <ArrowRight class="size-4" aria-hidden="true" /></a>
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- Catálogo -->
      <section id="catalogo" class="mx-auto max-w-7xl px-5 py-20 min-[640px]:py-24 min-[1024px]:px-8">
        <div class="mx-auto max-w-2xl text-center">
          <p class="text-xs font-semibold uppercase tracking-widest text-primary">Catálogo</p>
          <h2 class="mt-3 text-balance text-3xl font-bold text-foreground min-[640px]:text-4xl">Explora nuestras soluciones</h2>
          <p class="mt-4 text-muted-foreground">Equipos de las mejores marcas para cada necesidad, del hogar a la planta industrial.</p>
        </div>
        <div class="mt-10 flex justify-center">
          <div role="tablist" aria-label="Catálogo de soluciones" class="inline-flex rounded-full border border-border bg-secondary p-1">
            <button v-for="t in tabs" :key="t.id" type="button" role="tab" :aria-selected="tab === t.id"
              :class="['min-h-11 rounded-full px-5 py-2.5 text-sm font-semibold transition-colors min-[640px]:px-7', tab === t.id ? 'bg-primary text-primary-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground']"
              @click="tab = t.id">{{ t.label }}</button>
          </div>
        </div>
        <div class="mt-12 grid grid-cols-1 gap-6 min-[640px]:grid-cols-2 min-[1024px]:grid-cols-3">
          <div v-for="p in products" :key="p.title" class="group overflow-hidden rounded-xl border border-border bg-card transition-shadow duration-300 hover:shadow-lg">
            <div class="aspect-[4/3] overflow-hidden"><img :src="p.image" :alt="p.title" loading="lazy" class="size-full object-cover transition-transform duration-500 group-hover:scale-105" /></div>
            <div class="p-6">
              <h3 class="text-lg font-semibold text-foreground">{{ p.title }}</h3>
              <p class="mt-2 text-sm leading-relaxed text-muted-foreground">{{ p.description }}</p>
              <a :href="catalogCta" target="_blank" rel="noopener noreferrer" class="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-primary transition-colors hover:text-primary/80">Cotizar por WhatsApp <ArrowRight class="size-4" aria-hidden="true" /></a>
            </div>
          </div>
        </div>
      </section>

      <!-- Contacto -->
      <section class="bg-navy-deep">
        <div class="mx-auto flex max-w-7xl flex-col items-center gap-6 px-5 py-16 text-center min-[1024px]:px-8">
          <h2 class="text-balance text-3xl font-bold text-on-navy min-[640px]:text-4xl">¿Listo para automatizar tu acceso?</h2>
          <p class="max-w-xl text-steel-light">Cuéntanos tu proyecto y recibe una cotización a la medida, sin compromiso.</p>
          <a :href="whatsappGeneral" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-2 rounded-lg bg-primary px-8 py-4 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90">Solicitar Cotización <ArrowRight class="size-4" aria-hidden="true" /></a>
        </div>
      </section>
    </main>

    <footer id="contacto" class="bg-navy text-steel-light">
      <div class="mx-auto max-w-7xl px-5 py-16 min-[1024px]:px-8">
        <div class="grid grid-cols-1 gap-12 min-[768px]:grid-cols-3">
          <div>
            <img :src="adoorsLogoWhite" alt="Adoors" class="h-16 w-auto" />
            <p class="mt-5 max-w-xs text-sm leading-relaxed">Venta e instalación de accesos automatizados, puertas de garage, equipamiento de andén y controles de acceso.</p>
            <div class="mt-6 flex gap-3">
              <a href="https://www.facebook.com/" target="_blank" rel="noopener noreferrer" aria-label="Facebook de Adoors" class="inline-flex size-11 items-center justify-center rounded-lg border border-on-navy/15 text-on-navy transition-colors hover:bg-on-navy/10"><svg viewBox="0 0 24 24" fill="currentColor" class="size-4" aria-hidden="true"><path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" /></svg></a>
              <a href="https://www.instagram.com/" target="_blank" rel="noopener noreferrer" aria-label="Instagram de Adoors" class="inline-flex size-11 items-center justify-center rounded-lg border border-on-navy/15 text-on-navy transition-colors hover:bg-on-navy/10"><svg viewBox="0 0 24 24" fill="currentColor" class="size-4" aria-hidden="true"><path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zM12 0C8.741 0 8.333.014 7.053.072 2.695.272.273 2.69.073 7.052.014 8.333 0 8.741 0 12c0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98C8.333 23.986 8.741 24 12 24c3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98C15.668.014 15.259 0 12 0zm0 5.838a6.162 6.162 0 100 12.324 6.162 6.162 0 000-12.324zM12 16a4 4 0 110-8 4 4 0 010 8zm6.406-11.845a1.44 1.44 0 100 2.881 1.44 1.44 0 000-2.881z" /></svg></a>
            </div>
          </div>
          <div>
            <h3 class="text-sm font-semibold uppercase tracking-widest text-on-navy">Contacto</h3>
            <ul class="mt-5 space-y-4 text-sm">
              <li class="flex items-start gap-3"><MapPin class="mt-0.5 size-4 shrink-0 text-steel" aria-hidden="true" /><span>República de Uruguay 811-A, Chihuahua, Chih., México</span></li>
              <li class="flex items-start gap-3"><Phone class="mt-0.5 size-4 shrink-0 text-steel" aria-hidden="true" /><a href="tel:+526144149875" class="transition-colors hover:text-on-navy">(614) 414-9875</a></li>
              <li class="flex items-start gap-3">
                <svg viewBox="0 0 24 24" fill="currentColor" class="mt-0.5 size-4 shrink-0 text-steel" aria-hidden="true"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.297-.347.446-.52.149-.174.198-.298.297-.497.1-.198.05-.371-.025-.52-.074-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" /></svg>
                <a :href="whatsappInfo" target="_blank" rel="noopener noreferrer" class="transition-colors hover:text-on-navy">(614) 170-2542</a>
              </li>
              <li class="flex items-start gap-3"><Mail class="mt-0.5 size-4 shrink-0 text-steel" aria-hidden="true" /><a href="mailto:ventas@adoors.com.mx" class="transition-colors hover:text-on-navy">ventas@adoors.com.mx</a></li>
            </ul>
          </div>
          <div>
            <h3 class="text-sm font-semibold uppercase tracking-widest text-on-navy">Enlaces</h3>
            <ul class="mt-5 space-y-3 text-sm">
              <li v-for="l in navLinks" :key="l.href"><a :href="l.href" class="transition-colors hover:text-on-navy">{{ l.label }}</a></li>
              <li><RouterLink to="/portal" class="transition-colors hover:text-on-navy">Acceso del personal</RouterLink></li>
            </ul>
          </div>
        </div>
        <div class="mt-14 border-t border-on-navy/10 pt-7 text-xs text-steel">© {{ year }} Adoors. Todos los derechos reservados.</div>
      </div>
    </footer>

    <a :href="whatsappFloat" target="_blank" rel="noopener noreferrer" aria-label="Contactar a Adoors por WhatsApp"
      class="fixed bottom-5 right-5 z-50 flex size-14 items-center justify-center rounded-full bg-whatsapp text-on-navy shadow-xl transition-transform duration-200 hover:scale-110">
      <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" class="size-7"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" /></svg>
    </a>
  </div>
</template>
