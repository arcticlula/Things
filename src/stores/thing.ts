import { doc } from 'firebase/firestore';
import { defineStore, storeToRefs } from 'pinia';
import { computed, ref, watch } from 'vue';
import { useCollection, useDocument } from 'vuefire';

import thingService from '../services/thing.service';
import { IDBTag } from '../models/tag.model';
import { ICreateThing, IDBThing, IThing, IUpdateThing } from '../models/thing.model';
import tagService from '../services/tag.service';
import { useUserStore } from './user';

export const useThingStore = defineStore('thingStore', () => {
  const { userId } = storeToRefs(useUserStore());
  const thingId = ref('xixi');
  const PAGE_SIZE = 15;

  const thingDoc = computed(() =>
    userId.value ? doc(thingService.getThingsColl(userId.value), thingId.value) : null
  );

  const searchTerm = ref('');
  const listMode = ref<'search' | 'unassigned'>('search');
  const hasMoreThings = ref(true);

  // Derived from userId, so switching accounts rebuilds the query against the new
  // user's collection instead of keeping the previous user's data on screen
  const thingsQuery = computed(() => {
    if (!userId.value) return null;

    return listMode.value === 'unassigned'
      ? thingService.buildUnassignedThingsQuery(userId.value)
      : thingService.buildThingsQuery(userId.value, searchTerm.value);
  });

  const thing = useDocument(thingDoc);
  const thingsCollection = useCollection<IThing>(thingsQuery);

  const isSearching = ref(false);
  const manualSearchResults = ref<IThing[]>([]);

  const things = computed(() => isSearching.value ? manualSearchResults.value : thingsCollection.value);

  // Nothing from the previous account survives a user switch
  watch(userId, () => {
    thingId.value = 'xixi';
    searchTerm.value = '';
    listMode.value = 'search';
    isSearching.value = false;
    manualSearchResults.value = [];
    hasMoreThings.value = true;
  });

  // Only the plain browse list is paged — it is the one query carrying a limit
  watch(thingsCollection, (newThings) => {
    if (!isSearching.value && newThings && newThings.length < PAGE_SIZE) {
      hasMoreThings.value = false;
    }
  });

  function setThingId(id: string) {
    thingId.value = id;
  }

  // Bumped by every search, so a slow response cannot overwrite a newer one's results.
  // Searches fire as the user types now, so they do overlap.
  let searchRequestId = 0;

  async function searchThings(value: string, tagValue: string) {
    const requestId = ++searchRequestId;
    listMode.value = 'search';
    searchTerm.value = value;

    if (!value && !tagValue) {
      isSearching.value = false;
      // Back to the plain browse list, the one query that pages
      hasMoreThings.value = true;
      return;
    }

    isSearching.value = true;

    // Name matches are read without a limit and the tag path resolves every reference,
    // so the results below are already the complete set. Asking for a page after them
    // would re-append rows that are on screen: the cursor is the last item of a merged
    // list whose order has nothing to do with the name ordering the query walks.
    hasMoreThings.value = false;
    let results: IThing[] = [];

    // Check if filtering by group
    const isGroupFilter = tagValue.startsWith('group:');
    const groupName = isGroupFilter ? tagValue.substring(6) : '';

    if (tagValue && value) {
      let thingsByTag: IDBThing[] = [];

      if (isGroupFilter) {
        thingsByTag = await thingService.getThingsByGroup(userId.value, groupName);
      } else {
        // Single tag filter
        const tag = await tagService.getTagByExactName(userId.value, tagValue);
        if (tag && tag.things) {
          const thingIds = tag.things.map((ref) => ref.id);
          thingsByTag = await thingService.getThingsByIds(userId.value, thingIds);
        }
      }

      const thingsByName = await thingService.getThingsByName(userId.value, value);
      const nameSet = new Set(thingsByName.map(t => t.id));

      // Only keep things that are in both results
      results = thingsByTag.filter(t => nameSet.has(t.id)) as IThing[];
    } else if (tagValue) {
      if (isGroupFilter) {
        // Get things by group - filters client-side by tag.group.name
        const thingsByTag = await thingService.getThingsByGroup(userId.value, groupName);
        results = thingsByTag as IThing[];
      } else {
        // Single tag filter
        const tag = await tagService.getTagByExactName(userId.value, tagValue);

        if (tag && tag.things) {
          const thingIds = tag.things.map((ref) => ref.id);
          const thingsByTag = await thingService.getThingsByIds(userId.value, thingIds);
          results = thingsByTag as IThing[];
        }
      }
    } else if (value) {
      const thingsByName = await thingService.getThingsByName(userId.value, value);
      const tags = await tagService.getTagsByName(userId.value, value);

      const thingIdsFromTags = new Set<string>();
      tags.forEach((tag: IDBTag) => {
        if (tag.things) {
          tag.things.forEach((ref) => thingIdsFromTags.add(ref.id));
        }
      });

      const thingsByTag = await thingService.getThingsByIds(userId.value, Array.from(thingIdsFromTags));

      const mergedMap = new Map();
      thingsByName.forEach((t) => mergedMap.set(t.id, t));
      thingsByTag.forEach((t) => mergedMap.set(t.id, t));

      results = Array.from(mergedMap.values()) as IThing[];
    }

    // A newer search started while this one was in flight; its results win
    if (requestId !== searchRequestId) return;

    manualSearchResults.value = results;
  }

  function fetchUnassignedThings() {
    isSearching.value = false;
    // Unbounded as well, so the bound collection is already everything
    hasMoreThings.value = false;
    listMode.value = 'unassigned';
  }

  async function createThing(thing: ICreateThing) {
    await thingService.createThing(userId.value, thing);
  }

  async function updateThing(thing: IUpdateThing) {
    await thingService.updateThing(userId.value, thing);

    if (isSearching.value) {
      const index = manualSearchResults.value.findIndex(t => t.id === thing.id);
      if (index !== -1) {
        // Fetch updated data to ensure consistency
        const updatedThings = await thingService.getThingsByIds(userId.value, [thing.id]);
        if (updatedThings.length > 0) {
          manualSearchResults.value[index] = updatedThings[0] as IThing;
        }
      }
    }
  }

  // Reads everything the delete would touch, so the confirmation can spell it out
  async function getThingDeletionImpact(id: string) {
    return await thingService.getThingDeletionImpact(userId.value, id);
  }

  async function deleteThing(id: string) {
    await thingService.deleteThing(userId.value, id);

    manualSearchResults.value = manualSearchResults.value.filter(t => t.id !== id);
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

  // A page can overlap what is already listed, and the table keys rows by id, so the
  // same document arriving twice renders twice. Ids decide what actually gets added.
  function appendUnique(listed: IThing[], incoming: IThing[]) {
    const listedIds = new Set(listed.map(thing => thing.id));
    return [...listed, ...incoming.filter(thing => !listedIds.has(thing.id))];
  }

  async function loadMore() {
    const currentThings = isSearching.value ? manualSearchResults.value : thingsCollection.value;
    const moreThings = await thingService.loadMoreThings(currentThings, userId.value, thingsQuery.value);

    if (moreThings.length < PAGE_SIZE) {
      hasMoreThings.value = false;
    }

    if (moreThings.length > 0) {
      if (isSearching.value) {
        manualSearchResults.value = appendUnique(manualSearchResults.value, moreThings as IThing[]);
      } else {
        // For regular collection, we need to manually append since VueFire won't update with startAfter
        // We'll switch to manual mode to show the combined results
        isSearching.value = true;
        manualSearchResults.value = appendUnique(thingsCollection.value as IThing[], moreThings as IThing[]);
      }
    }
  }

  return {
    thing,
    thingId,
    things,
    hasMoreThings,
    setThingId,
    searchThings,
    fetchUnassignedThings,
    createThing,
    updateThing,
    getThingDeletionImpact,
    deleteThing,
    addThingToStorage,
    removeThingFromStorage,
    moveThingsToStorage,
    loadMore,
    $reset: () => {
      thingId.value = 'xixi';
      searchTerm.value = '';
      listMode.value = 'search';
      isSearching.value = false;
      manualSearchResults.value = [];
      hasMoreThings.value = true;
    }
  };
});
