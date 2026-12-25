import { IStorage, IDrawCabinet, IDrawDrawer, IDrawOrganizer, ISwappableType, IType } from '../models/storage.model';
import { normalizeText, scoreName, tokenizeSearch } from './string.utils';

export type StorageTreeNode = IStorage & { children?: StorageTreeNode[] };

// The fields a container keeps what it holds in
const CHILD_FIELDS = ['drawers', 'slots', 'storages'] as const;

/**
 * The order storages are listed in, everywhere.
 *
 * Physical position comes first, for drawers and slots that sit in a grid. Everything
 * else — boxes and organizers nested in a box — has no position, so it falls through to
 * the name. Names compare numerically, so "Page 10" sorts after "Page 9", not after
 * "Page 1".
 */
export const compareStorages = (a: IStorage, b: IStorage) => {
    const yDiff = (a.y_pos || 0) - (b.y_pos || 0);
    if (yDiff !== 0) return yDiff;

    const xDiff = (a.x_pos || 0) - (b.x_pos || 0);
    if (xDiff !== 0) return xDiff;

    return (a.name || '').localeCompare(b.name || '', undefined, { numeric: true, sensitivity: 'base' });
};

/**
 * The id of a storage something points at — a thing's locations, a drawer's cabinet.
 *
 * VueFire resolves a reference into the document behind it, but the snapshot a document
 * first arrives in holds the raw path (`users/<uid>/storages/<id>`) instead, and only
 * fills in the document once the nested subscription lands. In a space with hundreds of
 * storages that window is long enough to click through, so the id is taken off the end
 * of the path. A bare id, as an unsaved form holds, has no path to strip and comes back
 * unchanged.
 */
export const getStorageId = (storage: unknown): string | undefined => {
    if (!storage) return undefined;
    if (typeof storage === 'string') return storage.split('/').pop();
    return (storage as { id?: string }).id;
};

/**
 * The id of the storage this one sits in — the same reference, read off `parent`.
 */
export const getParentId = (storage: { parent?: unknown } | null | undefined): string | undefined =>
    getStorageId(storage?.parent);

/**
 * Joins the flat list into storages that point at each other: `parent` and the lists of
 * what a container holds become the storages behind them. A reference to one that no
 * longer exists is dropped.
 */
export const linkStorages = (docs: IStorage[]): IStorage[] => {
    const linked = docs.map(storage => ({ ...storage, id: storage.id }));
    const byId = new Map(linked.map(storage => [storage.id, storage]));
    const lookup = (ref: unknown) => byId.get(getStorageId(ref) || '');

    for (const storage of linked) {
        const target = storage as unknown as Record<string, unknown>;

        target.parent = lookup(storage.parent) || null;
        for (const field of CHILD_FIELDS) {
            if (storage[field]) target[field] = (storage[field] as unknown[]).map(lookup).filter(Boolean);
        }
    }

    return linked;
};

/**
 * Validates if a storage can have things assigned to it.
 * Returns error message if invalid, null if valid.
 */
export const validateStorageForThing = (storageId: string | null, storages: IStorage[]): string | null => {
    if (!storageId) return null;

    const storage = storages.find(s => s.id === storageId);
    if (!storage) return 'Storage not found';

    if (storage.type === 'cabinet') {
        return 'Please select a drawer, not the cabinet itself';
    }

    if (storage.type === 'organizer') {
        return 'Please select a slot, not the organizer itself';
    }

    return null; // Valid storage
};

/**
 * The location that was picked and then left behind: chosen in the cascader or on the
 * canvas, but never added to the thing's list.
 *
 * Only a pick that could actually have been added counts. Nothing selected, a container
 * that can never hold a thing, one already in the list — none of those were lost, so
 * none of them are worth stopping a save over.
 */
export const getUnaddedLocation = (
    newLocation: string | null,
    storages: string[] | undefined,
    storagesAll: IStorage[]
): IStorage | null => {
    if (!newLocation) return null;
    if (storages?.includes(newLocation)) return null;
    if (validateStorageForThing(newLocation, storagesAll)) return null;

    return storagesAll.find(storage => storage.id === newLocation) || null;
};

