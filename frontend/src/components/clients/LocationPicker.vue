<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useDebounceFn } from '@vueuse/core';
import { LocateFixed, MapPin } from '@lucide/vue';
import type { Map as LeafletMap, CircleMarker } from 'leaflet';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import Field from '@/components/ui/Field.vue';
import { useNotify } from '@/composables/useNotify';
import { mapsLink, reverseAddress, searchAddress, type Suggestion } from '@/utils/geocode';

/**
 * Dirección con autocompletado y mapa (OpenStreetMap). Devuelve la dirección en texto; no guarda coordenadas.
 * Es una ayuda: sin red o sin GPS el campo se escribe a mano. Leaflet se carga solo al montar este componente.
 */
const model = defineModel<string>({ required: true });
defineProps<{ label?: string }>();
const notify = useNotify();

const CENTER: [number, number] = [28.6353, -106.0889]; // Chihuahua
const mapEl = ref<HTMLDivElement | null>(null);
const suggestions = ref<Suggestion[]>([]);
const searching = ref(false);
const noResults = ref(false);
const locating = ref(false);
let map: LeafletMap | null = null;
let marker: CircleMarker | null = null;
let L: typeof import('leaflet') | null = null;
let skip = false; // el texto cambió porque se eligió algo, no porque se tecleó
let controller: AbortController | null = null;

const place = (lat: number, lon: number, center = true) => {
  if (!L || !map) return;
  if (marker) marker.setLatLng([lat, lon]);
  else marker = L.circleMarker([lat, lon], { radius: 10, weight: 3, className: 'map-pin' }).addTo(map);
  if (center) map.setView([lat, lon], 16);
};

const choose = (text: string) => { skip = true; model.value = text; suggestions.value = []; noResults.value = false; };

const search = useDebounceFn(async () => {
  const q = model.value.trim();
  if (q.length < 3) { searching.value = false; return; }
  controller?.abort();
  controller = new AbortController();
  try {
    const found = await searchAddress(q, controller.signal);
    if (controller.signal.aborted) return;
    suggestions.value = found;
    noResults.value = found.length === 0;
  } catch (e) {
    if ((e as Error).name === 'AbortError') return;
    suggestions.value = [];
    notify.error('No se pudo buscar la dirección');
  } finally {
    searching.value = false;
  }
}, 700);

watch(model, (text) => {
  if (skip) { skip = false; return; }
  noResults.value = false;
  if (text.trim().length < 3) { suggestions.value = []; searching.value = false; return; }
  searching.value = true;
  search();
});

const pick = (s: Suggestion) => { choose(s.label); place(s.lat, s.lon); };

const locate = () => {
  if (!navigator.geolocation) return notify.error('Tu dispositivo no soporta geolocalización. Escribe la dirección.');
  locating.value = true;
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      locating.value = false;
      choose(mapsLink(pos.coords.latitude, pos.coords.longitude));
      place(pos.coords.latitude, pos.coords.longitude);
    },
    (err) => {
      locating.value = false;
      notify.error(err.code === err.PERMISSION_DENIED ? 'Permiso de ubicación denegado. Escribe la dirección.' : 'No se pudo obtener tu ubicación. Escribe la dirección.');
    },
    { enableHighAccuracy: true, timeout: 15000 },
  );
};

onMounted(async () => {
  try {
    const [mod] = await Promise.all([import('leaflet'), import('leaflet/dist/leaflet.css')]);
    L = (mod as { default?: typeof import('leaflet') }).default ?? mod;
    await nextTick();
    if (!mapEl.value) return;
    map = L.map(mapEl.value, { attributionControl: true }).setView(CENTER, 12);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(map);
    map.on('click', async (e) => {
      place(e.latlng.lat, e.latlng.lng, false);
      searching.value = true;
      const text = await reverseAddress(e.latlng.lat, e.latlng.lng);
      searching.value = false;
      choose(text);
    });
    setTimeout(() => map?.invalidateSize(), 250);
  } catch {
    notify.error('No se pudo cargar el mapa. Escribe la dirección.');
  }
});

onBeforeUnmount(() => { controller?.abort(); map?.remove(); map = null; marker = null; });
</script>

<template>
  <div class="space-y-2">
    <Field v-slot="{ id }" :label="label ?? 'Dirección / ubicación'" :hint="searching ? 'Buscando…' : 'Escribe el lugar o toca el mapa. Si no hay red, escribe la dirección completa.'">
      <div class="flex gap-2">
        <Input :id="id" v-model="model" autocomplete="off" placeholder="Calle, colonia, ciudad" />
        <Button type="button" variant="outline" size="icon" class="size-11 shrink-0" :disabled="locating" aria-label="Usar mi ubicación actual" title="Usar mi ubicación actual" @click="locate"><LocateFixed aria-hidden="true" /></Button>
      </div>
    </Field>
    <ul v-if="suggestions.length" class="max-h-56 divide-y overflow-auto rounded-md border bg-card" aria-label="Sugerencias de dirección">
      <li v-for="s in suggestions" :key="`${s.lat}-${s.lon}`">
        <button type="button" class="flex min-h-11 w-full items-start gap-2 px-3 py-2 text-left t-body-sm hover:bg-muted" @click="pick(s)"><MapPin class="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />{{ s.label }}</button>
      </li>
    </ul>
    <p v-else-if="noResults" class="t-body-sm text-muted-foreground">Sin resultados: escribe la dirección completa.</p>
    <div ref="mapEl" class="relative isolate z-0 h-48 w-full overflow-hidden rounded-lg border" role="application" aria-label="Mapa para marcar la ubicación" />
  </div>
</template>
