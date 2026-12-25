<template>
  <div class="tags-view">
    <n-space vertical :size="24">
      <n-space justify="space-between" align="center">
        <n-gradient-text :size="24" type="success">Tags</n-gradient-text>
        <n-space>
          <n-button secondary type="info" @click="showCreateGroupModal = true">
            <template #icon><n-icon :component="AddCircleOutline" /></template>
            Create Group
          </n-button>
          <n-button secondary @click="router.push('/')">Back to Home</n-button>
        </n-space>
      </n-space>

      <n-grid cols="24" x-gap="0 m:24" :y-gap="16" item-responsive responsive="screen">
        <!-- Left: All Tags -->
        <n-gi span="24 m:6">
          <n-card title="All Tags" size="small">
            <n-space v-if="ungroupedTags.length > 0" vertical>
                <n-tag 
                v-for="tag in ungroupedTags" 
                :key="tag.id"
                :bordered="false"
                :type="!tag.color ? 'info' : undefined"
                :color="getTagColorHelper(tag)"
                closable
                @close="handleTagDelete(tag)"
                style="cursor: pointer"
                @click="openUpdateTagModal(tag)"
              >
                {{ tag.name }} ({{ tag.things?.length || 0 }})
              </n-tag>
            </n-space>
            <n-empty v-else class="empty" description="No ungrouped tags" size="medium" />
          </n-card>
        </n-gi>

        <!-- Right: Tag Groups -->
        <n-gi span="24 m:18">
          <n-card title="Tag Groups" size="small">
            <n-space v-if="tagGroups.length > 0" vertical :size="16">
              <div v-for="group in tagGroups" :key="group.name">
                <n-tag class="tag-group" :color="getTagColorHelper(group)" size="medium" :bordered="false">
                  <div class="tag-group-content">
                    <span>{{ group.name }}</span> 
                    <div class="tag-group-actions">
                      <n-icon class="tag-group-icon" :component="CreateOutline" @click="openUpdateGroupModal(group)" />
                      <n-icon class="tag-group-icon" :component="TrashOutline" @click="handleGroupDelete(group)" />
                    </div>
                  </div>
                </n-tag>
                
                <n-space vertical :size="12">
                  <!-- Tags in this group -->
                  <n-space>
                    <n-tag 
                      v-for="tag in getTagsByGroup(group.name)" 
                      :key="tag.id"
                      :bordered="false"
                      type="success"
                      closable
                      @close="removeTagFromGroup(tag)"
                      @click="openUpdateTagModal(tag)"
                      style="cursor: pointer"
                    >
                      {{ tag.name }} ({{ tag.things?.length || 0 }})
                    </n-tag>
                    <!-- Add Tag Button -->
                    <n-button 
                      secondary 
                      type="primary" 
                      size="small"
                      @click="openAddTagModal(group.name)"
                    >
                      <template #icon><n-icon :component="AddCircleOutline" /></template>
                      Add Tag
                    </n-button>
                  </n-space>
                </n-space>
              </div>
            </n-space>
            <n-empty class="empty" v-else description="No tag groups created" />
          </n-card>
        </n-gi>
      </n-grid>
    </n-space>

    <!-- Create Group Modal -->
    <CreateTagGroupModal
      v-model:show="showCreateGroupModal"
      @created="handleGroupSaved"
    />

    <!-- Add Tag to Group Modal -->
    <AddTagToGroupModal
      v-model:show="showAddTagModal"
      :group="currentGroupForAdding"
      @saved="handleGroupSaved"
    />

    <!-- Delete Tag Confirmation Modal -->
    <DeleteTagModal
      v-model:show="showDeleteConfirmModal"
      :tag="tagToDelete"
      @deleted="handleTagDeleted"
    />

    <!-- Update Modals -->
    <UpdateTagModal 
      v-model:show="showUpdateTagModal" 
      :tag="tagToUpdate" 
      @saved="handleTagSaved" 
    />

    <UpdateTagGroupModal 
      v-model:show="showUpdateGroupModal" 
      :group="groupToUpdate" 
      @saved="handleGroupSaved" 
    />
  </div>
