import { DocumentData, DocumentReference } from "firebase/firestore"
import { IContainer } from "./storage.model"
import { IDBTag, ILocalTag, ITag } from "./tag.model"

// Form
export interface IThingForm {
    name: string
    stock: number
    description: string
    tags: string[]
    storages?: string[] // Array of storage IDs
}

// Thing Interface
export interface IThing {
    id: string
    stock: number
    name: string
    name_lower: string
    name_number: string
    description: string
    storages?: IContainer[] // Array of storage locations
    tags?: ITag[]
}

interface ILocalThing {
    name: string
    stock: number
    description: string
    storages?: string[] // Array of storage IDs
    tags: ILocalTag[]
    createdTags: ILocalTag[]
}

// Create Local Thing
export interface ICreateThing extends ILocalThing { }

// Update Local Thing
export interface IUpdateThing extends ILocalThing {
    id: string
    removedTags: ILocalTag[]
    removedStorages?: string[] // Storages to remove
}

export interface IDBThing {
    id?: string,
    name: string
    name_lower: string
    name_number: string
    description: string
    stock: number
    storages?: DocumentReference<DocumentData, DocumentData>[] | null // Array of storage references
    tags?: IDBTag[]
    groupNames?: string[]
}

// Create DB Thing
export interface IDBCreateThing extends IDBThing { }

// Update DB Thing
export interface IDBUpdateThing extends IDBThing {
    [key: string]: any
}

// Reference to another document a thing is linked to (used by the delete preview)
export interface IThingLink {
    id: string
    name: string
}

// Everything a delete would touch, read straight from the DB before confirming
export interface IThingDeletionImpact {
    id: string
    name: string
    storages: IThingLink[]
    tags: IThingLink[]
}
