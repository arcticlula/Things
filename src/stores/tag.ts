import { defineStore, storeToRefs } from 'pinia';
import { computed, ref, watch } from 'vue';
import { useCollection } from 'vuefire';

import tagService, { getTagGroups, addTagGroup, editTagGroup, deleteTagGroup } from '../services/tag.service';

import { useUserStore } from './user';
import { IDBTag, ITagGroup, IUpdateTag } from '../models/tag.model';

export const useTagStore = defineStore('tagStore', () => {
  const { userId } = storeToRefs(useUserStore());
  // null means tags have not been asked for yet, so they are not loaded on every page
  const tagSearch = ref<string | null>(null);

  // Derived from userId, so switching accounts rebuilds the query against the new
  // user's collection instead of keeping the previous user's data on screen
  const tagsQuery = computed(() =>
    userId.value && tagSearch.value !== null ? tagService.buildTagsQuery(userId.value, tagSearch.value) : null
  );

  const tags = useCollection<IDBTag>(tagsQuery);

  async function searchTags(value: string) {
    tagSearch.value = value;
  }

  async function updateTag(tagId: string, data: IUpdateTag) {
    if (!userId.value) return;
    await tagService.updateTag(userId.value, tagId, data);
  }

  function resetTags() {
    tagSearch.value = null;
  }

  const tagGroups = ref<ITagGroup[]>([]);

  // Nothing from the previous account survives a user switch
  watch(userId, () => {
    tagSearch.value = null;
    tagGroups.value = [];
  });

  async function loadTagGroups() {
    if (!userId.value) return;
    tagGroups.value = await getTagGroups(userId.value);
  }

  async function createTagGroup(group: ITagGroup) {
    if (!userId.value) return;
    await addTagGroup(userId.value, group);
    await loadTagGroups();
  }

  async function updateTagGroup(oldGroupName: string, newGroup: ITagGroup) {
    if (!userId.value) return;
    await editTagGroup(userId.value, oldGroupName, newGroup);
    await loadTagGroups();
  }

  async function removeTagGroup(groupName: string) {
    if (!userId.value) return;
    await deleteTagGroup(userId.value, groupName);
    await loadTagGroups();
  }

  return {
    searchTags,
    updateTag,
    resetTags,
    tags,
    tagGroups,
    loadTagGroups,
    createTagGroup,
    updateTagGroup,
    removeTagGroup,
    $reset: () => {
      tagSearch.value = null;
      tagGroups.value = [];
    }
  };
});
