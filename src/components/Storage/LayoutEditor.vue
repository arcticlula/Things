<template>
  <div class="layout-editor">
    <div
      ref="gridRef"
      class="layout-grid"
      :class="`is-${material}`"
      :style="gridStyle"
      role="group"
      :aria-label="`Layout: ${cells.length} ${term}s`"
      @pointerdown="startDrag"
      @pointermove="moveDrag"
      @pointerup="endDrag"
      @pointercancel="cancelDrag"
    >
      <button
        v-for="(cell, index) in cells"
        :key="`${cell.x_pos}-${cell.y_pos}`"
        type="button"
        class="layout-cell"
        :class="{ 'is-selected': index === selectedIndex, 'is-merging': isMerging(cell) }"
        :style="cellStyle(cell)"
        :aria-pressed="index === selectedIndex"
        :title="cellLabel(cell, index, prefix)"
        @click="selectFromKeyboard($event, index)"
      >
        <span class="layout-cell-label">{{ cellLabel(cell, index, prefix) }}</span>
      </button>
    </div>

    <div class="layout-tools">
      <template v-if="selected">
        <n-input
          ref="nameRef"
          size="small"
          :value="selected.name"
          :placeholder="cellLabel({ ...selected, name: '' }, selectedIndex, prefix)"
          :input-props="{ 'aria-label': `Name of the selected ${term}` }"
          @update:value="rename"
          @keydown.enter.prevent.stop="selectNext"
        />
        <div class="layout-tools-buttons">
          <n-button size="small" :disabled="selected.x_units >= columns" @click="grow('x')">Wider</n-button>
          <n-button size="small" :disabled="selected.y_units >= rows" @click="grow('y')">Taller</n-button>
          <n-button size="small" :disabled="selected.x_units * selected.y_units === 1" @click="split">Split</n-button>
          <n-button size="small" quaternary @click="selectedIndex = -1">Done</n-button>
        </div>
      </template>
      <n-text v-else depth="3" class="layout-hint">
        Click a {{ term }} to name it. Drag across several to make one bigger {{ term }}.
      </n-text>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { InputInst } from 'naive-ui';
import { computed, nextTick, ref, watch } from 'vue';

import { calculateCanvasDimensions } from '../../utils/canvas.utils';
import { cellLabel, ILayoutCell, ILayoutRect, mergeCells, splitCell, wholeCellsRect } from '../../utils/layout.utils';

const props = defineProps<{
  cells: ILayoutCell[];
  columns: number;
  rows: number;
  ratio: number;
  material: string;
  prefix: string;
  term: string;
  maxWidth: number;
  maxHeight: number;
}>();

const emit = defineEmits<{
  (e: 'update:cells', value: ILayoutCell[]): void;
}>();

const gridRef = ref<HTMLElement | null>(null);
const nameRef = ref<InputInst | null>(null);

const selectedIndex = ref(-1);
const selected = computed<ILayoutCell | undefined>(() => props.cells[selectedIndex.value]);

const dragStart = ref<{ x: number; y: number } | null>(null);
const dragEnd = ref<{ x: number; y: number } | null>(null);

const gridStyle = computed(() => {
  const { width, height } = calculateCanvasDimensions(
    { type: 'cabinet', x_units: props.columns, y_units: props.rows, ratio: props.ratio },
    props.maxWidth,
    props.maxHeight
  );
  return {
    width: `${width}px`,
    height: `${height}px`,
    gridTemplateColumns: `repeat(${props.columns}, minmax(0, 1fr))`,
    gridTemplateRows: `repeat(${props.rows}, minmax(0, 1fr))`
  };
});

const cellStyle = (cell: ILayoutCell) => ({
  gridColumn: `${cell.x_pos + 1} / span ${cell.x_units}`,
  gridRow: `${cell.y_pos + 1} / span ${cell.y_units}`
});

// The grid square under the pointer, held to the grid when the pointer leaves it
const squareAt = (event: PointerEvent) => {
  const rect = gridRef.value!.getBoundingClientRect();
  const clamp = (value: number, count: number) => Math.min(count - 1, Math.max(0, Math.floor(value * count)));
  return {
    x: clamp((event.clientX - rect.left) / rect.width, props.columns),
    y: clamp((event.clientY - rect.top) / rect.height, props.rows)
  };
};

const cellIndexAt = ({ x, y }: { x: number; y: number }) =>
  props.cells.findIndex(cell =>
    x >= cell.x_pos && x < cell.x_pos + cell.x_units && y >= cell.y_pos && y < cell.y_pos + cell.y_units
  );

