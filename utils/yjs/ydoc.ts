import * as Y from 'yjs'
import type { Link, Collection } from '../../interfaces/interfaces'

export const ydoc = new Y.Doc()
export const yjsLinks = ydoc.getMap<Link>('links')
export const yjsCollections = ydoc.getMap<Collection>('collections')

let _initialized = false

export function isYdocInitialized(): boolean {
  return _initialized
}

export function markYdocInitialized(): void {
  _initialized = true
}
