<template>
  <n-modal v-model:show="showModal" preset="card" title="Update Tag" style="width: 500px; max-width: 92vw">
    <n-form>
      <n-form-item label="Tag Name">
        <n-input v-model:value="tagName" placeholder="Enter tag name..." @keydown.enter.prevent="save" />
      </n-form-item>
      <n-form-item label="Color (optional)">
        <n-color-picker v-model:value="tagColor" :show-alpha="false" :modes="['hex']" :actions="['clear']" />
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
import { IDBTag } from '../../../models/tag.model';

const props = defineProps<{
  show: boolean;
  tag: IDBTag | null;
}>();

const emit = defineEmits<{
  (e: 'update:show', value: boolean): void;
  (e: 'saved'): void;
}>();

const tagStore = useTagStore();
const message = useMessage();

const tagName = ref('');
const tagColor = ref<string | null>(null);

const showModal = computed({
  get: () => props.show,
  set: (value) => emit('update:show', value),
});

watch(
  () => props.tag,
  (newTag) => {
    if (newTag) {
      tagName.value = newTag.name;
      tagColor.value = newTag.color || null;
    } else {
      tagName.value = '';
      tagColor.value = null;
    }
  },
  { immediate: true }
);

const close = () => {
  showModal.value = false;
};

const save = async () => {
  if (!tagName.value.trim()) {
    message.error('Please enter a tag name');
    return;
  }

  if (props.tag && props.tag.id) {
    try {
      await tagStore.updateTag(props.tag.id, {
        name: tagName.value.trim(),
        color: tagColor.value as string | undefined
      });
      message.success('Tag updated successfully');
      emit('saved');
      close();
    } catch (error) {
      console.error(error);
      message.error('Failed to update tag');
    }
  }
};
</script>
