import { arrayRemove, arrayUnion, collection, doc, DocumentData, DocumentReference, DocumentSnapshot, getDoc, getDocs, query, runTransaction, setDoc, Transaction, updateDoc, where } from 'firebase/firestore';
import { ref } from 'vue';

import { db } from '../firebase';
import { ICreateBox, ICreateCabinet, ICreateDrawer, ICreateOrganizer, ICreateSlot, IDBCreateBox, IDBCreateCabinet, IDBCreateDrawer, IDBCreateOrganizer, IDBCreateSlot, IDBSwappableStorage, IDBUpdateBox, IDBUpdateCabinet, IDBUpdateDrawer, IDBUpdateOrganizer, IDBUpdateSlot, IDBUpdateSwappableStorage, IStorageDeletionImpact, IStorageLink, IType, IUpdateBox, IUpdateCabinet, IUpdateDrawer, IUpdateOrganizer, IUpdateSlot } from '../models/storage.model';
import { IDBThing } from '../models/thing.model';
import { calculateT9 } from '../utils/string.utils';
import { isSwappableType, swapTerms } from '../utils/storage.utils';

const getStoragesColl = (userId: string) => collection(db, 'users', userId, 'storages');

const storageQuery = ref();

const thingsInStorageQuery = (userId: string, storageId: string) => query(
  collection(db, 'users', userId, 'things'),
  where('storages', 'array-contains', doc(db, 'users', userId, 'storages', storageId))
);

const getStoragesRootColl = (userId: string) => query(getStoragesColl(userId), where('parent', '==', null));

const getSubStoragesColl = (userId: string, parentId: string) => {
  const parentRef = doc(db, 'users', userId, 'storages', parentId);
  return query(getStoragesColl(userId), where('parent', '==', parentRef));
};

const getStorageById = async (userId: string, id: string) => {
  const docSnap = await getDoc(doc(db, 'users', userId, 'storages', id));
  if (docSnap.exists()) return docSnap.data();
  else return null;
};

const selectStorageById = (userId: string, id: string) => {
  storageQuery.value = doc(db, 'users', userId, 'storages', id);
};

const createStorageBox = async (userId: string, localBox: ICreateBox) => {
  const parentDocRef = localBox.parent ? doc(db, 'users', userId, 'storages', localBox.parent) : null;
  const newBoxDocRef = doc(getStoragesColl(userId));

  await runTransaction(db, async (transaction) => {
    const storage: IDBCreateBox = {
      type: 'box',
      name: localBox.name,
      name_lower: localBox.name.toLowerCase(),
      name_number: calculateT9(localBox.name),
      description: localBox.description,
      material: localBox.material,
      x_units: localBox.x_units,
      y_units: localBox.y_units,
      depth: localBox.depth,
      lid: localBox.lid,
      color: localBox.color,
      parent: parentDocRef,
      things: []
    }

    transaction.set(newBoxDocRef, storage);

    if (parentDocRef) {
      addStorageToParent(transaction, newBoxDocRef, parentDocRef);
    }
  });

  return newBoxDocRef.id;
};

const updateStorageBox = async (userId: string, box: IUpdateBox) => {
  const boxDocRef = doc(db, 'users', userId, 'storages', box.id);
  const oldParentDocRef = box.oldParentId ? doc(db, 'users', userId, 'storages', box.oldParentId) : null;
  const parentDocRef = box.parentId ? doc(db, 'users', userId, 'storages', box.parentId) : null;

  await runTransaction(db, async (transaction) => {

    const storage: IDBUpdateBox = {
      name: box.name,
      name_lower: box.name.toLowerCase(),
      name_number: calculateT9(box.name),
      description: box.description,
      material: box.material,
      x_units: box.x_units,
      y_units: box.y_units,
      depth: box.depth,
      lid: box.lid,
      color: box.color,
      parent: parentDocRef
    }

    transaction.update(boxDocRef, storage);

    if ((parentDocRef != oldParentDocRef)) {
      if (oldParentDocRef) {
        removeStorageFromParent(transaction, boxDocRef, oldParentDocRef);
      }
      if (parentDocRef) {
        addStorageToParent(transaction, boxDocRef, parentDocRef);
      }
    }
  });
};