/**
 * The container that lists this storage among its divisions — the one place a swap
 * updates in the same write as the storages it moves.
 */
const listedIn = (id: string, storagesAll: IStorage[], type: IType, field: 'drawers' | 'slots'): IStorage | undefined =>
    storagesAll?.find(st => st.type === type && (st[field] || []).some((ref: unknown) => getStorageId(ref) === id));

/**
 * The divisions a container lists, each taken from the flat list so its position is the
 * one its own document last wrote. Anything the list has not caught up with yet falls
 * back to the copy resolved onto the container.
 */
const childrenOf = (container: IStorage, storagesAll: IStorage[], field: 'drawers' | 'slots'): IStorage[] =>
    ((container[field] || []) as unknown[])
        .map(ref => storagesAll?.find(st => st.id === getStorageId(ref)) ?? (typeof ref === 'object' ? ref as IStorage : null))
        .filter((child): child is IStorage => !!child);

/**
 * Hydrates a cabinet with its drawers from the storages list.
 * 
 * @param storage - The storage item (can be a cabinet or drawer)
 * @param storagesAll - The complete list of all storages
 * @returns A hydrated IDrawCabinet with all drawers populated, or null if not applicable
 */
export function hydrateCabinet(storage: IStorage | null | undefined, storagesAll: IStorage[]): IDrawCabinet | null {
    if (!storage) return null;

    // Membership comes off the container's own list, never off each drawer's `parent`.
    // A swap rewrites the container documents and the two drawers in one transaction, so
    // that list is always right the moment the snapshot lands — while `parent` is a
    // nested reference VueFire resolves on its own schedule, one drawer at a time. Read
    // per-drawer, a swap leaves one still naming the container it left while the other
    // already names the one it joined: the same cell drawn twice, and a hole where the
    // swapped one was.
    const current = storagesAll?.find(st => st.id === storage.id) || storage;

    let cabinet: IStorage | undefined;

    if (current.type === 'cabinet') {
        cabinet = current;
    } else if (current.type === 'drawer') {
        cabinet = listedIn(current.id, storagesAll, 'cabinet', 'drawers')
            || storagesAll.find(st => st.id === getParentId(current));
    }

    if (!cabinet || cabinet.type !== 'cabinet') return null;

    const drawers = childrenOf(cabinet, storagesAll, 'drawers') as unknown as IDrawDrawer[];

    return {
        ...cabinet,
        id: cabinet.id,
        drawers: drawers
    } as unknown as IDrawCabinet;
}

/**
 * Gets the selected drawer ID from a storage item.
 * 
 * @param storage - The storage item
 * @returns The drawer ID if storage is a drawer, null otherwise
 */
export function getSelectedDrawerId(storage: IStorage | null | undefined): string | null {
    if (storage?.type === 'drawer') return storage.id;
    return null;
}

/**
 * Hydrates an organizer with its slots from the storages list.
 * 
 * @param storage - The storage item (can be an organizer or slot)
 * @param storagesAll - The complete list of all storages
 * @returns A hydrated organizer with all slots populated, or null if not applicable
 */
export function hydrateOrganizer(storage: IStorage | null | undefined, storagesAll: IStorage[]): IDrawOrganizer | null {
    if (!storage) return null;

    // Membership comes off the container's own list, never off each slot's `parent`.
    // A swap rewrites the container documents and the two slots in one transaction, so
    // that list is always right the moment the snapshot lands — while `parent` is a
    // nested reference VueFire resolves on its own schedule, one slot at a time. Read
    // per-slot, a swap leaves one still naming the container it left while the other
    // already names the one it joined: the same cell drawn twice, and a hole where the
    // swapped one was.
    const current = storagesAll?.find(st => st.id === storage.id) || storage;

    let organizer: IStorage | undefined;

    if (current.type === 'organizer') {
        organizer = current;
    } else if (current.type === 'slot') {
        organizer = listedIn(current.id, storagesAll, 'organizer', 'slots')
            || storagesAll.find(st => st.id === getParentId(current));
    }

    if (!organizer || organizer.type !== 'organizer') return null;

    const slots = childrenOf(organizer, storagesAll, 'slots');

    return {
        ...organizer,
        id: organizer.id,
        slots: slots
    };
}

