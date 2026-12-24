import { doc } from 'firebase/firestore';
import { defineStore, storeToRefs } from 'pinia';
import { computed, ref, watch } from 'vue';
import { useCollection, useDocument } from 'vuefire';
import storageService, { getBoxColors, addBoxColor } from '../services/storage.service';
import { ICreateBox, ICreateCabinet, ICreateOrganizer, IUpdateBox, IUpdateCabinet, IUpdateDrawer, IUpdateOrganizer, IUpdateSlot, IStorage } from '../models/storage.model';
import { useUserStore } from './user';
import { buildStorageTree, searchStorages as filterStorages } from '../utils/storage.utils';

export const useStorageStore = defineStore('storageStore', () => {
  const { userId } = storeToRefs(useUserStore());
  const storageId = ref<string | null>(null);

  const storageDoc = computed(() => {
    // userId is part of the path, so an empty one has to unbind rather than build it
    return userId.value && storageId.value ? doc(storageService.getStoragesColl(userId.value), storageId.value) : null;
  });

  const storageSearch = ref('');
  const isStorageSearchActive = computed(() => storageSearch.value.trim().length > 0);

  // Derived from userId, so switching accounts rebuilds the queries against the new
  // user's collection instead of keeping the previous user's data on screen
  const storagesThingsQuery = computed(() => userId.value ? storageService.storagesThingsQuery(userId.value) : null);

  // Storages point at each other in a loop: a cabinet lists its drawers, and every one
  // of those points back at the cabinet. VueFire follows references two levels deep by
  // default, so it walks straight into that loop — it resolves each drawer inside the
  // cabinet and then subscribes to their `parent` again, and a burst of snapshots (a swap
  // rewrites two drawers and two cabinets at once) can land while one of those nested
  // slots still holds the raw path string, which VueFire then tries to write through.
  //
  // One level is all this app reads off a reference anyway — a parent's name, size and
  // ratio. Anything deeper is walked over the flat list instead, by id.
  const REF_DEPTH = { maxRefDepth: 1 };

  const _storage = useDocument(storageDoc, REF_DEPTH);
  const storage = computed(() => storageId.value ? _storage.value : null);
  const storagePending = _storage.pending;
  const { data: storagesAll, pending: storagesAllPending } = useCollection(computed(() => userId.value ? storageService.getStoragesColl(userId.value) : null), REF_DEPTH);
  const storagesThings = useCollection(storagesThingsQuery);

  // The whole collection is already bound above, so searching it here costs no reads
  // and is not held to what Firestore can index: words match in any order, anywhere
  // in the name, and against the description and the storages above it
  const storages = computed(() => filterStorages(storagesAll.value as IStorage[], storageSearch.value));
  const containers = computed(() => storages.value.filter(s => s.type === 'box' || s.type === 'cabinet' || s.type === 'organizer'));
  const storageTree = computed(() => buildStorageTree(storagesAll.value as IStorage[]));

  const storagesById = computed(() => new Map((storagesAll.value as IStorage[]).map(s => [s.id, s])));

  const boxColors = ref<string[]>([]);

  // Nothing from the previous account survives a user switch
  watch(userId, () => {
    storageId.value = null;
    storageSearch.value = '';
    boxColors.value = [];
  });

  async function loadBoxColors() {
    if (!userId.value) return;
    boxColors.value = await getBoxColors(userId.value);
  }

  async function saveBoxColor(color: string) {
    if (!userId.value) return;
    await addBoxColor(userId.value, color);
    await loadBoxColors();
  }

  function setStorageId(id: string) {
    storageId.value = id;
  }

  async function searchStorages(value: string) {
    storageSearch.value = value;
  }

  async function createStorageBox(box: ICreateBox) {
    await storageService.createStorageBox(userId.value, box);
  }

  async function createStorageCabinet(cabinet: ICreateCabinet) {
    await storageService.createStorageCabinet(userId.value, cabinet);
  }

  async function createStorageOrganizer(organizer: ICreateOrganizer) {
    await storageService.createStorageOrganizer(userId.value, organizer);
  }

  async function updateStorageBox(box: IUpdateBox) {
    await storageService.updateStorageBox(userId.value, box);
  }

  async function updateStorageCabinet(cabinet: IUpdateCabinet) {
    await storageService.updateStorageCabinet(userId.value, cabinet);
  }

  async function updateStorageOrganizer(organizer: IUpdateOrganizer) {
    await storageService.updateStorageOrganizer(userId.value, organizer);
  }

  // Reads everything the delete would touch, so the confirmation can spell it out
  async function getStorageDeletionImpact(id: string) {
    return await storageService.getStorageDeletionImpact(userId.value, id);
  }

  async function deleteStorage(id: string) {
    await storageService.deleteStorage(userId.value, id);

    // Drop the selection so nothing stays bound to a deleted document
    if (storageId.value === id) storageId.value = '';
  }

  async function swapStorages(id1: string, id2: string) {
    await storageService.swapStorages(userId.value, id1, id2);
  }

  async function updateDrawer(drawer: IUpdateDrawer) {
    await storageService.updateDrawer(userId.value, drawer);
  }

  async function updateSlot(slot: IUpdateSlot) {
    await storageService.updateSlot(userId.value, slot);
  }

  return {
    storageId,
    storage,
    storagePending,
    storagesAllPending,
    storagesAll,
    storagesById,
    storages,
    containers,
    storageSearch,
    isStorageSearchActive,
    storagesThings,
    storageTree,
    setStorageId,
    searchStorages,
    createStorageBox,
    createStorageCabinet,
    createStorageOrganizer,
    updateStorageBox,
    updateStorageCabinet,
    updateStorageOrganizer,
    updateDrawer,
    updateSlot,
    getStorageDeletionImpact,
    deleteStorage,
    swapStorages,
    boxColors,
    loadBoxColors,
    saveBoxColor,
    $reset: () => {
      storageId.value = null;
      storageSearch.value = '';
      boxColors.value = [];
    }
  };
});
