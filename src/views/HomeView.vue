<template>
  <header class="home-header">
    <n-gradient-text :size="24" type="success">
      Things
    </n-gradient-text>
    <div class="home-header-actions">
      <n-button size="small" strong secondary type="info" @click="router.push('/unassigned')">
        <template #icon><n-icon :component="ListSharp"></n-icon></template>
        {{ isPhone ? 'Unassigned' : 'List Unassigned' }}
      </n-button>
      <n-button size="small" strong secondary type="success" @click="router.push('/tags')">
        <template #icon><n-icon :component="PricetagsOutline"></n-icon></template>
        {{ isPhone ? 'Tags' : 'Manage Tags' }}
      </n-button>
      <n-text v-if="!isPhone" class="user-display">{{ userStore.displayName }}</n-text>
      <div class="user-avatar" v-if="userStore.user?.photoURL">
        <n-avatar :src="userStore.user.photoURL" round size="small" />
      </div>
      <n-button secondary circle size="small" title="Sign out" aria-label="Sign out" @click="handleSignOut">
        <template #icon><n-icon :component="LogOutOutline"></n-icon></template>
      </n-button>
    </div>
  </header>
  <div class="search-things">
    <div class="search-bar">
      <n-radio-group :value="searchType" class="search-type" aria-label="What to search" @update:value="selectSearchType">
        <n-radio-button value="things">Things</n-radio-button>
        <n-radio-button value="storages">Storages</n-radio-button>
      </n-radio-group>
      <n-input
        ref="searchInputRef"
        v-model:value="searchValue"
        class="search-input"
        type="text"
        :placeholder="searchPlaceholder"
        clearable
        @focus="prepareSearch"
        @keyup.enter="searchNow"
        @keydown.down.prevent="moveSelection(1)"
        @keydown.up.prevent="moveSelection(-1)"
      >
        <template #prefix><n-icon :component="SearchOutline" /></template>
      </n-input>
      <div class="action-buttons">
        <n-button strong type="primary" title="Shortcut: n" @click="openCreateThingModal()">Create Thing</n-button>
        <n-button strong secondary type="info" @click="openCreateStorageModal()">Create Storage</n-button>
        <n-button strong secondary @click="showSwapManagerModal = true">Swap</n-button>
      </div>
    </div>
    <!-- Tag and Group Filter Chips -->
    <n-space v-if="selectedTagFilter || selectedGroupFilter" style="margin-top: 8px">
      <n-tag 
        v-if="selectedGroupFilter"
        :bordered="false" 
        :type="filterMode === 'group' ? 'info' : 'default'"
        :color="filterMode === 'group' ? getTagColorHelper(selectedGroupFilter) : undefined"
        @click="toggleFilterMode"
        style="cursor: pointer"
      >
        {{ selectedGroupFilter.name }}
      </n-tag>
      <n-tag 
        v-if="selectedTagFilter"
        :bordered="false" 
        :type="filterMode === 'tag' ? 'info' : 'default'" 
        closable 
        @close="clearTagFilter"
        @click="toggleFilterMode"
        style="cursor: pointer"
      >
        {{ selectedTagFilter }}
      </n-tag>
    </n-space>
    <div class="search-things-tabs">
      <ThingsView v-if="searchType === 'things'" />
      <StoragesView v-else />
    </div>
  </div>

  <CreateThingModal v-if="showCreateThingModal" v-model:showModal="showCreateThingModal"></CreateThingModal>
  <CreateStorageModal v-if="showCreateStorageModal" v-model:showModal="showCreateStorageModal"></CreateStorageModal>
  <SwapManagerModal v-if="showSwapManagerModal" v-model:showModal="showSwapManagerModal"></SwapManagerModal>
</template>

<script lang="ts" setup>
import { ListSharp, LogOutOutline, PricetagsOutline, SearchOutline } from '@vicons/ionicons5';
import { useMessage, type InputInst } from "naive-ui";
import { storeToRefs } from 'pinia';
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { LocationQueryRaw, useRoute, useRouter } from 'vue-router';

import SwapManagerModal from "../components/Storage/Modal/SwapManagerModal.vue";
import StoragesView from "../views/StoragesView.vue";
import ThingsView from "../views/ThingsView.vue";