/**
 * The container a canvas ends up drawing for this storage: the cabinet or organizer it
 * sits in, or the storage itself when that is what gets drawn — a box, or a container
 * picked on its own.
 *
 * A canvas is laid out from this rather than from the storage, so the grid is measured
 * with the proportions it is painted with. Measuring a drawer instead reaches through its
 * `parent` reference, which VueFire resolves a beat later and which points at a different
 * grid than the one on screen once another container is picked — either way the drawing
 * ends up letterboxed in a canvas cut for something else.
 */
export function drawnContainer(storage: IStorage | null | undefined, storagesAll: IStorage[]) {
    return hydrateCabinet(storage, storagesAll) || hydrateOrganizer(storage, storagesAll) || storage || null;
}

/**
 * Gets the selected slot ID from a storage item.
 * 
 * @param storage - The storage item
 * @returns The slot ID if storage is a slot, null otherwise
 */
export function getSelectedSlotId(storage: IStorage | null | undefined): string | null {
    if (storage?.type === 'slot') return storage.id;
    return null;
}

/**
 * A drawer is to a cabinet what a slot is to an organizer: a division of the
 * container's grid. Everything the swap does is the same for both, only the words and
 * the array the container keeps them in differ.
 */
const SWAPPABLE: Record<ISwappableType, { container: IType; field: 'drawers' | 'slots'; one: string; many: string }> = {
    drawer: { container: 'cabinet', field: 'drawers', one: 'drawer', many: 'drawers' },
    slot: { container: 'organizer', field: 'slots', one: 'slot', many: 'slots' }
};

export const isSwappableType = (type: unknown): type is ISwappableType => type === 'drawer' || type === 'slot';

export const swapTerms = (type: ISwappableType) => SWAPPABLE[type];

/**
 * How wide the container stretches one grid unit. Two divisions of the same grid size
 * are only interchangeable if their containers stretch the grid the same way: a 1x1
 * drawer in a ratio 2 cabinet is twice as wide as a 1x1 in a ratio 1 one.
 *
 * Returns null when there is nothing to compare — no parent, or a reference that was
 * never resolved into the document behind it — so the caller refuses rather than
 * comparing two undefineds and passing.
 */
const containerRatio = (parent: unknown): number | null => {
    if (!parent || typeof parent !== 'object') return null;

    const container = parent as { x_units?: unknown; ratio?: unknown };
    if (typeof container.x_units !== 'number') return null;

    return typeof container.ratio === 'number' ? container.ratio : 1;
};

/**
 * A container and the divisions inside it, shaped for a cascader.
 *
 * `isCandidate` decides which divisions are worth offering — usually the ones that can
 * trade places with something already picked. A container with none of them left is
 * dropped rather than listed empty: there would be nothing to choose inside it.
 */
export type SwapOption = IStorage & { children: IStorage[] };

export const buildSwapOptions = (
    storages: IStorage[],
    containerType: IType,
    isCandidate: (division: IStorage) => boolean
): SwapOption[] =>
    storages
        .filter(storage => storage.type === containerType)
        .map(container => ({
            ...container,
            id: container.id,
            children: storages
                .filter(storage => getParentId(storage) === container.id && isCandidate(storage))
                .sort(compareStorages)
                .map(storage => ({ ...storage, id: storage.id }))
        }))
        .filter(container => container.children.length > 0)
        .sort((a, b) => (a.name || '').localeCompare(b.name || '', undefined, { numeric: true }));

/**
 * Validates if two storages are compatible for swapping.
 *
 * Both have to be the same kind of division, the same size, and sit in containers with
 * the same grid proportions. The containers themselves can be any size: each division
 * takes over the exact position the other one vacates, so the grids always add up.
 *
 * @param currentStorage The current storage (drawer or slot)
 * @param targetStorage The target storage to swap with
 * @returns Object with isValid boolean and optional error message
 */