const createDrawers = async (userId: string, transaction: Transaction, parent: DocumentReference<DocumentData, DocumentData>, drawers: ICreateDrawer[]) => {
  const drawersId: DocumentReference<DocumentData, DocumentData>[] = [];

  for (const d of drawers) {
    const newDrawerDocRef = doc(getStoragesColl(userId));
    const drawer: IDBCreateDrawer = {
      type: 'drawer',
      name: d.name,
      name_lower: d.name.toLowerCase(),
      name_number: calculateT9(d.name),
      x_units: d.x_units,
      y_units: d.y_units,
      x_pos: d.x_pos,
      y_pos: d.y_pos,
      parent
    };

    transaction.set(newDrawerDocRef, drawer);
    drawersId.push(newDrawerDocRef);
  }

  return drawersId;
};

const updateDrawers = (userId: string, transaction: Transaction, drawers: IUpdateDrawer[]) => {
  for (const d of drawers) {
    const drawerDocRef = doc(db, 'users', userId, 'storages', d.id);
    const drawer: IDBUpdateDrawer = {
      name: d.name,
      name_lower: d.name.toLowerCase(),
      name_number: calculateT9(d.name),
      description: d.description || '',
    };

    transaction.update(drawerDocRef, drawer);
  }
};

const updateDrawer = async (userId: string, drawer: IUpdateDrawer) => {
  const drawerDocRef = doc(db, 'users', userId, 'storages', drawer.id);

  await runTransaction(db, async (transaction) => {
    const storage: IDBUpdateDrawer = {
      name: drawer.name,
      name_lower: drawer.name.toLowerCase(),
      name_number: calculateT9(drawer.name),
      description: drawer.description || '',
    }

    transaction.update(drawerDocRef, storage);
  });
};

const createSlots = async (userId: string, transaction: Transaction, parent: DocumentReference<DocumentData, DocumentData>, slots: ICreateSlot[]) => {
  const slotsId: DocumentReference<DocumentData, DocumentData>[] = [];

  for (const s of slots) {
    const newSlotDocRef = doc(getStoragesColl(userId));
    const slot: IDBCreateSlot = {
      type: 'slot',
      name: s.name,
      name_lower: s.name.toLowerCase(),
      name_number: calculateT9(s.name),
      x_units: s.x_units,
      y_units: s.y_units,
      x_pos: s.x_pos,
      y_pos: s.y_pos,
      parent
    };

    transaction.set(newSlotDocRef, slot);
    slotsId.push(newSlotDocRef);
  }

  return slotsId;
};

const updateSlots = (userId: string, transaction: Transaction, slots: IUpdateSlot[]) => {
  for (const s of slots) {
    const slotDocRef = doc(db, 'users', userId, 'storages', s.id);
    const slot: IDBUpdateSlot = {
      name: s.name,
      name_lower: s.name.toLowerCase(),
      name_number: calculateT9(s.name),
      description: s.description || '',
    };

    transaction.update(slotDocRef, slot);
  }
};

const updateSlot = async (userId: string, slot: IUpdateSlot) => {
  const slotDocRef = doc(db, 'users', userId, 'storages', slot.id);

  await runTransaction(db, async (transaction) => {
    const storage: IDBUpdateSlot = {
      name: slot.name,
      name_lower: slot.name.toLowerCase(),
      name_number: calculateT9(slot.name),
      description: slot.description || '',
    }

    transaction.update(slotDocRef, storage);
  });
};

