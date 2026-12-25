<template>
  <n-modal v-model:show="show" preset="card" :title="`Swap ${terms.one}`" class="swap-storage-modal" :style="{ width: modalWidth }">
    <div class="swap-content">
      <n-grid cols="1 600:2" x-gap="24" y-gap="16">
        <!-- Left Side: the drawer or slot the swap started from -->
        <n-gi>
          <div class="column-header">Current {{ terms.one }}</div>
          <div class="current-storage-label">
            <n-input :value="currentLabel" readonly />
          </div>
          <div class="canvas-container" :style="{ height: maxCanvasHeight + 'px' }">
            <CanvasOrganizer v-if="isSlot" :c_width="currentDimensions.width" :c_height="currentDimensions.height" :storage="currentOrganizer" :selectedId="currentStorageId" />
            <CanvasCabinet v-else :c_width="currentDimensions.width" :c_height="currentDimensions.height" :storage="currentCabinet" :selectedId="currentStorageId" />
          </div>
        </n-gi>

        <!-- Right Side: the one it trades places with -->
        <n-gi>
          <div class="column-header">Swap With</div>
          <div class="target-selection">
            <n-cascader :value="targetId || targetContainerId" @update:value="pickTarget" :placeholder="`Select a ${terms.one} to swap with`" check-strategy="all" clearable label-field="name" value-field="id" :options="storageOptions" />
          </div>
          <div class="canvas-container" :style="{ height: maxCanvasHeight + 'px' }">
            <CanvasOrganizer v-if="targetContainer && isSlot" :c_width="targetDimensions.width" :c_height="targetDimensions.height" canSelect :storage="targetOrganizer" :selectedId="targetId" @selected="handleSelected" />
            <CanvasCabinet v-else-if="targetContainer" :c_width="targetDimensions.width" :c_height="targetDimensions.height" canSelect :storage="targetCabinet" :selectedId="targetId" @selected="handleSelected" />
            <div v-else class="empty-canvas">
              <n-empty :description="`Select a ${terms.one} to preview`" />
            </div>
          </div>
        </n-gi>
      </n-grid>

      <n-space justify="end" class="actions">
        <n-button @click="show = false">Cancel</n-button>
        <n-button type="primary" :disabled="!canSwap" :loading="swapping" @click="handleSwap">Swap</n-button>
      </n-space>
    </div>
  </n-modal>
</template>

<script lang="ts" setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { useViewport } from '../../../composables/useViewport';
import { useStorageStore } from '../../../stores/storage';
import { storeToRefs } from 'pinia';
import { CascaderOption, useMessage } from 'naive-ui';
import CanvasCabinet from '../../Canvas/CanvasCabinet.vue';
import CanvasOrganizer from '../../Canvas/CanvasOrganizer.vue';
import { IStorage } from '../../../models/storage.model';
import { buildSwapOptions, drawnContainer, getParentId, hydrateCabinet, hydrateOrganizer, isSwappableType, swapTerms, validateSwapCompatibility } from '../../../utils/storage.utils';
import { calculateCanvasDimensions } from '../../../utils/canvas.utils';

const props = defineProps<{
  showModal: boolean;
  currentStorageId: string | null;
}>();

const emit = defineEmits(['update:showModal']);
const message = useMessage();

const modalWidth = ref("90%");

const { isPhone, fitWidth } = useViewport();
const maxCanvasWidth = fitWidth(400, 125);
const maxCanvasHeight = computed(() => isPhone.value ? 220 : 400);

const storageStore = useStorageStore();
const { storagesAll } = storeToRefs(storageStore);

// The target lives here, not in the store: `storageId` is what the whole app is looking
// at, so writing to it would navigate the view behind the modal on every preview
const targetId = ref<string | null>(null);

// Which container the right-hand side is looking at. Held apart from the division picked
// inside it, so the grid can be on screen to choose from before anything in it is picked.
const targetContainerId = ref<string | null>(null);

const swapping = ref(false);

const storages = computed(() => storagesAll.value as IStorage[]);

const currentStorage = computed(() => {
  if (!props.currentStorageId) return null;
  return storages.value.find(storage => storage.id === props.currentStorageId) || null;
});

// A drawer swaps with a drawer, a slot with a slot, and the two read the same everywhere
// except for the words and the canvas they are drawn on
const isSlot = computed(() => currentStorage.value?.type === 'slot');
const terms = computed(() => swapTerms(isSlot.value ? 'slot' : 'drawer'));

const targetStorage = computed(() => {
  if (!targetId.value) return null;
  return storages.value.find(storage => storage.id === targetId.value) || null;
});

const currentLabel = computed(() => {
  const storage = currentStorage.value;
  if (!storage) return '';

  const parentName = (storage.parent as { name?: string } | undefined)?.name;
  return parentName ? `${parentName} / ${storage.name}` : storage.name;
});