export function validateSwapCompatibility(
    currentStorage: IStorage | null | undefined,
    targetStorage: IStorage | null | undefined
): { isValid: boolean; error?: string } {
    if (!currentStorage || !targetStorage) {
        return { isValid: false, error: 'Both storages must be provided' };
    }

    if (!isSwappableType(currentStorage.type) || !isSwappableType(targetStorage.type)) {
        return { isValid: false, error: 'Only drawers and slots can be swapped' };
    }

    const terms = swapTerms(currentStorage.type);

    if (currentStorage.type !== targetStorage.type) {
        return { isValid: false, error: `A ${terms.one} can only be swapped with another ${terms.one}` };
    }

    if (currentStorage.id === targetStorage.id) {
        return { isValid: false, error: `Pick a different ${terms.one} to swap with` };
    }

    if (currentStorage.x_units !== targetStorage.x_units || currentStorage.y_units !== targetStorage.y_units) {
        return {
            isValid: false,
            error: `${terms.many[0].toUpperCase()}${terms.many.slice(1)} must be the same size. Current: ${currentStorage.x_units}x${currentStorage.y_units}, Target: ${targetStorage.x_units}x${targetStorage.y_units}`
        };
    }

    const currentRatio = containerRatio(currentStorage.parent);
    const targetRatio = containerRatio(targetStorage.parent);

    if (currentRatio === null || targetRatio === null) {
        return { isValid: false, error: `Both ${terms.many} must sit in a ${terms.container}` };
    }

    if (currentRatio !== targetRatio) {
        return {
            isValid: false,
            error: `These ${terms.many} are not the same shape: their ${terms.container}s stretch the grid differently (ratio ${currentRatio} and ${targetRatio})`
        };
    }

    return { isValid: true };
}

/**
 * Optimized function to build nested storage tree.
 * 
 * @param storages Array of storage items
 * @returns Array of storage items with 'children' populated
 */
export const buildStorageTree = (storages: IStorage[]) => {
    const byId = new Map(storages.map(storage => [storage.id, storage]));

    // Who holds what, read off the containers' own lists rather than off each storage's
    // `parent`. Those lists are plain fields rewritten in the same write as the storages
    // they move, so they are right the moment the snapshot lands, while `parent` is a
    // nested reference VueFire resolves on its own schedule — after a swap it can still
    // name the container the storage left, which hangs it under the cabinet it is no
    // longer in and drops it from the one it moved to.
    const parentOf = new Map<string, string>();

    for (const container of storages) {
        for (const field of CHILD_FIELDS) {
            for (const ref of (container[field] || []) as unknown[]) {
                const childId = getStorageId(ref);
                if (childId && childId !== container.id && byId.has(childId)) parentOf.set(childId, container.id);
            }
        }
    }

    // Anything no container claims falls back to what it says about itself
    for (const storage of storages) {
        if (parentOf.has(storage.id)) continue;

        const parentId = getParentId(storage);
        if (parentId && parentId !== storage.id && byId.has(parentId)) parentOf.set(storage.id, parentId);
    }

    const childrenMap = new Map<string, IStorage[]>();
    const roots: IStorage[] = [];

    // Storages nested in a loop have no top level to be reached from, so the first of them
    // is listed there: hidden, they could not be moved back out
    const isLoopStart = (id: string) => {
        const seen: string[] = [];
        let current: string | undefined = id;
        while (current && !seen.includes(current)) {
            seen.push(current);
            current = parentOf.get(current);
        }
        return current === id && seen.every(other => id <= other);
    };

    for (const storage of storages) {
        const parentId = parentOf.get(storage.id);

        if (!parentId || isLoopStart(storage.id)) {
            roots.push(storage);
            continue;
        }

        if (!childrenMap.has(parentId)) {
            childrenMap.set(parentId, []);
        }
        childrenMap.get(parentId)!.push(storage);
    }

    // A list that is momentarily out of step can name something already above it in the
    // walk. Without this the recursion would not terminate.
    const walked = new Set<string>();

    const buildNode = (node: IStorage): Readonly<StorageTreeNode> => {
        walked.add(node.id);

        const children = (childrenMap.get(node.id) || []).filter(child => !walked.has(child.id));

        let childrenNodes: StorageTreeNode[] | undefined = undefined;
        if (children.length > 0) {
            children.sort(compareStorages);
            childrenNodes = children.map(buildNode);
        }

        const result: StorageTreeNode = {
            ...node,
            id: node.id,
            name: node.name,
            children: childrenNodes
        };

        return Object.freeze(result);
    };

    roots.sort(compareStorages);
    return Object.freeze(roots.map(buildNode));
};
/**
 * A storage and every ancestor above it, root first. Stops if the parents form a loop.
 */
