<script setup lang="ts">
import { computed, ref, shallowRef, watch } from 'vue';
import { CalendarDays, ChevronLeft, ChevronRight } from '@lucide/vue';
import { parseDate } from '@internationalized/date';
import {
  PopoverContent, PopoverPortal, PopoverRoot, PopoverTrigger,
  RangeCalendarCell, RangeCalendarCellTrigger, RangeCalendarGrid, RangeCalendarGridBody, RangeCalendarGridHead,
  RangeCalendarGridRow, RangeCalendarHeadCell, RangeCalendarHeader, RangeCalendarHeading, RangeCalendarNext,
  RangeCalendarPrev, RangeCalendarRoot, type DateRange,
} from 'reka-ui';
import { Button } from '@/components/ui/button';

/**
 * Selector de periodo: botón con el rango ("1 nov 2026 – 30 nov 2026") que abre un calendario. El calendario abre SIN
 * selección, en el mes del periodo vigente: el primer clic es el inicio y el segundo el fin, y ahí se aplica y se cierra.
 * (Con un rango ya completo, Reka reinicia la selección en el segundo clic.) Si se cierra con solo el primer día, se
 * queda el rango anterior. Fechas `YYYY-MM-DD` (sin hora). Accesible con teclado (Reka) y cabe en 360 px.
 */
const model = defineModel<{ from: string; to: string }>({ required: true });
defineProps<{ label?: string }>();

const open = ref(false);
// shallowRef: las fechas son clases (con campos privados) y no deben volverse reactivas por dentro
const EMPTY: DateRange = { start: undefined, end: undefined };
const draft = shallowRef<DateRange>(EMPTY);
/** Mes que se ve al abrir: el del inicio del periodo vigente */
const month = computed(() => (model.value.from ? parseDate(model.value.from) : undefined));

// Cada vez que se abre, la selección empieza de cero
watch(open, (o) => o && (draft.value = EMPTY));

const focusDay = (e: Event) => (e.currentTarget as HTMLElement | null)?.focus();

const onPick = (r: DateRange) => {
  draft.value = r;
  if (r.start && r.end) {
    model.value = { from: r.start.toString(), to: r.end.toString() };
    open.value = false;
  }
};

const FMT = new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short', year: 'numeric' });
/** `YYYY-MM-DD` → "1 nov 2026" sin corrimiento por zona horaria */
const pretty = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number);
  return FMT.format(new Date(y, m - 1, d)).replace(/\./g, '');
};
const text = computed(() => (model.value.from && model.value.to ? `${pretty(model.value.from)} – ${pretty(model.value.to)}` : 'Elegir periodo'));
</script>

<template>
  <PopoverRoot v-model:open="open">
    <PopoverTrigger as-child>
      <Button variant="outline" class="justify-start gap-2 font-normal" :aria-label="`${label ?? 'Periodo'}: ${text}`">
        <CalendarDays aria-hidden="true" />
        <span class="font-medium">{{ text }}</span>
      </Button>
    </PopoverTrigger>
    <PopoverPortal>
      <PopoverContent align="start" :side-offset="6" class="z-[var(--z-modal)] rounded-xl border bg-popover p-3 text-popover-foreground shadow-lg">
        <RangeCalendarRoot
          v-slot="{ weekDays, grid }"
          :model-value="draft"
          :default-placeholder="month"
          locale="es-MX"
          :week-starts-on="1"
          weekday-format="short"
          fixed-weeks
          @update:model-value="onPick"
        >
          <RangeCalendarHeader class="mb-2 flex items-center justify-between gap-2">
            <RangeCalendarPrev as-child><Button variant="ghost" size="icon-sm" aria-label="Mes anterior"><ChevronLeft aria-hidden="true" /></Button></RangeCalendarPrev>
            <!-- "noviembre de 2026" → "Noviembre de 2026" (capitalize pondría "De") -->
            <RangeCalendarHeading class="text-sm font-semibold first-letter:uppercase" />
            <RangeCalendarNext as-child><Button variant="ghost" size="icon-sm" aria-label="Mes siguiente"><ChevronRight aria-hidden="true" /></Button></RangeCalendarNext>
          </RangeCalendarHeader>
          <RangeCalendarGrid v-for="month in grid" :key="month.value.toString()" class="w-full border-collapse">
            <RangeCalendarGridHead>
              <RangeCalendarGridRow class="flex">
                <RangeCalendarHeadCell v-for="day in weekDays" :key="day" class="w-10 text-center text-xs font-normal capitalize text-muted-foreground">{{ day }}</RangeCalendarHeadCell>
              </RangeCalendarGridRow>
            </RangeCalendarGridHead>
            <RangeCalendarGridBody>
              <RangeCalendarGridRow v-for="(week, i) in month.rows" :key="`w-${i}`" class="mt-1 flex">
                <RangeCalendarCell v-for="day in week" :key="day.toString()" :date="day" class="relative p-0 text-center text-sm">
                  <!-- Enfocar al presionar: Reka cierra el rango solo si hay un día resaltado (lo hace al pasar el ratón o al
                       enfocar); en pantallas táctiles no siempre hay "pasar el ratón" antes del toque. -->
                  <RangeCalendarCellTrigger
                    :day="day"
                    :month="month.value"
                    @pointerdown="focusDay"
                    class="flex size-10 items-center justify-center rounded-md outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring data-[disabled]:opacity-40 data-[highlighted]:bg-primary/15 data-[outside-view]:text-muted-foreground data-[selected]:rounded-none data-[selected]:bg-primary/15 data-[selection-end]:rounded-md data-[selection-end]:bg-primary data-[selection-end]:text-primary-foreground data-[selection-start]:rounded-md data-[selection-start]:bg-primary data-[selection-start]:text-primary-foreground data-[today]:font-bold [@media(hover:hover)]:hover:bg-muted"
                  />
                </RangeCalendarCell>
              </RangeCalendarGridRow>
            </RangeCalendarGridBody>
          </RangeCalendarGrid>
        </RangeCalendarRoot>
        <p class="mt-2 text-xs text-muted-foreground">Elige el primer y el último día del periodo.</p>
      </PopoverContent>
    </PopoverPortal>
  </PopoverRoot>
</template>
