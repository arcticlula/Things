<template>
  <n-grid cols="24" x-gap="0 m:24" class="search-storages-grid" :class="{ 'is-wide': isWide }" item-responsive responsive="screen">
    <n-gi span="24 m:8">
      <n-layout embedded class="search-storages-layout">
        <StorageList @pick="showDetails"></StorageList>
      </n-layout>
    </n-gi>
    <n-gi span="24 m:16">
      <n-layout embedded class="search-storages-layout">
        <n-card ref="detailsRef" class="search-storages-card" content-class="search-storages-card-content">
          <div ref="headerRef" class="search-storages-card-header">
            <StorageBreadcrumb />
            <div>
              <n-button v-if="storage && isSwappableType(storage.type)" quaternary size="small" @click="openSwapStorageModal" style="margin-right: 8px">
                <template #icon><n-icon :component="ArrowsHorizontal" /></template>
                Swap
              </n-button>
              <n-button v-if="storage && ['cabinet', 'organizer', 'box'].includes(storage.type)" quaternary size="small" @click="openCloneStorageModal" style="margin-right: 8px">
                <template #icon><n-icon :component="Copy" /></template>
                Clone
              </n-button>
              <n-button v-if="storage" quaternary size="small" @click="openStorageUpdateModal(storage?.type)" style="margin-right: 8px">
                <template #icon><n-icon :component="Edit" /></template>
                Edit
              </n-button>
              <n-button v-if="storage && ['cabinet', 'organizer', 'box'].includes(storage.type)" quaternary size="small" type="error" @click="showDeleteStorageModal = true">
                <template #icon><n-icon :component="TrashCan" /></template>
                Delete
              </n-button>
            </div>
          </div>
          <div class="search-storages-details">
            <div class="search-storages-details-canvas">
              <CanvasNavigation 
                :storageId="storageId"
                :allStorages="(storagesAll as IStorage[])"
                @navigate="handleNavigate"
              >
                <div class="search-storages-details-canvas-content">
                  <CanvasBox v-if="storage?.type === 'box'" :c_width="canvasWidth" :c_height="canvasHeight" :storage="storage"/>
                  <CanvasCabinet v-else-if="storage?.type === 'cabinet' || storage?.type === 'drawer'" :c_width="canvasWidth" :c_height="canvasHeight" :storage="hydratedCabinet" :selectedId="selectedDrawerId" canSelect @selected="handleSelected"/>
                  <CanvasOrganizer v-else-if="storage?.type === 'organizer' || storage?.type === 'slot'" :c_width="canvasWidth" :c_height="canvasHeight" :storage="hydratedOrganizer" :selectedId="selectedSlotId" canSelect @selected="handleSelected"/>
                </div>
              </CanvasNavigation>
            </div>
            <div class="search-storages-details-description">
              <StorageDescription></StorageDescription>
            </div>
          </div>
        </n-card>
      </n-layout>
    </n-gi>
  </n-grid>
  <UpdateBoxModal v-if="showUpdateBoxModal" v-model:showModal="showUpdateBoxModal" />
  <UpdateCabinetModal v-if="showUpdateCabinetModal" v-model:showModal="showUpdateCabinetModal" />
  <UpdateOrganizerModal v-if="showUpdateOrganizerModal" v-model:showModal="showUpdateOrganizerModal" />
  <SwapStorageModal :currentStorageId="currentStorageId" v-if="showSwapStorageModal" v-model:showModal="showSwapStorageModal" />
  <CreateStorageModal v-if="showCreateStorageModal" v-model:showModal="showCreateStorageModal" :cloneFrom="storageToClone" />
  <DeleteStorageModal v-model:show="showDeleteStorageModal" :storage="(storage as IStorage)" />
</template>

<script lang="ts" setup>
import ArrowsHorizontal from '@vicons/carbon/ArrowsHorizontal';
import Copy from '@vicons/carbon/Copy';
import Edit from '@vicons/carbon/Edit';
import TrashCan from '@vicons/carbon/TrashCan';
import { storeToRefs } from 'pinia';
import { computed, onBeforeUnmount, ref } from 'vue';

import CanvasCabinet from '../components/Canvas/CanvasCabinet.vue';
import CanvasOrganizer from '../components/Canvas/CanvasOrganizer.vue';
import CanvasNavigation from '../components/Canvas/CanvasNavigation.vue';

import CreateStorageModal from '../components/Storage/Modal/CreateStorageModal.vue';
import DeleteStorageModal from '../components/Storage/Modal/DeleteStorageModal.vue';
import StorageBreadcrumb from '../components/Storage/StorageBreadcrumb.vue';

