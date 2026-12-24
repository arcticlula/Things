import { arrayRemove, arrayUnion, collection, doc, DocumentData, documentId, DocumentReference, DocumentSnapshot, getDoc, getDocs, limit, orderBy, query, Query, runTransaction, startAfter, where } from 'firebase/firestore';
import { ref } from 'vue';

import { db } from '../firebase';
import { ICreateThing, IDBCreateThing, IDBThing, IDBUpdateThing, IThingDeletionImpact, IThingLink, IUpdateThing } from '../models/thing.model';
import { calculateT9 } from '../utils/string.utils';

import storageService from './storage.service';
import tagService from './tag.service';
import { IDBTag } from '../models/tag.model';

const getThingsColl = (userId: string) => collection(db, 'users', userId, 'things');

const PAGE_SIZE = 15;
const thingQuery = ref();

// Queries are built from the userId passed in, never cached in this module: a query
// object pins the collection path it was created with, so a cached one would keep
// serving the previous account's data after a user switch.
const buildThingsQuery = (userId: string, value: string) => {
  if (value) {
    const searchStr = value.toLowerCase();
    return query(getThingsColl(userId),
      where('name_lower', '>=', searchStr),
      where('name_lower', '<=', searchStr + '\uf8ff'),
      limit(PAGE_SIZE)
    );
  }

  return query(getThingsColl(userId), orderBy('name_lower', 'asc'), limit(PAGE_SIZE));
};

const buildUnassignedThingsQuery = (userId: string) => query(
  getThingsColl(userId),
  where('storages', '==', null)
);

const selectThingById = async (userId: string, id: string) => {
  thingQuery.value = doc(db, 'users', userId, 'things', id);
};

const getThing = async () => {
  const docSnap = await getDoc(thingQuery.value);

  if (docSnap.exists()) return docSnap.data();
  else return null;
};

const getThingsByName = async (userId: string, value: string) => {
  if (!value) return [];
  const searchStr = value.toLowerCase();
  const q = query(getThingsColl(userId),
    where('name_lower', '>=', searchStr),
    where('name_lower', '<=', searchStr + '\uf8ff')
  );
  const querySnapshot = await getDocs(q);
  return querySnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() as IDBThing })) as IDBThing[];
};

const getThingsByIds = async (userId: string, ids: string[]) => {
  if (!ids || ids.length === 0) return [];

  const chunks = [];
  for (let i = 0; i < ids.length; i += 10) {
    chunks.push(ids.slice(i, i + 10));
  }

  const results: IDBThing[] = [];
  for (const chunk of chunks) {
    const q = query(getThingsColl(userId), where(documentId(), 'in', chunk));
    const querySnapshot = await getDocs(q);
    querySnapshot.forEach((doc) => {
      results.push({ id: doc.id, ...doc.data() as IDBThing });
    });
  }

  return results;
};

const extractGroupNames = (tags?: IDBTag[]): string[] => {
  if (!tags) return [];
  const groups = new Set<string>();
  tags.forEach(tag => {
    if (tag.group?.name) groups.add(tag.group.name);
  });
  return Array.from(groups);
};

const getThingsByGroup = async (userId: string, groupName: string) => {
  const q = query(
    getThingsColl(userId),
    where('groupNames', 'array-contains', groupName),
    limit(PAGE_SIZE)
  );
  const snapshot = await getDocs(q);
  return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() as IDBThing }));
};

