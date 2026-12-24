<template>
  <n-modal :show="show" @update:show="closeModal" preset="card" title="Update Box" :style="{ width: modalWidth }" :mask-closable="false">
    <div class="update-storage">
      <n-form class="update-storage-form" ref="formRef" :model="formValue" :rules="formRules" size="small">
        <n-grid cols="24" item-responsive responsive="screen">
          <n-form-item-gi span="24 m:24" label="Name" path="name">
            <n-input v-model:value="formValue.name" type="text" placeholder="Enter name..." />
          </n-form-item-gi>
          <n-form-item-gi span="24 m:24" label="Description" path="description">
            <n-input v-model:value="formValue.description" type="textarea" placeholder="Enter description..." />
          </n-form-item-gi>
          <n-form-item-gi span="24" label="Does it have a papa?" path="parent">
            <n-select v-model:value="formValue.parent" placeholder="Does it have a papa?" filterable clearable :options="storageOptions" />
          </n-form-item-gi>
          <n-form-item-gi span="9" label="Material" path="material" >
            <n-select v-model:value="formValue.material" placeholder="Select material of storage" :options="materialOptions" @update:value="handleMaterialChange" />
          </n-form-item-gi>
          <n-form-item-gi span="14" offset="1" label="Color">
            <n-color-picker v-model:value="formValue.color" :show-alpha="false" @update:value="drawStorage" :modes="['hex']" :swatches="boxColors" />
          </n-form-item-gi>
          <n-form-item-gi span="6" label="Width" >
            <n-input-number v-model:value="formValue.x_units" min="1" @update:value="drawStorage" />
          </n-form-item-gi>
          <n-form-item-gi span="6" offset="1" label="Height">
            <n-input-number v-model:value="formValue.y_units" min="1" @update:value="drawStorage" />
          </n-form-item-gi>
          <n-form-item-gi span="6" offset="1" label="Depth">
            <n-input-number v-model:value="formValue.depth" min="1" @update:value="drawStorage" />
          </n-form-item-gi>
          <n-form-item-gi span="2" offset="2" label="Lid">
            <n-switch v-model:value="formValue.boxLid" @update:value="drawStorage" />
          </n-form-item-gi>
        </n-grid>
      </n-form>
      <div class="update-storage-canvas" :style="{ width: canvasWidth + 'px', height: canvasHeight + 'px' }">
        <CanvasBox ref="canvasBoxRef" :c_width="canvasWidth" :c_height="canvasHeight" :storage="storage" />
      </div>
    </div>
    <n-space justify="end" :style="{ width: '100%', 'margin-top': '16px' }">
      <n-button type="primary" @click="updateStorage">Save</n-button>
      <n-button @click="show = false">Cancel</n-button>
    </n-space>
  </n-modal>
</template>

<script setup lang="ts">
import type { FormInst } from "naive-ui";
import { useMessage } from "naive-ui";
import { storeToRefs } from 'pinia';
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from "vue";

import { IBox, IDrawBox, IStorageThings, IUpdateBox, IUpdateBoxForm } from "../../../models/storage.model";
import { useStorageStore } from '../../../stores/storage';

import CanvasBox from "../../Canvas/CanvasBox.vue";

const props = defineProps<{
  showModal: boolean;
}>();

const emit = defineEmits<{
  (e: "update:showModal", value: boolean): void;
}>();

const canvasBoxRef = ref<InstanceType<typeof CanvasBox> | null>(null);

const message = useMessage();

const storageStore = useStorageStore();
const { storage, boxColors } = storeToRefs(storageStore);

const modalWidth = ref("90%");

const canvasWidth = 400;
const canvasHeight = 400;

const materialOptions = [
  { label: "Plastic", value: "plastic" },
  { label: "Cardboard", value: "cardboard" },
];

const formRef = ref<FormInst | null>(null);