const mergeRect = computed<ILayoutRect | null>(() => {
  const start = dragStart.value;
  const end = dragEnd.value;
  if (!start || !end || cellIndexAt(start) === cellIndexAt(end)) return null;

  return wholeCellsRect(props.cells, {
    x_pos: Math.min(start.x, end.x),
    y_pos: Math.min(start.y, end.y),
    x_units: Math.abs(start.x - end.x) + 1,
    y_units: Math.abs(start.y - end.y) + 1
  });
});

const isMerging = (cell: ILayoutCell) => {
  const rect = mergeRect.value;
  return !!rect && cell.x_pos >= rect.x_pos && cell.x_pos < rect.x_pos + rect.x_units &&
    cell.y_pos >= rect.y_pos && cell.y_pos < rect.y_pos + rect.y_units;
};

const startDrag = (event: PointerEvent) => {
  if (event.button !== 0) return;
  gridRef.value?.setPointerCapture(event.pointerId);
  dragStart.value = dragEnd.value = squareAt(event);
};

const moveDrag = (event: PointerEvent) => {
  if (dragStart.value) dragEnd.value = squareAt(event);
};

const endDrag = () => {
  if (!dragStart.value) return;
  const rect = mergeRect.value;
  const start = dragStart.value;
  cancelDrag();

  if (rect) merge(rect);
  else select(cellIndexAt(start));
};

const cancelDrag = () => {
  dragStart.value = dragEnd.value = null;
};

const select = async (index: number) => {
  selectedIndex.value = index;
  await nextTick();
  nameRef.value?.focus();
};

// Pointers are handled above; a click with no pointer behind it is Enter or Space
const selectFromKeyboard = (event: MouseEvent, index: number) => {
  if (event.detail === 0) select(index);
};

const selectNext = () => select((selectedIndex.value + 1) % props.cells.length);

const merge = (rect: ILayoutRect) => {
  const merged = mergeCells(props.cells, rect);
  emit('update:cells', merged);
  select(merged.findIndex(cell => cell.x_pos === rect.x_pos && cell.y_pos === rect.y_pos));
};

// Takes in the neighbour on the right or below, or the one before when at the edge
const grow = (axis: 'x' | 'y') => {
  if (!selected.value) return;
  const { x_pos, y_pos, x_units, y_units } = selected.value;
  const rect = { x_pos, y_pos, x_units, y_units };

  if (axis === 'x') {
    if (x_pos + x_units >= props.columns) rect.x_pos--;
    rect.x_units++;
  } else {
    if (y_pos + y_units >= props.rows) rect.y_pos--;
    rect.y_units++;
  }
  merge(wholeCellsRect(props.cells, rect));
};

const split = () => {
  emit('update:cells', splitCell(props.cells, selectedIndex.value));
};

const rename = (name: string) => {
  emit('update:cells', props.cells.map((cell, index) => (index === selectedIndex.value ? { ...cell, name } : cell)));
};

watch(() => [props.columns, props.rows], () => {
  selectedIndex.value = -1;
});
</script>

<style scoped lang="sass">
.layout-editor
  display: flex
  flex-direction: column
  align-items: center
  gap: 12px
  width: 100%

.layout-grid
  --frame: #4A4A4A
  --cell: #B0B0B0
  --inner: #C8C8C8
  --edge: #666666
  display: grid
  box-sizing: border-box
  padding: 2px
  border-radius: 4px
  background: var(--frame)
  cursor: pointer
  user-select: none
  touch-action: none

  &.is-wood
    --frame: #6F4E37
    --cell: #C19A6B
    --inner: #E3C299
    --edge: #5D4037

  &.is-metal
    --frame: #1E90FF
    --cell: #A9A9A9
    --inner: #D3D3D3
    --edge: #505050

.layout-cell
  display: flex
  align-items: center
  justify-content: center
  min-width: 0
  min-height: 0
  margin: 1px
  padding: 0 2px
  border: 2px solid var(--edge)
  border-radius: 3px
  background: var(--inner)
  color: #111
  font: inherit
  container-type: size
  overflow: hidden
  cursor: inherit

  &:hover
    background: var(--cell)

  &:focus-visible
    outline: 2px solid #63e2b7
    outline-offset: 1px

  &.is-selected, &.is-merging
    border-color: #0c7a55
    background: #63e2b7

.layout-cell-label
  max-height: 100%
  overflow: hidden
  text-overflow: ellipsis
  overflow-wrap: break-word
  // Follows the drawer's own width, so a narrow one still fits a word like Drawer
  font-size: clamp(9px, 25cqw, 13px)
  line-height: 1.2
  pointer-events: none

.layout-tools
  display: flex
  flex-direction: column
  align-items: stretch
  gap: 8px
  width: 100%
  max-width: 320px
  min-height: 70px

.layout-tools-buttons
  display: flex
  gap: 8px

.layout-hint
  text-align: center
  font-size: 13px
</style>
