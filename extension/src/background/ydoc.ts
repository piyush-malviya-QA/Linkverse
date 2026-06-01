import * as Y from 'yjs'
import { IndexeddbPersistence } from 'y-indexeddb'
import type { Link, Collection } from '@app/interfaces/interfaces'

export const ydoc = new Y.Doc()
export const links = ydoc.getMap<Link>('links')
export const collections = ydoc.getMap<Collection>('collections')

let _ready = false
let _readyResolve!: () => void
const _readyPromise = new Promise<void>((resolve) => { _readyResolve = resolve })

const persistence = new IndexeddbPersistence('linkverse', ydoc)
persistence.on('synced', () => {
  _ready = true
  _readyResolve()
})

export async function waitForReady(): Promise<void> {
  if (_ready) return
  return _readyPromise
}
