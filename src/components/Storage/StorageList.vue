<template>
  <div v-if="storagesAllPending" class="skeleton-container">
    <div class="skeleton-header">
      <n-skeleton box size="large" />
    </div>
      <div v-for="n in 8" :key="n" class="skeleton-row">
         <div class="skeleton-col-selection">
            <n-skeleton circle height="16px" />
         </div>
         <div class="skeleton-col-content">
            <n-skeleton text :style="{ width: Math.random() * 40 + 30 + '%' }" />
         </div>
      </div>
  </div>
  <n-data-table
    v-else
    :checked-row-keys="checkedRowKeys"
    :row-key="rowKey"
    :columns="columns"
    :data="sortedContainers"
    :expanded-row-keys="expandedKeys"
    @update:expanded-row-keys="onExpandedChange"
    :max-height="isStacked ? '40vh' : '65vh'"
    children-key="drawers"
    :row-class-name="rowClassName"
    :row-props="rowProps"
    @update:checked-row-keys="handleSelection"
  />
</template>

<script setup lang="ts">
import { ref, watch, computed, nextTick } from 'vue';
import { storeToRefs } from 'pinia';

import { useViewport } from '../../composables/useViewport';
import { IStorage } from '../../models/storage.model';
import { useStorageStore } from '../../stores/storage';
import { getStoragePath, getStoragePathNames, StorageTreeNode } from '../../utils/storage.utils';

const emit = defineEmits<{
  (e: 'pick', id: string): void;
}>();

const { isStacked } = useViewport();

const storageStore = useStorageStore();
const { storageId, storage, storages, storagesAll, storagesById, storageTree, storagesAllPending, isStorageSearchActive: isSearchActive } = storeToRefs(storageStore);

// The table reads a row's children from `drawers`
const toRows = (nodes: readonly StorageTreeNode[]): IStorage[] =>
  nodes.map(node => ({
    ...node,
    id: node.id,
    drawers: node.children ? toRows(node.children) : undefined
  } as unknown as IStorage));

const sortedContainers = computed(() => {
  if (isSearchActive.value) {
    // Flat list for search results — includes nested items, kept in the order the
    // search ranked them rather than re-sorted by name
    return (storages.value as IStorage[]).map(s => ({
      ...s,
      id: s.id,
      drawers: undefined
    } as unknown as IStorage));
  }
  return toRows(storageTree.value);
});

// A search can match on an ancestor's name, so a result shows where it actually sits
const searchPaths = computed(() => {
  if (!isSearchActive.value || !storagesAll.value) return new Map<string, string>();

  const byId = new Map((storagesAll.value as IStorage[]).map(s => [s.id, s]));
  return new Map((storages.value as IStorage[]).map(s => [s.id, getStoragePathNames(s, byId).join(' / ')]));
});

const columns = computed(() => [
  {
    type: 'selection',
    multiple: false
  },
  {
    title: 'Name',
    key: 'name',
    render: (row: IStorage) => {
      if (isSearchActive.value) return searchPaths.value.get(row.id) || row.name;
      return row.name;
    }
  }
]);

const rowKey = (row: IStorage) => row.id || 'unknown'; 
const checkedRowKeys = computed(() => storageId.value ? [storageId.value] : []);
const expandedKeys = ref([] as string[]);

const rowClassName = (row: IStorage) => {
  return row.id === storageId.value ? 'selected-row' : '';
};

const rowProps = (row: IStorage) => {
  return {
    onClick: () => handleRowClick(row),
    style: { cursor: 'pointer' }
  };
};

const onExpandedChange = (keys: string[]) => {
  expandedKeys.value = keys;
};

const handleRowClick = (row: IStorage) => {
  if (!row.id) return;
  selectStorage(row.id);
  emit('pick', row.id);
}

const handleSelection = (ids: string[]) => {
  if (ids && ids.length > 0) storageId.value = ids[0];
}

const selectStorage = (id: string) => {
  storageId.value = id;
}

const scrollToSelected = async () => {
  await nextTick();
  const row = document.querySelector<HTMLElement>('.selected-row');
  const list = row?.closest<HTMLElement>('.n-scrollbar-container');
  if (!row || !list) return;

  // Only the list: scrollIntoView moves the page as well, and with it the details
  const offset = row.getBoundingClientRect().top - list.getBoundingClientRect().top;
  list.scrollTop += offset - (list.clientHeight - row.offsetHeight) / 2;
}

const ancestorIds = computed(() => getStoragePath(storage.value, storagesById.value).slice(0, -1).map(({ id }) => id));

// Opens the list down to the selected storage, and again if a swap or a move puts it elsewhere
// Also once loading ends, since until then there are no rows to scroll to
watch(() => [storagesAllPending.value, storageId.value, ...ancestorIds.value].join(), () => {
  if (!ancestorIds.value.every(id => expandedKeys.value.includes(id))) expandedKeys.value = ancestorIds.value;
  scrollToSelected();
}, { immediate: true });

watch(sortedContainers, async (newContainers) => {
  if(newContainers && newContainers.length > 0) {
     // Nothing selected yet, or what was selected has been deleted
     if (!storageId.value || !storagesById.value.has(storageId.value)) {
        selectStorage(newContainers[0].id);
     }
  }
}, { immediate: true });
</script>

<style scoped lang="sass">
  // Still scrolls, and the row cut off at the bottom shows that there is more
  :deep(.n-scrollbar-rail)
    display: none

  :deep(.selected-row td)
    background-color: #243534

  :deep(.selected-row:hover td)
    background-color: #243534 !important

  .skeleton-container
    padding: 8px

  .skeleton-header
    margin-bottom: 12px
  
  .skeleton-row
    display: flex
    align-items: center
    padding: 12px 0
    border-bottom: 1px solid rgba(255, 255, 255, 0.09) // Matches subtle darker border if any, or just spacing

  .skeleton-col-selection
    width: 40px
    display: flex
    justify-content: center
    margin-right: 12px

  .skeleton-col-content
    flex: 1
</style>