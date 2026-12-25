<template>
  <div class="unassigned-view">
    <n-space vertical :size="24">
      <n-space justify="space-between" align="center">
        <n-gradient-text :size="24" type="success">Unassigned Things</n-gradient-text>
        <n-space>
          <n-button secondary @click="router.push('/')">Back to Home</n-button>
        </n-space>
      </n-space>
    
      <n-grid cols="24" x-gap="0 m:24" :y-gap="16" item-responsive responsive="screen" class="content-grid">
        <!-- List Column -->
        <n-gi span="24 m:12">
          <n-card title="Things" size="small" style="height: 100%">
            <template #header-extra>
              <n-button v-if="selectedThing" quaternary size="small" type="error" @click="showDeleteThingModal = true">
                <template #icon><n-icon :component="TrashCan" /></template>
                Delete
              </n-button>
            </template>
            <ThingList hide-location />
          </n-card>
        </n-gi>

        <!-- Assign Column -->
        <n-gi span="24 m:12">
          <n-card title="Assign Storage" size="small" style="height: 100%">
            <StoragePicker
              v-model="storageId"
              placeholder="Search or select a storage"
              :max-width="maxCanvasWidth"
              :max-height="maxCanvasHeight"
            >
              <template #action>
                <n-button secondary type="info" :disabled="!thingId || !storageId" @click="assignStorage">Assign</n-button>
              </template>
            </StoragePicker>
          </n-card>
        </n-gi>
      </n-grid>
    </n-space>
  </div>
  <!-- Rename Storage Modal -->
  <RenameStorageModal
    v-model:show="showRenameModal"
    :storage="storageToRename"
    :suggested-name="suggestedName"
  />
  <DeleteThingModal v-model:show="showDeleteThingModal" :thing="selectedThing" />
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { storeToRefs } from 'pinia';
import { useMessage } from 'naive-ui';
import TrashCan from '@vicons/carbon/TrashCan';

import ThingList from '../components/Thing/ThingList.vue';
import StoragePicker from '../components/Storage/StoragePicker.vue';

import { useThingStore } from '../stores/thing';
import { useStorageStore } from '../stores/storage';
import { IStorage } from '../models/storage.model';
import { validateStorageForThing } from '../utils/storage.utils';
import RenameStorageModal from '../components/Storage/Modal/RenameStorageModal.vue';
import DeleteThingModal from '../components/Thing/Modal/DeleteThingModal.vue';
import { IThing } from '../models/thing.model';

const router = useRouter();
const message = useMessage();
const thingStore = useThingStore();
const storageStore = useStorageStore();

const { thingId, things } = storeToRefs(thingStore);
const { storageId, storagesAll } = storeToRefs(storageStore);

const maxCanvasWidth = 500;
const maxCanvasHeight = 400;

const showDeleteThingModal = ref(false);

const selectedThing = computed(() => (things.value as IThing[]).find(t => t.id === thingId.value) || null);

// Rename modal state
const showRenameModal = ref(false);
const storageToRename = ref<IStorage | null>(null);
const suggestedName = ref('');

onMounted(async () => {
  thingStore.fetchUnassignedThings();
});

const canAssign = () => {
  if (!thingId.value) return false;

  if (!storageId.value) {
    message.error('Select a storage');
    return false;
  }

  const validationError = validateStorageForThing(storageId.value, storagesAll.value as IStorage[]);

  if (validationError) {
    message.error(validationError);
    return false;
  }

  return true;
}

const assignStorage = async () => {
    if (!canAssign()) return;

    const thing = things.value.find((t: IThing) => t.id === thingId.value);
    if (!thing) return;

    try {
        await thingStore.addThingToStorage(thingId.value, storageId.value as string);
        message.success('Assigned!');
        
        // Check if assigned to empty drawer/slot
        const storage = (storagesAll.value as IStorage[]).find(s => s.id === storageId.value);
        
        // Only show rename modal if:
        // 1. Storage is a drawer or slot
        // 2. Storage has no things (empty)
        if (storage && (storage.type === 'drawer' || storage.type === 'slot')) {
          const isStorageEmpty = !storage.things || storage.things.length === 0;
          if (isStorageEmpty && thing) {
            storageToRename.value = storage;
            suggestedName.value = thing.name;
            showRenameModal.value = true;
          }
        }
    } catch (e) {
        message.error('Failed to assign');
        console.error(e);
    }
};

</script>

<style scoped lang="sass">
.unassigned-view 
  padding: 24px

.title 
  margin: 0

@media (max-width: 767px)
  .unassigned-view
    padding: 0
</style>
