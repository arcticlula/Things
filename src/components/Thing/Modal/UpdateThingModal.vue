<template>
  <n-modal :show="show" @update:show="closeModal" preset="card" title="Update Thing" :style="{ width: modalWidth }" :mask-closable="false">
    <div class="update-thing">
      <n-form class="update-thing-form" ref="formRef" :model="formValue" :rules="formRules">
        <n-grid cols="24" item-responsive responsive="screen">
          <n-form-item-gi span="18" label="Name" path="name">
            <n-input v-model:value="formValue.name" type="text" placeholder="Enter name..." />
          </n-form-item-gi>
          <n-form-item-gi span="5" offset="1" label="Qty" path="stock">
            <n-input-number v-model:value="formValue.stock" type="number" min="0" :show-button="!isPhone" placeholder="0" />
          </n-form-item-gi>
          <n-form-item-gi span="24 m:24" label="Description" path="description">
            <n-input v-model:value="formValue.description" type="textarea" placeholder="Enter description..." />
          </n-form-item-gi>
          <n-form-item-gi span="24 m:24" label="Tags" path="tags">
            <n-select
              :value="formValue.tags"
              placeholder="Write to search or add tags"
              multiple
              filterable
              tag
              @update:value="handleTagUpdate"
              :options="tagOptions"
              @search="searchTags"
            />
          </n-form-item-gi>
          <n-form-item-gi span="19 m:21" label="Locations" path="locations">
            <div class="update-thing-locations">
              <!-- Cascader + Add button -->
              <n-cascader 
                v-model:value="newLocation" 
                placeholder="Select storage location" 
                check-strategy="all" 
                label-field="name" 
                value-field="id" 
                :options="storageOptions" 
                clearable
              />
              <!-- Location chips -->
              <div class="update-thing-locations-chips" v-if="formValue.storages && formValue.storages.length > 0">
                <n-tag
                  v-for="(storageId, index) in formValue.storages"
                  :key="index"
                  closable
                  type="info"
                  @close="removeLocation(index)"
                >
                  {{ getStoragePath(storageId) }}
                </n-tag>
              </div>
            </div>
          </n-form-item-gi>
          <n-form-item-gi style="justify-self: flex-end;" span="4 m:2" offset="1">
              <n-tooltip trigger="hover">
                <template #trigger>
                  <n-button @click="addLocation" secondary type="primary" :disabled="!newLocation">
                    <template #icon>
                      <n-icon><Add /></n-icon>
                    </template>
                  </n-button>
                </template>
                Add Location
              </n-tooltip>
          </n-form-item-gi>
        </n-grid>
      </n-form>
      <div class="update-thing-canvas-wrapper">
         <CanvasNavigation 
            :storageId="newLocation"
            :allStorages="(storagesAll as IStorage[])"
            @navigate="handleNavigate"
         >
            <div class="update-thing-canvas" :style="{ width: maxCanvasWidth + 'px', height: maxCanvasHeight + 'px' }">
              <div class="update-thing-canvas-empty" v-if="!newLocation">   
                <n-empty description="No storage selected" />
              </div> 
              <CanvasBox v-else-if="previewStorage?.type === 'box'" :c_width="canvasWidth" :c_height="canvasHeight" :storage="previewStorage" canSelect @selected="handleSelected" @dblselected="handleDblSelected" />
              <CanvasCabinet v-else-if="previewStorage?.type === 'cabinet' || previewStorage?.type === 'drawer'" :c_width="canvasWidth" :c_height="canvasHeight" :storage="hydratedCabinet" :selectedId="selectedDrawerId" canSelect @selected="handleSelected" @dblselected="handleDblSelected" />    
              <CanvasOrganizer v-else-if="previewStorage?.type === 'organizer' || previewStorage?.type === 'slot'" :c_width="canvasWidth" :c_height="canvasHeight" :storage="hydratedOrganizer" :selectedId="selectedSlotId" canSelect @selected="handleSelected" @dblselected="handleDblSelected" />    
            </div>
         </CanvasNavigation>
      </div>
    </div>
    <n-space justify="end" :style="{ width: '100%', 'margin-top': '16px' }">
      <n-button type="primary" @click="updateThing($event)" :loading="saving">Save</n-button>
      <n-button @click="show = false">Cancel</n-button>
    </n-space>
  </n-modal>
  <!-- Rename Storage Modal -->
  <RenameStorageModal
    v-model:show="showRenameModal"
    :storage="storageToRename"
    :suggested-name="suggestedName"
  />