const createStorageCabinet = async (userId: string, cabinet: ICreateCabinet) => {
  const newCabinetDocRef = doc(getStoragesColl(userId));

  await runTransaction(db, async (transaction) => {
    const drawers = await createDrawers(userId, transaction, newCabinetDocRef, cabinet.drawers);

    const storage: IDBCreateCabinet = {
      type: 'cabinet',
      name: cabinet.name,
      name_lower: cabinet.name.toLowerCase(),
      name_number: calculateT9(cabinet.name),
      description: cabinet.description,
      material: cabinet.material,
      ratio: cabinet.ratio || 1.0,
      x_units: cabinet.x_units,
      y_units: cabinet.y_units,
      drawers
    };

    transaction.set(newCabinetDocRef, storage);
  });

  return newCabinetDocRef.id;
};

const updateStorageCabinet = async (userId: string, cabinet: IUpdateCabinet) => {
  const cabinetDocRef = doc(db, 'users', userId, 'storages', cabinet.id);

  await runTransaction(db, async (transaction) => {

    updateDrawers(userId, transaction, cabinet.drawers);

    const storage: IDBUpdateCabinet = {
      name: cabinet.name,
      name_lower: cabinet.name.toLowerCase(),
      name_number: calculateT9(cabinet.name),
      description: cabinet.description,
      material: cabinet.material,
      ratio: cabinet.ratio,
    }

    transaction.update(cabinetDocRef, storage);
  });
};

const createStorageOrganizer = async (userId: string, organizer: ICreateOrganizer) => {
  const parentDocRef = organizer.parent ? doc(db, 'users', userId, 'storages', organizer.parent) : null;
  const newOrganizerDocRef = doc(getStoragesColl(userId));

  await runTransaction(db, async (transaction) => {
    const slots = await createSlots(userId, transaction, newOrganizerDocRef, organizer.slots);

    const storage: IDBCreateOrganizer = {
      type: 'organizer',
      name: organizer.name,
      name_lower: organizer.name.toLowerCase(),
      name_number: calculateT9(organizer.name),
      description: organizer.description,
      material: organizer.material,
      ratio: organizer.ratio || 1.0,
      x_units: organizer.x_units,
      y_units: organizer.y_units,
      parent: parentDocRef,
      slots
    };

    transaction.set(newOrganizerDocRef, storage);

    if (parentDocRef) {
      addStorageToParent(transaction, newOrganizerDocRef, parentDocRef);
    }
  });

  return newOrganizerDocRef.id;
};

const updateStorageOrganizer = async (userId: string, organizer: IUpdateOrganizer) => {
  const organizerDocRef = doc(db, 'users', userId, 'storages', organizer.id);
  const oldParentDocRef = organizer.oldParentId ? doc(db, 'users', userId, 'storages', organizer.oldParentId) : null;
  const parentDocRef = organizer.parentId ? doc(db, 'users', userId, 'storages', organizer.parentId) : null;

  await runTransaction(db, async (transaction) => {
    updateSlots(userId, transaction, organizer.slots);

    const storage: IDBUpdateOrganizer = {
      name: organizer.name,
      name_lower: organizer.name.toLowerCase(),
      name_number: calculateT9(organizer.name),
      description: organizer.description,
      material: organizer.material,
      ratio: organizer.ratio,
      parent: parentDocRef
    }

    transaction.update(organizerDocRef, storage);

    if ((parentDocRef != oldParentDocRef)) {
      if (oldParentDocRef) {
        removeStorageFromParent(transaction, organizerDocRef, oldParentDocRef);
      }
      if (parentDocRef) {
        addStorageToParent(transaction, organizerDocRef, parentDocRef);
      }
    }
  });
};

const addThingToStorage = async (transaction: Transaction, thingDocRef: DocumentReference<DocumentData, DocumentData>, storageDocRef: DocumentReference<DocumentData, DocumentData>) => {
  transaction.update(storageDocRef, {
    things: arrayUnion(thingDocRef)
  });
};

const removeThingFromStorage = async (transaction: Transaction, thingDocRef: DocumentReference<DocumentData, DocumentData>, storageDocRef: DocumentReference<DocumentData, DocumentData>) => {
  transaction.update(storageDocRef, {
    things: arrayRemove(thingDocRef)
  });
};

