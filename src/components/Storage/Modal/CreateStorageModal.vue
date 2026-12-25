<template>
  <n-modal
    :show="show"
    preset="card"
    :title="cloneFrom ? `Clone ${cloneFrom.name}` : 'Create New Storage'"
    :style="{ width: 'min(1080px, 95vw)' }"
    :mask-closable="false"
    @update:show="closeModal"
  >
    <div class="create-storage">
      <n-form ref="formRef" class="create-storage-form" :model="formValue" :rules="formRules" @submit.prevent="createStorage(false)">
        <div class="type-options" role="radiogroup" aria-label="Type of storage">
          <button
            v-for="option in typeOptions"
            :key="option.value"
            type="button"
            role="radio"
            class="type-option"
            :class="{ 'is-active': type === option.value }"
            :aria-checked="type === option.value"
            @click="selectType(option.value)"
          >
            <n-icon :component="option.icon" size="22" />
            <span class="type-option-name">{{ option.label }}</span>
            <span class="type-option-hint">{{ option.hint }}</span>
          </button>
        </div>

        <n-form-item label="Name" path="name">
          <n-input ref="nameRef" v-model:value="formValue.name" :placeholder="`e.g. ${typeOption.example}`" @keydown.enter.prevent="createStorage(false)" />
        </n-form-item>

        <div class="form-row">
          <n-form-item v-if="typeOption.materials.length > 1" class="material-item" label="Material">
            <n-radio-group :value="material" @update:value="selectMaterial">
              <n-radio-button v-for="option in typeOption.materials" :key="option" :value="option" :label="materialLabels[option]" />
            </n-radio-group>
          </n-form-item>
          <n-form-item v-if="type === 'box'" label="Lid">
            <n-switch v-model:value="formValue.boxLid" />
          </n-form-item>
        </div>

        <n-form-item v-if="type !== 'cabinet'" label="Kept inside">
          <n-select v-model:value="formValue.parent" placeholder="Nothing, it stands on its own" filterable clearable :options="storageOptions" />
          <template #feedback>
            <n-button v-if="parentSuggestion" text type="primary" size="small" @click="formValue.parent = parentSuggestion.value">
              Put it in {{ parentSuggestion.label }}
            </n-button>
          </template>
        </n-form-item>

        <div class="form-row">
          <n-form-item :label="type === 'box' ? 'Width' : 'Columns'">
            <n-input-number :value="formValue.x_units" :min="1" :max="MAX_GRID_UNITS" :precision="0" @update:value="setSize('x_units', $event)" />
          </n-form-item>
          <n-form-item :label="type === 'box' ? 'Height' : 'Rows'">
            <n-input-number :value="formValue.y_units" :min="1" :max="MAX_GRID_UNITS" :precision="0" @update:value="setSize('y_units', $event)" />
          </n-form-item>
          <n-form-item v-if="type === 'box'" label="Depth">
            <n-input-number :value="formValue.depth" :min="1" :max="MAX_GRID_UNITS" :precision="0" @update:value="setSize('depth', $event)" />
          </n-form-item>
        </div>

        <n-form-item v-if="type === 'box'" label="Color">
          <div class="color-options">
            <button
              v-for="color in colorOptions"
              :key="color"
              type="button"
              class="color-option"
              :class="{ 'is-active': color.toLowerCase() === formValue.color.toLowerCase() }"
              :style="{ background: color }"
              :aria-label="`Use color ${color}`"
              :aria-pressed="color.toLowerCase() === formValue.color.toLowerCase()"
              @click="pickColor(color)"
            />
            <n-color-picker class="color-picker" :value="formValue.color" :show-alpha="false" :modes="['hex']" :swatches="boxColors" @update:value="pickColor" />
          </div>
        </n-form-item>

        <div v-else class="form-row">
          <n-form-item :label="`${capitalize(term)} shape`">
            <div class="shape-fields">
              <n-select :value="customShape ? 'custom' : formValue.ratio" :options="shapeOptions" @update:value="selectShape" />
              <n-input-number v-if="customShape" :value="formValue.ratio" :min="0.1" :max="10" :step="0.1" @update:value="formValue.ratio = $event || formValue.ratio">
                <template #suffix>w/h</template>
              </n-input-number>
            </div>
          </n-form-item>
          <n-form-item :label="`${capitalize(term)} names`">
            <n-input v-model:value="prefix" class="prefix-input" :placeholder="capitalize(term)">
              <template #suffix><n-text depth="3">1, 2, 3…</n-text></template>
            </n-input>
          </n-form-item>
        </div>

        <n-form-item label="Description" :show-feedback="false">
          <n-input v-model:value="formValue.description" type="textarea" placeholder="Optional" :autosize="{ minRows: 1, maxRows: 4 }" />
        </n-form-item>
      </n-form>

      <div class="create-storage-preview">
        <CanvasBox v-if="type === 'box'" :c_width="previewSize" :c_height="boxPreviewHeight" :storage="previewBox" fill />
        <template v-else>
          <LayoutEditor
            :key="layoutKey"
            :cells="cells"
            :columns="formValue.x_units"
            :rows="formValue.y_units"
            :ratio="formValue.ratio"
            :material="material"
            :prefix="prefix"
            :term="term"
            :maxWidth="previewSize"
            :maxHeight="400"
            @update:cells="updateCells"
          />
          <div class="layout-summary">
            <n-text depth="3">{{ cells.length }} {{ term }}{{ cells.length === 1 ? '' : 's' }}</n-text>
            <n-button text size="small" :disabled="history.length === 0" @click="undo">
              <template #icon><n-icon :component="Undo" /></template>
              Undo
            </n-button>
          </div>
        </template>
      </div>
    </div>

    <template #footer>
      <div class="create-storage-actions">
        <n-button :disabled="!!saving" @click="closeModal(false)">Cancel</n-button>
        <n-button :loading="saving === 'another'" :disabled="!!saving" @click="createStorage(true)">Create and add another</n-button>
        <n-button type="primary" :loading="saving === 'once'" :disabled="!!saving" @click="createStorage(false)">Create {{ typeOption.label.toLowerCase() }}</n-button>
      </div>
    </template>
  </n-modal>