</template>

<script setup lang="ts">
import type { FormInst } from 'naive-ui';
import { useDialog, useMessage } from 'naive-ui';
import { storeToRefs } from 'pinia';
import { Add } from '@vicons/ionicons5';
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';

import { IStorage } from '../../../models/storage.model';
import { ILocalTag } from '../../../models/tag.model';
import { IThingForm, IUpdateThing } from '../../../models/thing.model';

import { useStorageStore } from '../../../stores/storage';
import { useThingStore } from '../../../stores/thing';
import { useTagStore } from '../../../stores/tag';

import RenameStorageModal from '../../Storage/Modal/RenameStorageModal.vue';

import { drawnContainer, getSelectedDrawerId, getSelectedSlotId, getStorageId, getStoragePathNames, getUnaddedLocation, hydrateCabinet, hydrateOrganizer, validateStorageForThing } from '../../../utils/storage.utils';
import { useViewport } from '../../../composables/useViewport';
import { calculateCanvasDimensions } from '../../../utils/canvas.utils';

import CanvasNavigation from '../../Canvas/CanvasNavigation.vue';
import CanvasBox from '../../Canvas/CanvasBox.vue';
import CanvasCabinet from '../../Canvas/CanvasCabinet.vue';
import CanvasOrganizer from '../../Canvas/CanvasOrganizer.vue';

const props = defineProps<{
  showModal: boolean;
}>();

const emit = defineEmits<{
  (e: 'update:showModal', value: boolean): void;
  (e: 'storage-updated', storageId: string): void;
}>();

const thingStore = useThingStore();
const storageStore = useStorageStore();
const tagStore = useTagStore();

const { storagesAll, storagesById, storageTree: storageOptions } = storeToRefs(storageStore);
const { tags } = storeToRefs(tagStore);

const message = useMessage();
const dialog = useDialog();

const modalWidth = ref('90%');

const { isPhone, fitWidth } = useViewport();
const maxCanvasWidth = fitWidth(400);
const maxCanvasHeight = computed(() => isPhone.value ? 260 : 370);

const canvasDimensions = computed(() => calculateCanvasDimensions(drawnContainer(previewStorage.value as IStorage, storagesAll.value as IStorage[]), maxCanvasWidth.value, maxCanvasHeight.value));

const canvasWidth = computed(() => canvasDimensions.value.width);
const canvasHeight = computed(() => canvasDimensions.value.height);

const formRef = ref<FormInst | null>(null)

const formValue = ref<IThingForm>({
  name: '',
  stock: 1,
  description: '',
  tags: [],
  storages: []
});

const newLocation = ref<string | null>(null);
const removedStorages = ref<string[]>([]);

// Rename modal state
const showRenameModal = ref(false);
const storageToRename = ref<IStorage | null>(null);
const suggestedName = ref('');

watch(() => props.showModal, (isOpen) => {
  if (isOpen) {
    // If thing has storages already, default to the last one
    if (thingStore.thing?.storages && thingStore.thing.storages.length > 0) {
      const lastStorage = thingStore.thing.storages[thingStore.thing.storages.length - 1];
      newLocation.value = getStorageId(lastStorage) || null;
    }
  }
}, { immediate: true });

const formRules = {
  name: {
    required: true,
    message: 'Please input the thing\'s name',
    trigger: ['input', 'blur']
  },
  stock: {
    required: true,
    type: 'number',
    message: 'No value',
    trigger: ['input', 'blur']
  }
}

const dbTags = ref<ILocalTag[]>([]);
const createdTags = ref<ILocalTag[]>([]);
const selectedTags = ref<ILocalTag[]>([]);
const removedTags = ref<ILocalTag[]>([]);

const show = computed({
  get: () => props.showModal,
  set: (value: boolean) => emit('update:showModal', value)
});

const tagOptions = computed(() => {
  const selectedIds = new Set(selectedTags.value.map(t => t.value));

  // Filter out the locally created ones since they are already internally added
  const filteredSelectedTags = selectedTags.value.filter(selTag => selTag.value != selTag.label);

  const filteredDbTags = dbTags.value.filter(dbTag => !selectedIds.has(dbTag.value));
  
  return Object.freeze([...filteredSelectedTags, ...filteredDbTags]);
});

