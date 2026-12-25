<template>
  <n-modal v-model:show="show" preset="card" :title="title" :style="{ width: modalWidth }" :mask-closable="false">
    <div class="move-things">
      <div class="move-things-source">
        <div class="label"><n-text type="warning">Moving out of</n-text></div>
        <div class="value">{{ sourcePath }}</div>
      </div>

      <div class="move-things-selection">
        <div class="label"><n-text type="warning">Things</n-text></div>
        <n-space size="small" :y-gap="8" style="margin-top: 4px">
          <n-tag v-for="thing in things" :key="thing.id" :bordered="false" type="info" size="small">
            {{ thing.name }}
          </n-tag>
        </n-space>
      </div>

      <div class="move-things-target">
        <div class="label"><n-text type="warning">Move into</n-text></div>
        <StoragePicker
          v-model="targetId"
          placeholder="Search for a drawer, slot or box"
          empty-text="Select a storage to preview"
          :max-width="maxCanvasWidth"
          :max-height="maxCanvasHeight"
        />
        <div class="move-things-hint" v-if="hint">
          <n-text depth="3">{{ hint }}</n-text>
        </div>
      </div>
    </div>

    <n-space justify="end" class="move-things-actions">
      <n-button @click="show = false">Cancel</n-button>
      <n-button type="primary" :disabled="!canMove || moving" :loading="moving" @click="handleMove">Move</n-button>
    </n-space>
  </n-modal>
</template>

<script setup lang="ts">
import { useMessage } from 'naive-ui';
import { storeToRefs } from 'pinia';
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';

import StoragePicker from '../../Storage/StoragePicker.vue';

import { IStorage } from '../../../models/storage.model';
import { IThing } from '../../../models/thing.model';
import { useStorageStore } from '../../../stores/storage';
import { useThingStore } from '../../../stores/thing';
import { getStoragePathNames, validateStorageForThing } from '../../../utils/storage.utils';

const props = defineProps<{
  showModal: boolean;
  things: IThing[];
  fromStorageId: string;
}>();

const emit = defineEmits<{
  (e: 'update:showModal', value: boolean): void;
  (e: 'moved'): void;
}>();

const message = useMessage();
const thingStore = useThingStore();
const storageStore = useStorageStore();
const { storagesAll } = storeToRefs(storageStore);

const targetId = ref<string | null>(null);
const moving = ref(false);
const modalWidth = ref('70vw');

const maxCanvasWidth = 420;
const maxCanvasHeight = 340;

const show = computed({
  get: () => props.showModal,
  set: (value: boolean) => emit('update:showModal', value)
});

const title = computed(() =>
  props.things.length === 1 ? `Move ${props.things[0].name}` : `Move ${props.things.length} things`
);

const storagesById = computed(() => new Map((storagesAll.value as IStorage[]).map(storage => [storage.id, storage])));

const sourcePath = computed(() => {
  const source = storagesById.value.get(props.fromStorageId);
  return source ? getStoragePathNames(source, storagesById.value).join(' / ') : '';
});

// A container is pickable in the picker so its drawers can be reached, but nothing can
// be moved into one — the same rule the create and update forms apply
const validationError = computed(() => validateStorageForThing(targetId.value, storagesAll.value as IStorage[]));

const isSameStorage = computed(() => !!targetId.value && targetId.value === props.fromStorageId);

const hint = computed(() => {
  if (isSameStorage.value) return 'These things are already here';
  return validationError.value || '';
});

const canMove = computed(() => !!targetId.value && !validationError.value && !isSameStorage.value && props.things.length > 0);

onMounted(() => {
  updateModalWidth();
  window.addEventListener('resize', updateModalWidth);
});

onBeforeUnmount(() => {
  window.removeEventListener('resize', updateModalWidth);
});

const updateModalWidth = () => {
  const width = window.innerWidth;

  if (width > 1200) modalWidth.value = '55vw';
  else if (width > 768) modalWidth.value = '75vw';
  else modalWidth.value = '90%';
};

const handleMove = async () => {
  if (!canMove.value || moving.value) return;

  moving.value = true;

  try {
    await thingStore.moveThingsToStorage(props.things.map(thing => thing.id), props.fromStorageId, targetId.value);

    const target = storagesById.value.get(targetId.value as string);
    message.success(`Moved to ${target?.name || 'storage'}`);

    emit('moved');
    show.value = false;
  } catch (error) {
    console.error('Move error:', error);
    message.error(error instanceof Error ? error.message : 'Failed to move');
  } finally {
    moving.value = false;
  }
};
</script>

<style scoped lang="sass">
.move-things
  display: flex
  flex-direction: column
  gap: 16px

.move-things-target
  margin-top: 8px

.move-things-hint
  margin-top: 8px
  text-align: center

.move-things-actions
  margin-top: 24px

.label
  margin-bottom: 4px
  font-size: 14px

.value
  font-size: 14px
</style>
