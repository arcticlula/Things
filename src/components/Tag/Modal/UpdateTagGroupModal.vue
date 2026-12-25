<template>
  <n-modal v-model:show="showModal" preset="card" title="Update Tag Group" style="width: 500px; max-width: 92vw">
    <n-form>
      <n-form-item label="Group Name">
        <n-input v-model:value="groupName" placeholder="Enter group name..." @keydown.enter.prevent="save" />
      </n-form-item>
      <n-form-item label="Color (optional)">
        <n-color-picker v-model:value="groupColor" :show-alpha="false" :modes="['hex']" />
      </n-form-item>
    </n-form>
    <template #footer>
      <n-space justify="end">
        <n-button @click="close">Cancel</n-button>
        <n-button type="primary" @click="save">Save</n-button>
      </n-space>
    </template>
  </n-modal>
</template>

<script setup lang="ts">
import { ref, watch, computed } from 'vue';
import { useTagStore } from '../../../stores/tag';
import { useMessage } from 'naive-ui';
import { ITagGroup } from '../../../models/tag.model';

const props = defineProps<{
  show: boolean;
  group: ITagGroup | null;
}>();

const emit = defineEmits<{
  (e: 'update:show', value: boolean): void;
  (e: 'saved'): void;
}>();

const tagStore = useTagStore();
const message = useMessage();

const groupName = ref('');
const groupColor = ref('');

const showModal = computed({
  get: () => props.show,
  set: (value) => emit('update:show', value),
});

watch(
  () => props.group,
  (newGroup) => {
    if (newGroup) {
      groupName.value = newGroup.name;
      groupColor.value = newGroup.color || '#70C0E8';
    }
  },
  { immediate: true }
);

const close = () => {
  showModal.value = false;
};

const save = async () => {
  if (!groupName.value.trim()) {
    message.error('Please enter a group name');
    return;
  }

  if (props.group) {
    try {
      await tagStore.updateTagGroup(props.group.name, {
        name: groupName.value.trim(),
        color: groupColor.value
      });
      message.success('Tag group updated successfully');
      emit('saved');
      close();
    } catch (error) {
      console.error(error);
      message.error('Failed to update tag group');
    }
  }
};
</script>