const addLocation = () => {
  if (!newLocation.value) return;
  
  // Validate storage type
  const validationError = validateStorageForThing(newLocation.value, storagesAll.value as IStorage[]);
  if (validationError) {
    message.error(validationError);
    return;
  }
  
  // Check for duplicates
  if (formValue.value.storages?.includes(newLocation.value)) {
    message.warning('This location is already added');
    return;
  }
  
  if (!formValue.value.storages) {
    formValue.value.storages = [];
  }
  formValue.value.storages.push(newLocation.value);
};

// A location picked on the canvas or in the cascader is only really chosen once the Add
// button puts it in the list. Saving with one still sitting there loses it silently, so
// say so and let the save carry it along or leave it behind.
const confirmUnaddedLocation = (): Promise<boolean> => {
  const unadded = getUnaddedLocation(newLocation.value, formValue.value.storages, storagesAll.value as IStorage[]);

  if (!unadded) return Promise.resolve(true);

  return new Promise((resolve) => {
    dialog.warning({
      title: 'Location not added',
      content: `You picked ${unadded.name} but never added it. Save it as a location for this thing?`,
      positiveText: 'Add it',
      negativeText: 'Save without it',
      onPositiveClick: () => {
        addLocation();
        resolve(true);
      },
      onNegativeClick: () => resolve(true),
      onClose: () => resolve(false),
      onMaskClick: () => resolve(false),
      onEsc: () => resolve(false)
    });
  });
};

const removeLocation = (index: number) => {
  const removedId = formValue.value.storages?.[index];
  if (removedId) {
    removedStorages.value.push(removedId);
  }
  formValue.value.storages?.splice(index, 1);
};

const getStoragePath = (storageId: string): string => {
  const storage = storagesById.value.get(storageId);
  return storage ? getStoragePathNames(storage, storagesById.value).join(' → ') : 'Unknown';
};

const previewStorage = computed(() => {
  return (storagesAll.value as IStorage[]).find(s => s.id === newLocation.value) || null;
});

const hydratedCabinet = computed(() => hydrateCabinet(previewStorage.value as IStorage, storagesAll.value as IStorage[]));
const hydratedOrganizer = computed(() => hydrateOrganizer(previewStorage.value as IStorage, storagesAll.value as IStorage[]));

const selectedDrawerId = computed(() => getSelectedDrawerId(previewStorage.value));
const selectedSlotId = computed(() => getSelectedSlotId(previewStorage.value));

onMounted(() => {
  updateModalWidth()

  selectedTags.value = thingStore.thing?.tags?.map((t: { name: string; id: string; }) => ({label: t.name, value: t.id})) || [];
  window.addEventListener('resize', updateModalWidth)
})

onBeforeUnmount(() => {
  window.removeEventListener('resize', updateModalWidth);
})

const updateModalWidth = () => {
  const width = window.innerWidth;
  if (width > 1200) {
    modalWidth.value = '75%';
  } else if (width > 768) {
    modalWidth.value = '85%';
  } else {
    modalWidth.value = '90%';
  }
}

const searchTags = async (value: string = '') => {
  if(value) await tagStore.searchTags(value);
};

const handleSelected = (id: string) => {
  newLocation.value = id;
};

const handleDblSelected = (id: string) => {
  newLocation.value = id;
  addLocation();
};

const handleTagUpdate = (_tagsValue: string[], tags: ILocalTag[]) => {
  const tag = tags[tags.length - 1];
  const removedTag = selectedTags.value.find(tag => !tags.includes(tag));

  if(removedTag) {
    formValue.value.tags = formValue.value.tags.filter(tag => tag !== removedTag.value);
    createdTags.value = createdTags.value.filter(lt => lt.label !== removedTag.label); //Remove from local if created and removed after
    if(removedTag.label !== removedTag.value) removedTags.value.push(removedTag);
  }
  else if(tag.label === tag.value) {
    const createdTag = createdTags.value.find(t => t === tag);

    if(createdTag) {
      formValue.value.tags.push(createdTag.value);
    }
    else {
      createTagLocal(tag);
    }
  }
  else {
    const dbTag = dbTags.value.find(t => t === tag);
    if(dbTag) {
      formValue.value.tags.push(dbTag.value);
    } 
  }
  selectedTags.value = [...tags];
};

const createTagLocal = (tag: ILocalTag) => {
  formValue.value.tags.push(tag.value);
  createdTags.value.push(tag);
};

const renameQueue = ref<IStorage[]>([]);

