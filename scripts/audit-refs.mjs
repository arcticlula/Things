/**
 * Read-only audit of the references between things, storages and tags.
 *
 * Finds the damage a wrong removal leaves behind: things that no longer show up
 * anywhere, and references pointing at documents that are gone.
 *
 * Setup (once):
 *   npm i -D firebase-admin
 *   Firebase console > Project settings > Service accounts > Generate new private key
 *   Save it outside the repo, then:
 *
 *   GOOGLE_APPLICATION_CREDENTIALS=/path/to/key.json node scripts/audit-refs.mjs
 *
 * Optional: node scripts/audit-refs.mjs <userId>   (defaults to every user space)
 *
 * This script only reads. It never writes or deletes.
 */

import { initializeApp, applicationDefault } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

initializeApp({ credential: applicationDefault(), projectId: 'things-storage' });

const db = getFirestore();

const readCollection = async (userId, name) => {
  const snapshot = await db.collection(`users/${userId}/${name}`).get();
  const byId = new Map();
  snapshot.docs.forEach(doc => byId.set(doc.id, doc.data()));
  return byId;
};

const nameOf = (data) => data?.name || '(unnamed)';

// Refs come back as DocumentReference; a stored id that is not in the map is dangling
const danglingIds = (refs, known) =>
  (refs || []).map(ref => ref?.id).filter(id => id && !known.has(id));

const auditUserSpace = async (userId) => {
  const [things, storages, tags] = await Promise.all([
    readCollection(userId, 'things'),
    readCollection(userId, 'storages'),
    readCollection(userId, 'tags')
  ]);

  const findings = {
    strandedThings: [],      // invisible in Unassigned Things
    thingsWithDeadStorages: [],
    thingsWithDeadTags: [],
    storagesWithDeadThings: [],
    storagesWithDeadStorages: [],
    tagsWithDeadThings: [],
    oneWayThingLinks: [],
    oneWayTagLinks: [],
    duplicateTags: []
  };

  // Every reference the checks below had to resolve, so a clean report can be trusted
  const checked = { storageRefs: 0, nullStorages: 0, tagRefs: 0, thingRefsInStorages: 0, childRefs: 0, thingRefsInTags: 0 };

  for (const [id, thing] of things) {
    const label = `${nameOf(thing)} (${id})`;

    // The unassigned view queries `storages == null`. A missing field or an empty
    // array matches neither that query nor any storage, so the thing is unreachable.
    if (!('storages' in thing)) findings.strandedThings.push(`${label} — no storages field`);
    else if (Array.isArray(thing.storages) && thing.storages.length === 0) {
      findings.strandedThings.push(`${label} — storages is [] instead of null`);
    }

    if (thing.storages === null) checked.nullStorages++;
    checked.storageRefs += (thing.storages || []).length;
    checked.tagRefs += (thing.tags || []).length;

    const deadStorages = danglingIds(thing.storages, storages);
    if (deadStorages.length) findings.thingsWithDeadStorages.push(`${label} -> ${deadStorages.join(', ')}`);

    const deadTags = (thing.tags || []).map(tag => tag?.id).filter(tagId => tagId && !tags.has(tagId));
    if (deadTags.length) findings.thingsWithDeadTags.push(`${label} -> ${deadTags.join(', ')}`);

    // A tag the thing carries but that does not list it back: the thing still shows the
    // tag, yet filtering by that tag never finds it, because the filter reads tag.things
    const seen = new Set();
    (thing.tags || []).forEach(embedded => {
      const tagId = embedded?.id;
      if (!tagId) return;

      if (seen.has(tagId)) findings.duplicateTags.push(`${label} lists tag ${tagId} twice`);
      seen.add(tagId);

      const tag = tags.get(tagId);
      if (tag && !(tag.things || []).some(ref => ref?.id === id)) {
        findings.oneWayTagLinks.push(`${label} carries "${nameOf(tag)}" (${tagId}) but the tag does not list it back`);
      }
    });
  }

  for (const [id, storage] of storages) {
    const label = `${nameOf(storage)} (${id})`;

    checked.thingRefsInStorages += (storage.things || []).length;
    checked.childRefs += (storage.storages || []).length + (storage.drawers || []).length + (storage.slots || []).length;

    const deadThings = danglingIds(storage.things, things);
    if (deadThings.length) findings.storagesWithDeadThings.push(`${label} -> ${deadThings.join(', ')}`);

    const children = [...(storage.storages || []), ...(storage.drawers || []), ...(storage.slots || [])];
    const deadChildren = danglingIds(children, storages);
    if (storage.parent && !storages.has(storage.parent.id)) deadChildren.push(`parent ${storage.parent.id}`);
    if (deadChildren.length) findings.storagesWithDeadStorages.push(`${label} -> ${deadChildren.join(', ')}`);

    // A thing listed here that does not list this storage back
    (storage.things || []).forEach(thingRef => {
      const thing = things.get(thingRef?.id);
      if (!thing) return;
      const linksBack = (thing.storages || []).some(ref => ref?.id === id);
      if (!linksBack) findings.oneWayThingLinks.push(`${nameOf(thing)} (${thingRef.id}) is listed in ${label} but does not list it back`);
    });
  }

  for (const [id, tag] of tags) {
    checked.thingRefsInTags += (tag.things || []).length;

    const deadThings = danglingIds(tag.things, things);
    if (deadThings.length) findings.tagsWithDeadThings.push(`${nameOf(tag)} (${id}) -> ${deadThings.join(', ')}`);

    // The mirror of the check above: listed by the tag, but not carried by the thing
    (tag.things || []).forEach(ref => {
      const thing = things.get(ref?.id);
      if (thing && !(thing.tags || []).some(embedded => embedded?.id === id)) {
        findings.oneWayTagLinks.push(`"${nameOf(tag)}" (${id}) lists ${nameOf(thing)} (${ref.id}) but the thing does not carry it`);
      }
    });
  }

  return { userId, counts: { things: things.size, storages: storages.size, tags: tags.size }, checked, findings };
};

