<template>
  <n-modal :show="show" @update:show="closeModal" preset="card" title="Create New Thing" :style="{ width: modalWidth }" :mask-closable="false" :auto-focus="false">
    <div class="create-thing" @keydown="handleKeydown">
      <n-form class="create-thing-form" ref="formRef" :model="formValue" :rules="formRules">
        <n-grid cols="24" item-responsive responsive="screen">
          <n-form-item-gi span="18" label="Name" path="name">
            <n-input ref="inputNameRef" v-model:value="formValue.name" type="text" placeholder="Enter name..." @keydown.enter="handleNameEnter" />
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
          <n-form-item-gi span="19 m:21" label="Locations">
            <div class="create-thing-locations">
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
              <div class="create-thing-locations-chips" v-if="formValue.storages && formValue.storages.length > 0">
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
      <div class="create-thing-canvas-wrapper">
         <CanvasNavigation 
            :storageId="newLocation"
            :allStorages="(storagesAll as IStorage[])"
            @navigate="handleNavigate"
         >
            <div class="create-thing-canvas" :style="{ width: maxCanvasWidth + 'px', height: maxCanvasHeight + 'px' }">
              <div class="create-thing-canvas-empty" v-if="!newLocation">   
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
      <n-button type="primary" secondary @click="createThing($event, 'clone')" :loading="loadingAction === 'clone'">Save & Clone</n-button>
      <n-button type="primary" title="Enter in the name field" @click="createThing($event, 'reset')" :loading="loadingAction === 'reset'">Save</n-button>
      <n-button type="primary" title="Ctrl/Cmd + Enter" @click="createThing($event, 'close')" :loading="loadingAction === 'close'">Save & Exit</n-button>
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
import type { FormInst, InputInst } from 'naive-ui';
import { useDialog, useMessage } from 'naive-ui';
import { storeToRefs } from 'pinia';
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';

import { IStorage } from '../../../models/storage.model';
import { ILocalTag } from '../../../models/tag.model';
import { ICreateThing, IThing, IThingForm } from '../../../models/thing.model';

import { useStorageStore } from '../../../stores/storage';
import { useTagStore } from '../../../stores/tag';
import { useThingStore } from '../../../stores/thing';

import { drawnContainer, getSelectedDrawerId, getSelectedSlotId, getStorageId, getStoragePathNames, getUnaddedLocation, hydrateCabinet, hydrateOrganizer, validateStorageForThing } from '../../../utils/storage.utils';
import { Add } from '@vicons/ionicons5';

import CanvasBox from '../../Canvas/CanvasBox.vue';
import CanvasCabinet from '../../Canvas/CanvasCabinet.vue';
import CanvasOrganizer from '../../Canvas/CanvasOrganizer.vue';
import CanvasNavigation from '../../Canvas/CanvasNavigation.vue';

import { useViewport } from '../../../composables/useViewport';
import { calculateCanvasDimensions } from '../../../utils/canvas.utils';
import RenameStorageModal from '../../Storage/Modal/RenameStorageModal.vue';

const props = defineProps<{
  showModal: boolean;
  cloneFrom?: IThing | null;
  initialName?: string;
  // Opened from a storage: everything saved goes there unless it is taken off the form
  initialStorageId?: string | null;
}>();

const emit = defineEmits<{
  (e: 'update:showModal', value: boolean): void;
}>();

const thingStore = useThingStore();
const storageStore = useStorageStore();
const tagStore = useTagStore();

const { storagesAll, storagesById, storageTree: storageOptions } = storeToRefs(storageStore);
const { tags } = storeToRefs(tagStore);

const message = useMessage();
const dialog = useDialog();

const modalWidth = ref('90%');

const inputNameRef = ref<InputInst | null>(null)

// The modal is mounted already open, which skips its enter transition and the events that
// come with it, so the field itself appearing is the cue to focus it
watch(inputNameRef, (input) => input?.focus(), { flush: 'post' });

const { isPhone, fitWidth } = useViewport();
const maxCanvasWidth = fitWidth(400);
const maxCanvasHeight = computed(() => isPhone.value ? 260 : 400);

const canvasDimensions = computed(() => calculateCanvasDimensions(drawnContainer(previewStorage.value, storagesAll.value as IStorage[]), maxCanvasWidth.value, maxCanvasHeight.value));

const canvasWidth = computed(() => canvasDimensions.value.width);
const canvasHeight = computed(() => canvasDimensions.value.height);;

const formRef = ref<FormInst | null>(null)

const formValue = ref<IThingForm>({
  name: '',
  stock: 1,
  description: '',
  tags: [],
  storages: []
});

const newLocation = ref<string | null>(null);