</template>

<script setup lang="ts">
import Undo from '@vicons/carbon/Undo';
import { CubeOutline, FileTrayStackedOutline, GridOutline } from '@vicons/ionicons5';
import type { FormInst, InputInst } from 'naive-ui';
import { useMessage } from 'naive-ui';
import { storeToRefs } from 'pinia';
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue';

import { IBoxMaterial, ICabinetMaterial, ICreateDivision, IOrganizerMaterial, IStorage, ITypeContainer } from '../../../models/storage.model';
import { useStorageStore } from '../../../stores/storage';
import { cellLabel, fitLayout, ILayoutCell, MAX_DIVISIONS, MAX_GRID_UNITS, nextName } from '../../../utils/layout.utils';
import { buildParentOptions, getParentId } from '../../../utils/storage.utils';

import CanvasBox from '../../Canvas/CanvasBox.vue';
import LayoutEditor from '../LayoutEditor.vue';

type Material = IBoxMaterial | ICabinetMaterial | IOrganizerMaterial;

const props = defineProps<{
  showModal: boolean;
  cloneFrom?: IStorage | null;
}>();

const emit = defineEmits<{
  (e: 'update:showModal', value: boolean): void;
}>();

const show = computed({
  get: () => props.showModal,
  set: (value: boolean) => emit('update:showModal', value)
});

const message = useMessage();

const storageStore = useStorageStore();
const { storage, storagesThings, storagesById, boxColors } = storeToRefs(storageStore);

const DEFAULT_COLORS: Record<IBoxMaterial, string> = { plastic: '#A0D0FF', cardboard: '#755C43' };

const materialLabels: Record<Material, string> = { plastic: 'Plastic', wood: 'Wood', metal: 'Metal', cardboard: 'Cardboard' };

const typeOptions: { value: ITypeContainer; label: string; hint: string; example: string; icon: typeof CubeOutline; materials: Material[] }[] = [
  { value: 'cabinet', label: 'Cabinet', hint: 'Has drawers', example: 'Workshop cabinet', icon: FileTrayStackedOutline, materials: ['plastic', 'wood', 'metal'] },
  { value: 'organizer', label: 'Organizer', hint: 'Has slots', example: 'Screw organizer', icon: GridOutline, materials: ['plastic'] },
  { value: 'box', label: 'Box', hint: 'One open space', example: 'Cable box', icon: CubeOutline, materials: ['plastic', 'cardboard'] }
];

