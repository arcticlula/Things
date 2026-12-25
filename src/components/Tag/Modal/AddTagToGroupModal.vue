<template>
  <n-modal :show="show" @update:show="$emit('update:show', $event)" preset="card" title="Add Tags to Group" style="width: 500px; max-width: 92vw">
    <n-space vertical :size="12">
      <n-input 
        v-model:value="tagSearchQuery"
        placeholder="Search tags..."
        clearable
      >
        <template #prefix>
          <n-icon :component="SearchOutline" />
        </template>
      </n-input>

      <n-scrollbar style="max-height: 500px">
        <div v-if="filteredAvailableTags.length > 0" class="add-tag-container">
          <n-tag 
            v-for="tag in filteredAvailableTags" 
            :key="tag.id"
            :bordered="false"
            :type="isTagSelected(tag.id) ? 'success' : 'info'"
            @click="toggleTagSelection(tag.id)"
            style="cursor: pointer;"
            size="small"
          >
            {{ tag.name }} ({{ tag.things?.length || 0 }})
          </n-tag>
        </div>
        <n-empty v-else class="add-tag-container-empty" description="No tags available" size="small" />
      </n-scrollbar>
    </n-space>

    <template #footer>
      <n-space justify="end">
        <n-button @click="cancel">Cancel</n-button>
        <n-button type="primary" @click="saveSelectedTags">Save</n-button>
      </n-space>
    </template>
  </n-modal>
</template>

<script setup lang="ts">
import { SearchOutline } from '@vicons/ionicons5';
import { useMessage } from 'naive-ui';
import { storeToRefs } from 'pinia';
import { computed, ref, watch } from 'vue';

import { ITagGroup } from '../../../models/tag.model';
import tagService from '../../../services/tag.service';
import { useTagStore } from '../../../stores/tag';
import { useUserStore } from '../../../stores/user';

const props = defineProps<{
  show: boolean;
  group: ITagGroup | null;
}>();

const emit = defineEmits(['update:show', 'saved']);

const message = useMessage();
const tagStore = useTagStore();
const userStore = useUserStore();

const { tags } = storeToRefs(tagStore);
const { userId } = storeToRefs(userStore);

const tagSearchQuery = ref('');
const selectedTagIds = ref<Set<string>>(new Set());

// Watch for modal opening to reset state
watch(() => props.show, (newVal) => {
  if (newVal) {
    tagSearchQuery.value = '';
    selectedTagIds.value = new Set();
  }
});

const ungroupedTags = computed(() => {
  return tags.value.filter(tag => !tag.group);
});

const getTagsByGroup = (groupName: string) => {
  return tags.value.filter(tag => tag.group?.name === groupName);
};

const availableTagsForAdding = computed(() => {
  if (!props.group) return [];
  
  // Get tags that are not in the current group
  const tagsInGroup = getTagsByGroup(props.group.name);
  const tagsInGroupIds = new Set(tagsInGroup.map(t => t.id));
  
  return ungroupedTags.value.filter(tag => !tagsInGroupIds.has(tag.id));
});

const filteredAvailableTags = computed(() => {
  if (!tagSearchQuery.value.trim()) {
    return availableTagsForAdding.value;
  }
  
  const query = tagSearchQuery.value.toLowerCase();
  return availableTagsForAdding.value.filter(tag => 
    tag.name.toLowerCase().includes(query)
  );
});

const isTagSelected = (tagId: string | undefined) => {
  return tagId ? selectedTagIds.value.has(tagId) : false;
};

const toggleTagSelection = (tagId: string | undefined) => {
  if (!tagId) return;
  
  if (selectedTagIds.value.has(tagId)) {
    selectedTagIds.value.delete(tagId);
  } else {
    selectedTagIds.value.add(tagId);
  }
};

const saveSelectedTags = async () => {
  if (selectedTagIds.value.size === 0) {
    message.error('Please select at least one tag');
    return;
  }

  if (!props.group || !userId.value) return;

  for (const tagId of selectedTagIds.value) {
    await tagService.updateTagGroup(userId.value, tagId, props.group);
  }

  message.success(`${selectedTagIds.value.size} tag(s) added to group`);
  emit('saved');
  emit('update:show', false);
};

const cancel = () => {
  emit('update:show', false);
};
</script>

<style scoped>
.add-tag-container {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 8px;
  margin-bottom: 8px;
}

.add-tag-container-empty {
  margin-top: 16px;
  margin-bottom: 24px;
}
</style>
