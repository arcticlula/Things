<template>
  <div v-if="storage" class="storage-heading">
    <n-h2 prefix="bar" align-text class="storage-heading-name">{{ storage.name }}</n-h2>
    <n-button v-if="canHoldThings" size="small" secondary type="primary" @click="showCreateThingModal = true">
      <template #icon><n-icon :component="Add" /></template>
      Add thing here
    </n-button>
  </div>
  <n-text v-if="isEmpty" depth="3">Nothing in here yet.</n-text>
    <n-descriptions label-placement="top" :column="1">
      <n-descriptions-item v-if="storage?.description"> 
        <template #label><n-text type="warning">Description</n-text></template>
        <div class="storage-background">
          {{ storage?.description }}
        </div>
      </n-descriptions-item>
      <n-descriptions-item v-if="childStorages.length > 0">
        <template #label><n-text type="warning">Storages</n-text></template>
        <div class="storage-background">
          <n-button class="storages-list-button" v-for="childStorage in childStorages" :key="childStorage.id" strong secondary size="tiny" @click="goToStorage(childStorage.id)">
            {{ childStorage.name }}
          </n-button>
        </div>
      </n-descriptions-item>
      <n-descriptions-item v-if="childThings.length > 0">
        <template #label><n-text type="warning">Things</n-text></template>
        <div class="storage-background">
          <div class="things-toolbar" v-if="selectedThings.length > 0">
            <n-text depth="3" class="things-toolbar-count">{{ selectedThings.length }} selected</n-text>
            <n-button quaternary size="tiny" @click="showMoveThingsModal = true">
              <template #icon><n-icon :component="Move" /></template>
              Move to...
            </n-button>
            <n-tooltip trigger="hover">
              <template #trigger>
                <n-button quaternary size="tiny" :loading="unassigning" @click="unassignSelected">
                  <template #icon><n-icon :component="SubtractAlt" /></template>
                  Unassign
                </n-button>
              </template>
              Take out of this storage only — anywhere else it is kept is left alone
            </n-tooltip>
            <n-tooltip trigger="hover">
              <template #trigger>
                <n-button quaternary size="tiny" @click="clearSelection">
                  <template #icon><n-icon :component="Close" /></template>
                </n-button>
              </template>
              Clear selection
            </n-tooltip>
          </div>
          <span class="thing-item" v-for="thing in childThings" :key="thing.id">
            <n-button class="things-list-button" strong :secondary="!isSelected(thing.id)" type="info" size="tiny" @click="toggleThing(thing.id)">
              {{ thing.name }}
            </n-button>
            <n-icon :component="Edit" :size="14" class="thing-edit-icon" @click="openThingUpdateModal(thing.id)" />
          </span>
        </div>
      </n-descriptions-item>
    </n-descriptions>
  <MoveThingsModal
    v-if="showMoveThingsModal"
    v-model:showModal="showMoveThingsModal"
    :things="selectedThings"
    :fromStorageId="(storageId as string)"
    @moved="clearSelection"
  />
  <CreateThingModal v-if="showCreateThingModal" v-model:showModal="showCreateThingModal" :initialStorageId="storageId" />
  <UpdateThingModal v-if="showUpdateThingModal" v-model:showModal="showUpdateThingModal" />
</template>

<script setup lang="ts">
import Add from '@vicons/carbon/Add';
import Close from '@vicons/carbon/Close';
import Edit from '@vicons/carbon/Edit';
import Move from '@vicons/carbon/Move';
import SubtractAlt from '@vicons/carbon/SubtractAlt';
import { useMessage } from 'naive-ui';
import { computed, ref, watch } from 'vue';
import { storeToRefs } from 'pinia';

import CreateThingModal from '../Thing/Modal/CreateThingModal.vue';
import MoveThingsModal from '../Thing/Modal/MoveThingsModal.vue';
import UpdateThingModal from '../Thing/Modal/UpdateThingModal.vue';

import { IStorage } from '../../models/storage.model';
import { useStorageStore } from '../../stores/storage';
import { useThingStore } from '../../stores/thing';
import { compareStorages } from '../../utils/storage.utils';

const message = useMessage();

const showMoveThingsModal = ref(false);
const showUpdateThingModal = ref(false);
const showCreateThingModal = ref(false);
const unassigning = ref(false);

const storageStore = useStorageStore();
const thingStore = useThingStore();

