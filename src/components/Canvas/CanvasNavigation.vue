<template>
  <div class="canvas-navigation-wrapper">
    <n-button circle secondary type="primary" :disabled="!previousStorage" @click="handleNavigate('prev')">
      <template #icon><n-icon :component="ChevronBack" /></template>
    </n-button>
    
    <div class="canvas-navigation-content">
      <slot></slot>
    </div>

    <n-button circle secondary type="primary" :disabled="!nextStorage" @click="handleNavigate('next')">
      <template #icon><n-icon :component="ChevronForward" /></template>
    </n-button>
  </div>
</template>

<script setup lang="ts">
import { ChevronBack, ChevronForward } from '@vicons/ionicons5';
import { computed } from 'vue';
import { IStorage } from '../../models/storage.model';
import { compareStorages, hydrateCabinet, hydrateOrganizer } from '../../utils/storage.utils';

const props = defineProps<{
  storageId: string | null;
  allStorages: IStorage[];
}>();

const emit = defineEmits<{
  (e: 'navigate', id: string): void;
}>();

const visualizedStorage = computed(() => {
  if (!props.storageId) return null;

  const storage = props.allStorages.find(s => s.id === props.storageId);
  if (!storage) return null;

  // If it's a box, cabinet, or organizer, checking the type is enough (roots or boxes)
  if (storage.type === 'box' || storage.type === 'cabinet' || storage.type === 'organizer') {
    return storage;
  }
  // If it's a drawer (child of cabinet), return the parent Cabinet (hydrated)
  if (storage.type === 'drawer') {
     return hydrateCabinet(storage, props.allStorages);
  }
  // If it's a slot (child of organizer), return the parent Organizer (hydrated)
  if (storage.type === 'slot') {
     return hydrateOrganizer(storage, props.allStorages);
  }
  return null;
});

const siblingStorages = computed(() => {
  const vStorage = visualizedStorage.value as IStorage | null;
  if (!vStorage) return [];
  
  // Determine parent ID of the current visualized storage
  let parentId: string | null = null;
  
  if (vStorage.parent && typeof vStorage.parent === 'object') {
     parentId = vStorage.parent.id;
  } else if (vStorage.parent) {
     parentId = vStorage.parent as unknown as string;
  }

  const siblings = props.allStorages.filter(s => {
    let sParentId: string | null = null;
    if (s.parent && typeof s.parent === 'object') {
        sParentId = s.parent.id;
    } else if (s.parent) {
        sParentId = s.parent as unknown as string;
    }

    // Compare parents
    return sParentId === parentId;
  });

  return siblings.sort(compareStorages);
});

const currentIndex = computed(() => {
  if (!visualizedStorage.value || siblingStorages.value.length === 0) return -1;
  return siblingStorages.value.findIndex(s => s.id === visualizedStorage.value!.id);
});

const previousStorage = computed(() => {
  if (currentIndex.value <= 0) return null;
  return siblingStorages.value[currentIndex.value - 1];
});

const nextStorage = computed(() => {
  if (currentIndex.value === -1 || currentIndex.value >= siblingStorages.value.length - 1) return null;
  return siblingStorages.value[currentIndex.value + 1];
});

const handleNavigate = (direction: 'prev' | 'next') => {
  const target = direction === 'prev' ? previousStorage.value : nextStorage.value;
  if (target) {
    emit('navigate', target.id);
  }
};
</script>

<style scoped lang="sass">
.canvas-navigation-wrapper
  display: flex
  align-items: center
  gap: 8px
  justify-content: center

.canvas-navigation-content
  display: flex
  justify-content: center
  align-items: center
</style>
