import { arrayRemove, arrayUnion, collection, deleteDoc, doc, DocumentData, DocumentReference, getDoc, getDocs, query, setDoc, Transaction, updateDoc, where, writeBatch } from 'firebase/firestore';

import { db } from '../firebase';
import { IDBTag, ILocalTag, ITagGroup, IUpdateTag } from '../models/tag.model';
import { calculateT9 } from '../utils/string.utils';
import thingService from './thing.service';

const getTagsColl = (userId: string) => collection(db, 'users', userId, 'tags');

// Built from the userId passed in, never cached: a cached query object keeps the
// collection path of the account that was signed in when it was created.
const buildTagsQuery = (userId: string, value: string) => {
  if (value) {
    const searchStr = value.toLowerCase();
    return query(getTagsColl(userId),
      where('name_lower', '>=', searchStr),
      where('name_lower', '<=', searchStr + '\uf8ff')
    );
  }

  return query(getTagsColl(userId));
};

const getTagsByName = async (userId: string, value: string) => {
  if (!value) return [];
  const searchStr = value.toLowerCase();
  const q = query(getTagsColl(userId),
    where('name_lower', '>=', searchStr),
    where('name_lower', '<=', searchStr + '\uf8ff')
  );

  const querySnapshot = await getDocs(q);
  return querySnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })) as IDBTag[];
};

const getTagByExactName = async (userId: string, tagName: string) => {
  if (!tagName) return null;
  const searchStr = tagName.toLowerCase();
  const q = query(getTagsColl(userId),
    where('name_lower', '==', searchStr)
  );

  const querySnapshot = await getDocs(q);
  if (querySnapshot.empty) return null;
  return { id: querySnapshot.docs[0].id, ...querySnapshot.docs[0].data() } as IDBTag;
};

const createTags = async (transaction: Transaction, userId: string, newthingDocRef: DocumentReference<DocumentData, DocumentData>, tags: ILocalTag[]) => {
  if (tags.length === 0) return [];

  const createdTags: IDBTag[] = [];

  for (const t of tags) {
    const existingTagQuery = query(
      getTagsColl(userId),
      where('name_lower', '==', t.label.toLowerCase())
    );

    const existingTagSnapshot = await getDocs(existingTagQuery);

    if (!existingTagSnapshot.empty) {
      const existingTagDoc = existingTagSnapshot.docs[0];
      const existingTagRef = doc(db, 'users', userId, 'tags', existingTagDoc.id);

      transaction.update(existingTagRef, {
        things: arrayUnion(newthingDocRef)
      });

      createdTags.push({
        id: existingTagDoc.id,
        ...existingTagDoc.data() as IDBTag
      });
    } else {
      const newTagDocRef = doc(getTagsColl(userId));

      const tag: IDBTag = {
        name: t.label,
        name_lower: t.label.toLowerCase(),
        name_number: calculateT9(t.label),
        things: [newthingDocRef]
      };

      transaction.set(newTagDocRef, tag);
      createdTags.push({ id: newTagDocRef.id, ...tag });
    }
  }

  // These become the thing's embedded tag copies, which is what the UI renders and what
  // group filtering reads. Dropping group and color here is what left tags colourless on
  // a thing until it was edited and saved again through the tag picker.
  return createdTags.map(t => ({
    id: t.id,
    name: t.name,
    name_lower: t.name_lower,
    name_number: t.name_number,
    group: t.group || null,
    color: t.color || null
  }));
};

const addThingToTags = async (transaction: Transaction, userId: string, thingDocRef: DocumentReference<DocumentData, DocumentData>, tags: ILocalTag[]) => {
  if (tags.length === 0) return [];

  const addedTags: IDBTag[] = [];

  for (const t of tags) {
    const tagDocRef = doc(db, 'users', userId, 'tags', t.value);
    transaction.update(tagDocRef, {
      things: arrayUnion(thingDocRef)
    });

    addedTags.push({
      id: t.value,
      name: t.label,
      name_lower: t.label.toLowerCase(),
      name_number: calculateT9(t.label)
    });
  }

  return addedTags;
};

const removeThingFromTags = async (transaction: Transaction, userId: string, thingDocRef: DocumentReference<DocumentData, DocumentData>, tags: ILocalTag[]) => {
  if (tags.length === 0) return [];

  for (const t of tags) {
    const tagDocRef = doc(db, 'users', userId, 'tags', t.value);
    transaction.update(tagDocRef, {
      things: arrayRemove(thingDocRef)
    });
  }
};

