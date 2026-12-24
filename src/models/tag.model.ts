import { DocumentData, DocumentReference } from "firebase/firestore"
import { IThing } from "./thing.model"

export interface ILocalTag {
    value: string,
    label: string
}

export interface IDBTag {
    id?: string,
    name: string,
    name_lower: string,
    name_number: string,
    things?: DocumentReference<DocumentData, DocumentData>[],
    // null is written to clear a group or color, so both have to admit it
    group?: ITagGroup | null,
    color?: string | null
}

// Editable fields of a tag; a null color clears it
export interface IUpdateTag {
    name: string,
    color?: string | null
}

export interface ITag {
    id: string,
    name: string,
    name_lower: string,
    name_number: string,
    things: IThing[],
    group?: ITagGroup,
    color?: string
}

export interface ITagGroup {
    name: string,
    color?: string
}