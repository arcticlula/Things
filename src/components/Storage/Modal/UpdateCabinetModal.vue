<template>
  <n-modal :show="show" @update:show="closeModal" preset="card" title="Update Cabinet" :style="{ width: modalWidth }" :mask-closable="false">
    <div class="update-storage">
      <n-form class="update-storage-form" ref="formRef" :model="formValue" :rules="formRules" size="small">
        <n-grid cols="24" item-responsive responsive="screen">
          <n-form-item-gi span="24" label="Name" path="name">
            <n-input v-model:value="formValue.name" type="text" placeholder="Enter name..." clearable/>
          </n-form-item-gi>
          <n-form-item-gi span="15" label="Material" path="material" >
            <n-select v-model:value="formValue.material" placeholder="Select material of storage" :options="materialOptions" @update:value="drawStorage" />
          </n-form-item-gi>
          <n-form-item-gi span="8" offset="1" label="Drawer Ratio">
            <n-input-number v-model:value="formValue.ratio" min="0.1" max="10" step="0.1" @update:value="drawStorage">
              <template #suffix>w/h</template>
            </n-input-number>
          </n-form-item-gi>
          <n-form-item-gi span="24 m:24" label="Description" path="description">
            <n-input v-model:value="formValue.description" type="textarea" placeholder="Enter description..." clearable/>
          </n-form-item-gi>
        </n-grid>
        <h4 style="font-weight: bold;">Update Drawer</h4>
        <n-grid cols="24" item-responsive responsive="screen">
          <n-form-item-gi span="24" label="Name" path="drawerName">
            <n-input ref="drawerNameInput" v-model:value="drawerName" :disabled="!isDrawer" @update:value="drawStorage" clearable :status="drawerNameValidation"/>  
          </n-form-item-gi>
          <n-form-item-gi span="24" label="Description">
            <n-input v-model:value="drawerDesc" type="textarea" :disabled="!isDrawer" clearable/>  
          </n-form-item-gi>
        </n-grid>
      </n-form>
      <div class="update-storage-canvas" :style="{ width: maxCanvasWidth + 'px', height: maxCanvasHeight + 'px' }">
        <CanvasCabinet ref="canvasCabinetRef" :c_width="canvasWidth" :c_height="canvasHeight" canSelect :selectedId="selectedDrawerId" @selected="handleSelected"/>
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
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from "vue";
import { storeToRefs } from 'pinia';

import { useViewport } from '../../../composables/useViewport';
import { useStorageStore } from '../../../stores/storage';
import { IUpdateCabinetForm, IDrawCabinet, IUpdateCabinet, ICabinetMaterial, ICabinet, IDrawDrawer, IUpdateDrawer, IStorage } from "../../../models/storage.model";
import CanvasCabinet from "../../Canvas/CanvasCabinet.vue";
import { calculateCanvasDimensions } from "../../../utils/canvas.utils";
import { hydrateCabinet } from "../../../utils/storage.utils";

const props = defineProps<{
  showModal: boolean;
}>();

const emit = defineEmits<{
  (e: "update:showModal", value: boolean): void;
}>();

const canvasCabinetRef = ref<InstanceType<typeof CanvasCabinet> | null>(null);

// The drawer's name is what the modal is opened for, so the caret starts in it — and goes
// back to it whenever another drawer is picked off the canvas. A disabled field cannot
// take focus, so the cabinet-only case is skipped rather than silently failing.
const drawerNameInput = ref<{ focus: () => void } | null>(null);

const focusDrawerName = async () => {
  await nextTick();
  if (isDrawer.value) drawerNameInput.value?.focus();
};

const message = useMessage();

const storageStore = useStorageStore();
const { storage, storagesAll } = storeToRefs(storageStore);

const cabinet = ref<ICabinet>();
const storageId = ref<string | null>(null);

const modalWidth = ref("90%");

const { isPhone, fitWidth } = useViewport();
const maxCanvasWidth = fitWidth(400);
const maxCanvasHeight = computed(() => isPhone.value ? 300 : 500);

const previewStorage = computed(() => {
  if (!cabinet.value) return null;
  return {
    ...cabinet.value,
    ratio: formValue.value.ratio,
    material: formValue.value.material,
    drawers: formValue.value.drawers,
  };
});

const canvasDimensions = computed(() => calculateCanvasDimensions(previewStorage.value, maxCanvasWidth.value, maxCanvasHeight.value));

const canvasWidth = computed(() => canvasDimensions.value.width);
const canvasHeight = computed(() => canvasDimensions.value.height);

const materialOptions = [
  { label: "Plastic", value: "plastic" },
  { label: "Wood", value: "wood" },
  { label: "Metal", value: "metal" }
];

const selectedDrawerId = computed(() => {
  if (formValue.value.drawers?.some(d => d.id === storageId.value)) {
    return storageId.value;
  }
  return null;
});