const { storageId, storage, storageThings } = storeToRefs(storageStore);

// The document's `storages` and `things` arrays are in the order entries were added to
// them — and moving a storage re-adds it at the end — so they are sorted for display
// rather than shown as stored. Copied first: these arrays belong to the store.
const childStorages = computed(() =>
  [...((storage.value?.storages || []) as IStorage[])].sort(compareStorages)
);

const childThings = computed(() =>
  [...storageThings.value]
    .sort((a, b) => (a.name || '').localeCompare(b.name || '', undefined, { numeric: true, sensitivity: 'base' }))
);

// A cabinet or an organizer only holds its drawers or slots
const canHoldThings = computed(() => ['box', 'drawer', 'slot'].includes(storage.value?.type || ''));

const isEmpty = computed(() => canHoldThings.value && childThings.value.length === 0 && childStorages.value.length === 0);

// Clicking a thing picks it out of the list rather than editing it — the pencil on hover
// is what edits it — so a whole handful can be moved or unassigned in one go
const selectedThingIds = ref<string[]>([]);

const selectedThings = computed(() => childThings.value.filter(thing => selectedThingIds.value.includes(thing.id)));

const isSelected = (id: string) => selectedThingIds.value.includes(id);

const toggleThing = (id: string) => {
  selectedThingIds.value = isSelected(id)
    ? selectedThingIds.value.filter(selectedId => selectedId !== id)
    : [...selectedThingIds.value, id];
};

const clearSelection = () => {
  selectedThingIds.value = [];
};

// A selection means nothing once the view moves to another storage, and a thing that
// just left this one — moved, unassigned, deleted — must not stay picked
watch(storageId, clearSelection);

watch(childThings, (things) => {
  const presentIds = new Set(things.map(thing => thing.id));
  selectedThingIds.value = selectedThingIds.value.filter(id => presentIds.has(id));
});

const unassignSelected = async () => {
  if (!storageId.value || selectedThings.value.length === 0 || unassigning.value) return;

  const count = selectedThings.value.length;
  unassigning.value = true;

  try {
    await thingStore.moveThingsToStorage(selectedThings.value.map(thing => thing.id), storageId.value, null);
    message.success(count === 1 ? 'Unassigned' : `${count} things unassigned`);
    clearSelection();
  } catch (error) {
    console.error('Unassign error:', error);
    message.error(error instanceof Error ? error.message : 'Failed to unassign');
  } finally {
    unassigning.value = false;
  }
};

const goToStorage = (id: string) => {
  storageId.value = id;
}

// Edited in place: leaving for a page of its own dropped the selected storage on the way
// back, and editing is what the list is opened for anyway
const openThingUpdateModal = (id: string) => {
  thingStore.setThingId(id);
  showUpdateThingModal.value = true;
}
</script>

<style scoped lang="sass">
 .storage-background
  background-color: rgba(255, 255, 255, 0.01)

 .storages-list-button, .things-list-button
  margin: 4px

 .things-toolbar
  display: flex
  align-items: center
  gap: 4px
  margin: 4px 4px 8px
  padding-bottom: 8px
  border-bottom: 1px solid rgba(255, 255, 255, 0.1)

 .things-toolbar-count
  margin-right: 4px
  font-size: 12px

 .thing-item
  display: inline-flex
  align-items: center
  margin: 2px 4px
  position: relative
  &:hover .things-list-button
    padding-right: 6px !important
    padding-left: 6px !important
    margin-right: 18px
  &:hover .thing-edit-icon
    opacity: 0.6
    pointer-events: auto

 .things-list-button
  padding-left: 15px !important
  padding-right: 15px !important
  margin-right: 0

 .thing-edit-icon
  position: absolute
  right: 2px
  cursor: pointer
  opacity: 0
  pointer-events: none
  transition: opacity 0.2s ease
  &:hover
    opacity: 1 !important

 .storage-heading
  display: flex
  flex-wrap: wrap
  align-items: center
  justify-content: space-between
  gap: 8px 16px
  margin-bottom: 16px

 .storage-heading-name
  margin: 0

 // Touch screens have no hover to bring the pencil up with
 @media (hover: none)
  .thing-item .things-list-button
    margin-right: 22px
  .thing-item .thing-edit-icon
    opacity: 0.6
    pointer-events: auto
</style>
