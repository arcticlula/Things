<template>
  <div class="storage-picker">
    <div class="storage-picker-select">
      <StorageCascader
        :value="modelValue"
        :placeholder="placeholder"
        :options="storageOptions"
        @update:value="select"
      />
      <slot name="action"></slot>
    </div>

    <CanvasNavigation
      :storageId="modelValue"
      :allStorages="(storagesAll as IStorage[])"
      @navigate="select"
    >
      <div class="storage-picker-canvas" :style="{ width: canvasMaxWidth + 'px', height: boxHeight + 'px' }">
        <CanvasBox
          v-if="previewStorage?.type === 'box'"
          :c_width="canvasWidth"
          :c_height="canvasHeight"
          :storage="previewStorage"
          canSelect
          @selected="select"
          @dblselected="emit('dblselected', $event)"
        />
        <CanvasCabinet
          v-else-if="previewStorage?.type === 'cabinet' || previewStorage?.type === 'drawer'"
          :c_width="canvasWidth"
          :c_height="canvasHeight"
          :storage="hydratedCabinet"
          :selectedId="selectedDrawerId"
          canSelect
          @selected="select"
          @dblselected="emit('dblselected', $event)"
        />
        <CanvasOrganizer
          v-else-if="previewStorage?.type === 'organizer' || previewStorage?.type === 'slot'"
          :c_width="canvasWidth"
          :c_height="canvasHeight"
          :storage="hydratedOrganizer"
          :selectedId="selectedSlotId"
          canSelect
          @selected="select"
          @dblselected="emit('dblselected', $event)"
        />
        <div class="storage-picker-canvas-empty" v-else>
          <n-empty :description="emptyText" />
        </div>
      </div>
    </CanvasNavigation>
  </div>
</template>

<script setup lang="ts">
import { storeToRefs } from 'pinia';
import { computed } from 'vue';

import StorageCascader from './StorageCascader.vue';
import CanvasBox from '../Canvas/CanvasBox.vue';
import CanvasCabinet from '../Canvas/CanvasCabinet.vue';
import CanvasNavigation from '../Canvas/CanvasNavigation.vue';
import CanvasOrganizer from '../Canvas/CanvasOrganizer.vue';

import { useViewport } from '../../composables/useViewport';
import { IStorage } from '../../models/storage.model';
import { useStorageStore } from '../../stores/storage';
import { calculateCanvasDimensions } from '../../utils/canvas.utils';
import { drawnContainer, getSelectedDrawerId, getSelectedSlotId, hydrateCabinet, hydrateOrganizer } from '../../utils/storage.utils';

const props = withDefaults(defineProps<{
  modelValue: string | null;
  placeholder?: string;
  emptyText?: string;
  maxWidth?: number;
  maxHeight?: number;
}>(), {
  placeholder: 'Select storage',
  emptyText: 'No storage selected',
  maxWidth: 500,
  maxHeight: 400
});

const emit = defineEmits<{
  (e: 'update:modelValue', value: string | null): void;
  (e: 'dblselected', value: string): void;
}>();

const storageStore = useStorageStore();
const { storagesAll, storageTree } = storeToRefs(storageStore);

const storageOptions = computed(() => storageTree.value);

// Containers are pickable even though a thing cannot live in one: selecting a cabinet is
// how you get its drawers on screen to click. Whether the current pick can actually hold
// a thing is the caller's question, answered with `validateStorageForThing`.
const previewStorage = computed(() =>
  (storagesAll.value as IStorage[]).find(storage => storage.id === props.modelValue) || null
);

const hydratedCabinet = computed(() => hydrateCabinet(previewStorage.value, storagesAll.value as IStorage[]));
const hydratedOrganizer = computed(() => hydrateOrganizer(previewStorage.value, storagesAll.value as IStorage[]));

const selectedDrawerId = computed(() => getSelectedDrawerId(previewStorage.value));
const selectedSlotId = computed(() => getSelectedSlotId(previewStorage.value));

const { isPhone, fitWidth } = useViewport();
const canvasMaxWidth = fitWidth(props.maxWidth);

const canvasDimensions = computed(() => calculateCanvasDimensions(drawnContainer(previewStorage.value, storagesAll.value as IStorage[]), canvasMaxWidth.value, props.maxHeight));

const canvasWidth = computed(() => canvasDimensions.value.width);
const canvasHeight = computed(() => canvasDimensions.value.height);

// Beside a list the height stays put as storages are picked; on a phone it would just be a gap
const boxHeight = computed(() => {
  if (!isPhone.value) return props.maxHeight;
  return previewStorage.value ? canvasHeight.value : 200;
});

const select = (id: string | null) => {
  emit('update:modelValue', id);
};
</script>

<style scoped lang="sass">
.storage-picker
  display: flex
  flex-direction: column

.storage-picker-select
  display: flex
  align-items: center
  gap: 16px
  margin-bottom: 16px

.storage-picker-canvas
  display: flex
  justify-content: center
  align-items: center
  align-self: center

.storage-picker-canvas-empty
  display: flex
  justify-content: center
  align-items: center
  width: 100%
  height: 100%
  background: rgba(255, 255, 255, 0.05)
</style>