const createThing = async (userId: string, localThing: ICreateThing) => {
  await runTransaction(db, async (transaction) => {
    const newThingDocRef = doc(getThingsColl(userId));

    const tagIds = [
      ...localThing.tags.map(t => typeof t === 'string' ? t : t.value)
    ].filter((id): id is string => typeof id === 'string');

    const tagDocs = await Promise.all(
      tagIds.map(tagId => transaction.get(doc(db, 'users', userId, 'tags', tagId)))
    );

    const tags = tagDocs
      .map(tagDoc => {
        const data = tagDoc.data() as IDBTag;
        if (!data) return null;
        return {
          id: tagDoc.id,
          name: data.name,
          name_lower: data.name_lower,
          name_number: calculateT9(data.name),
          group: data?.group || null,
          color: data?.color || null
        };
      })
      .filter(tag => tag !== null);

    const createdTags = await tagService.createTags(transaction, userId, newThingDocRef, localThing.createdTags);
    await tagService.addThingToTags(transaction, userId, newThingDocRef, localThing.tags);

    const allTags = [...tags, ...createdTags];
    const groupNames = extractGroupNames(allTags as IDBTag[]);

    const storageRefs = localThing.storages && localThing.storages.length > 0
      ? localThing.storages.map(storageId => doc(db, 'users', userId, 'storages', storageId))
      : null;

    const thing: IDBCreateThing = {
      name: localThing.name,
      name_lower: localThing.name.toLowerCase(),
      name_number: calculateT9(localThing.name),
      stock: localThing.stock,
      description: localThing.description,
      tags: allTags,
      groupNames: groupNames,
      storages: storageRefs
    };

    if (storageRefs) {
      storageRefs.forEach(storageRef => {
        storageService.addThingToStorage(transaction, newThingDocRef, storageRef);
      });
    }

    transaction.set(newThingDocRef, thing);
  });
}

const updateThing = async (userId: string, localThing: IUpdateThing) => {
  await runTransaction(db, async (transaction) => {
    const thingDocRef = doc(db, 'users', userId, 'things', localThing.id);

    const tagIds = [
      ...localThing.tags.map(t => typeof t === 'string' ? t : t.value)
    ].filter((id): id is string => typeof id === 'string');

    const tagDocs = await Promise.all(
      tagIds.map(tagId => transaction.get(doc(db, 'users', userId, 'tags', tagId)))
    );

    const tags = tagDocs
      .map(tagDoc => {
        const data = tagDoc.data() as IDBTag;
        if (!data) return null;
        return {
          id: tagDoc.id,
          name: data.name,
          name_lower: data.name_lower,
          name_number: calculateT9(data.name),
          group: data?.group || null,
          color: data?.color || null
        };
      })
      .filter(tag => tag !== null);

    const createdTags = await tagService.createTags(transaction, userId, thingDocRef, localThing.createdTags);
    await tagService.addThingToTags(transaction, userId, thingDocRef, localThing.tags);
    // A tag taken off and put back in the same edit arrives in both lists. Removing it
    // would strip the tag's back-reference while the thing keeps the tag, leaving a
    // one-way link that breaks filtering by that tag.
    const keptTagIds = new Set(tagIds);
    const removedTags = localThing.removedTags.filter(removed => !keptTagIds.has(removed.value));

    await tagService.removeThingFromTags(transaction, userId, thingDocRef, removedTags);

    const allTags = [...tags, ...createdTags];
    const groupNames = extractGroupNames(allTags as IDBTag[]);

    const storageRefs = localThing.storages && localThing.storages.length > 0
      ? localThing.storages.map(storageId => doc(db, 'users', userId, 'storages', storageId))
      : null;

    const thing: IDBUpdateThing = {
      name: localThing.name,
      name_lower: localThing.name.toLowerCase(),
      name_number: calculateT9(localThing.name),
      stock: localThing.stock,
      description: localThing.description,
      tags: allTags,
      groupNames: groupNames,
      storages: storageRefs
    };

    if (localThing.removedStorages) {
      localThing.removedStorages.forEach(storageId => {
        const storageRef = doc(db, 'users', userId, 'storages', storageId);
        storageService.removeThingFromStorage(transaction, thingDocRef, storageRef);
      });
    }

    if (storageRefs) {
      storageRefs.forEach(storageRef => {
        storageService.addThingToStorage(transaction, thingDocRef, storageRef);
      });
    }

    transaction.update(thingDocRef, thing);
  });
}


const addThingToStorage = async (userId: string, thingId: string, storageId: string) => {
  await runTransaction(db, async (transaction) => {
    const thingDocRef = doc(db, 'users', userId, 'things', thingId);
    const storageDocRef = doc(db, 'users', userId, 'storages', storageId);

    transaction.update(thingDocRef, {
      storages: arrayUnion(storageDocRef)
    });
    storageService.addThingToStorage(transaction, thingDocRef, storageDocRef);
  });
};