const addStorageToParent = async (transaction: Transaction, storageDocRef: DocumentReference<DocumentData, DocumentData>, parentDocRef: DocumentReference<DocumentData, DocumentData>) => {
  transaction.update(parentDocRef, {
    storages: arrayUnion(storageDocRef)
  });
};

const removeStorageFromParent = async (transaction: Transaction, storageDocRef: DocumentReference<DocumentData, DocumentData>, parentDocRef: DocumentReference<DocumentData, DocumentData>) => {
  transaction.update(parentDocRef, {
    storages: arrayRemove(storageDocRef)
  });
};

// --- Deleting a storage -------------------------------------------------------
// A transaction is capped at 500 writes; leave room for the storages themselves.
const MAX_DELETE_WRITES = 450;

const getThingsColl = (userId: string) => collection(db, 'users', userId, 'things');

// Drawers and slots are structural parts of their cabinet/organizer, so they go with it.
// Anything else nested inside (a box, an organizer, a cabinet) blocks the delete.
const isStructuralChild = (type: IType) => type === 'drawer' || type === 'slot';

const toStorageLink = (docSnap: DocumentSnapshot<DocumentData, DocumentData>): IStorageLink => ({
  id: docSnap.id,
  name: (docSnap.data()?.name as string) || 'Unknown'
});

// Children of a storage, read from both sides: the `parent` back-reference and the
// arrays kept on the doc itself, so references that drifted apart are still seen.
const getChildStorageDocs = async (userId: string, storageDocRef: DocumentReference<DocumentData, DocumentData>, storageData: DocumentData) => {
  const children = new Map<string, DocumentSnapshot<DocumentData, DocumentData>>();

  const childrenSnapshot = await getDocs(query(getStoragesColl(userId), where('parent', '==', storageDocRef)));
  childrenSnapshot.docs.forEach(childDoc => children.set(childDoc.id, childDoc));

  const arrayRefs = new Map<string, DocumentReference<DocumentData, DocumentData>>();
  ([...(storageData.storages || []), ...(storageData.drawers || []), ...(storageData.slots || [])] as DocumentReference<DocumentData, DocumentData>[])
    .forEach(childRef => {
      if (!children.has(childRef.id)) arrayRefs.set(childRef.id, childRef);
    });

  const extraDocs = await Promise.all(Array.from(arrayRefs.values()).map(childRef => getDoc(childRef)));
  extraDocs.forEach(childDoc => {
    if (childDoc.exists()) children.set(childDoc.id, childDoc);
  });

  return Array.from(children.values());
};

// Things sitting in any of these storages, again read from both sides
const getThingDocsInStorages = async (userId: string, storageDocs: DocumentSnapshot<DocumentData, DocumentData>[]) => {
  const things = new Map<string, DocumentSnapshot<DocumentData, DocumentData>>();
  const storageRefs = storageDocs.map(storageDoc => storageDoc.ref);

  for (let i = 0; i < storageRefs.length; i += 10) {
    const chunk = storageRefs.slice(i, i + 10);
    const snapshot = await getDocs(query(getThingsColl(userId), where('storages', 'array-contains-any', chunk)));
    snapshot.docs.forEach(thingDoc => things.set(thingDoc.id, thingDoc));
  }

  const arrayRefs = new Map<string, DocumentReference<DocumentData, DocumentData>>();
  storageDocs.forEach(storageDoc => {
    ((storageDoc.data()?.things || []) as DocumentReference<DocumentData, DocumentData>[]).forEach(thingRef => {
      if (!things.has(thingRef.id)) arrayRefs.set(thingRef.id, thingRef);
    });
  });

  const extraDocs = await Promise.all(Array.from(arrayRefs.values()).map(thingRef => getDoc(thingRef)));
  extraDocs.forEach(thingDoc => {
    if (thingDoc.exists()) things.set(thingDoc.id, thingDoc);
  });

  return Array.from(things.values());
};

