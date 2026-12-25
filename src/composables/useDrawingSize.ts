import { computed, onBeforeUnmount, Ref, ref, watch } from 'vue';

import { calculateCanvasDimensions } from '../utils/canvas.utils';
import { useViewport } from './useViewport';

type Container = Parameters<typeof calculateCanvasDimensions>[0];

/**
 * The size to draw a storage at on a page: as large as its card and the window allow, so
 * the names on the drawers can be read.
 *
 * @param container - The storage being drawn, never one of its drawers or slots
 * @param area - An element as wide as the card's content, whatever is drawn in it
 * @param options.max - The size for boxes, which have no names to read, and for no storage
 * @param options.available - What is left for the drawing out of the area's width
 * @param options.detailsWidth - What to keep free beside a tall drawing out of that
 */
export const useDrawingSize = (
  container: Ref<Container>,
  area: Ref<HTMLElement | null>,
  options: { max: { width: number; height: number }; available?: (areaWidth: number) => number; detailsWidth?: number }
) => {
  const { isStacked, height: windowHeight, fitWidth } = useViewport();
  const { max, available = width => width, detailsWidth = 0 } = options;
  const fittingWidth = fitWidth(Infinity);

  const areaWidth = ref(0);
  const observer = new ResizeObserver(([entry]) => {
    areaWidth.value = Math.floor(entry.contentRect.width);
  });
  watch(area, element => {
    observer.disconnect();
    if (element) observer.observe(element);
  }, { flush: 'post', immediate: true });
  onBeforeUnmount(() => observer.disconnect());

  const size = computed(() => {
    const maxWidth = areaWidth.value ? available(areaWidth.value) : Math.min(max.width, fittingWidth.value);
    const stg = container.value;
    if (!stg || stg.type === 'box' || isStacked.value) {
      return calculateCanvasDimensions(stg, Math.min(max.width, maxWidth), max.height);
    }

    const heightFor = (share: number) => Math.max(max.height, Math.floor(windowHeight.value * share));
    const wide = calculateCanvasDimensions(stg, maxWidth, heightFor(0.55));
    if (wide.width > wide.height) return wide;

    // A tall one has its details beside it instead of below, so it can use more of the
    // height, as long as it doesn't grow into the room those need
    const smallest = calculateCanvasDimensions(stg, maxWidth, max.height);
    return calculateCanvasDimensions(stg, Math.max(smallest.width, maxWidth - detailsWidth), heightFor(0.65));
  });

  return {
    canvasWidth: computed(() => size.value.width),
    canvasHeight: computed(() => size.value.height)
  };
};
