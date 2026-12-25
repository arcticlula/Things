<template>
  <n-modal v-model:show="show" preset="card" title="Swap Manager" class="swap-manager-modal" :style="{ width: modalWidth }">
    <div class="swap-content">
      <n-grid cols="1 600:2" x-gap="24" y-gap="16">
        <n-gi v-for="side in sides" :key="side.key">
          <div class="column-header">{{ side.header }}</div>
          <div class="side-selection">
            <n-cascader
              :value="side.pickedId.value || side.containerId.value"
              @update:value="side.pick"
              :placeholder="side.placeholder"
              check-strategy="all"
              clearable
              label-field="name"
              value-field="id"
              :options="side.options.value"
            />
          </div>
          <div class="canvas-container" :style="{ height: maxCanvasHeight + 'px' }">
            <CanvasCabinet
              v-if="side.container.value?.type === 'cabinet'"
              :c_width="side.width.value"
              :c_height="side.height.value"
              canSelect
              :storage="side.cabinet.value"
              :selectedId="side.pickedId.value"
              @selected="side.select"
            />
            <CanvasOrganizer
              v-else-if="side.container.value?.type === 'organizer'"
              :c_width="side.width.value"
              :c_height="side.height.value"
              canSelect
              :storage="side.organizer.value"
              :selectedId="side.pickedId.value"
              @selected="side.select"
            />
            <div v-else class="empty-canvas">
              <n-empty description="Pick a cabinet or organizer" />
            </div>
          </div>
          <div class="side-label">
            <n-text v-if="side.picked.value" strong>{{ labelFor(side.picked.value) }}</n-text>
            <n-text v-else depth="3">Nothing picked</n-text>
          </div>
        </n-gi>
      </n-grid>

      <n-space justify="space-between" align="center" class="actions">
        <n-text depth="3">{{ swapHint }}</n-text>
        <n-space>
          <n-button @click="show = false">Close</n-button>
          <n-button type="primary" :disabled="!canSwap" :loading="swapping" @click="handleSwap">Swap</n-button>
        </n-space>
      </n-space>
    </div>
  </n-modal>
</template>

<script lang="ts" setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { storeToRefs } from 'pinia';
import { CascaderOption, useMessage } from 'naive-ui';

import CanvasCabinet from '../../Canvas/CanvasCabinet.vue';
import CanvasOrganizer from '../../Canvas/CanvasOrganizer.vue';
import { IStorage, IType } from '../../../models/storage.model';
import { useViewport } from '../../../composables/useViewport';
import { useStorageStore } from '../../../stores/storage';
import { calculateCanvasDimensions } from '../../../utils/canvas.utils';
import { buildSwapOptions, getParentId, hydrateCabinet, hydrateOrganizer, isSwappableType, validateSwapCompatibility } from '../../../utils/storage.utils';

const props = defineProps<{
  showModal: boolean;
}>();

const emit = defineEmits(['update:showModal']);
const message = useMessage();

const modalWidth = ref('90%');
const { isPhone, fitWidth } = useViewport();
const maxCanvasWidth = fitWidth(380, 125);
const maxCanvasHeight = computed(() => isPhone.value ? 220 : 400);

const storageStore = useStorageStore();
const { storagesAll } = storeToRefs(storageStore);
const storages = computed(() => storagesAll.value as IStorage[]);

const swapping = ref(false);

const show = computed({
  get: () => props.showModal,
  set: (value) => emit('update:showModal', value),
});

const CONTAINER_TYPES: IType[] = ['cabinet', 'organizer'];

const byId = (id: string | null) => (id ? storages.value.find(storage => storage.id === id) || null : null);

const labelFor = (storage: IStorage) => {
  const parentName = storages.value.find(container => container.id === getParentId(storage))?.name;
  return parentName ? `${parentName} / ${storage.name}` : storage.name;
};

/**
 * One side of the swap.
 *
 * The container is held apart from the division picked inside it, so a grid is on screen
 * to choose out of before anything in it is picked — and stays on screen afterwards. A
 * swap carries the picked division into the other container, so a side that followed its
 * pick would jump to the far cabinet the moment the swap went through.
 */
