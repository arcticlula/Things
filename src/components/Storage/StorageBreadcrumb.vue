<template>
  <n-breadcrumb separator=">" v-if="storageId">
    <n-breadcrumb-item v-for="bc in breadcrumbs" :key="bc.id" :class="{'breadcrumb-selected': (bc.id === storageId)}" @click="goToStorage(bc.id)" clickable>
      {{ bc.name }}
    </n-breadcrumb-item>
  </n-breadcrumb>
  <span class="breadcrumb-no-storage" v-else>No Storage Assigned</span>
</template>

<script setup lang="ts">
import { storeToRefs } from 'pinia';
import { computed } from 'vue';

import { useStorageStore } from '../../stores/storage';
import { getStoragePath } from '../../utils/storage.utils';
import router from '../../router';


const props = defineProps<{
    readonly?: boolean;
    id?: string;
}>();

const storageStore = useStorageStore();
const { storageId: stgId, storagesById } = storeToRefs(storageStore);

const breadcrumbs = computed(() => getStoragePath(storagesById.value.get(storageId.value || ''), storagesById.value));

const storageId = computed({
  get() {
    return props.id || stgId.value;
  },
  set(newValue) {
    stgId.value = newValue;
  }
})

const goToStorage = (id: string) => {
  if (props.readonly) {
    navigateToStorage(id);
    return;
  }
  storageId.value = id;
}

const navigateToStorage = (id: string) => {
  router.push({ name: 'home', params: { view: 'storages' }, query: { sid: id } });
}

</script>
<style scoped lang="sass">
:deep(.n-breadcrumb-item:last-child .n-breadcrumb-item__link)
    color: var(--n-item-text-color)
    cursor: pointer

.breadcrumb-selected :deep(.n-breadcrumb-item__link)
    color: var(--n-item-text-color-active) !important

.breadcrumb-no-storage
    display: inline-flex
    align-items: center
    box-sizing: border-box
    padding: 4px
    color: rgba(255, 255, 255, 0.52)
    height: 25.5px
</style>
  