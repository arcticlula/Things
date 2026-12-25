<template>
  <canvas ref="canvas" :style="{ width: `${c_width}px`, height: `${c_height}px` }"></canvas>
</template>

<script setup lang="ts">
import { ref, onMounted, onUnmounted, computed, watch } from 'vue';

import { IDrawBox, IStorage } from '../../models/storage.model';
import { drawBox, IBounds } from '../../utils/box.utils';
import { sizeCanvas } from '../../utils/canvas.utils';

const props = defineProps<{
  c_width: number;
  c_height: number;
  canSelect?: boolean;
  // Draws a small box as large as it fits instead of at its own size
  fill?: boolean;
  storage?: IStorage | null;
}>();

const emit = defineEmits(['selected', 'dblselected']);

const cabinetWidth = computed(() => props.c_width);
const cabinetHeight = computed(() => props.c_height);

const canvas = ref<HTMLCanvasElement | null>(null);
const context = ref<CanvasRenderingContext2D | null>(null);

// Where the figure ended up on the canvas, kept from the last draw so a click can be
// told apart from one that landed on the empty space around it
const drawnBounds = ref<IBounds | null>(null);

onMounted(() => {
  if (canvas.value) {
    context.value = canvas.value.getContext('2d');
    canvas.value.addEventListener('click', handleClick);
    canvas.value.addEventListener('dblclick', handleDblClick);
    draw();
  }
});

onUnmounted(() => {
  if (canvas.value) {
    canvas.value.removeEventListener('click', handleClick);
    canvas.value.removeEventListener('dblclick', handleDblClick);
  }
});

// See CanvasCabinet: a size change clears the canvas, so it has to repaint
watch(() => [props.storage, props.c_width, props.c_height], () => {
  draw();
}, { flush: 'post' });

const draw = (bx?: IDrawBox) => {
  if (!canvas.value) return;
  sizeCanvas(canvas.value, cabinetWidth.value, cabinetHeight.value);

  requestAnimationFrame(() => {
    if (!canvas.value) return;
    const ctx = canvas.value.getContext('2d');
    if (!ctx) return;

    const boxToDraw = bx || props.storage;

    if (!boxToDraw) return;

    ctx.clearRect(0, 0, cabinetWidth.value, cabinetHeight.value);

    drawnBounds.value = drawBox(ctx, boxToDraw as IDrawBox, cabinetWidth.value, cabinetHeight.value, props.fill);
  });
};

// A box has no divisions to tell apart, so anywhere on the figure is the box itself
const boxIdAtPosition = (event: MouseEvent): string | null => {
  if (!canvas.value || !drawnBounds.value || !props.storage) return null;

  const rect = canvas.value.getBoundingClientRect();
  const x = event.clientX - rect.left;
  const y = event.clientY - rect.top;
  const bounds = drawnBounds.value;

  const isOnBox = x >= bounds.left && x <= bounds.right && y >= bounds.top && y <= bounds.bottom;

  return isOnBox ? props.storage.id : null;
};

const handleClick = (event: MouseEvent) => {
  if (props.canSelect === false) return;
  const id = boxIdAtPosition(event);
  if (id) emit('selected', id);
};

const handleDblClick = (event: MouseEvent) => {
  const id = boxIdAtPosition(event);
  if (id) emit('dblselected', id);
};

defineExpose({
  draw
});
</script>

<style scoped lang="sass">

</style>
