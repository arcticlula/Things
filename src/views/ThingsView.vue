<template>
  <div class="search-things-grid" :class="{ 'is-wide': isWide }">
    <div>
      <n-layout embedded class="search-things-layout">
        <ThingList @create="openCreateThingModal" @pick="showDetails"></ThingList>
      </n-layout>
    </div>
    <div>
      <n-layout embedded class="search-things-layout">
        <n-card ref="detailsRef" class="search-things-card" content-class="search-things-card-content">
          <div class="search-things-card-header">
            <StorageBreadcrumb :id="previewStorage?.id" readonly></StorageBreadcrumb>
            <div>
              <n-button v-if="thing" quaternary size="small" @click="openCloneThingModal(thing as IThing)" style="margin-right: 8px;">
                <template #icon><n-icon :component="Copy" /></template>
                Clone
              </n-button>
              <n-button v-if="thing" quaternary size="small" @click="openThingUpdateModal()" style="margin-right: 8px;">
                <template #icon><n-icon :component="Edit" /></template>
                Edit
              </n-button>
              <n-button v-if="thing" quaternary size="small" type="error" @click="showDeleteThingModal = true">
                <template #icon><n-icon :component="TrashCan" /></template>
                Delete
              </n-button>
            </div>
          </div>
          <div v-if="thing" class="search-things-details">
            <div class="search-things-details-description">
              <ThingDescription :is-wide="isWide" v-model="selectedStorageIndex"></ThingDescription>
            </div>
            <div class="search-things-details-canvas" :style="{ width: canvasWidth + 'px', height: (previewStorage ? canvasHeight : EMPTY_HEIGHT) + 'px' }">
              <CanvasBox v-if="previewStorage?.type === 'box'" :c_width="canvasWidth" :c_height="canvasHeight" :storage="previewStorage" />
              <CanvasCabinet v-else-if="previewStorage?.type === 'cabinet' || previewStorage?.type === 'drawer'" :c_width="canvasWidth" :c_height="canvasHeight" :storage="hydratedCabinet" :selectedId="selectedDrawerId" /> 
              <CanvasOrganizer v-else-if="previewStorage?.type === 'organizer' || previewStorage?.type === 'slot'" :c_width="canvasWidth" :c_height="canvasHeight" :storage="hydratedOrganizer" :selectedId="selectedSlotId" />
              <div class="search-things-details-canvas-empty" :style="{ width: '100%', height: '100%', color: 'rgba(255, 255, 255, 0.3)' }" v-else>   
                <n-empty description="No storage assigned" />
              </div>
            </div>
          </div>
        </n-card>
      </n-layout>
    </div>
  </div>
  <UpdateThingModal v-if="showUpdateThingModal" v-model:showModal="showUpdateThingModal"></UpdateThingModal>
  <CreateThingModal v-if="showCreateThingModal" v-model:showModal="showCreateThingModal" :cloneFrom="thingToClone" :initialName="newThingName"></CreateThingModal>
  <DeleteThingModal v-model:show="showDeleteThingModal" :thing="(thing as IThing)"></DeleteThingModal>
</template>

<script lang="ts" setup>
import Copy from '@vicons/carbon/Copy';
import Edit from '@vicons/carbon/Edit';
import TrashCan from '@vicons/carbon/TrashCan';
import { storeToRefs } from 'pinia';
import { computed, ref, watch } from 'vue';

import CanvasBox from '../components/Canvas/CanvasBox.vue';
import CanvasCabinet from '../components/Canvas/CanvasCabinet.vue';
import CanvasOrganizer from '../components/Canvas/CanvasOrganizer.vue';
import StorageBreadcrumb from '../components/Storage/StorageBreadcrumb.vue';
import CreateThingModal from '../components/Thing/Modal/CreateThingModal.vue';
import DeleteThingModal from '../components/Thing/Modal/DeleteThingModal.vue';
import UpdateThingModal from '../components/Thing/Modal/UpdateThingModal.vue';
import ThingDescription from '../components/Thing/ThingDescription.vue';
import ThingList from '../components/Thing/ThingList.vue';
import { IStorage } from '../models/storage.model';
import { IThing } from '../models/thing.model';
import { useStorageStore } from '../stores/storage';
import { useThingStore } from '../stores/thing';
import { useViewport } from '../composables/useViewport';
import { calculateCanvasDimensions } from '../utils/canvas.utils';
import { drawnContainer, getSelectedDrawerId, getSelectedSlotId, hydrateCabinet, hydrateOrganizer } from '../utils/storage.utils';

const thingStore = useThingStore();
const storageStore = useStorageStore();

const { thing } = storeToRefs(thingStore);
const { storagesAll } = storeToRefs(storageStore);

const showUpdateThingModal = ref(false);
const showCreateThingModal = ref(false);
const showDeleteThingModal = ref(false);

const thingToClone = ref<IThing | null>(null);
const newThingName = ref('');