const LABELS = {
  strandedThings: 'Things missing from Unassigned Things (no storage, but not null)',
  thingsWithDeadStorages: 'Things pointing at storages that no longer exist',
  thingsWithDeadTags: 'Things carrying tags that no longer exist',
  storagesWithDeadThings: 'Storages listing things that no longer exist',
  storagesWithDeadStorages: 'Storages pointing at storages that no longer exist',
  tagsWithDeadThings: 'Tags listing things that no longer exist',
  oneWayThingLinks: 'Storage lists a thing that does not list it back',
  oneWayTagLinks: 'Tag link that exists on one side only (breaks filtering by that tag)',
  duplicateTags: 'The same tag listed twice on one thing'
};

const report = ({ userId, counts, checked, findings }) => {
  console.log(`\n=== ${userId} — ${counts.things} things, ${counts.storages} storages, ${counts.tags} tags ===`);

  let total = 0;
  for (const [key, label] of Object.entries(LABELS)) {
    const rows = findings[key];
    if (!rows.length) continue;

    total += rows.length;
    console.log(`\n  ${label}: ${rows.length}`);
    rows.forEach(row => console.log(`    - ${row}`));
  }

  if (total === 0) console.log('  Nothing broken.');

  console.log(`  [resolved] thing.storages: ${checked.storageRefs} refs (+${checked.nullStorages} unassigned) | thing.tags: ${checked.tagRefs}`);
  console.log(`  [resolved] storage.things: ${checked.thingRefsInStorages} | storage children: ${checked.childRefs} | tag.things: ${checked.thingRefsInTags}`);
  return total;
};

const run = async () => {
  const requested = process.argv[2];
  const userIds = requested
    ? [requested]
    : (await db.collection('users').listDocuments()).map(userDoc => userDoc.id);

  if (userIds.length === 0) {
    console.log('No user spaces found.');
    return;
  }

  let total = 0;
  for (const userId of userIds) {
    total += report(await auditUserSpace(userId));
  }

  console.log(`\n${total} problem(s) found across ${userIds.length} user space(s). Nothing was changed.`);
};

run().catch(err => {
  console.error(err);
  process.exit(1);
});