const processRenameQueue = () => {
  if (renameQueue.value.length === 0) {
    if (!showRenameModal.value) closeModal();
    return;
  }
  
  const nextStorage = renameQueue.value.shift();
  if (nextStorage) {
    storageToRename.value = nextStorage;
    suggestedName.value = formValue.value.name;
    showRenameModal.value = true;
  }
};


const saving = ref(false);

// Create a new thing
const updateThing = async (e: MouseEvent) => {
  e.preventDefault();
  await formRef.value?.validate((errors) => {
    if (errors) {
      message.error('Check the form for required fields.');
      return;
    }
  })

  const proceed = await confirmUnaddedLocation();
  if (!proceed) return;

  // Validate all storages
  if (formValue.value.storages && formValue.value.storages.length > 0) {
    for (const storageId of formValue.value.storages) {
      const validationError = validateStorageForThing(storageId, storagesAll.value as IStorage[]);
      if (validationError) {
        message.error(validationError);
        return;
      }
    }
  }

  const payload: IUpdateThing = {
    id: thingStore.thing?.id,
    name: formValue.value.name,
    stock: formValue.value.stock,
    description: formValue.value.description,
    createdTags: createdTags.value,
    tags: selectedTags.value.filter(selTag => selTag.value != selTag.label),
    removedTags: removedTags.value,
    storages: formValue.value.storages,
    removedStorages: removedStorages.value
  }

  console.log(payload);

  saving.value = true;

  let candidateStoragesForRename: IStorage[] = [];
  if (formValue.value.storages && formValue.value.storages.length > 0) {
    candidateStoragesForRename = formValue.value.storages
      .map(storageId => (storagesAll.value as IStorage[]).find(store => store.id === storageId))
      .filter(s => s && (s.type === 'drawer' || s.type === 'slot') && (!s.things || s.things.length === 0)) as IStorage[];
  }
  
  try {
    await thingStore.updateThing(payload);
    message.success('Thing updated successfully.');
    
    if (candidateStoragesForRename.length > 0) {
      renameQueue.value = candidateStoragesForRename;
      processRenameQueue();
    } else {
      closeModal();
    }
  } catch (err) {
    console.error('Error updating thing:', err);
    message.error('There was an error updating the thing.');
  } finally {
    saving.value = false;
  }
};


const handleNavigate = (id: string) => {
  newLocation.value = id;
};

const closeModal = (value: boolean = false) => {
  show.value = value;
}

watch(showRenameModal, (isOpen) => {
  if (!isOpen) {
    processRenameQueue();
  }
});

watch(tags, (newTags) => {
  dbTags.value = newTags.map(tag => ({
    label: tag.name,
    value: tag.id
  }));
}, { immediate: true });

// Initialize form when modal opens with thing data
watch(() => thingStore.thing, (newThing) => {
  if (newThing) {
    formValue.value = {
      name: newThing.name || '',
      stock: newThing.stock ?? 1,
      description: newThing.description || '',
      tags: newThing.tags?.map((t: { id: string }) => t.id) || [],
      // Ids, never the raw `users/<uid>/storages/<id>` path a not-yet-resolved reference
      // arrives as: everything downstream — the chips, the save — looks storages up by id
      storages: newThing.storages?.map(getStorageId).filter((id: string | undefined): id is string => !!id) || []
    };
    
    selectedTags.value = newThing.tags?.map((tag: { name: string; id: string }) => ({
      label: tag.name,
      value: tag.id
    })) || [];
    
    // Reset removed storages when opening modal
    removedStorages.value = [];
  }
}, { immediate: true });

</script>

<style scoped lang="sass">
.update-thing
  display: grid
  grid-template-columns: 1fr auto
  gap: 32px
  margin-bottom: 48px 

.update-thing-locations
  display: flex
  flex-direction: column
  width: 100%
  gap: 8px

.update-thing-locations-chips
  display: flex
  flex-wrap: wrap
  gap: 8px

.update-thing-canvas-wrapper
  display: flex
  align-items: center
  gap: 8px
  align-self: center

.update-thing-canvas
  display: flex
  justify-content: center
  align-items: center
  align-self: center

.update-thing-canvas-empty
  width: 100%
  height: 100%
  display: flex
  justify-content: center
  align-items: center
  background-color: rgba(255, 255, 255, 0.05)

@media (max-width: 767px)
  .update-thing
    grid-template-columns: minmax(0, 1fr)
    gap: 8px
    margin-bottom: 16px

  .update-thing-canvas-wrapper
    justify-content: center
</style>