import { useViewport } from '../composables/useViewport';
import { useStorageStore } from '../stores/storage';
import { useThingStore } from '../stores/thing';
import { useUserStore } from '../stores/user';
import { useTagStore } from '../stores/tag';
import { getTagColorHelper } from '../utils/tag.utils';
import { debounce } from '../utils/function.utils';
import { ITagGroup } from '../models/tag.model';
import { IThing } from '../models/thing.model';
import tagService from '../services/tag.service';

const thingStore = useThingStore();
const storageStore = useStorageStore();
const userStore = useUserStore();
const tagStore = useTagStore();

const { thingId, things } = storeToRefs(thingStore);
const { isPhone } = useViewport();
const { storageId } = storeToRefs(storageStore);
const { tags } = storeToRefs(tagStore);
const { userId } = storeToRefs(userStore);

const message = useMessage();
const route = useRoute();
const router = useRouter();

// State variables
const showCreateThingModal = ref(false);
const showCreateStorageModal = ref(false);
const showSwapManagerModal = ref(false);

const searchInputRef = ref<InputInst | null>(null);

// Things load while the user is still typing, so the first search does not wait for them
const prepareSearch = () => {
  if (searchType.value === 'things') thingStore.loadAllThings();
};

// "/" jumps to the search and "n" starts a new thing, unless the key is meant for a
// field or for a modal that is already open
const handleShortcut = (e: KeyboardEvent) => {
  if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
  const target = e.target as HTMLElement;
  if (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
  if (document.querySelector('.n-modal')) return;

  if (e.key === '/') {
    e.preventDefault();
    searchInputRef.value?.focus();
    searchInputRef.value?.select();
  } else if (e.key === 'n') {
    e.preventDefault();
    openCreateThingModal();
  }
};

const searchType = ref((route.params.view as string) || 'things');

const selectSearchType = (type: string) => {
  searchType.value = type;
  searchNow();
};

// A link can point at one storage; set before the list mounts, or it selects its first row
if (searchType.value === 'storages' && route.query.sid) storageId.value = route.query.sid as string;

// The arrow keys walk the results without leaving the search field
const moveSelection = (step: number) => {
  if (searchType.value !== 'things' || things.value.length === 0) return;

  const index = things.value.findIndex((thing: IThing) => thing.id === thingId.value) + step;
  thingId.value = things.value[Math.min(Math.max(index, 0), things.value.length - 1)].id;
};
const searchValue = ref((route.query.q as string) || '');
// What search() last ran with, so typing that lands back on it does not re-query
let lastSearchedValue = searchValue.value;
const selectedTagFilter = ref((route.query.tag as string) || '');
const selectedGroupFilter = ref<ITagGroup | null>(null);
const filterMode = ref<'tag' | 'group'>('tag');



const searchPlaceholder = computed(() => {
  if (searchType.value !== 'things') return isPhone.value ? 'Search storages' : 'Search storages by name or description (press /)';
  return isPhone.value ? 'Name, tag or location' : 'Search by name, tag, description or location (press /)';
});

onMounted(async () => {
  // If there's a tag in the URL, fetch its group info
  if (selectedTagFilter.value) {
    const tag = await tagService.getTagByExactName(userId.value, selectedTagFilter.value);
    if (tag && tag.group) {
      selectedGroupFilter.value = tag.group;
    }
  }
  search();
})

onMounted(() => window.addEventListener('keydown', handleShortcut));
onBeforeUnmount(() => window.removeEventListener('keydown', handleShortcut));

const handleSignOut = async () => {
  try {
    await userStore.signOut();
    message.success('Signed out successfully');
    router.push('/login');
  } catch {
    message.error('Failed to sign out');
    console.error('Sign out error');
  }
};

const toggleFilterMode = () => {
  if (filterMode.value === 'tag') {
    filterMode.value = 'group';
  } else {
    filterMode.value = 'tag';
  }
  searchNow();
};

const clearTagFilter = async () => {
  selectedTagFilter.value = '';
  selectedGroupFilter.value = null;
  filterMode.value = 'tag';
  const newQuery = { ...route.query };
  delete newQuery.tag;
  delete newQuery.exact;
  await router.push({ query: newQuery });
  searchNow();
};

const search = async () => {
  lastSearchedValue = searchValue.value;

  const newQuery: LocationQueryRaw = {q: '', tag: '', exact: ''};
  if (searchValue.value) {
    newQuery.q = searchValue.value;
  }
  if (selectedTagFilter.value) {
    newQuery.tag = selectedTagFilter.value;
    newQuery.exact = 'true';
  }
  
  if (JSON.stringify(newQuery) !== JSON.stringify(route.query)) {
    await router.replace({ query: newQuery });
  }

  if(searchType.value === 'things') {
    let searchTag = '';
    if (filterMode.value === 'tag' && selectedTagFilter.value) {
      searchTag = selectedTagFilter.value;
    } else if (filterMode.value === 'group' && selectedGroupFilter.value) {
      searchTag = `group:${selectedGroupFilter.value.name}`;
    }
    thingStore.searchThings(searchValue.value, searchTag);
  }
  else if(searchType.value === 'storages') {
    await storageStore.searchStorages(searchValue.value);
  }
}

// Searching runs in memory, so the pause only has to be long enough to skip redrawing
// the list and rewriting the URL in the middle of a word
const SEARCH_DEBOUNCE_MS = 150;
const debouncedSearch = debounce(() => search(), SEARCH_DEBOUNCE_MS);

// Enter and the Search button are explicit, so they skip the wait
const searchNow = () => {
  debouncedSearch.cancel();
  search();
};

watch(searchValue, (value) => {
  // A route change sets the value and searches itself; no need to repeat it
  if (value !== lastSearchedValue) debouncedSearch();
});

onBeforeUnmount(() => debouncedSearch.cancel());

const openCreateStorageModal = () => {
  showCreateStorageModal.value = true;
}

const openCreateThingModal = () => {
  showCreateThingModal.value = true;
}

watch(searchType, (newVal) => {
  if (newVal !== route.params.view) {
    router.push({ name: 'home', params: { view: newVal } });
  }
});

watch(
  () => route.params.view,
  (newView) => {
    if (newView && newView !== searchType.value) {
      searchType.value = newView as string;
      
      thingId.value = 'xixi';

      const sid = route.query.sid as string;
      if (sid) {
        storageId.value = sid;
      } else {
        storageId.value = null;
      }

      searchValue.value = !route.query.q ? '' : route.query.q as string;
      searchNow();
    }
  }
);

watch(
  () => route.query.q,
  (newQ) => {
    if (newQ !== searchValue.value) {
      searchValue.value = (newQ as string) || '';
      searchNow();
    }
  }
);

watch(
  () => route.query.tag,
  async (newTag) => {
    if (newTag !== selectedTagFilter.value) {
      selectedTagFilter.value = (newTag as string) || '';
      
      // Find the tag and its group
      if (selectedTagFilter.value) {
        await tagStore.searchTags(''); // Ensure tags are loaded
        const tag = tags.value.find(t => t.name === selectedTagFilter.value);
        if (tag && tag.group) {
          selectedGroupFilter.value = tag.group;
        } else {
          selectedGroupFilter.value = null;
        }
      } else {
        selectedGroupFilter.value = null;
      }
      
      searchNow();
    }
  }
);
</script>


<style scoped lang="sass">
.home-header
  display: flex
  flex-wrap: wrap
  justify-content: space-between
  align-items: center
  gap: 12px

.home-header-actions
  display: flex
  align-items: center
  gap: 12px

.user-avatar
  display: flex
  align-items: center

.search-things
  margin: 24px 0

.search-bar
  display: flex
  flex-wrap: wrap
  align-items: center
  gap: 12px

.search-type
  flex-shrink: 0

.search-input
  flex: 1 1 280px

.action-buttons
  display: flex
  gap: 8px

.search-things-tabs
  margin-top: 16px

@media (max-width: 767px)
  .home-header-actions
    gap: 8px

  .search-things
    margin: 16px 0

  .search-type
    display: flex
    width: 100%

    :deep(.n-radio-button)
      flex: 1
      text-align: center

  .action-buttons
    width: 100%

    > *
      flex: 1 1 auto
      padding: 0 10px
</style>