export const getStoragePath = (storage: IStorage | null | undefined, byId: Map<string, IStorage>): IStorage[] => {
    const path: IStorage[] = [];
    const seen = new Set<string>();
    let current = storage;

    while (current && !seen.has(current.id)) {
        seen.add(current.id);
        path.unshift(current);
        current = byId.get(getParentId(current) || '');
    }

    return path;
};

export const getStoragePathNames = (storage: IStorage, byId: Map<string, IStorage>): string[] =>
    getStoragePath(storage, byId).map(({ name }) => name || '');

/**
 * Every place a storage can be moved into, labelled with its full path. The storage itself
 * and anything inside it are left out: moving it there would cut it off from the rest.
 */
export const buildParentOptions = (candidates: IStorage[], byId: Map<string, IStorage>, movingId?: string) =>
    candidates
        .map(storage => ({ storage, path: getStoragePath(storage, byId) }))
        .filter(({ path }) => !path.some(({ id }) => id === movingId))
        .map(({ storage, path }) => ({ value: storage.id, label: path.map(({ name }) => name).join(' / ') }))
        .sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true, sensitivity: 'base' }));

// Groups results by where they live before ordering within a group: every "Desk Leg
// Left" drawer together, then every "Desk Leg Right" one, instead of interleaving both
// cabinets' Drawer 1, Drawer 2, ... A shallower path comes first, so a container sorts
// above the storages inside it.
const compareAncestors = (a: string[], b: string[]) => {
    const shared = Math.min(a.length, b.length);

    for (let i = 0; i < shared; i++) {
        const diff = a[i].localeCompare(b[i], undefined, { numeric: true, sensitivity: 'base' });
        if (diff !== 0) return diff;
    }

    return a.length - b.length;
};

/**
 * Filters storages by a free-text search, one word at a time.
 *
 * Every word has to match, but each can match a different field and they can be
 * typed in any order: name, description, material, type and the names of the
 * ancestors above it — so "cabinet screws" finds the "Screws" drawer inside
 * "Cabinet A". Results come back ranked by how well the name itself matched, then
 * grouped by the storage they sit in.
 */
export const searchStorages = (storages: IStorage[], term: string): IStorage[] => {
    if (!storages) return [];

    const tokens = tokenizeSearch(term);
    if (tokens.length === 0) return storages;

    const byId = new Map(storages.map(storage => [storage.id, storage]));
    const matches: { storage: IStorage; score: number; ancestors: string[] }[] = [];

    for (const storage of storages) {
        const name = normalizeText(storage.name);
        const own = [name, normalizeText(storage.description), normalizeText(storage.material), normalizeText(storage.type)];
        // The path without the storage's own name, which `own` already covers
        const ancestors = getStoragePathNames(storage, byId).slice(0, -1).map(normalizeText);

        const matchesOwn = (token: string) => own.some(field => field.includes(token));

        // Ancestors only ever help with the *rest* of the words: without this, searching
        // "screws" would drag in everything sitting inside a drawer called Screws
        if (!tokens.some(matchesOwn)) continue;
        if (!tokens.every(token => matchesOwn(token) || ancestors.some(ancestor => ancestor.includes(token)))) continue;

        matches.push({ storage, score: scoreName(name, tokens), ancestors });
    }

    matches.sort((a, b) =>
        b.score - a.score ||
        compareAncestors(a.ancestors, b.ancestors) ||
        compareStorages(a.storage, b.storage)
    );

    return matches.map(match => match.storage);
};

/**
 * Filter for the storage dropdowns: every word has to appear somewhere on the path, in any
 * order, so "cabinet 13" and "13 cabinet" both find "Workshop cabinet / Drawer 13".
 */
export const matchesStoragePath = (pattern: string, _option: unknown, path: { name?: unknown }[]): boolean => {
    const names = path.map(({ name }) => normalizeText(String(name ?? '')));
    return tokenizeSearch(pattern).every(token => names.some(name => name.includes(token)));
};
