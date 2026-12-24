<template>
  <n-modal :show="show" @update:show="$emit('update:show', $event)" preset="dialog" title="Delete Thing?" type="warning">
    <n-space vertical size="small">
      <n-text>Are you sure you want to delete "{{ thing?.name }}"? This can't be undone.</n-text>

      <n-spin :show="loading" size="small">
        <n-space vertical size="small" style="min-height: 24px">
          <template v-if="impact">
            <n-text v-if="impact.storages.length > 0" type="warning">
              It is stored in {{ impact.storages.length }} location(s). Deleting it also removes it from:
            </n-text>
            <n-space v-if="impact.storages.length > 0" size="small">
              <n-tag v-for="storage in impact.storages" :key="storage.id" :bordered="false" type="info" size="small">
                {{ getStoragePath(storage) }}
              </n-tag>
            </n-space>
            <n-text v-if="impact.tags.length > 0" type="warning">
              It is also removed from {{ impact.tags.length }} tag(s): {{ impact.tags.map(t => t.name).join(', ') }}.
            </n-text>
            <n-text v-if="impact.storages.length === 0 && impact.tags.length === 0" depth="3">
              It is not linked to any storage or tag.
            </n-text>
          </template>
          <n-text v-else-if="!loading" depth="3">
            Could not read what this thing is linked to. Everything referencing it is still cleaned up on delete.
          </n-text>
        </n-space>
      </n-spin>
    </n-space>
    <template #action>
      <n-space justify="end">
        <n-button @click="$emit('update:show', false)" :disabled="deleting">Cancel</n-button>
        <n-button type="error" @click="confirmDeleteThing" :loading="deleting" :disabled="loading">Delete</n-button>
      </n-space>
    </template>
  </n-modal>
</template>

<script setup lang="ts">
import { useMessage } from 'naive-ui';
import { storeToRefs } from 'pinia';
import { ref, watch } from 'vue';

import { IStorage } from '../../../models/storage.model';
import { IThing, IThingDeletionImpact, IThingLink } from '../../../models/thing.model';
import { useStorageStore } from '../../../stores/storage';
import { useThingStore } from '../../../stores/thing';

const props = defineProps<{
  show: boolean;
  // undefined while the document is still loading
  thing?: IThing | null;
}>();

const emit = defineEmits(['update:show', 'deleted']);

const message = useMessage();
const thingStore = useThingStore();
const storageStore = useStorageStore();
const { storagesAll } = storeToRefs(storageStore);

const impact = ref<IThingDeletionImpact | null>(null);
const loading = ref(false);
const deleting = ref(false);

// Read the references straight from the DB every time the modal opens, so the
// warning matches what the delete transaction will actually touch
watch(() => [props.show, props.thing?.id], async ([isOpen]) => {
  if (!isOpen) {
    impact.value = null;
    return;
  }
  if (!props.thing?.id) return;

  loading.value = true;
  try {
    impact.value = await thingStore.getThingDeletionImpact(props.thing.id);
  } catch (err) {
    console.error('Error loading thing references:', err);
    impact.value = null;
  } finally {
    loading.value = false;
  }
}, { immediate: true });

const getStoragePath = (link: IThingLink): string => {
  const storage = (storagesAll.value as IStorage[]).find(s => s.id === link.id);
  if (!storage) return link.name;

  return storage.parent?.name ? `${storage.parent.name} → ${storage.name}` : storage.name;
};

const confirmDeleteThing = async () => {
  // Held onto up front: deleting clears the selection, so props.thing is null by
  // the time the await resolves
  const thingId = props.thing?.id;
  if (!thingId) return;

  deleting.value = true;
  try {
    await thingStore.deleteThing(thingId);
    message.success('Thing deleted successfully');

    emit('deleted', thingId);
    emit('update:show', false);
  } catch (err) {
    console.error('Error deleting thing:', err);
    message.error('There was an error deleting the thing.');
  } finally {
    deleting.value = false;
  }
};
</script>