import { useDrawingSize } from '../composables/useDrawingSize';
import { useViewport } from '../composables/useViewport';
import { IStorage, IType } from '../models/storage.model';
import { useStorageStore } from '../stores/storage';
import { getSelectedDrawerId, getSelectedSlotId, hydrateCabinet, hydrateOrganizer, isSwappableType } from '../utils/storage.utils';

const storageStore = useStorageStore();
const { storage, storageId, storagesAll } = storeToRefs(storageStore);
const currentStorageId = ref<string | null>(null);

const showUpdateBoxModal = ref(false);
const showUpdateCabinetModal = ref(false);
const showUpdateOrganizerModal = ref(false);
const showSwapStorageModal = ref(false);
const showCreateStorageModal = ref(false);
const showDeleteStorageModal = ref(false);

const storageToClone = ref<IStorage | null>(null);

const { isStacked, isPhone } = useViewport();

const hydratedCabinet = computed(() => {
  return hydrateCabinet(storage.value, storagesAll.value as IStorage[]);
});

const hydratedOrganizer = computed(() => {
  return hydrateOrganizer(storage.value, storagesAll.value as IStorage[]);
});

// Sized from the container actually being drawn. Measuring the selected storage instead
// means measuring a drawer's `parent` reference, which VueFire resolves a beat later —
// the canvas would be laid out at the fallback size, painted, and then resized under the
// finished drawing.
const headerRef = ref<HTMLElement | null>(null);
// The arrow and gap on each side of the drawing; on a phone they go under it
const ARROWS_WIDTH = 84;
const { canvasWidth, canvasHeight } = useDrawingSize(
  computed(() => hydratedCabinet.value || hydratedOrganizer.value || storage.value),
  headerRef,
  { max: { width: 500, height: 450 }, available: width => isPhone.value ? width : width - ARROWS_WIDTH, detailsWidth: 260 }
);

const isWide = computed(() => canvasWidth.value > canvasHeight.value);

const selectedDrawerId = computed(() => {
  return getSelectedDrawerId(storage.value);
});

const selectedSlotId = computed(() => {
  return getSelectedSlotId(storage.value);
});

const detailsRef = ref<{ $el: HTMLElement } | null>(null);

// Stacked, the details sit below the list: a tap would otherwise change them out of sight
const showDetails = () => {
  if (isStacked.value) detailsRef.value?.$el.scrollIntoView({ behavior: 'smooth', block: 'start' });
};

const openStorageUpdateModal = async (type: IType) => {
  switch(type) {
    case 'box': 
      showUpdateBoxModal.value = true; 
      break;
    case 'cabinet':
    case 'drawer':
      showUpdateCabinetModal.value = true; 
      break;
    case 'organizer': 
    case 'slot': 
      showUpdateOrganizerModal.value = true; 
      break;
  }
}

const openSwapStorageModal = () => {
  currentStorageId.value = storageId.value;
  showSwapStorageModal.value = true;
}

const openCloneStorageModal = () => {
  storageToClone.value = storage.value;
  showCreateStorageModal.value = true;
}

const handleSelected = (id: string) => {
  storageId.value = id;
}

const handleNavigate = (id: string) => {
  storageId.value = id;
};

onBeforeUnmount(() => {
  storageId.value = '';
});

</script>

<style scoped lang="sass">
  .search-storages-grid
    height: 75vh
  
  .search-storages-layout
    height: 100%
    padding: 24px 0

  .search-storages-card
    display: flex
    height: 100%

  .search-storages-card-header
    display: flex
    justify-content: space-between
    width: 100%

  :deep(.search-storages-card-content)
    display: flex 
    flex-direction: column
    width: 100%

  .search-storages-details
    display: flex
    align-items: flex-start
    width: 100%
    height: 100%

  .search-storages-details-canvas
    display: flex
    justify-content: center
    margin: 24px 8px 0 2px

  .search-storages-details-canvas-content
    display: flex
    justify-content: center
    align-items: center

  .search-storages-details-description
    width: 100%
    margin: 24px 8px 0 32px

  .is-wide
    .search-storages-details
      flex-direction: column
      align-items: center

    .search-storages-details-canvas
      margin: 24px 0 0 0

    // Not width: 100%, which would add the margins on top and run past the card
    .search-storages-details-description
      align-self: stretch
      width: auto
      margin: 16px 8px 0 16px

  @media (max-width: 1023px)
    .search-storages-grid
      height: auto

    .search-storages-layout
      padding: 0 0 16px

    .search-storages-card-header
      flex-wrap: wrap
      gap: 8px

    .search-storages-details
      flex-direction: column

    .search-storages-details-canvas
      align-self: center
      margin: 16px 0 0

    .search-storages-details .search-storages-details-description
      align-self: stretch
      width: auto
      margin: 16px 0 0 16px
</style>
