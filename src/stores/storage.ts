import { defineStore, storeToRefs } from 'pinia';
import { computed, nextTick, ref, watch } from 'vue';
import { useCollection } from 'vuefire';
import storageService, { getBoxColors, addBoxColor } from '../services/storage.service';
import { ICreateBox, ICreateCabinet, ICreateOrganizer, IUpdateBox, IUpdateCabinet, IUpdateDrawer, IUpdateOrganizer, IUpdateSlot, IStorage } from '../models/storage.model';
import { IThing } from '../models/thing.model';
import { useUserStore } from './user';
import { buildStorageTree, getStorageId, linkStorages, searchStorages as filterStorages } from '../utils/storage.utils';

export const useStorageStore = defineStore('storageStore', () => {
  const { userId } = storeToRefs(useUserStore());
  const storageId = ref<string | null>(null);

  const storageSearch = ref('');
  const isStorageSearchActive = computed(() => storageSearch.value.trim().length > 0);

  // References are left as paths and joined here by id. VueFire can follow them itself,
  // but a swap rewrites several documents at once and it then leaves some of them holding
  // the old parent, or the bare path, until the page is reloaded.
  const REF_DEPTH = { maxRefDepth: 0 };

  // Derived from userId, so switching accounts rebuilds the queries against the new
  // user's collection instead of keeping the previous user's data on screen
  const storagesQuery = computed(() => userId.value ? storageService.getStoragesColl(userId.value) : null);
  const { data: storageDocs, pending: storagesAllPending } = useCollection(storagesQuery, REF_DEPTH);

  const storagesAll = computed(() => linkStorages(storageDocs.value as unknown as IStorage[]));
  const storagesById = computed(() => new Map(storagesAll.value.map(s => [s.id, s])));
  const storage = computed(() => (storageId.value && storagesById.value.get(storageId.value)) || null);

  // The storages something can be put in: a cabinet or an organizer only holds its divisions
  const storagesThings = computed(() => storagesAll.value.filter(s => s.type === 'box' || s.type === 'drawer' || s.type === 'slot'));

  const storageThingsQuery = computed(() =>
    userId.value && storageId.value ? storageService.thingsInStorageQuery(userId.value, storageId.value) : null
  );
  const storageThingDocs = useCollection<IThing>(storageThingsQuery, REF_DEPTH);
  // The previous storage's things stay bound until the next ones arrive
  const storageThings = computed(() =>
    (storageThingDocs.value as IThing[]).filter(thing => thing.storages?.some(ref => getStorageId(ref) === storageId.value))
  );

  // The whole collection is already bound above, so searching it here costs no reads
  // and is not held to what Firestore can index: words match in any order, anywhere
  // in the name, and against the description and the storages above it
  const storages = computed(() => filterStorages(storagesAll.value, storageSearch.value));
  const containers = computed(() => storages.value.filter(s => s.type === 'box' || s.type === 'cabinet' || s.type === 'organizer'));
  const storageTree = computed(() => buildStorageTree(storagesAll.value));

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

  // A storage that was just created takes a moment to arrive in the list. Selecting it
  // before then would leave the page with nothing to show
  function selectWhenLoaded(id: string) {
    const stop = watch(storagesById, (byId) => {
      if (!byId.has(id)) return;
      storageId.value = id;
      nextTick(() => stop());
    }, { immediate: true });
  }

  async function searchStorages(value: string) {
    storageSearch.value = value;
  }

  async function createStorageBox(box: ICreateBox) {
    return await storageService.createStorageBox(userId.value, box);
  }

  async function createStorageCabinet(cabinet: ICreateCabinet) {
    return await storageService.createStorageCabinet(userId.value, cabinet);
  }

  async function createStorageOrganizer(organizer: ICreateOrganizer) {
    return await storageService.createStorageOrganizer(userId.value, organizer);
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
    storagesAllPending,
    storagesAll,
    storagesById,
    storages,
    containers,
    storageSearch,
    isStorageSearchActive,
    storagesThings,
    storageThings,
    storageTree,
    setStorageId,
    selectWhenLoaded,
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
