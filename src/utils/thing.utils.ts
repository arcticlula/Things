import { IStorage } from '../models/storage.model';
import { IThing } from '../models/thing.model';
import { getStorageId, getStoragePathNames } from './storage.utils';
import { normalizeText, scoreName, tokenizeSearch } from './string.utils';

export const LOCATION_SEPARATOR = ' → ';

const GROUP_PREFIX = 'group:';

export const compareThings = (a: IThing, b: IThing) =>
    a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' });

/**
 * Full path of every place a thing sits in, e.g. "Cabinet A → Drawer 3".
 * Storages are looked up by id, so it works whether or not the references on the
 * thing were resolved. One that is not in the list is left out.
 */
export const getThingLocations = (thing: Pick<IThing, 'storages'>, storagesById: Map<string, IStorage>): string[] =>
    ((thing.storages || []) as unknown[])
        .map(ref => storagesById.get(getStorageId(ref) || ''))
        .filter((storage): storage is IStorage => !!storage)
        .map(storage => getStoragePathNames(storage, storagesById).join(LOCATION_SEPARATOR));

export interface IIndexedThing {
    thing: IThing;
    name: string;
    fields: string[];
}

// The text each thing is searched by, normalized once per change to the data rather
// than on every keystroke
export const indexThings = (things: IThing[], storagesById: Map<string, IStorage>): IIndexedThing[] =>
    things.map(thing => {
        const name = normalizeText(thing.name);
        const tags = (thing.tags || []).flatMap(tag => [tag.name, tag.group?.name]);

        return {
            thing,
            name,
            fields: [name, ...[thing.description, ...tags, ...getThingLocations(thing, storagesById)].map(normalizeText)]
        };
    });

// `filter` is a tag name, or a tag group's name behind "group:"
const hasTag = (thing: IThing, filter: string) => {
    if (filter.startsWith(GROUP_PREFIX)) {
        const groupName = filter.substring(GROUP_PREFIX.length);
        return !!thing.tags?.some(tag => tag.group?.name === groupName);
    }

    return !!thing.tags?.some(tag => tag.name.toLowerCase() === filter.toLowerCase());
};

/**
 * Filters things by free text, by tag, or by both.
 *
 * Every word has to match, in any order, and each can match a different field: name,
 * description, tags, tag groups and the path of the storages it sits in. Results are
 * ranked by how well the name itself matched, so a thing found only through its tags
 * or its location comes after one that is called that.
 */
export const searchThings = (indexed: IIndexedThing[], term: string, tagFilter: string): IThing[] => {
    const tokens = tokenizeSearch(term);

    return indexed
        .filter(({ thing, fields }) =>
            (!tagFilter || hasTag(thing, tagFilter)) &&
            tokens.every(token => fields.some(field => field.includes(token)))
        )
        .map(({ thing, name }) => ({ thing, score: tokens.length ? scoreName(name, tokens) : 0 }))
        .sort((a, b) => b.score - a.score || compareThings(a.thing, b.thing))
        .map(({ thing }) => thing);
};
