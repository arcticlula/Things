<template>
  <n-layout class="thing-detail-layout">
    <n-button quaternary size="small" @click="goBack" class="thing-detail-back-btn">
      <template #icon><n-icon :component="ArrowBack" /></template>
      Back
    </n-button>
    <n-layout embedded class="thing-detail-inner-layout">
      <n-card class="thing-detail-card" content-class="thing-detail-card-content">
        <div ref="headerRef" class="thing-detail-card-header">
          <StorageBreadcrumb :id="previewStorage?.id" readonly />
          <div>
            <n-button v-if="thing" quaternary size="small" @click="showUpdateThingModal = true">
              <template #icon><n-icon :component="Edit" /></template>
              Edit
            </n-button>
            <n-button v-if="thing" quaternary size="small" type="error" @click="showDeleteThingModal = true">
              <template #icon><n-icon :component="TrashCan" /></template>
              Delete
            </n-button>
          </div>
        </div>
        <div v-if="thing" class="thing-detail-details">
          <div class="thing-detail-details-description">
            <ThingDescription :is-wide="isWide" v-model="selectedStorageIndex" />
          </div>
          <div class="thing-detail-details-canvas" :style="{ width: canvasWidth + 'px', height: canvasHeight + 'px' }">
            <CanvasBox v-if="previewStorage?.type === 'box'" :c_width="canvasWidth" :c_height="canvasHeight" :storage="previewStorage" />
            <CanvasCabinet v-else-if="previewStorage?.type === 'cabinet' || previewStorage?.type === 'drawer'" :c_width="canvasWidth" :c_height="canvasHeight" :storage="hydratedCabinet" :selectedId="selectedDrawerId" />
            <CanvasOrganizer v-else-if="previewStorage?.type === 'organizer' || previewStorage?.type === 'slot'" :c_width="canvasWidth" :c_height="canvasHeight" :storage="hydratedOrganizer" :selectedId="selectedSlotId" />
            <div class="thing-detail-details-canvas-empty" :style="{ width: '100%', maxWidth: '300px', height: '300px', color: 'rgba(255, 255, 255, 0.3)' }" v-else>
              <n-empty description="No storage assigned" />
            </div>
          </div>
        </div>
      </n-card>
    </n-layout>
  </n-layout>
  <UpdateThingModal v-if="showUpdateThingModal" v-model:showModal="showUpdateThingModal" />
  <DeleteThingModal v-model:show="showDeleteThingModal" :thing="(thing as IThing)" @deleted="goBack" />
</template>

<script lang="ts" setup>
import { ArrowBack } from '@vicons/ionicons5';
import Edit from '@vicons/carbon/Edit';
import TrashCan from '@vicons/carbon/TrashCan';
import { storeToRefs } from 'pinia';
import { computed, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';

import CanvasBox from '../components/Canvas/CanvasBox.vue';
import CanvasCabinet from '../components/Canvas/CanvasCabinet.vue';
import CanvasOrganizer from '../components/Canvas/CanvasOrganizer.vue';
import StorageBreadcrumb from '../components/Storage/StorageBreadcrumb.vue';
import ThingDescription from '../components/Thing/ThingDescription.vue';
import UpdateThingModal from '../components/Thing/Modal/UpdateThingModal.vue';
import DeleteThingModal from '../components/Thing/Modal/DeleteThingModal.vue';

import { IStorage } from '../models/storage.model';
import { IThing } from '../models/thing.model';
import { useStorageStore } from '../stores/storage';
import { useThingStore } from '../stores/thing';
import { useDrawingSize } from '../composables/useDrawingSize';
import { useViewport } from '../composables/useViewport';
import { drawnContainer, getSelectedDrawerId, getSelectedSlotId, hydrateCabinet, hydrateOrganizer } from '../utils/storage.utils';

const route = useRoute();
const router = useRouter();

const thingStore = useThingStore();
const storageStore = useStorageStore();

const { thing, thingId: storeThingId } = storeToRefs(thingStore);
const { storagesAll } = storeToRefs(storageStore);

const selectedStorageIndex = ref(0);
const showUpdateThingModal = ref(false);
const showDeleteThingModal = ref(false);

// Set thingId from route param
const routeThingId = computed(() => route.params.id as string);
watch(routeThingId, (id) => {
  if (id) storeThingId.value = id;
}, { immediate: true });

// Reset selected storage index when thing changes
watch(thing, () => {
  selectedStorageIndex.value = 0;
});

const { isStacked } = useViewport();

const previewStorage = computed(() => {
  if (!thing.value?.storages?.length) return null;
  const stg = thing.value.storages[selectedStorageIndex.value];
  if (!stg) return null;
  const stgId = typeof stg === 'string' ? stg.split('/').pop() : stg.id;
  return (storagesAll.value as IStorage[]).find(s => s.id === stgId) || null;
});

const headerRef = ref<HTMLElement | null>(null);
// Side by side the drawing has half of the card, less the gap and its margins
const { canvasWidth, canvasHeight } = useDrawingSize(
  computed(() => drawnContainer(previewStorage.value, storagesAll.value as IStorage[])),
  headerRef,
  { max: { width: 400, height: 400 }, available: width => isStacked.value ? width : Math.floor((width - 16) / 2) - 32 }
);

const isWide = computed(() => canvasWidth.value > canvasHeight.value);

const hydratedCabinet = computed(() => hydrateCabinet(previewStorage.value, storagesAll.value as IStorage[]));
const hydratedOrganizer = computed(() => hydrateOrganizer(previewStorage.value, storagesAll.value as IStorage[]));
const selectedDrawerId = computed(() => getSelectedDrawerId(previewStorage.value));
const selectedSlotId = computed(() => getSelectedSlotId(previewStorage.value));

const goBack = () => {
  router.back();
};
</script>

<style scoped lang="sass">
.thing-detail-layout
  padding: 24px
  max-width: 1200px
  margin: 0 auto

.thing-detail-back-btn
  margin-bottom: 12px

.thing-detail-inner-layout
  height: 100%
  padding: 24px 0

.thing-detail-card
  display: flex

:deep(.thing-detail-card-content)
  display: flex
  flex-direction: column
  width: 100%
  padding-bottom: 32px

.thing-detail-card-header
  display: flex
  justify-content: space-between
  width: 100%

.thing-detail-details
  display: grid
  gap: 16px
  grid-template-columns: 1fr 1fr
  height: auto

.thing-detail-details-description
  margin-top: 24px
  margin-left: 20px

.thing-detail-details-canvas
  display: flex
  align-items: center
  justify-content: center
  justify-self: center
  margin: 24px 16px 0

.thing-detail-details-canvas-empty
  display: flex
  justify-content: center
  align-items: center
  background-color: rgba(255, 255, 255, 0.05)

@media (max-width: 1023px)
  .thing-detail-layout
    padding: 0

  .thing-detail-card-header
    flex-wrap: wrap
    gap: 8px

  .thing-detail-details
    grid-template-columns: minmax(0, 1fr)

  .thing-detail-details-description
    margin: 0 0 0 16px

  .thing-detail-details-canvas
    order: -1
    margin: 16px 0 0
</style>
