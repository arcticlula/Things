<template>
  <n-data-table
    :checked-row-keys="checkedRowKeys"
    :single-line="false"
    :row-key="rowKey"
    :columns="columns"
    :data="things"
    :loading="isSearchPending"
    :max-height="isStacked ? '40vh' : '58vh'"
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
import { computed, h, nextTick, onMounted, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';

import { useViewport } from '../../composables/useViewport';
import { IThing } from '../../models/thing.model';
import { IStorage } from '../../models/storage.model';
import { useStorageStore } from '../../stores/storage';
import { useThingStore } from '../../stores/thing';
import { getTagColorHelper } from '../../utils/tag.utils';
import { getThingLocations, LOCATION_SEPARATOR } from '../../utils/thing.utils';

const props = defineProps<{
  hideLocation?: boolean;
}>();

const emit = defineEmits<{
  (e: 'create', name: string): void;
  (e: 'pick', id: string): void;
}>();

const thingStore = useThingStore();
const { thingId, things, searchTerm, isSearching, isSearchPending, hasMoreThings } = storeToRefs(thingStore);
const { storagesById } = storeToRefs(useStorageStore());
const router = useRouter();
const route = useRoute();

const { isStacked, isPhone } = useViewport();

const checkedRowKeys = computed(() => [thingId.value]);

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

// On its own line under the name rather than in a column, where a path rarely fits. The
// drawer comes before the cabinet it is in, so what gets cut off is the less useful end.
const renderLocation = (row: IThing) => {
  const [first, ...others] = getThingLocations(row, storagesById.value as Map<string, IStorage>);
  if (!first) return 'Unassigned';

  const [place, ...containers] = first.split(LOCATION_SEPARATOR).reverse();
  return [place, ...containers].join(' in ') + (others.length > 0 ? ` (+${others.length} more)` : '');
};

const selectionColumn: DataTableColumns<IThing>[number] = {
  type: 'selection',
  multiple: false
};

const tagsColumn: DataTableColumns<IThing>[number] = {
  title: 'Tags',
  key: 'tags',
  width: 130,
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
};

const columns = computed<DataTableColumns<IThing>>(() => [
  // On a phone the whole row is the target, and the highlight already shows the selection
  ...(isPhone.value ? [] : [selectionColumn]),
  {
    title: props.hideLocation ? 'Name' : 'Name and location',
    key: 'name',
    render: (row: IThing) => h('div', [
      h('div', row.name),
      props.hideLocation ? null : h('div', { class: 'location-line' }, renderLocation(row))
    ])
  },
  {
    title: 'Qty',
    key: 'stock',
    width: 64,
    align: 'right'
  },
  // Tags are in the details below as well
  ...(isPhone.value ? [] : [tagsColumn])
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
  emit('pick', row.id);
}

const handleSelection = (ids: string[]) => {
  thingId.value = ids[0];
}

const selectThing = (id: string) => {
  thingId.value = id;
}

// Keeps up with the arrow keys, which can walk the selection out of view
watch(thingId, async () => {
  if (isStacked.value) return;
  await nextTick();
  document.querySelector('.selected-row')?.scrollIntoView({ block: 'nearest' });
});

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

  :deep(.location-line)
    font-size: 12px
    color: rgba(255, 255, 255, 0.55)
</style>