const { isStacked, fitWidth } = useViewport();
const maxCanvasWidth = fitWidth(400);
const maxCanvasHeight = 400;
const EMPTY_HEIGHT = 160;

const canvasDimensions = computed(() => calculateCanvasDimensions(drawnContainer(previewStorage.value, storagesAll.value as IStorage[]), maxCanvasWidth.value, maxCanvasHeight));

const canvasWidth = computed(() => canvasDimensions.value.width);
const canvasHeight = computed(() => canvasDimensions.value.height);

const selectedStorageIndex = ref(0);

// Reset selected storage index when thing changes
watch(thing, () => {
  selectedStorageIndex.value = 0;
});

const previewStorage = computed(() => {
  let stgId: string | null = null;
  if (thing.value && thing.value?.storages?.length > 0) {
    if (typeof thing.value.storages[selectedStorageIndex.value] === 'string') {
      const parts = thing.value.storages[selectedStorageIndex.value].split('/');
      stgId = parts[parts.length - 1];
    } else if (thing.value.storages[selectedStorageIndex.value]?.id) {
      stgId = thing.value.storages[selectedStorageIndex.value]?.id;
    }
  }
  return (storagesAll.value as IStorage[]).find(s => s.id === stgId) || null;
});

const hydratedCabinet = computed(() => hydrateCabinet(previewStorage.value, storagesAll.value as IStorage[]));
const hydratedOrganizer = computed(() => hydrateOrganizer(previewStorage.value, storagesAll.value as IStorage[]));

const selectedDrawerId = computed(() => getSelectedDrawerId(previewStorage.value));
const selectedSlotId = computed(() => getSelectedSlotId(previewStorage.value));

// With nothing to draw there is only a placeholder, laid out like the usual wide drawing
const isWide = computed(() => !previewStorage.value || canvasWidth.value > canvasHeight.value);

const detailsRef = ref<{ $el: HTMLElement } | null>(null);

// Stacked, the details sit below the list: a tap would otherwise change them out of sight
const showDetails = () => {
  if (isStacked.value) detailsRef.value?.$el.scrollIntoView({ behavior: 'smooth', block: 'start' });
};

const openThingUpdateModal = async () => {
  showUpdateThingModal.value = true;
}

// From a search that found nothing: what was typed becomes the new thing's name
const openCreateThingModal = (name: string) => {
  thingToClone.value = null;
  newThingName.value = name;
  showCreateThingModal.value = true;
}

const openCloneThingModal = (thing: IThing) => {
  thingToClone.value = thing;
  showCreateThingModal.value = true;
}
</script>

<style scoped lang="sass">
  // The details only need room for a drawing; the list gets the rest
  .search-things-grid
    display: grid
    grid-template-columns: minmax(0, 1fr) clamp(500px, 40%, 640px)
    column-gap: 24px
    height: 65vh
  
  .search-things-layout
    height: 100%
    padding: 24px 0

  .search-things-card
    display: flex

  .search-things-card-header
    display: flex
    flex-wrap: wrap
    gap: 8px
    justify-content: space-between
    width: 100%

  :deep(.search-things-card-content)
    display: flex 
    flex-direction: column
    width: 100%
    padding-bottom: 32px

  .search-things-details
    display: grid
    gap: 16px
    grid-template-columns: 1fr 1fr
    height: auto

  .search-things-details-description
    margin-top: 24px
    margin-left: 20px

  .search-things-details-canvas
    display: flex
    align-items: center
    justify-content: center
    justify-self: center
    margin: 24px 16px 0

  .search-things-details-canvas-empty
    display: flex
    justify-content: center
    align-items: center
    background-color: rgba(255, 255, 255, 0.05)

  .is-wide
    .search-things-card-header
      margin-bottom: 16px
    
    .search-things-details
      grid-template-rows: auto 1fr
      grid-template-columns: unset

    .search-things-details-canvas
      justify-self: center
      align-self: center
      order: -1
      margin: 0

  // Side by side when both fit; otherwise the drawing moves on top, which is what the
  // reversed wrap (and with it flex-end for "top") is for
  @media (min-width: 1024px)
    .search-things-grid:not(.is-wide) .search-things-details
      display: flex
      flex-wrap: wrap-reverse
      align-items: flex-end

    // Both share what is left over, so the drawing sits in the middle of its side
    .search-things-grid:not(.is-wide) .search-things-details-description
      flex: 1 1 220px

    .search-things-grid:not(.is-wide) .search-things-details-canvas
      flex: 1 0 auto

  @media (max-width: 1023px)
    .search-things-grid
      grid-template-columns: minmax(0, 1fr)
      height: auto

    .search-things-layout
      padding: 0 0 16px

    .search-things-details
      grid-template-columns: minmax(0, 1fr)

    // Leaves room for the bar in front of the heading, which is drawn outside it
    .search-things-details-description
      margin: 0 0 0 16px

    .search-things-details-canvas
      order: -1
      margin: 16px 0 0
</style>