const formValue = ref<IUpdateBoxForm>({
  name: storage.value?.name,
  description: storage.value?.description,
  material: storage.value?.material,
  x_units: storage.value?.x_units,
  y_units: storage.value?.y_units,
  parent: storage.value?.parent?.id || '',
  depth: storage.value?.depth,
  boxLid: storage.value?.lid,
  color: storage.value?.color || (storage.value?.material === 'cardboard' ? '#755C43' : '#A0D0FF'),
});

const formRules = {
  name: {
    required: true,
    message: "Please input the storage's name",
    trigger: ["input", "blur"],
  },
};

const show = computed({
  get: () => props.showModal,
  set: (value: boolean) => emit("update:showModal", value),
});

const storageOptions = computed(() => {
  const temp = storageStore.storagesThings.reduce((result, item) => {
    const sameStorage = item.id === storage.value?.id;
    const parentIsStorage = item?.parent?.id === storage.value?.id
    // Make sure user cannot choose the storage itself and another storage that is the child of the storage itself
    if (!sameStorage && !parentIsStorage) {
      result.push({
        value: item.id,
        label: buildLabel(item as IBox)
      });
    }
    return result;
  }, []);
  
  return temp.sort((a: { label: string; }, b: { label: string; }) => a.label.localeCompare(b.label, undefined, { numeric: true, sensitivity: 'base' }));;
});

onMounted(async () => {
  updateModalWidth();
  await storageStore.loadBoxColors();
  drawStorage();
  window.addEventListener("resize", updateModalWidth);
});

onBeforeUnmount(() => {
  window.removeEventListener("resize", updateModalWidth);
});

const buildLabel = (storage: IBox): string => {
  if (storage?.parent) {
    return `${buildLabel(storage.parent as IStorageThings)} / ${storage.name}`;
  } else {
    return storage?.name;
  }
};

const updateModalWidth = () => {
  const width = window.innerWidth;
  if (width > 1200) {
    modalWidth.value = "75%";
  } else if (width > 768) {
    modalWidth.value = "85%";
  } else {
    modalWidth.value = "90%";
  }
};

const closeModal = (value: boolean = false) => {
  show.value = value;
};

// Update existing storage
const updateStorage = async (e: MouseEvent) => {
  e.preventDefault();
  await formRef.value?.validate((errors) => {
    if (errors) {
      message.error("Check the form for required fields.");
      return;
    }
  });

  const box: IUpdateBox = {
    id: storage.value?.id,
    name: formValue.value.name,
    description: formValue.value.description,
    material: formValue.value.material,
    x_units: formValue.value.x_units,
    y_units: formValue.value.y_units,
    depth: formValue.value.depth,
    lid: formValue.value.boxLid,
    color: formValue.value.color,
    parentId: formValue.value.parent,
    oldParentId: storage.value?.parent?.id
  };

  try {
    await storageStore.updateStorageBox(box);
    
    if (formValue.value.color) {
      await storageStore.saveBoxColor(formValue.value.color);
    }
    
    message.success('Box updated successfully.');
    closeModal();

  } catch {
    message.error('There was an error updating the box.');
  }
};

const handleMaterialChange = (material: string) => {
  if (material === 'cardboard') {
    formValue.value.color = '#755C43';
  } else if (material === 'plastic') {
    formValue.value.color = '#A0D0FF';
  }
  drawStorage();
};

const drawStorage = async () => {
  await nextTick();
  const box: IDrawBox = {
    material: formValue.value.material,
    x_units: formValue.value.x_units,
    y_units: formValue.value.y_units,
    depth: formValue.value.depth,
    lid: formValue.value.boxLid,
    color: formValue.value.color,
  };
  canvasBoxRef.value?.draw(box);
};
</script>

<style scoped lang="sass">
.update-storage
  display: grid
  grid-template-columns: 1fr auto
  gap: 32px

.update-storage-canvas
  display: flex
  justify-content: center
  align-self: center
  align-items: center
  margin-left: 16px
  flex-shrink: 0

</style>
