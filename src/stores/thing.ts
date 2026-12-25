import { doc } from 'firebase/firestore';
import { defineStore, storeToRefs } from 'pinia';
import { computed, ref, watch } from 'vue';
import { useCollection, useDocument } from 'vuefire';

import thingService from '../services/thing.service';
import { IStorage } from '../models/storage.model';
import { ICreateThing, IThing, IUpdateThing } from '../models/thing.model';
import { compareThings, indexThings, searchThings as filterThings } from '../utils/thing.utils';
import { useStorageStore } from './storage';
import { useUserStore } from './user';

export const useThingStore = defineStore('thingStore', () => {
  const { userId } = storeToRefs(useUserStore());
  const { storagesById } = storeToRefs(useStorageStore());
  const thingId = ref('xixi');

  const thingDoc = computed(() =>
    userId.value ? doc(thingService.getThingsColl(userId.value), thingId.value) : null
  );

  const searchTerm = ref('');
  // A tag name, or a tag group's name behind "group:"
  const tagFilter = ref('');
  const listMode = ref<'search' | 'unassigned'>('search');
  // Reading every thing costs one read each, so it waits until something needs them:
  // a search, or scrolling past the first page
  const wantsAll = ref(false);

  // Derived from userId, so switching accounts rebuilds the queries against the new
  // user's collection instead of keeping the previous user's data on screen
  const firstThingsQuery = computed(() =>
    userId.value && listMode.value === 'search' ? thingService.buildFirstThingsQuery(userId.value) : null
  );
  const unassignedQuery = computed(() =>
    userId.value && listMode.value === 'unassigned' ? thingService.buildUnassignedThingsQuery(userId.value) : null
  );
  const allThingsQuery = computed(() =>
    userId.value && wantsAll.value ? thingService.getThingsColl(userId.value) : null
  );

  // Lists only need a storage's id, which the unresolved path already ends in. Following
  // the references would subscribe to every storage once per thing.
  const REF_DEPTH = { maxRefDepth: 0 };

  const thing = useDocument(thingDoc, REF_DEPTH);
  const firstThings = useCollection<IThing>(firstThingsQuery, REF_DEPTH);
  const unassignedThings = useCollection<IThing>(unassignedQuery, REF_DEPTH);
  const { data: allThings, pending: allThingsPending } = useCollection<IThing>(allThingsQuery, REF_DEPTH);

  const allThingsLoaded = computed(() => wantsAll.value && !allThingsPending.value);
  const isSearching = computed(() => listMode.value === 'search' && (!!searchTerm.value.trim() || !!tagFilter.value));
  const isSearchPending = computed(() => isSearching.value && !allThingsLoaded.value);

  // The whole collection stays bound once loaded, so searching costs no further reads,
  // is not held to the prefix matches Firestore can index, and results stay live
  const indexedThings = computed(() => indexThings(allThings.value as IThing[], storagesById.value as Map<string, IStorage>));

  const things = computed<IThing[]>(() => {
    if (listMode.value === 'unassigned') return [...unassignedThings.value as IThing[]].sort(compareThings);
    if (isSearching.value) {
      return allThingsLoaded.value ? filterThings(indexedThings.value, searchTerm.value, tagFilter.value) : [];
    }

    return [...(allThingsLoaded.value ? allThings.value : firstThings.value) as IThing[]].sort(compareThings);
  });

  const hasMoreThings = computed(() =>
    listMode.value === 'search' && !isSearching.value && !wantsAll.value && firstThings.value.length >= thingService.PAGE_SIZE
  );

  const reset = () => {
    thingId.value = 'xixi';
    searchTerm.value = '';
    tagFilter.value = '';
    listMode.value = 'search';
    wantsAll.value = false;
  };

  // Nothing from the previous account survives a user switch
  watch(userId, reset);

  function setThingId(id: string) {
    thingId.value = id;
  }

  function loadAllThings() {
    wantsAll.value = true;
  }

  function searchThings(value: string, tagValue: string) {
    listMode.value = 'search';
    searchTerm.value = value;
    tagFilter.value = tagValue;
    if (isSearching.value) loadAllThings();
  }

  function fetchUnassignedThings() {
    listMode.value = 'unassigned';
  }

  async function createThing(thing: ICreateThing) {
    await thingService.createThing(userId.value, thing);
  }

  async function updateThing(thing: IUpdateThing) {
    await thingService.updateThing(userId.value, thing);
  }

  // Reads everything the delete would touch, so the confirmation can spell it out
  async function getThingDeletionImpact(id: string) {
    return await thingService.getThingDeletionImpact(userId.value, id);
  }

  async function deleteThing(id: string) {
    await thingService.deleteThing(userId.value, id);

    // Drop the selection so nothing stays bound to a deleted document
    if (thingId.value === id) thingId.value = 'xixi';
  }

  async function addThingToStorage(thingId: string, storageId: string) {
    await thingService.addThingToStorage(userId.value, thingId, storageId);
  }

  async function removeThingFromStorage(thingId: string, storageId: string) {
    await thingService.removeThingFromStorage(userId.value, thingId, storageId);
  }

  // One transaction for the whole selection, so a move can't leave a thing in both
  // storages or in neither. A null target unassigns instead of moving.
  async function moveThingsToStorage(thingIds: string[], fromStorageId: string, toStorageId: string | null) {
    await thingService.moveThingsToStorage(userId.value, thingIds, fromStorageId, toStorageId);
  }

  return {
    thing,
    thingId,
    things,
    searchTerm,
    isSearching,
    isSearchPending,
    hasMoreThings,
    setThingId,
    loadAllThings,
    searchThings,
    fetchUnassignedThings,
    createThing,
    updateThing,
    getThingDeletionImpact,
    deleteThing,
    addThingToStorage,
    removeThingFromStorage,
    moveThingsToStorage,
    $reset: reset
  };
});