const DEFAULT_SIZES: Record<ITypeContainer, { x_units: number; y_units: number }> = {
  cabinet: { x_units: 3, y_units: 7 },
  organizer: { x_units: 4, y_units: 3 },
  box: { x_units: 4, y_units: 3 }
};

const type = ref<ITypeContainer>('cabinet');
const material = ref<Material>('plastic');
const typeOption = computed(() => typeOptions.find(({ value }) => value === type.value)!);
const term = computed(() => (type.value === 'organizer' ? 'slot' : 'drawer'));
const capitalize = (text: string) => text[0].toUpperCase() + text.slice(1);

const formRef = ref<FormInst | null>(null);
const nameRef = ref<InputInst | null>(null);

const formValue = ref({
  name: '',
  description: '',
  ...DEFAULT_SIZES.cabinet,
  ratio: 1,
  parent: null as string | null,
  depth: 2,
  boxLid: false,
  color: DEFAULT_COLORS.plastic
});

const formRules = {
  name: {
    required: true,
    whitespace: true,
    message: 'Give it a name so you can find it later',
    // Not on blur: the field has focus from the start, so any other click would raise it
    trigger: 'input'
  }
};

// Until a size or a color is chosen by hand, each type and material brings its own
const sizeTouched = ref(false);
const colorTouched = ref(false);

const prefix = ref('Drawer');
const cells = ref<ILayoutCell[]>([]);
const history = ref<{ cells: ILayoutCell[]; x_units: number; y_units: number }[]>([]);
// Changing it starts the layout editor afresh, with nothing selected
const layoutKey = ref(0);

const saving = ref<'once' | 'another' | null>(null);

const shapeOptions = [
  { value: 0.5, label: 'Tall (1:2)' },
  { value: 1, label: 'Square (1:1)' },
  { value: 1.5, label: 'Slightly wide (3:2)' },
  { value: 2, label: 'Wide (2:1)' },
  { value: 3, label: 'Very wide (3:1)' },
  { value: 4, label: 'Extra wide (4:1)' },
  { value: 'custom', label: 'Custom' }
];
const customShape = ref(false);

const selectShape = (value: number | 'custom') => {
  customShape.value = value === 'custom';
  if (value !== 'custom') formValue.value.ratio = value;
};

const storageOptions = computed(() => buildParentOptions(storagesThings.value, storagesById.value));

// Whatever is open in the list is the likeliest place for a new box, but only a guess
const parentSuggestion = computed(() =>
  formValue.value.parent ? undefined : storageOptions.value.find(({ value }) => value === storage.value?.id)
);

const colorOptions = computed(() => {
  const colors = [...Object.values(DEFAULT_COLORS), ...boxColors.value].map(color => color.toUpperCase());
  return [...new Set(colors)].slice(0, 10);
});

const windowWidth = ref(window.innerWidth);
// Less the padding of the window and of the panel around the preview
const previewSize = computed(() => Math.min(400, Math.floor(windowWidth.value * 0.95) - 88));
const boxPreviewHeight = computed(() => Math.min(previewSize.value, 300));

const previewBox = computed(() => ({
  type: 'box',
  material: material.value,
  x_units: formValue.value.x_units,
  y_units: formValue.value.y_units,
  depth: formValue.value.depth,
  lid: formValue.value.boxLid,
  color: formValue.value.color
} as unknown as IStorage));

const resetLayout = (from: ILayoutCell[] = []) => {
  cells.value = fitLayout(from, formValue.value.x_units, formValue.value.y_units);
  history.value = [];
  layoutKey.value++;
};

const selectType = (value: ITypeContainer) => {
  if (value === type.value) return;

  type.value = value;
  if (!typeOption.value.materials.includes(material.value)) material.value = typeOption.value.materials[0];
  if (!sizeTouched.value) Object.assign(formValue.value, DEFAULT_SIZES[value]);

  if (value === 'box') {
    applyDefaultColor();
  } else {
    if (['Drawer', 'Slot', ''].includes(prefix.value.trim())) prefix.value = capitalize(term.value);
    resetLayout(cells.value);
  }
};