const useSide = (key: 'from' | 'to', header: string, other: () => IStorage | null) => {
  const containerId = ref<string | null>(null);
  const pickedId = ref<string | null>(null);

  const container = computed(() => byId(containerId.value));
  const picked = computed(() => byId(pickedId.value));

  const dimensions = computed(() => calculateCanvasDimensions(container.value, maxCanvasWidth.value, maxCanvasHeight.value));

  // Each side offers what the other one can actually trade places with. With neither
  // side picked, every division is still on the table.
  const options = computed<CascaderOption[]>(() => {
    const against = other();
    return CONTAINER_TYPES.flatMap(type =>
      buildSwapOptions(storages.value, type, division =>
        against ? validateSwapCompatibility(against, division).isValid : isSwappableType(division.type)
      )
    ).sort((a, b) => (a.name || '').localeCompare(b.name || '', undefined, { numeric: true })) as unknown as CascaderOption[];
  });

  // A container on its own is a valid pick: it puts that grid on screen. Only a division
  // counts as something to swap.
  const pick = (id: string | null) => {
    const target = byId(id);

    if (target && isSwappableType(target.type)) {
      pickedId.value = target.id;
      containerId.value = getParentId(target) ?? containerId.value;
      return;
    }

    pickedId.value = null;
    if (target) containerId.value = target.id;
  };

  const select = (id: string) => {
    const target = byId(id);
    const against = other();
    if (!target) return;

    if (against) {
      const validation = validateSwapCompatibility(against, target);
      if (!validation.isValid) {
        message.warning(validation.error || 'Those two cannot trade places');
        return;
      }
    }

    pick(id);
  };

  return {
    key,
    header,
    placeholder: key === 'from' ? 'Pick what to move' : 'Pick what it trades places with',
    containerId,
    pickedId,
    container,
    picked,
    options,
    pick,
    select,
    cabinet: computed(() => hydrateCabinet(container.value, storages.value)),
    organizer: computed(() => hydrateOrganizer(container.value, storages.value)),
    width: computed(() => dimensions.value.width),
    height: computed(() => dimensions.value.height),
  };
};

const from = useSide('from', 'Move this', () => to.picked.value);
const to = useSide('to', 'Trade places with', () => from.picked.value);
const sides = [from, to];

const compatibility = computed(() => {
  if (!from.picked.value || !to.picked.value) return null;
  return validateSwapCompatibility(from.picked.value, to.picked.value);
});

const canSwap = computed(() => !!compatibility.value?.isValid && !swapping.value);

const swapHint = computed(() => {
  if (!from.picked.value || !to.picked.value) return 'Pick one on each side.';
  if (compatibility.value && !compatibility.value.isValid) return compatibility.value.error || '';
  return `${labelFor(from.picked.value)}  ⇄  ${labelFor(to.picked.value)}`;
});

const updateModalWidth = () => {
  const width = window.innerWidth;
  if (width > 1200) {
    modalWidth.value = '75vw';
  } else if (width > 768) {
    modalWidth.value = '85vw';
  } else {
    modalWidth.value = '90%';
  }
};

onMounted(() => {
  updateModalWidth();
  window.addEventListener('resize', updateModalWidth);
});

onBeforeUnmount(() => {
  window.removeEventListener('resize', updateModalWidth);
});

const handleSwap = async () => {
  const source = from.picked.value;
  const target = to.picked.value;

  if (!source || !target || swapping.value) return;

  const validation = validateSwapCompatibility(source, target);

  if (!validation.isValid) {
    message.error(validation.error || 'Invalid swap');
    return;
  }

  swapping.value = true;

  try {
    await storageStore.swapStorages(source.id, target.id);
    message.success(`${source.name} ⇄ ${target.name}`);

    // Both places are taken now, so both picks are spent. The containers stay, ready for
    // the next pair to be chosen out of them.
    from.pickedId.value = null;
    to.pickedId.value = null;
  } catch (error) {
    console.error('Swap error:', error);
    message.error(error instanceof Error ? error.message : 'Failed to swap');
  } finally {
    swapping.value = false;
  }
};
</script>

<style scoped lang="sass">
.swap-content
  padding: 16px 0

.column-header
  font-size: 1.1em
  font-weight: bold
  margin-bottom: 12px
  text-align: center

.canvas-container
  display: flex
  flex-direction: column
  align-items: center
  justify-content: center
  background-color: rgba(255, 255, 255, 0.05)
  border-radius: 8px
  padding: 16px
  margin-top: 12px

.side-label
  margin-top: 8px
  text-align: center
  min-height: 22px

.actions
  width: 100%
  margin-top: 20px
</style>