const updateTagGroup = async (userId: string, tagId: string, group: { name: string; color?: string } | null) => {
  const tagRef = doc(db, 'users', userId, 'tags', tagId);
  await updateDoc(tagRef, {
    group: group
  });

  await thingService.updateTagInThings(userId, tagId, {
    group: group as unknown as ITagGroup
  });
};

const updateAllTagGroups = async (userId: string, oldGroupName: string, newGroup: { name: string; color?: string } | null) => {
  const q = query(getTagsColl(userId), where('group.name', '==', oldGroupName));
  const snapshot = await getDocs(q);

  if (snapshot.empty) return;

  const batch: { ref: DocumentReference; update: { group: { name: string; color?: string } | null } }[] = [];
  const thingRefs: DocumentReference<DocumentData, DocumentData>[] = [];

  snapshot.docs.forEach(doc => {
    const tagData = doc.data() as IDBTag;
    batch.push({
      ref: doc.ref,
      update: { group: newGroup }
    });

    if (tagData.things) {
      thingRefs.push(...tagData.things);
    }
  });

  const batches: Promise<void>[] = [];
  let currentBatch = writeBatch(db);
  let operationCount = 0;

  batch.forEach((b) => {
    currentBatch.update(b.ref, b.update);
    operationCount++;

    if (operationCount >= 500) {
      batches.push(currentBatch.commit());
      currentBatch = writeBatch(db);
      operationCount = 0;
    }
  });

  if (operationCount > 0) {
    batches.push(currentBatch.commit());
  }

  await Promise.all(batches);

  await thingService.updateTagGroupInThings(userId, thingRefs, oldGroupName, newGroup);
};

const updateTag = async (userId: string, tagId: string, data: IUpdateTag) => {
  const tagRef = doc(db, 'users', userId, 'tags', tagId);
  const updates: Partial<IDBTag> = {
    name: data.name,
    name_lower: data.name?.toLowerCase(),
    name_number: calculateT9(data.name || ''),
    // null clears the color, both here and on the copies embedded in things
    color: data.color ? data.color : null
  };

  await updateDoc(tagRef, updates);
  await thingService.updateTagInThings(userId, tagId, updates);
};

const deleteTag = async (userId: string, tagId: string) => {
  await thingService.removeTagFromThings(userId, tagId);
  const tagRef = doc(db, 'users', userId, 'tags', tagId);
  await deleteDoc(tagRef);
};

const getTagGroupsCollectionDoc = (userId: string) =>
  doc(db, 'users', userId, 'misc', 'tag-groups');

export const getTagGroups = async (userId: string): Promise<ITagGroup[]> => {
  const docRef = getTagGroupsCollectionDoc(userId);
  const docSnap = await getDoc(docRef);

  if (docSnap.exists()) {
    return docSnap.data().groups || [];
  }
  return [];
};

export const addTagGroup = async (userId: string, group: ITagGroup) => {
  const docRef = getTagGroupsCollectionDoc(userId);
  const docSnap = await getDoc(docRef);

  if (docSnap.exists()) {
    const groups = docSnap.data().groups || [];
    if (!groups.some((g: { name: string }) => g.name === group.name)) {
      await updateDoc(docRef, {
        groups: arrayUnion(group)
      });
    }
  } else {
    await setDoc(docRef, {
      groups: [group]
    });
  }
};

export const editTagGroup = async (userId: string, oldGroupName: string, newGroup: ITagGroup) => {
  const docRef = getTagGroupsCollectionDoc(userId);
  const docSnap = await getDoc(docRef);

  if (docSnap.exists()) {
    const groups = docSnap.data().groups || [];
    const updatedGroups = groups.map((g: { name: string, color?: string }) => {
      if (g.name === oldGroupName) {
        return newGroup;
      }
      return g;
    });

    await updateDoc(docRef, {
      groups: updatedGroups
    });

    await updateAllTagGroups(userId, oldGroupName, newGroup);
  }
};

export const deleteTagGroup = async (userId: string, groupName: string) => {
  const docRef = getTagGroupsCollectionDoc(userId);
  const docSnap = await getDoc(docRef);

  if (docSnap.exists()) {
    const groups = docSnap.data().groups || [];
    const filtered = groups.filter((g: { name: string }) => g.name !== groupName);
    await updateDoc(docRef, {
      groups: filtered
    });

    await updateAllTagGroups(userId, groupName, null);
  }
};

export default {
  getTagsColl,
  buildTagsQuery,
  getTagsByName,
  getTagByExactName,
  createTags,
  addThingToTags,
  removeThingFromTags,
  updateTagGroup,
  updateAllTagGroups,
  updateTag,
  deleteTag,
  getTagGroups,
  addTagGroup,
  editTagGroup,
  deleteTagGroup
};