const selectMaterial = (value: Material) => {
  material.value = value;
  applyDefaultColor();
};

const applyDefaultColor = () => {
  if (type.value === 'box' && !colorTouched.value) formValue.value.color = DEFAULT_COLORS[material.value as IBoxMaterial];
};

const pickColor = (color: string) => {
  colorTouched.value = true;
  formValue.value.color = color;
};

const remember = () => {
  const { x_units, y_units } = formValue.value;
  history.value.push({ cells: cells.value, x_units, y_units });
};

const setSize = (field: 'x_units' | 'y_units' | 'depth', value: number | null) => {
  // Null while the field is being retyped
  if (!value || value === formValue.value[field]) return;

  sizeTouched.value = true;
  if (type.value !== 'box') remember();
  formValue.value[field] = value;
  if (type.value !== 'box') cells.value = fitLayout(cells.value, formValue.value.x_units, formValue.value.y_units);
};

const updateCells = (value: ILayoutCell[]) => {
  // Typing a name is not a step to undo, only changes to the grid are
  if (value.length !== cells.value.length) remember();
  cells.value = value;
};

const undo = () => {
  const last = history.value.pop();
  if (!last) return;
  formValue.value.x_units = last.x_units;
  formValue.value.y_units = last.y_units;
  cells.value = last.cells;
  layoutKey.value++;
};

const populateFromClone = (source: IStorage) => {
  type.value = source.type as unknown as ITypeContainer;
  material.value = source.material;
  sizeTouched.value = true;
  colorTouched.value = !!source.color;

  Object.assign(formValue.value, {
    name: `${source.name} (Clone)`,
    description: source.description || '',
    x_units: source.x_units,
    y_units: source.y_units,
    parent: getParentId(source) || null,
    ratio: source.ratio || 1,
    depth: source.depth || 2,
    boxLid: !!source.lid,
    color: source.color || DEFAULT_COLORS[source.material as IBoxMaterial] || DEFAULT_COLORS.plastic
  });

  customShape.value = !shapeOptions.some(({ value }) => value === formValue.value.ratio);

  if (type.value === 'box') return;

  // The grid is copied, the names are not: they tend to say what is in each drawer. The
  // word they are numbered with is kept when they all share one
  const divisions = (type.value === 'cabinet' ? source.drawers : source.slots) as unknown as ILayoutCell[] || [];
  const words = new Set(divisions.map(({ name }) => (name || '').match(/^(.*\S)\s+\d+$/)?.[1]));
  const [word] = words;
  prefix.value = words.size === 1 && word ? word : capitalize(term.value);

  resetLayout(divisions.map(({ x_pos, y_pos, x_units, y_units }) => ({ name: '', x_pos, y_pos, x_units, y_units })));
};

const focusName = async () => {
  await nextTick();
  nameRef.value?.focus();
  if (props.cloneFrom) nameRef.value?.select();
};

const updateWindowWidth = () => {
  windowWidth.value = window.innerWidth;
};

// The parent creates this modal each time it opens, so it always starts from here
if (props.cloneFrom) populateFromClone(props.cloneFrom);
else resetLayout();

onMounted(() => {
  window.addEventListener('resize', updateWindowWidth);
  focusName();
  storageStore.loadBoxColors();
});

onBeforeUnmount(() => {
  window.removeEventListener('resize', updateWindowWidth);
});

const closeModal = (value: boolean = false) => {
  if (saving.value) return;
  show.value = value;
};

const save = () => {
  const { x_units, y_units, ratio, depth, boxLid, color, parent } = formValue.value;
  const common = {
    name: formValue.value.name.trim(),
    description: formValue.value.description,
    type: type.value,
    x_units,
    y_units
  };

  if (type.value === 'box') {
    return storageStore.createStorageBox({
      ...common, material: material.value as IBoxMaterial, depth, lid: boxLid, color, parent: parent || ''
    });
  }

  const divisions: ICreateDivision[] = cells.value.map((cell, index) => ({
    ...cell,
    name: cellLabel(cell, index, prefix.value),
    type: type.value === 'cabinet' ? 'drawer' : 'slot',
    description: ''
  }));

  if (type.value === 'cabinet') {
    return storageStore.createStorageCabinet({ ...common, material: material.value as ICabinetMaterial, ratio, drawers: divisions });
  }
  return storageStore.createStorageOrganizer({
    ...common, material: material.value as IOrganizerMaterial, ratio, slots: divisions, parent: parent || ''
  });
};

