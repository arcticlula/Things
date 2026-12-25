import { computed, ref } from 'vue';

// Matches Naive UI's "m" screen breakpoint, where the list and the details go side by side
const STACK_BELOW = 1024;
const PHONE_BELOW = 768;

// Not innerWidth: on phones that grows to take in anything too wide, which would keep it so
const readWidth = () => document.documentElement.clientWidth;

const width = ref(readWidth());
const height = ref(window.innerHeight);
window.addEventListener('resize', () => {
  width.value = readWidth();
  height.value = window.innerHeight;
});

const isStacked = computed(() => width.value < STACK_BELOW);
const isPhone = computed(() => width.value < PHONE_BELOW);

/**
 * The window size, for what CSS can't reach: a canvas is laid out and clicked in its own
 * pixels, so it has to be drawn smaller rather than squeezed with a max-width.
 */
export const useViewport = () => {
  // `gutter` is everything beside the canvas: page margins, card and modal padding
  const fitWidth = (max: number, gutter = 90) => computed(() => Math.min(max, width.value - gutter));

  return { isStacked, isPhone, height, fitWidth };
};