const collectStorageReferences = async (userId: string, storageId: string) => {
  const storageDocRef = doc(db, 'users', userId, 'storages', storageId);
  const storageSnap = await getDoc(storageDocRef);

  if (!storageSnap.exists()) return null;

  const storageData = storageSnap.data();
  const children = await getChildStorageDocs(userId, storageDocRef, storageData);

  const structural = children.filter(childDoc => isStructuralChild(childDoc.data()?.type));
  const blockers = children.filter(childDoc => !isStructuralChild(childDoc.data()?.type));

  // A drawer or slot only comes along if it is not holding a nested storage of its own
  const nested = await Promise.all(structural.map(childDoc => getChildStorageDocs(userId, childDoc.ref, childDoc.data() || {})));
  nested.flat().forEach(nestedDoc => blockers.push(nestedDoc));

  const deletedDocs = [storageSnap, ...structural];
  const thingDocs = blockers.length > 0 ? [] : await getThingDocsInStorages(userId, deletedDocs);

  return {
    storageSnap,
    storageDocRef,
    name: storageData.name as string,
    type: storageData.type as IType,
    parentRef: (storageData.parent || null) as DocumentReference<DocumentData, DocumentData> | null,
    deletedDocs,
    blockers,
    thingDocs
  };
};

// What a delete would touch, so it can be shown before the user confirms
const getStorageDeletionImpact = async (userId: string, storageId: string): Promise<IStorageDeletionImpact | null> => {
  const references = await collectStorageReferences(userId, storageId);
  if (!references) return null;

  const deletedIds = new Set(references.deletedDocs.map(storageDoc => storageDoc.id));

  return {
    id: storageId,
    name: references.name,
    type: references.type,
    storages: references.deletedDocs.map(toStorageLink),
    blockers: references.blockers.map(toStorageLink),
    things: references.thingDocs.map(thingDoc => {
      const thingData = thingDoc.data() as IDBThing;
      // Same arithmetic the delete transaction does: what is left once these
      // storages are gone. A thing kept in two places keeps the other one.
      const remaining = (thingData?.storages || []).filter(storageRef => !deletedIds.has(storageRef.id));

      return { ...toStorageLink(thingDoc), becomesUnassigned: remaining.length === 0 };
    }),
    canDelete: references.blockers.length === 0
  };
};

const deleteStorage = async (userId: string, storageId: string) => {
  const references = await collectStorageReferences(userId, storageId);
  if (!references) return;

  if (references.blockers.length > 0) {
    throw new Error(`"${references.name}" still holds ${references.blockers.length} nested storage(s). Move or delete those first.`);
  }

  const writes = references.deletedDocs.length + references.thingDocs.length + (references.parentRef ? 1 : 0);
  if (writes > MAX_DELETE_WRITES) {
    throw new Error(`"${references.name}" touches ${writes} documents, too many to delete in one transaction.`);
  }

  const deletedIds = new Set(references.deletedDocs.map(storageDoc => storageDoc.id));

  await runTransaction(db, async (transaction) => {
    // All reads have to happen before any write inside a transaction
    const storageDocs = await Promise.all(references.deletedDocs.map(storageDoc => transaction.get(storageDoc.ref)));
    const thingDocs = await Promise.all(references.thingDocs.map(thingDoc => transaction.get(thingDoc.ref)));
    const parentDoc = references.parentRef ? await transaction.get(references.parentRef) : null;

    if (!storageDocs[0].exists()) return;

    // Re-check on fresh data: a storage nested in here since the preview must not be orphaned.
    // Refs are only trusted once read, so a dangling one left behind by an earlier delete
    // does not block this one.
    const unknownRefs = new Map<string, DocumentReference<DocumentData, DocumentData>>();
    storageDocs.forEach(storageDoc => {
      if (!storageDoc.exists()) return;
      const data = storageDoc.data();
      ([...(data.storages || []), ...(data.drawers || []), ...(data.slots || [])] as DocumentReference<DocumentData, DocumentData>[])
        .forEach(childRef => {
          if (!deletedIds.has(childRef.id)) unknownRefs.set(childRef.id, childRef);
        });
    });

    const unknownDocs = await Promise.all(Array.from(unknownRefs.values()).map(childRef => transaction.get(childRef)));
    const stillNested = unknownDocs.filter(childDoc => childDoc.exists());

    if (stillNested.length > 0) {
      throw new Error(`"${references.name}" now holds ${stillNested.length} nested storage(s). Move or delete those first.`);
    }

    thingDocs.forEach(thingDoc => {
      if (!thingDoc.exists()) return;
      const thingData = thingDoc.data() as IDBThing;
      const remaining = (thingData.storages || []).filter(storageRef => !deletedIds.has(storageRef.id));

      // Unassigned things are queried with `storages == null`, so an empty list has to be
      // null rather than [], otherwise the thing goes missing from the unassigned view
      transaction.update(thingDoc.ref, {
        storages: remaining.length > 0 ? remaining : null
      });
    });

    if (parentDoc?.exists()) {
      removeStorageFromParent(transaction, references.storageDocRef, parentDoc.ref);
    }

    storageDocs.forEach(storageDoc => {
      if (storageDoc.exists()) transaction.delete(storageDoc.ref);
    });
  });
};

