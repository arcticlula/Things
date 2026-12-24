<template>
  <n-data-table
    v-model:checked-row-keys="checkedRowKeys"
    :single-line="false"
    :row-key="rowKey"
    :columns="columns"
    :data="sortedThings"
    max-height="50vh"
    virtual-scroll
    :row-class-name="rowClassName"
    :row-props="rowProps"
    @update:checked-row-keys="handleSelection"
    @scroll="handleScroll"
  />
</template>

<script setup lang="ts">
import { NTag, type DataTableColumns } from 'naive-ui';
import { storeToRefs } from 'pinia';
import { h, onMounted, ref, watch, computed } from 'vue';
import { useRoute, useRouter } from 'vue-router';

import { IThing } from '../../models/thing.model';
import { useThingStore } from '../../stores/thing';
import { getTagColorHelper } from '../../utils/tag.utils';

const thingStore = useThingStore();
const { thingId, things, hasMoreThings } = storeToRefs(thingStore);
const router = useRouter();
const route = useRoute();

const checkedRowKeys = ref([] as string[]);
const isLoadingMore = ref(false);

const handleScroll = (e: Event) => {
  const target = e.target as HTMLElement;
  const scrollTop = target.scrollTop;
  const scrollHeight = target.scrollHeight;
  const clientHeight = target.clientHeight;
  
  // Check if scrolled near bottom (within 50px)
  if (scrollHeight - scrollTop - clientHeight < 50 && hasMoreThings.value && !isLoadingMore.value) {
    loadMore();
  }
};

const loadMore = async () => {
  if (isLoadingMore.value || !hasMoreThings.value) return;
  
  isLoadingMore.value = true;
  await thingStore.loadMore();
  isLoadingMore.value = false;
};

const columns: DataTableColumns<IThing> = [
  {
    type: 'selection',
    multiple: false,
  },
  {
    title: 'Name',
    key: 'name'
  },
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
]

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

const sortedThings = computed(() => {
  return [...things.value].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }));
});

watch(sortedThings, async () => {
  if(sortedThings.value.length > 0) {
    const currentSelectionExists = sortedThings.value.some((thing: IThing) => thing.id === thingId.value);
    if (!thingId.value || thingId.value === 'xixi' || !currentSelectionExists) {
      selectThing(sortedThings.value[0].id);
    }
  }
})

</script>

<style scoped lang="sass">
  :deep(.selected-row td)
    background-color: #243534

  :deep(.selected-row:hover td)
    background-color: #243534 !important
</style>