const currentCabinet = computed(() => hydrateCabinet(currentStorage.value, storages.value));
const currentOrganizer = computed(() => hydrateOrganizer(currentStorage.value, storages.value));
const targetContainer = computed(() => storages.value.find(storage => storage.id === targetContainerId.value) || null);
const targetCabinet = computed(() => hydrateCabinet(targetContainer.value, storages.value));
const targetOrganizer = computed(() => hydrateOrganizer(targetContainer.value, storages.value));

const canSwap = computed(() => !!currentStorage.value && !!targetStorage.value && !swapping.value);

/**
 * One picker for both halves of the choice.
 *
 * A container on its own is a valid thing to pick — it puts that grid on screen to choose
 * out of — so the cascader offers containers as well as the divisions in them, and this
 * sorts out which was picked. Anything but a division leaves nothing to swap with, which
 * is what keeps Swap inert until a cell is chosen.
 */
const pickTarget = (id: string | null) => {
  const picked = id ? storages.value.find(storage => storage.id === id) : null;

  if (picked && isSwappableType(picked.type)) {
    targetId.value = picked.id;
    targetContainerId.value = getParentId(picked) ?? targetContainerId.value;
    return;
  }

  targetId.value = null;
  if (picked) targetContainerId.value = picked.id;
};

// A size per side, each cut for the container that side is drawing. One shared size means
// the target is measured by the current container's proportions, and a cabinet of another
// shape is left floating in a canvas that does not fit it.
const currentDimensions = computed(() => calculateCanvasDimensions(drawnContainer(currentStorage.value, storages.value), maxCanvasWidth.value, maxCanvasHeight.value));
const targetDimensions = computed(() => calculateCanvasDimensions(targetContainer.value, maxCanvasWidth.value, maxCanvasHeight.value));

// Every container holding something this one can trade places with
const storageOptions = computed<CascaderOption[]>(() => {
  const current = currentStorage.value;
  if (!current || !isSwappableType(current.type)) return [];

  return buildSwapOptions(
    storages.value,
    swapTerms(current.type).container,
    division => validateSwapCompatibility(current, division).isValid
  ) as unknown as CascaderOption[];
});

const show = computed({
  get: () => props.showModal,
  set: (value) => emit('update:showModal', value),
});

onMounted(() => {
  updateModalWidth();

  // Start on the container this one already sits in, so the panel shows a grid to pick
  // from straight away. No division is picked: Swap stays inert until one is chosen.
  targetContainerId.value = getParentId(currentStorage.value) ?? null;

  window.addEventListener("resize", updateModalWidth);
});

onBeforeUnmount(() => {
  window.removeEventListener("resize", updateModalWidth);
});

const handleSelected = (id: string) => {
  const selectedStorage = storages.value.find(storage => storage.id === id);

  if (!selectedStorage || !currentStorage.value) return;

  const validation = validateSwapCompatibility(currentStorage.value, selectedStorage);

  if (!validation.isValid) {
    message.warning(validation.error || 'Invalid selection');
    return;
  }

  pickTarget(id);
};

const updateModalWidth = () => {
  const width = window.innerWidth;
  if (width > 1200) {
    modalWidth.value = "75vw";
  } else if (width > 768) {
    modalWidth.value = "85vw";
  } else {
    modalWidth.value = "90%";
  }
};

const handleSwap = async () => {
  const current = currentStorage.value;
  const target = targetStorage.value;

  if (!current || !target || swapping.value) return;

  const validation = validateSwapCompatibility(current, target);

  if (!validation.isValid) {
    message.error(validation.error || 'Invalid swap');
    return;
  }

  swapping.value = true;

  try {
    await storageStore.swapStorages(current.id, target.id);

    message.success(`${terms.value.many[0].toUpperCase()}${terms.value.many.slice(1)} swapped successfully`);
    show.value = false;
  } catch (error) {
    console.error('Swap error:', error);
    message.error(error instanceof Error ? error.message : 'Failed to swap');
  } finally {
    swapping.value = false;
  }
};
</script>

<style scoped lang="sass">
.swap-storage-modal
    /* Controlled by style prop in template, but scope classes here */

.swap-content
    padding: 16px 0

.column-header
    font-size: 1.1em
    font-weight: bold
    margin-bottom: 12px
    text-align: center
    text-transform: capitalize

.canvas-container
    display: flex
    flex-direction: column
    align-items: center
    justify-content: center
    background-color: rgba(255, 255, 255, 0.05)
    border-radius: 8px
    padding: 16px
    margin-top: 12px

.empty-canvas
    width: 100%
    height: 100%
    display: flex
    align-items: center
    justify-content: center
    background-color: rgba(0,0,0,0.1)
    border-radius: 4px

.target-selection
    width: 100%
    margin-bottom: 12px

.current-storage-label
    width: 100%
    margin-bottom: 12px

.actions
    margin-top: 24px
</style>