const removeThingFromStorage = async (userId: string, thingId: string, storageId: string) => {
  await runTransaction(db, async (transaction) => {
    const thingDocRef = doc(db, 'users', userId, 'things', thingId);
    const storageDocRef = doc(db, 'users', userId, 'storages', storageId);

    const thingDoc = await transaction.get(thingDocRef);
    const storageDoc = await transaction.get(storageDocRef);

    if (!thingDoc.exists()) return;

    const thingData = thingDoc.data() as IDBThing;
    const remaining = (thingData.storages || []).filter(ref => ref.id !== storageId);

    // Unassigned things are queried with `storages == null`, so the last storage
    // has to leave null behind rather than [], or the thing goes missing there
    transaction.update(thingDocRef, {
      storages: remaining.length > 0 ? remaining : null
    });

    if (storageDoc.exists()) {
      storageService.removeThingFromStorage(transaction, thingDocRef, storageDocRef);
    }
  });
};

// A transaction is capped at 500 writes: one per thing, plus the two storage docs.
const MAX_MOVE_WRITES = 450;

/**
 * Moves things out of one storage and, when a target is given, into another.
 *
 * A thing keeps every other storage it sits in — `storages` is an array, so this
 * rewrites the one entry rather than replacing the list. A null target is an
 * unassign: the same walk without the second half.
 *
 * Source and target are each a single array update however many things move, so the
 * whole move costs one write per thing plus two, and stays one transaction: a thing
 * can never come to rest in both storages or in neither.
 */
const moveThingsToStorage = async (userId: string, thingIds: string[], fromStorageId: string, toStorageId: string | null) => {
  if (thingIds.length === 0 || fromStorageId === toStorageId) return;

  const fromDocRef = doc(db, 'users', userId, 'storages', fromStorageId);
  const toDocRef = toStorageId ? doc(db, 'users', userId, 'storages', toStorageId) : null;

  for (let i = 0; i < thingIds.length; i += MAX_MOVE_WRITES) {
    const chunk = thingIds.slice(i, i + MAX_MOVE_WRITES);

    await runTransaction(db, async (transaction) => {
      // Every read first: a transaction cannot read once it has written
      const fromDoc = await transaction.get(fromDocRef);
      const toDoc = toDocRef ? await transaction.get(toDocRef) : null;

      if (toDocRef && !toDoc?.exists()) throw new Error('That storage no longer exists');

      const thingDocRefs = chunk.map(id => doc(db, 'users', userId, 'things', id));
      const thingDocs = await Promise.all(thingDocRefs.map(thingDocRef => transaction.get(thingDocRef)));

      const movedRefs: DocumentReference<DocumentData, DocumentData>[] = [];

      thingDocs.forEach((thingDoc, index) => {
        if (!thingDoc.exists()) return;

        const thingDocRef = thingDocRefs[index];
        const current = (thingDoc.data() as IDBThing).storages || [];

        // The target is filtered out alongside the source, so a thing already sitting
        // in both ends up listed once rather than twice
        const remaining = current.filter(ref => ref.id !== fromStorageId && ref.id !== toStorageId);
        const storages = toDocRef ? [...remaining, toDocRef] : remaining;

        // Unassigned things are queried with `storages == null`, so a thing that just
        // left its last storage has to leave null behind rather than []
        transaction.update(thingDocRef, {
          storages: storages.length > 0 ? storages : null
        });

        movedRefs.push(thingDocRef);
      });

      if (movedRefs.length === 0) return;

      if (fromDoc.exists()) transaction.update(fromDocRef, { things: arrayRemove(...movedRefs) });
      if (toDocRef) transaction.update(toDocRef, { things: arrayUnion(...movedRefs) });
    });
  }
};

const updateTagInThings = async (userId: string, tagId: string, updatedTagData: Partial<IDBTag>) => {
  const thingsSnapshot = await getDocs(getThingsColl(userId));
  const batch: Array<{ ref: DocumentReference<DocumentData, DocumentData>; tags: IDBTag[] }> = [];
  thingsSnapshot.docs.forEach((thingDoc) => {
    const thingData = thingDoc.data() as IDBThing;
    if (thingData.tags && thingData.tags.length > 0) {
      const tagIndex = thingData.tags.findIndex((tag) => tag.id === tagId);
      if (tagIndex !== -1) {
        const updatedTags = [...thingData.tags];
        const currentTag = { ...updatedTags[tagIndex] };

        Object.keys(updatedTagData).forEach(key => {
          const k = key as keyof IDBTag;
          if (updatedTagData[k] === undefined) return;

          if (updatedTagData[k] === null) {
            delete (currentTag)[k];
          } else {
            (currentTag as unknown as Record<string, unknown>)[k] = updatedTagData[k];
          }
        });

        updatedTags[tagIndex] = currentTag;

        batch.push({
          ref: thingDoc.ref,
          tags: updatedTags
        });
      }
    }
  });

  if (batch.length > 0) {
    await runTransaction(db, async (transaction) => {
      batch.forEach(({ ref, tags }) => {
        const groupNames = extractGroupNames(tags);
        transaction.update(ref, {
          tags,
          groupNames
        });
      });
    });
  }
};