// --- Swapping two drawers or two slots ----------------------------------------
// Physically this is pulling both out and putting each one where the other was. Only the
// container and the position change: the name, the description, the things and the nested
// storages all travel along, the last two for free, since they point at the document by
// id and never have to be touched.

type ContainerData = { type?: IType; ratio?: number; drawers?: unknown; slots?: unknown };

// Swaps one reference for another inside a container's list of divisions, in place, so
// the rest of the order is left alone. A drifted list that never held the outgoing one
// still ends up holding the incoming one.
const replaceChildRef = (
  children: DocumentReference<DocumentData, DocumentData>[],
  outRef: DocumentReference<DocumentData, DocumentData>,
  inRef: DocumentReference<DocumentData, DocumentData>
) => {
  const kept = children.filter(childRef => childRef.id !== inRef.id);
  const index = kept.findIndex(childRef => childRef.id === outRef.id);

  if (index === -1) return [...kept, inRef];
  return kept.map((childRef, i) => (i === index ? inRef : childRef));
};

const swapStorages = async (userId: string, id1: string, id2: string) => {
  if (id1 === id2) throw new Error("A storage cannot be swapped with itself.");

  const docRef1 = doc(getStoragesColl(userId), id1);
  const docRef2 = doc(getStoragesColl(userId), id2);

  await runTransaction(db, async (transaction) => {
    const [docSnap1, docSnap2] = await Promise.all([transaction.get(docRef1), transaction.get(docRef2)]);

    if (!docSnap1.exists() || !docSnap2.exists()) {
      throw new Error("One or both storages do not exist.");
    }

    const data1 = docSnap1.data() as IDBSwappableStorage;
    const data2 = docSnap2.data() as IDBSwappableStorage;

    if (!isSwappableType(data1.type) || !isSwappableType(data2.type)) {
      throw new Error(`Only drawers and slots can be swapped. Got types: ${data1.type} and ${data2.type}`);
    }

    const terms = swapTerms(data1.type);

    if (data1.type !== data2.type) {
      throw new Error(`A ${terms.one} can only be swapped with another ${swapTerms(data2.type).one}.`);
    }

    if (data1.x_units !== data2.x_units || data1.y_units !== data2.y_units) {
      throw new Error(`${terms.many[0].toUpperCase()}${terms.many.slice(1)} must be of the same size to swap.`);
    }

    const parentRef1 = data1.parent || null;
    const parentRef2 = data2.parent || null;

    if (!parentRef1 || !parentRef2) {
      throw new Error(`Both ${terms.many} must sit in a ${terms.container} to be swapped.`);
    }

    // Every read has to happen before the first write. The same container on both sides
    // is only read once, so its list of divisions is not computed twice from stale data.
    const sameParent = parentRef1.id === parentRef2.id;
    const parentSnap1 = await transaction.get(parentRef1);
    const parentSnap2 = sameParent ? parentSnap1 : await transaction.get(parentRef2);

    if (!parentSnap1.exists() || !parentSnap2.exists()) {
      throw new Error(`One of the ${terms.many} no longer sits in a ${terms.container}.`);
    }

    const parentData1 = parentSnap1.data() as ContainerData;
    const parentData2 = parentSnap2.data() as ContainerData;

    if (parentData1.type !== terms.container || parentData2.type !== terms.container) {
      throw new Error(`Both ${terms.many} must sit in a ${terms.container} to be swapped.`);
    }

    // Same grid size is not enough: the container stretches the grid by its ratio, so a
    // 1x1 in a ratio 2 container is twice as wide as a 1x1 in a ratio 1 one
    if ((parentData1.ratio ?? 1) !== (parentData2.ratio ?? 1)) {
      throw new Error(`These ${terms.many} are not the same shape: their ${terms.container}s stretch the grid differently.`);
    }

    // Each one takes over the place the other one is leaving. Both positions are already
    // valid in their own container and the two are the same size, so each fits exactly.
    const update1: IDBUpdateSwappableStorage = {
      parent: parentRef2,
      x_pos: data2.x_pos,
      y_pos: data2.y_pos
    };

    const update2: IDBUpdateSwappableStorage = {
      parent: parentRef1,
      x_pos: data1.x_pos,
      y_pos: data1.y_pos
    };

    transaction.update(docRef1, update1);
    transaction.update(docRef2, update2);

    // A container that keeps both of them already holds the right references
    if (sameParent) return;

    const children1 = (parentData1[terms.field] || []) as DocumentReference<DocumentData, DocumentData>[];
    const children2 = (parentData2[terms.field] || []) as DocumentReference<DocumentData, DocumentData>[];

    // One write per container: two updates to the same field of the same document in one
    // transaction would be a second guess at what the first one left behind
    transaction.update(parentRef1, { [terms.field]: replaceChildRef(children1, docRef1, docRef2) });
    transaction.update(parentRef2, { [terms.field]: replaceChildRef(children2, docRef2, docRef1) });
  });
};

