import { useMediaQuery } from '@vueuse/core';
import { computed } from 'vue';
import { layout } from '@/design/tokens';

/** xs < 600 · sm 600–1023 · md 1024–1439 · lg ≥ 1440 */
export const useBreakpoint = () => {
  const sm = useMediaQuery(`(min-width: ${layout.breakpoints.sm}px)`);
  const md = useMediaQuery(`(min-width: ${layout.breakpoints.md}px)`);
  const lg = useMediaQuery(`(min-width: ${layout.breakpoints.lg}px)`);
  const name = computed(() => (lg.value ? 'lg' : md.value ? 'md' : sm.value ? 'sm' : 'xs'));
  return { isTablet: sm, isDesktop: md, isWide: lg, name, isMobile: computed(() => !sm.value) };
};