const updateTagGroupInThings = async (userId: string, thingRefs: DocumentReference<DocumentData, DocumentData>[], oldGroupName: string, newGroup: { name: string; color?: string } | null) => {
  if (!thingRefs || thingRefs.length === 0) return;

  const uniqueRefs = thingRefs.filter((ref, index, self) =>
    index === self.findIndex((t) => t.id === ref.id)
  );

  const chunks = [];
  for (let i = 0; i < uniqueRefs.length; i += 10) {
    chunks.push(uniqueRefs.slice(i, i + 10));
  }

  const batchUpdates: Array<{ ref: DocumentReference; data: { groupNames?: string[]; tags?: IDBTag[] } }> = [];

  for (const chunk of chunks) {
    const q = query(getThingsColl(userId), where(documentId(), 'in', chunk.map(r => r.id)));
    const snapshot = await getDocs(q);

    snapshot.docs.forEach(doc => {
      const data = doc.data() as IDBThing;
      let changed = false;

      let groupNames = data.groupNames || [];
      if (groupNames.includes(oldGroupName)) {
        groupNames = groupNames.filter(g => g !== oldGroupName);
        if (newGroup && !groupNames.includes(newGroup.name)) {
          groupNames.push(newGroup.name);
        }
        changed = true;
      }

      const tags = data.tags?.map(tag => {
        if (tag.group?.name === oldGroupName) {
          changed = true;
          const updatedTag = { ...tag };
          if (newGroup) {
            updatedTag.group = newGroup;
          } else {
            delete updatedTag.group;
          }
          return updatedTag;
        }
        return tag;
      });

      if (changed) {
        batchUpdates.push({
          ref: doc.ref,
          data: {
            groupNames,
            tags
          }
        });
      }
    });
  }

  if (batchUpdates.length > 0) {
    await runTransaction(db, async (transaction) => {
      batchUpdates.forEach(update => {
        transaction.update(update.ref, update.data);
      });
    });
  }
};

const removeTagFromThings = async (userId: string, tagId: string) => {
  const tagRef = doc(db, 'users', userId, 'tags', tagId);
  const tagSnap = await getDoc(tagRef);

  if (!tagSnap.exists()) return;
  const tagData = tagSnap.data() as IDBTag;

  if (!tagData.things || tagData.things.length === 0) return;

  await runTransaction(db, async (transaction) => {
    const thingDocs = await Promise.all(tagData.things!.map(ref => transaction.get(ref)));

    thingDocs.forEach(thingDoc => {
      if (!thingDoc.exists()) return;
      const thingData = thingDoc.data() as IDBThing;

      if (thingData.tags && thingData.tags.length > 0) {
        const filteredTags = thingData.tags.filter((tag) => tag.id !== tagId);
        if (filteredTags.length !== thingData.tags.length) {
          transaction.update(thingDoc.ref, { tags: filteredTags });
        }
      }
    });
  });
};

// A transaction is capped at 500 writes; leave room for the thing's own delete.
const MAX_DELETE_WRITES = 450;

