<template>
  <n-data-table
    v-model:checked-row-keys="checkedRowKeys"
    :single-line="false"
    :row-key="rowKey"
    :columns="columns"
    :data="things"
    :loading="isSearchPending"
    max-height="50vh"
    virtual-scroll
    :row-class-name="rowClassName"
    :row-props="rowProps"
    @update:checked-row-keys="handleSelection"
    @scroll="handleScroll"
  >
    <template #empty>
      <n-empty v-if="isSearching && !isSearchPending" description="Nothing matches this search">
        <template #extra>
          <n-button v-if="searchTerm.trim()" size="small" secondary type="info" @click="emit('create', searchTerm.trim())">
            Create "{{ searchTerm.trim() }}"
          </n-button>
        </template>
      </n-empty>
      <n-empty v-else-if="!isSearchPending" description="No things here" />
      <span v-else></span>
    </template>
  </n-data-table>
</template>

<script setup lang="ts">
import { NTag, type DataTableColumns } from 'naive-ui';
import { storeToRefs } from 'pinia';
import { computed, h, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';

import { IThing } from '../../models/thing.model';
import { IStorage } from '../../models/storage.model';
import { useStorageStore } from '../../stores/storage';
import { useThingStore } from '../../stores/thing';
import { getTagColorHelper } from '../../utils/tag.utils';
import { getThingLocations } from '../../utils/thing.utils';

const props = defineProps<{
  hideLocation?: boolean;
}>();

const emit = defineEmits<{
  (e: 'create', name: string): void;
}>();

const thingStore = useThingStore();
const { thingId, things, searchTerm, isSearching, isSearchPending, hasMoreThings } = storeToRefs(thingStore);
const { storagesById } = storeToRefs(useStorageStore());
const router = useRouter();
const route = useRoute();

const checkedRowKeys = ref([] as string[]);

const handleScroll = (e: Event) => {
  const target = e.target as HTMLElement;
  const scrollTop = target.scrollTop;
  const scrollHeight = target.scrollHeight;
  const clientHeight = target.clientHeight;
  
  // Check if scrolled near bottom (within 50px)
  if (scrollHeight - scrollTop - clientHeight < 50 && hasMoreThings.value) {
    thingStore.loadAllThings();
  }
};

const locationColumn: DataTableColumns<IThing>[number] = {
  title: 'Location',
  key: 'location',
  ellipsis: { tooltip: true },
  render(row: IThing) {
    const [first, ...others] = getThingLocations(row, storagesById.value as Map<string, IStorage>);
    if (!first) return '';
    return others.length > 0 ? `${first} (+${others.length})` : first;
  }
};

const columns = computed<DataTableColumns<IThing>>(() => [
  {
    type: 'selection',
    multiple: false,
  },
  {
    title: 'Name',
    key: 'name'
  },
  ...(props.hideLocation ? [] : [locationColumn]),
  {
    title: 'Tags',
    key: 'tags',
    ellipsis: true,
    render(row: IThing) {
      const tags = row.tags?.map((tag) => {
        return h(NTag,
          {
            style: {
              marginRight: '6px',
              cursor: 'pointer'
            },
            color: getTagColorHelper(tag),
            bordered: false,
            size: 'small',
            onClick: (e: MouseEvent) => {
              e.stopPropagation();
              router.push({ query: { ...route.query, tag: tag.name, exact: 'true' } });
            }
          },
          {
            default: () => tag.name
          }
        )
      })
      return tags
    }
  }
]);

onMounted(() => {
  if(things.value.length > 0) selectThing(things.value[0].id);
})

const rowKey = (row: IThing) => row.id; 

const rowClassName = (row: IThing) => {
  return row.id === thingId.value ? 'selected-row' : '';
};

const rowProps = (rowData: IThing) => {
  return {
    onClick: () => handleRowClick(rowData),
    style: { cursor: 'pointer' }
  };
};

const handleRowClick = (row: IThing) => {
  selectThing(row.id);
}

const handleSelection = (ids: string[]) => {
  thingId.value = ids[0];
}

const setRowChecked = (id: string) => {
  checkedRowKeys.value = [id] as string[];
}

const selectThing = (id: string) => {
  setRowChecked(id);
  handleSelection(checkedRowKeys.value);
}

watch(things, () => {
  if (things.value.length === 0) return;

  const currentSelectionExists = things.value.some((thing: IThing) => thing.id === thingId.value);
  if (!currentSelectionExists) selectThing(things.value[0].id);
});

// A new search shows its best match straight away, location and all, without a click
watch([searchTerm, isSearchPending], () => {
  if (searchTerm.value.trim() && !isSearchPending.value && things.value.length > 0) selectThing(things.value[0].id);
});

</script>

<style scoped lang="sass">
  :deep(.selected-row td)
    background-color: #243534

  :deep(.selected-row:hover td)
    background-color: #243534 !important
</style>