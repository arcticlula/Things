<template>
  <n-modal v-model:show="showModal" preset="dialog" :title="`Rename ${storage?.type === 'drawer' ? 'Drawer' : 'Slot'}`">
    <n-space vertical>
      <div>
        <n-text depth="3">Current name:</n-text>
        <n-text strong style="margin-left: 8px">{{ storage?.name }}</n-text>
      </div>
      
      <n-input 
        ref="inputRef"
        v-model:value="newName" 
        placeholder="Enter new name"
        @keyup.enter="save"
      />
      <div v-if="nameTags.length > 0">
        <n-text depth="3" size="small" style="margin-bottom: 4px; display: block;">Suggestions:</n-text>
        <n-space size="small">
          <n-tag 
            v-for="(tag, index) in nameTags" 
            :key="tag" 
            clickable 
            @click="applyTag(tag, index)"
            :type="newName === tag ? 'primary' : 'default'"
          >
            {{ tag }}
          </n-tag>
        </n-space>
      </div>
    </n-space>
    
    <template #action>
      <n-space>
        <n-button @click="showModal = false">Cancel</n-button>
        <n-button type="primary" @click="save" :disabled="!newName.trim()" :loading="saving">Save</n-button>
      </n-space>
    </template>
  </n-modal>
</template>

<script setup lang="ts">
import { ref, watch, computed, nextTick } from 'vue';
import { useMessage } from 'naive-ui';
import { useStorageStore } from '../../../stores/storage';
import type { IStorage } from '../../../models/storage.model';

const props = defineProps<{
  show: boolean;
  storage: IStorage | null;
  suggestedName: string;
}>();

let lastSelectedTagIndex = 0;

const emit = defineEmits<{
  'update:show': [value: boolean];
}>();

const message = useMessage();
const storageStore = useStorageStore();

const newName = ref('');

const showModal = computed({
  get: () => props.show,
  set: (value) => emit('update:show', value)
});

const nameTags = computed(() => {
  if (!props.suggestedName) return [];
  
  const full = props.suggestedName.trim();
  const parts = full.split(' ').map(s => s.trim()).filter(s => s.length > 0);
  
  // Combine full name and parts, remove duplicates
  const uniqueTags = new Set([full, ...parts]);
  return Array.from(uniqueTags);
});

const applyTag = (tag: string, index: number) => {
  newName.value = tag;
  lastSelectedTagIndex = index;
};

const inputRef = ref<HTMLInputElement | null>(null);

watch(() => props.show, async (isShowing) => {
  if (isShowing && props.suggestedName) {
    if (nameTags.value.length > 0) {
      const targetIndex = (lastSelectedTagIndex >= 0 && lastSelectedTagIndex < nameTags.value.length) 
        ? lastSelectedTagIndex 
        : 0;
      newName.value = nameTags.value[targetIndex];
    } else {
      newName.value = props.suggestedName;
    }
    
    // Auto-focus the input
    nextTick(() => {
        inputRef.value?.focus();
    });
  }
});

const saving = ref(false);

const save = async () => {
  if (!props.storage || !newName.value.trim()) return;
  
  saving.value = true;
  try {
    if (props.storage.type === 'drawer') {
      await storageStore.updateDrawer({
        id: props.storage.id,
        name: newName.value.trim(),
        description: props.storage.description
      });
      message.success('Drawer renamed successfully');
    } else if (props.storage.type === 'slot') {
      await storageStore.updateSlot({
        id: props.storage.id,
        name: newName.value.trim(),
        description: props.storage.description
      });
      message.success('Slot renamed successfully');
    }
    showModal.value = false;
  } catch (error) {
    message.error('Failed to rename storage');
    console.error(error);
  } finally {
    saving.value = false;
  }
};
</script>

<style lang="sass" scoped>
</style>