const createStorage = async (another: boolean) => {
  if (saving.value) return;

  try {
    await formRef.value?.validate();
  } catch {
    // The message is shown under the field
    nameRef.value?.focus();
    return;
  }

  if (type.value !== 'box' && cells.value.length > MAX_DIVISIONS) {
    message.error(`That is ${cells.value.length} ${term.value}s, and one ${type.value} can have up to ${MAX_DIVISIONS}.`);
    return;
  }

  saving.value = another ? 'another' : 'once';
  const name = formValue.value.name.trim();

  try {
    const id = await save();
    storageStore.selectWhenLoaded(id);
  } catch {
    message.error(`${name} could not be saved. Nothing was created, so you can try again.`);
    saving.value = null;
    return;
  }

  // The box itself is saved by now; a color that is not remembered is no reason to say otherwise
  if (type.value === 'box') storageStore.saveBoxColor(formValue.value.color).catch(() => {});

  message.success(`${name} created.`);
  saving.value = null;

  if (!another) {
    closeModal();
    return;
  }

  // The next one is usually a sibling: same type, size and place, next number
  formValue.value.name = nextName(name);
  await nextTick();
  nameRef.value?.focus();
  nameRef.value?.select();
};
</script>

<style scoped lang="sass">
.create-storage
  display: flex
  gap: 32px
  // As tall as the longest form, so the window stays put when the type changes
  min-height: 595px

.create-storage-form
  flex: 1
  min-width: 0

.create-storage-preview
  display: flex
  flex-direction: column
  align-items: center
  justify-content: center
  box-sizing: border-box
  flex: 0 0 432px
  min-width: 0
  padding: 16px
  border-radius: 8px
  background: rgba(255, 255, 255, 0.05)

.type-options
  display: grid
  grid-template-columns: repeat(3, minmax(0, 1fr))
  gap: 8px
  margin-bottom: 20px

.type-option
  display: flex
  flex-direction: column
  align-items: center
  gap: 2px
  padding: 12px 4px
  border: 1px solid rgba(255, 255, 255, 0.2)
  border-radius: 6px
  background: transparent
  color: inherit
  font: inherit
  cursor: pointer

  &:hover
    border-color: #63e2b7

  &:focus-visible
    outline: 2px solid #63e2b7
    outline-offset: 2px

  &.is-active
    border-color: #63e2b7
    background: rgba(99, 226, 183, 0.12)

.type-option-name
  font-weight: 500

.type-option-hint
  font-size: 12px
  opacity: 0.65

.form-row
  display: flex
  flex-wrap: wrap
  column-gap: 16px

  > *
    flex: 1 1 110px

  :deep(.n-input-number)
    width: 100%

  > .material-item
    flex: 2 1 220px

.shape-fields
  display: flex
  flex-direction: column
  gap: 8px
  width: 100%

.color-options
  display: flex
  flex-wrap: wrap
  align-items: center
  gap: 8px

.color-option
  width: 28px
  height: 28px
  padding: 0
  border: 2px solid rgba(255, 255, 255, 0.2)
  border-radius: 50%
  cursor: pointer

  &.is-active
    border-color: #fff
    box-shadow: 0 0 0 2px #63e2b7

  &:focus-visible
    outline: 2px solid #63e2b7
    outline-offset: 3px

.color-picker
  width: 110px

.layout-summary
  display: flex
  justify-content: space-between
  width: 100%
  max-width: 320px
  margin-top: 8px

.create-storage-actions
  display: flex
  flex-wrap: wrap
  justify-content: flex-end
  gap: 12px

@media (max-width: 900px)
  .create-storage
    flex-direction: column
    gap: 16px
    min-height: 0

  .create-storage-form
    width: 100%

  .create-storage-preview
    flex: none
    width: 100%
</style>