</template>

<script setup lang="ts">
import { AddCircleOutline, CreateOutline, TrashOutline } from '@vicons/ionicons5';
import { useMessage } from 'naive-ui';
import { storeToRefs } from 'pinia';
import { computed, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';

import AddTagToGroupModal from '../components/Tag/Modal/AddTagToGroupModal.vue';
import CreateTagGroupModal from '../components/Tag/Modal/CreateTagGroupModal.vue';
import DeleteTagModal from '../components/Tag/Modal/DeleteTagModal.vue';
import UpdateTagGroupModal from '../components/Tag/Modal/UpdateTagGroupModal.vue';
import UpdateTagModal from '../components/Tag/Modal/UpdateTagModal.vue';

import { IDBTag, ITagGroup } from '../models/tag.model';
import tagService from '../services/tag.service';

import { useTagStore } from '../stores/tag';
import { useUserStore } from '../stores/user';
import { getTagColorHelper } from '../utils/tag.utils';

const router = useRouter();
const message = useMessage();

const tagStore = useTagStore();
const userStore = useUserStore();
const { tagGroups, tags } = storeToRefs(tagStore);
const { userId } = storeToRefs(userStore);

const showCreateGroupModal = ref(false);
const showAddTagModal = ref(false);
const showDeleteConfirmModal = ref(false);
const currentGroupForAdding = ref<ITagGroup | null>(null);
const tagToDelete = ref<IDBTag | null>(null);

const showUpdateTagModal = ref(false);
const tagToUpdate = ref<IDBTag | null>(null);
const showUpdateGroupModal = ref(false);
const groupToUpdate = ref<ITagGroup | null>(null);

const ungroupedTags = computed(() => {
  return tags.value.filter((tag: IDBTag) => !tag.group);
});

const getTagsByGroup = (groupName: string) => {
  return tags.value.filter((tag: IDBTag) => tag.group?.name === groupName);
};

onMounted(async () => {
  await tagStore.loadTagGroups();
  if (userId.value) {
    tagStore.searchTags('');
  }
});

const handleGroupDelete = async (group: { name: string }) => {
  await tagStore.removeTagGroup(group.name);
  message.success('Group deleted successfully');
};

const handleTagDelete = (tag: IDBTag) => {
  tagToDelete.value = tag;
  showDeleteConfirmModal.value = true;
};

const handleTagDeleted = () => {
  tagToDelete.value = null;
};

const openAddTagModal = (groupName: string) => {
  const group = tagGroups.value.find(g => g.name === groupName);
  currentGroupForAdding.value = group || null;
  showAddTagModal.value = true;
};

const removeTagFromGroup = async (tag: IDBTag) => {
  if (!tag.id) return;

  // Update tag in tags collection
  await tagService.updateTagGroup(userId.value, tag.id, null);
  
  message.success('Tag removed from group');
};

const openUpdateTagModal = (tag: IDBTag) => {
  tagToUpdate.value = tag;
  showUpdateTagModal.value = true;
};

const openUpdateGroupModal = (group: ITagGroup) => {
  groupToUpdate.value = group;
  showUpdateGroupModal.value = true;
};

const handleTagSaved = () => {
  // Tag store auto updates collection, but if we need manual refresh:
  // tagStore.searchTags(tagSearchQuery.value); // or similar
};

const handleGroupSaved = async () => {
  // Misc store updates locally but let's ensure fresh data
  await tagStore.loadTagGroups();
};
</script>

<style scoped lang="sass">
  .tags-view
    padding: 24px

  .tag-group
    margin-bottom: 16px

  .tag-group-content
    display: flex
    align-items: center
    justify-content: space-between
    width: 100%

  .tag-group-actions
    display: flex
    align-items: center

  .tag-group-icon
    cursor: pointer
    margin-left: 8px

  .empty
    margin-top: 16px
    margin-bottom: 24px

  @media (max-width: 767px)
    .tags-view
      padding: 0
</style>