const formRef = ref<FormInst | null>(null);

const formValue = ref<IUpdateCabinetForm>({
  name: '',
  description: '',
  material: '' as ICabinetMaterial,
  ratio: 1.0,
  drawers: []
});

const formRules = {
  name: {
    required: true,
    message: "Please input the cabinet's name",
    trigger: ["input", "blur"],
  }
};

const show = computed({
  get: () => props.showModal,
  set: (value: boolean) => emit("update:showModal", value),
});

const isDrawer = computed(() => previewStorage.value?.drawers?.some(d => d.id === storageId.value));
const selectedDrawerIndex = computed(() => formValue.value.drawers?.findIndex(d => d.id === storageId.value));
const drawerNameValidation = computed(() => drawerName.value ? '' : 'error');

const drawerName = computed({
  get: () =>  {
    if(!formValue.value?.drawers || isNaN(selectedDrawerIndex.value)) return '';
    else return formValue.value.drawers[selectedDrawerIndex.value]?.name || '';
  },
  set(value: string) {
    if (isDrawer.value) {
      formValue.value.drawers[selectedDrawerIndex.value].name = value;
    }
  }
});

const drawerDesc = computed({
  get: () =>  {
    if(!formValue.value?.drawers || isNaN(selectedDrawerIndex.value)) return '';
    else return formValue.value.drawers[selectedDrawerIndex.value]?.description || '';
  },  
  set(value: string) {
    if (isDrawer.value) {
      formValue.value.drawers[selectedDrawerIndex.value].description = value;
    }
  }
});

onMounted(() => {
  updateModalWidth();

  storageId.value = storage.value?.id;

  // A drawer only ever carries its cabinet one reference deep, so the drawers hanging off
  // that cabinet arrive as raw paths rather than documents. Walking the flat list by id
  // gives the same drawers whichever of the two the modal was opened from.
  const hydrated = hydrateCabinet(storage.value, storagesAll.value as IStorage[]);

  cabinet.value = hydrated as unknown as ICabinet;
  formValue.value.name = cabinet.value?.name || '';
  formValue.value.description = cabinet.value?.description || '';
  formValue.value.material = cabinet.value?.material || 'plastic';
  formValue.value.ratio = cabinet.value?.ratio || 1.0;
  // Copies, so what is typed here only reaches the drawers on save, not the list behind the
  // modal. `id` is spelled out because VueFire hangs it off the document as a non-enumerable
  // property, which a spread leaves behind.
  formValue.value.drawers = ((hydrated?.drawers || []) as unknown as IStorage[]).map(drawer => ({ ...drawer, id: drawer.id }));

  drawStorage();
  focusDrawerName();
  window.addEventListener("resize", updateModalWidth);
});

onBeforeUnmount(() => {
  window.removeEventListener("resize", updateModalWidth);
});

const handleSelected = (id: string) => {
  storageId.value = id;
  drawStorage();
  focusDrawerName();
};

const updateModalWidth = () => {
  const width = window.innerWidth;
  if (width > 1200) {
    modalWidth.value = "85vw";
  } else if (width > 768) {
    modalWidth.value = "90vw";
  } else {
    modalWidth.value = "95%";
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

  for(const drawer of formValue.value.drawers as IUpdateDrawer[]) {
    if(!drawer.name) {
      message.error("All drawers must have at least a name.");
      storageId.value = drawer.id;
      return;
    }
  }

  const cab: IUpdateCabinet = {
    id: cabinet.value?.id as string,
    name: formValue.value.name,
    description: formValue.value.description,
    material: formValue.value.material,
    ratio: formValue.value.ratio,
    drawers: formValue.value.drawers
  };

  try {
    await storageStore.updateStorageCabinet(cab);
    message.success('Cabinet updated successfully.');
    closeModal();

  } catch {
    message.error('There was an error updating the cabinet.');
  }
};

const drawStorage = async () => {
  await nextTick();

  const cab: IDrawCabinet = {
    material: formValue.value.material,
    ratio: formValue.value.ratio,
    x_units: cabinet.value?.x_units as number,
    y_units: cabinet.value?.y_units as number,
    // The form's copies, so a name typed in draws on the canvas straight away
    drawers: formValue.value.drawers as unknown as IDrawDrawer[]
  };

  canvasCabinetRef.value?.draw(cab);
};
</script>

<style scoped lang="sass">
.update-storage
  display: grid
  grid-template-columns: 1fr auto
  gap: 32px
  margin-bottom: 48px

.update-storage-canvas
  display: flex
  justify-content: center
  align-self: center
  align-items: center
  margin-left: 16px
  flex-shrink: 0

@media (max-width: 767px)
  .update-storage
    grid-template-columns: minmax(0, 1fr)
    gap: 8px
    margin-bottom: 16px

  .update-storage-canvas
    justify-self: center
    margin-left: 0
</style>