const getBoxColorsCollectionDoc = (userId: string) => doc(db, 'users', userId, 'misc', 'box-colors');

export const getBoxColors = async (userId: string): Promise<string[]> => {
  const docRef = getBoxColorsCollectionDoc(userId);
  const docSnap = await getDoc(docRef);

  if (docSnap.exists()) {
    return docSnap.data().colors || [];
  }
  return [];
};

export const addBoxColor = async (userId: string, color: string) => {
  const docRef = getBoxColorsCollectionDoc(userId);
  const docSnap = await getDoc(docRef);

  if (docSnap.exists()) {
    const colors = docSnap.data().colors || [];
    if (!colors.includes(color.toUpperCase())) {
      await updateDoc(docRef, {
        colors: arrayUnion(color.toUpperCase())
      });
    }
  } else {
    await setDoc(docRef, {
      colors: [color.toUpperCase()]
    });
  }
};

export default {
  getStoragesColl,
  storageQuery,
  thingsInStorageQuery,
  getStorageById,
  selectStorageById,
  createStorageBox,
  updateStorageBox,
  createStorageCabinet,
  updateStorageCabinet,
  createStorageOrganizer,
  updateStorageOrganizer,
  addThingToStorage,
  removeThingFromStorage,
  getStorageDeletionImpact,
  deleteStorage,
  swapStorages,
  updateDrawer,
  updateSlot,
  getStoragesRootColl,
  getSubStoragesColl,
  getBoxColors,
  addBoxColor
};