// Every document that points back at this thing: the storages it sits in and the tags it carries.
// Both sides are read (the thing's own arrays and the reciprocal `things` arrays), so references
// that drifted out of sync still get cleaned up instead of being left dangling.
const collectThingReferences = async (userId: string, thingId: string) => {
  const thingDocRef = doc(db, 'users', userId, 'things', thingId);
  const thingSnap = await getDoc(thingDocRef);

  if (!thingSnap.exists()) return null;

  const thingData = thingSnap.data() as IDBThing;

  const [storagesSnapshot, tagsSnapshot] = await Promise.all([
    getDocs(query(storageService.getStoragesColl(userId), where('things', 'array-contains', thingDocRef))),
    getDocs(query(tagService.getTagsColl(userId), where('things', 'array-contains', thingDocRef)))
  ]);

  const storageRefs = new Map<string, DocumentReference<DocumentData, DocumentData>>();
  (thingData.storages || []).forEach(storageRef => storageRefs.set(storageRef.id, storageRef));
  storagesSnapshot.docs.forEach(storageDoc => storageRefs.set(storageDoc.id, storageDoc.ref));

  const tagRefs = new Map<string, DocumentReference<DocumentData, DocumentData>>();
  (thingData.tags || []).forEach(tag => {
    if (tag.id) tagRefs.set(tag.id, doc(db, 'users', userId, 'tags', tag.id));
  });
  tagsSnapshot.docs.forEach(tagDoc => tagRefs.set(tagDoc.id, tagDoc.ref));

  return {
    thingDocRef,
    name: thingData.name,
    storageRefs: Array.from(storageRefs.values()),
    tagRefs: Array.from(tagRefs.values())
  };
};

const toThingLink = (docSnap: DocumentSnapshot<DocumentData, DocumentData>): IThingLink => ({
  id: docSnap.id,
  name: (docSnap.data()?.name as string) || 'Unknown'
});

// What a delete would touch, so it can be shown before the user confirms
const getThingDeletionImpact = async (userId: string, thingId: string): Promise<IThingDeletionImpact | null> => {
  const references = await collectThingReferences(userId, thingId);
  if (!references) return null;

  const [storageDocs, tagDocs] = await Promise.all([
    Promise.all(references.storageRefs.map(storageRef => getDoc(storageRef))),
    Promise.all(references.tagRefs.map(tagRef => getDoc(tagRef)))
  ]);

  return {
    id: thingId,
    name: references.name,
    storages: storageDocs.filter(storageDoc => storageDoc.exists()).map(toThingLink),
    tags: tagDocs.filter(tagDoc => tagDoc.exists()).map(toThingLink)
  };
};

const deleteThing = async (userId: string, thingId: string) => {
  const references = await collectThingReferences(userId, thingId);
  if (!references) return;

  const writes = references.storageRefs.length + references.tagRefs.length + 1;
  if (writes > MAX_DELETE_WRITES) {
    throw new Error(`This thing is linked to ${writes - 1} documents, too many to delete in one transaction.`);
  }

  await runTransaction(db, async (transaction) => {
    // All reads have to happen before any write inside a transaction.
    const thingSnap = await transaction.get(references.thingDocRef);
    if (!thingSnap.exists()) return;

    const storageDocs = await Promise.all(references.storageRefs.map(storageRef => transaction.get(storageRef)));
    const tagDocs = await Promise.all(references.tagRefs.map(tagRef => transaction.get(tagRef)));

    storageDocs.forEach(storageDoc => {
      if (!storageDoc.exists()) return;
      storageService.removeThingFromStorage(transaction, references.thingDocRef, storageDoc.ref);
    });

    tagDocs.forEach(tagDoc => {
      if (!tagDoc.exists()) return;
      transaction.update(tagDoc.ref, {
        things: arrayRemove(references.thingDocRef)
      });
    });

    transaction.delete(references.thingDocRef);
  });
};

const loadMoreThings = async (currentThings: { id?: string }[], userId: string, baseQuery: Query<DocumentData, DocumentData> | null) => {
  if (!baseQuery) return [];

  const lastDoc = currentThings[currentThings.length - 1];
  if (!lastDoc || !lastDoc.id) return [];

  const lastDocRef = doc(getThingsColl(userId), lastDoc.id);
  const lastDocSnapshot = await getDoc(lastDocRef);

  if (!lastDocSnapshot.exists()) return [];

  const snapshot = await getDocs(query(baseQuery, startAfter(lastDocSnapshot), limit(PAGE_SIZE)));

  return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() as IDBThing }));
};

export default {
  getThingsColl,
  thingQuery,
  PAGE_SIZE,
  selectThingById,
  getThing,
  buildThingsQuery,
  buildUnassignedThingsQuery,
  loadMoreThings,
  getThingsByName,
  getThingsByIds,
  getThingsByGroup,
  createThing,
  updateThing,
  getThingDeletionImpact,
  deleteThing,
  addThingToStorage,
  removeThingFromStorage,
  moveThingsToStorage,
  updateTagInThings,
  updateTagGroupInThings,
  removeTagFromThings
};
