<template>
  <n-modal
    :show="show"
    @update:show="$emit('update:show', $event)"
    preset="dialog"
    :title="canDelete ? 'Delete Storage?' : 'Can\'t Delete Storage'"
    :type="canDelete ? 'warning' : 'error'"
  >
    <n-space vertical size="small">
      <n-spin :show="loading" size="small">
        <n-space vertical size="small" style="min-height: 24px">
          <!-- Blocked: nested storages have to be moved or deleted first -->
          <template v-if="impact && !impact.canDelete">
            <n-text>
              "{{ impact.name }}" still holds {{ impact.blockers.length }} nested storage(s):
            </n-text>
            <n-space size="small">
              <n-tag v-for="blocker in impact.blockers" :key="blocker.id" :bordered="false" type="error" size="small">
                {{ blocker.name }}
              </n-tag>
            </n-space>
            <n-text depth="3">Move or delete those first, then delete "{{ impact.name }}".</n-text>
          </template>

          <!-- Deletable -->
          <template v-else-if="impact">
            <n-text>Are you sure you want to delete "{{ impact.name }}"? This can't be undone.</n-text>
            <n-text v-if="childStorages.length > 0" type="warning">
              Its {{ childLabel }} {{ childStorages.length > 1 ? 'are' : 'is' }} deleted with it:
            </n-text>
            <n-space v-if="childStorages.length > 0" size="small">
              <n-tag v-for="child in childStorages" :key="child.id" :bordered="false" type="warning" size="small">
                {{ child.name }}
              </n-tag>
            </n-space>
            <n-text v-if="unassignedThings.length > 0" type="warning">
              {{ unassignedThings.length }} thing(s) are left with no location. They are not deleted, you can
              find them in Unassigned Things: {{ unassignedThings.map(t => t.name).join(', ') }}.
            </n-text>
            <n-text v-if="relocatedThings.length > 0">
              {{ relocatedThings.length }} thing(s) are only removed from here and keep their other
              location(s): {{ relocatedThings.map(t => t.name).join(', ') }}.
            </n-text>
            <n-text v-if="impact.things.length === 0" depth="3">No things are stored in it.</n-text>
          </template>

          <n-text v-else-if="!loading" depth="3">
            Could not read what this storage holds. Try again.
          </n-text>
        </n-space>
      </n-spin>
    </n-space>
    <template #action>
      <n-space justify="end">
        <n-button @click="$emit('update:show', false)" :disabled="deleting">
          {{ canDelete ? 'Cancel' : 'Close' }}
        </n-button>
        <n-button v-if="canDelete" type="error" @click="confirmDeleteStorage" :loading="deleting" :disabled="loading">
          Delete
        </n-button>
      </n-space>
    </template>
  </n-modal>
</template>

<script setup lang="ts">
import { useMessage } from 'naive-ui';
import { computed, ref, watch } from 'vue';

import { IStorage, IStorageDeletionImpact } from '../../../models/storage.model';
import { useStorageStore } from '../../../stores/storage';

const props = defineProps<{
  show: boolean;
  // undefined while the document is still loading
  storage?: IStorage | null;
}>();

const emit = defineEmits(['update:show', 'deleted']);

const message = useMessage();
const storageStore = useStorageStore();

const impact = ref<IStorageDeletionImpact | null>(null);
const loading = ref(false);
const deleting = ref(false);

// Read straight from the DB every time the modal opens, so the warning matches
// what the delete transaction will actually touch
watch(() => [props.show, props.storage?.id], async ([isOpen]) => {
  if (!isOpen) {
    impact.value = null;
    return;
  }
  if (!props.storage?.id) return;

  loading.value = true;
  try {
    impact.value = await storageStore.getStorageDeletionImpact(props.storage.id);
  } catch (err) {
    console.error('Error loading storage references:', err);
    impact.value = null;
  } finally {
    loading.value = false;
  }
}, { immediate: true });

const canDelete = computed(() => !impact.value || impact.value.canDelete);

// The container itself heads the list; the rest are its drawers or slots
const childStorages = computed(() => impact.value?.storages.filter(s => s.id !== impact.value?.id) || []);

const unassignedThings = computed(() => impact.value?.things.filter(t => t.becomesUnassigned) || []);
const relocatedThings = computed(() => impact.value?.things.filter(t => !t.becomesUnassigned) || []);

const childLabel = computed(() => {
  if (impact.value?.type === 'cabinet') return childStorages.value.length > 1 ? 'drawers' : 'drawer';
  if (impact.value?.type === 'organizer') return childStorages.value.length > 1 ? 'slots' : 'slot';
  return childStorages.value.length > 1 ? 'contents' : 'content';
});

const confirmDeleteStorage = async () => {
  // Held onto up front: deleting clears the selection, so props.storage is null by
  // the time the await resolves
  const storageId = props.storage?.id;
  if (!storageId) return;

  deleting.value = true;
  try {
    await storageStore.deleteStorage(storageId);
    message.success('Storage deleted successfully');

    emit('deleted', storageId);
    emit('update:show', false);
  } catch (err) {
    console.error('Error deleting storage:', err);
    message.error(err instanceof Error ? err.message : 'There was an error deleting the storage.');
  } finally {
    deleting.value = false;
  }
};
</script>
