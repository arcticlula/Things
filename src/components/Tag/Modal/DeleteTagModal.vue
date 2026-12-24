<template>
  <n-modal :show="show" @update:show="$emit('update:show', $event)" preset="dialog" title="Delete Tag?" type="warning">
    <n-space vertical>
      <n-text>Are you sure you want to delete the tag "{{ tag?.name }}"?</n-text>
      <n-text v-if="tag && tag.things && tag.things.length > 0" type="warning">
        This tag is used by {{ tag.things.length }} thing(s). Deleting it will remove the tag from all associated things.
      </n-text>
    </n-space>
    <template #action>
      <n-space justify="end">
        <n-button @click="$emit('update:show', false)">Cancel</n-button>
        <n-button type="error" @click="confirmDeleteTag">Delete</n-button>
      </n-space>
    </template>
  </n-modal>
</template>

<script setup lang="ts">
import { useMessage } from 'naive-ui';
import { storeToRefs } from 'pinia';

import { IDBTag } from '../../../models/tag.model';
import tagService from '../../../services/tag.service';
import { useUserStore } from '../../../stores/user';

const props = defineProps<{
  show: boolean;
  tag: IDBTag | null;
}>();

const emit = defineEmits(['update:show', 'deleted']);

const message = useMessage();
const userStore = useUserStore();
const { userId } = storeToRefs(userStore);

const confirmDeleteTag = async () => {
  if (!props.tag?.id || !userId.value) return;
  
  await tagService.deleteTag(userId.value, props.tag.id);
  message.success('Tag deleted successfully');
  
  emit('deleted');
  emit('update:show', false);
};
</script>
