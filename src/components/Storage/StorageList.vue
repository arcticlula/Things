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
    v-model:checked-row-keys="checkedRowKeys"
    :row-key="rowKey"
    :columns="columns"
    :data="sortedContainers"
    :expanded-row-keys="expandedKeys"
    @update:expanded-row-keys="onExpandedChange"
    max-height="65vh" 
    children-key="drawers"
    :row-class-name="rowClassName"
    :row-props="rowProps"
    @update:checked-row-keys="handleSelection"
  />
</template>

<script setup lang="ts">
import { ref, watch, computed, nextTick } from 'vue';
import { storeToRefs } from 'pinia';

import { IStorage } from '../../models/storage.model';
import { useStorageStore } from '../../stores/storage';
import { compareStorages, getStoragePathNames } from '../../utils/storage.utils';

const storageStore = useStorageStore();
const { storageId, storage, storagePending, storages, storagesAll, storagesAllPending, isStorageSearchActive: isSearchActive } = storeToRefs(storageStore);

const buildTree = (parentId: string | undefined = undefined): IStorage[] => {
  if (!storagesAll.value) return [];

  // Find children for this parent
  const children = (storagesAll.value as IStorage[]).filter(s => {
    if (!s.parent) return parentId === undefined;
    return s.parent.id === parentId;
  });

  children.sort(compareStorages);

  return children.map(child => {
    const grandChildren = buildTree(child.id);
    return {
      ...child,
      id: child.id,
      drawers: grandChildren.length > 0 ? grandChildren : undefined
    } as unknown as IStorage;
  });
};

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
  return buildTree(undefined);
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
const checkedRowKeys = ref([] as string[]);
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
  if (row.id) selectStorage(row.id);
}

const handleSelection = (ids: string[]) => {
  if (ids && ids.length > 0) storageId.value = ids[0];
}

const setRowChecked = (id: string | null) => {
  checkedRowKeys.value = [id || ''] as string[];
}

const selectStorage = (id: string) => {
  setRowChecked(id)
  handleSelection(checkedRowKeys.value);
}

const scrollToSelected = async () => {
  await nextTick();
  const el = document.querySelector('.selected-row');
  if (el) {
    el.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }
}

watch(storageId, async () => {
  setRowChecked(storageId.value)
  scrollToSelected();
});

watch(storagePending, async (pending) => {
  if(!pending && storage.value) {
    if(storage.value?.type === 'drawer' || storage.value?.type === 'slot') {
      const parentKey = storage.value.parent.id;

      if (!expandedKeys.value.includes(parentKey)) {
        expandedKeys.value = [parentKey];
        scrollToSelected();
      } else {
        scrollToSelected();
      }
    }
  }
});

watch(sortedContainers, async (newContainers) => {
  if(newContainers && newContainers.length > 0) {
     if (!storageId.value) {
        selectStorage(newContainers[0].id);
     }
  }
}, { immediate: true });
</script>

<style scoped lang="sass">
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