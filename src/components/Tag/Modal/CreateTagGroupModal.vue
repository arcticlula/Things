<template>
  <n-modal :show="show" @update:show="$emit('update:show', $event)" preset="card" title="Create Tag Group" style="width: 500px; max-width: 92vw">
    <n-form>
      <n-form-item label="Group Name">
        <n-input v-model:value="newGroupName" placeholder="Enter group name..." @keydown.enter.prevent="createGroup" />
      </n-form-item>
      <n-form-item label="Color (optional)">
        <n-color-picker v-model:value="newGroupColor" :show-alpha="false" :modes="['hex']" />
      </n-form-item>
    </n-form>
    <template #footer>
      <n-space justify="end">
        <n-button @click="$emit('update:show', false)">Cancel</n-button>
        <n-button type="primary" @click="createGroup">Create</n-button>
      </n-space>
    </template>
  </n-modal>
</template>

<script setup lang="ts">
import { useMessage } from 'naive-ui';
import { ref } from 'vue';

import { useTagStore } from '../../../stores/tag';

defineProps<{
  show: boolean
}>();

const emit = defineEmits(['update:show', 'created']);

const message = useMessage();
const tagStore = useTagStore();

const newGroupName = ref('');
const newGroupColor = ref('#70C0E8');

const createGroup = async () => {
  if (!newGroupName.value.trim()) {
    message.error('Please enter a group name');
    return;
  }

  await tagStore.createTagGroup({
    name: newGroupName.value.trim(),
    color: newGroupColor.value
  });

  message.success('Group created successfully');
  
  // Reset form
  newGroupName.value = '';
  newGroupColor.value = '#70C0E8';
  
  emit('created');
  emit('update:show', false);
};
</script>