// Rename modal state
const showRenameModal = ref(false);
const storageToRename = ref<IStorage | null>(null);
const suggestedName = ref('');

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
  formValue.value.storages?.splice(index, 1);
};

const getStoragePath = (storageId: string): string => {
  const storage = storagesById.value.get(storageId);
  return storage ? getStoragePathNames(storage, storagesById.value).join(' → ') : 'Unknown';
};

const previewStorage = computed(() => {
  return (storagesAll.value as IStorage[]).find(s => s.id === newLocation.value) || null;
});

const hydratedCabinet = computed(() => hydrateCabinet(previewStorage.value, storagesAll.value as IStorage[]));
const hydratedOrganizer = computed(() => hydrateOrganizer(previewStorage.value, storagesAll.value as IStorage[]));

const selectedDrawerId = computed(() => getSelectedDrawerId(previewStorage.value));
const selectedSlotId = computed(() => getSelectedSlotId(previewStorage.value));

onMounted(() => {
  updateModalWidth()

  window.addEventListener('resize', updateModalWidth)
})

onBeforeUnmount(() => {
  window.removeEventListener('resize', updateModalWidth)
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

const handleTagUpdate = (_tagsValue: string[], tags: ILocalTag[]) => {
  const tag = tags[tags.length - 1];
  const removedTag = selectedTags.value.find(tag => !tags.includes(tag));

  if(removedTag) {
    formValue.value.tags = formValue.value.tags.filter(tag => tag !== removedTag.value);
    createdTags.value = createdTags.value.filter(lt => lt.label !== removedTag.label); //Remove from local if created and removed after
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

const handleSelected = (id: string) => {
  newLocation.value = id;
};

const handleDblSelected = (id: string) => {
  newLocation.value = id;
  addLocation();
};

const createTagLocal = (tag: ILocalTag) => {
  formValue.value.tags.push(tag.value);
  createdTags.value.push(tag);
};

const renameQueue = ref<IStorage[]>([]);
const pendingAction = ref<'close' | 'reset' | 'clone' | null>(null);

const processRenameQueue = () => {
  if (renameQueue.value.length === 0) {
    if (!showRenameModal.value) {
        // Queue finished. Execute pending action.
        if (pendingAction.value === 'close') {
            closeModal();
            clearModal();
        } else if (pendingAction.value === 'reset') {
            clearModal();
        } else if (pendingAction.value === 'clone') {
             formValue.value.storages = [];
        }
        pendingAction.value = null;
    }
    return;
  }
  
  const nextStorage = renameQueue.value.shift();
  if (nextStorage) {
    storageToRename.value = nextStorage;
    suggestedName.value = formValue.value.name;
    showRenameModal.value = true;
  }
};

watch(showRenameModal, (isOpen) => {
  if (!isOpen) {
    processRenameQueue();
  }
});

const loadingAction = ref<string | null>(null);

// Create a new thing
const createThing = async (e: Event, action: 'close' | 'reset' | 'clone' = 'close') => {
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

  const thing: ICreateThing = {
    name: formValue.value.name,
    stock: formValue.value.stock,
    description: formValue.value.description,
    createdTags: createdTags.value,
    tags: selectedTags.value.filter(selTag => selTag.value != selTag.label),
    storages: formValue.value.storages || []
  }

  loadingAction.value = action;
  
  // Pre-calculate candidates for renaming (before saving to avoid race condition)
  let candidateStoragesForRename: IStorage[] = [];
  if (formValue.value.storages && formValue.value.storages.length > 0) {
    candidateStoragesForRename = formValue.value.storages
      .map(storageId => (storagesAll.value as IStorage[]).find(store => store.id === storageId))
      .filter(s => s && (s.type === 'drawer' || s.type === 'slot') && (!s.things || s.things.length === 0)) as IStorage[];
  }

  try {
    await thingStore.createThing(thing);
    message.success('Thing created successfully');

    // Use queue
    if (candidateStoragesForRename.length > 0) {
      renameQueue.value = candidateStoragesForRename;
      processRenameQueue();
    }

    if (candidateStoragesForRename.length === 0) {
        if (action === 'close') {
            closeModal();
            clearModal();
        } else if (action === 'reset') {
            clearModal();
        } else {
            formValue.value.storages = [];
        }
    } else {
        // If there are renames, we need to handle the "after action"
        // But the modal stays open for rename.
        // We can store the intended action to execute after queue is empty?
        // Or for now, just keep simple: if renames happen, user handles them.
        // UpdateThingModal closes getting closed.
        // CreateThingModal has 3 actions.
        // If 'close', we want to close AFTER renames.
        // If 'reset', we want to reset AFTER renames.
        
        // Let's hook into the processQueue empty check.
        pendingAction.value = action;
    }
  } catch {
    message.error('There was an error creating the thing.');
  } finally {
    loadingAction.value = null;
  }
};

// Enter in the name saves and starts the next thing; Cmd/Ctrl+Enter saves and closes from
// any field. A second press while the first is still saving would create it twice.
let savingFromKeyboard = false;
const saveFromKeyboard = async (e: KeyboardEvent, action: 'close' | 'reset') => {
  e.preventDefault();
  e.stopPropagation();
  if (e.repeat || savingFromKeyboard || loadingAction.value) return;

  savingFromKeyboard = true;
  try {
    await createThing(e, action);
  } catch {
    // Failed validation, already reported on the form
  } finally {
    savingFromKeyboard = false;
  }
};

const handleNameEnter = (e: KeyboardEvent) => {
  if (e.isComposing || e.ctrlKey || e.metaKey) return;
  saveFromKeyboard(e, 'reset');
};

const handleKeydown = (e: KeyboardEvent) => {
  if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) saveFromKeyboard(e, 'close');
};

const handleNavigate = (id: string) => {
  newLocation.value = id;
};

const closeModal = (value: boolean = false) => {
  show.value = value;
}

const clearModal = () => {
  formValue.value = {
    name: '',
    stock: 1,
    description: '',
    tags: [],
    storages: props.initialStorageId ? [props.initialStorageId] : []
  };
  dbTags.value = [];
  createdTags.value = [];
  selectedTags.value = [];
  inputNameRef.value?.focus();
}

const populateFromClone = () => {
  if (!props.cloneFrom) return;

  const thing = props.cloneFrom;
  
  formValue.value.name = thing.name + ' (Clone)';
  formValue.value.stock = thing.stock;
  formValue.value.description = thing.description || '';
  
  if(thing.storages && thing.storages.length > 0) {
    formValue.value.storages = thing.storages.map(getStorageId).filter((id): id is string => !!id);
    newLocation.value = formValue.value.storages[0] || null;
  }
  // Clone tags
  if (thing.tags) {
    // Populate formValue.tags (IDs)
    formValue.value.tags = thing.tags.map(t => t.id);
    
    // Populate selectedTags (ILocalTag objects) for the select component to work correctly
    selectedTags.value = thing.tags.map(t => ({
      label: t.name,
      value: t.id
    }));
  }
}

watch(show, (newVal) => {
  if (newVal) {
    if (props.cloneFrom) {
       populateFromClone();
    } else {
       clearModal();
       formValue.value.name = props.initialName || '';
       newLocation.value = props.initialStorageId || null;
    }
  }
}, { immediate: true });

watch(tags, (newTags) => {
  dbTags.value = newTags.map(tag => ({
    label: tag.name,
    value: tag.id
  }));

  // Check if any created tags are now in dbTags (meaning they were successfully created)
  if (createdTags.value.length > 0) {
    const remainingCreatedTags: ILocalTag[] = [];
    
    createdTags.value.forEach(createdTag => {
      const dbTag = dbTags.value.find(t => t.label.toLowerCase() === createdTag.label.toLowerCase());
      console.log('createdTag', createdTag);
      console.log('dbTag', dbTag);
      if (dbTag) {
        // Tag now exists in DB! Swap it in selectedTags and formValue
        
        // 1. Replace in formValue.tags (remove name, add ID)
        formValue.value.tags = formValue.value.tags.map(val => val === createdTag.value ? dbTag.value : val);
        
        // 2. Replace in selectedTags
        const selIndex = selectedTags.value.findIndex(t => t.value === createdTag.value && t.label === createdTag.label);
        if (selIndex !== -1) {
          selectedTags.value[selIndex] = dbTag;
        }
      } else {
        remainingCreatedTags.push(createdTag);
      }
    });

    createdTags.value = remainingCreatedTags;
  }
}, { immediate: true });

</script>

<style scoped lang="sass">
.create-thing
  display: grid
  grid-template-columns: 1fr auto
  gap: 32px
  margin-bottom: 48px

.create-thing-locations
  display: flex
  flex-direction: column
  width: 100%
  gap: 8px

.create-thing-locations-chips
  display: flex
  flex-wrap: wrap
  gap: 8px

.create-thing-canvas-wrapper
  display: flex
  align-items: center
  gap: 8px
  align-self: center

.create-thing-canvas
  display: flex
  justify-content: center
  align-items: center
  align-self: center

.create-thing-canvas-empty
  width: 100%
  height: 100%
  display: flex
  justify-content: center
  align-items: center
  background-color: rgba(255, 255, 255, 0.05)

@media (max-width: 767px)
  .create-thing
    grid-template-columns: minmax(0, 1fr)
    gap: 8px
    margin-bottom: 16px

  .create-thing-canvas-wrapper
    justify-content: center
</style>
