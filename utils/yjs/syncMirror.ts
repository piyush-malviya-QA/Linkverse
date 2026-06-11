import * as Y from 'yjs'
import type { Link, Collection } from '../../interfaces/interfaces'
import { saveLink, updateLink, deleteLink, getCollections, createCollection } from '../db'
import { yjsLinks, yjsCollections } from './ydoc'
import { persistYDoc } from './persistence'

const LOCAL_ORIGIN = 'local'

export interface SyncMirror {
  onLocalSave(link: Link): void
  onLocalUpdate(id: string, changes: Partial<Link>): void
  onLocalDelete(id: string): void
  onLocalCollectionCreate(collection: Collection): void
  dispose(): void
}

export function createSyncMirror(doc: Y.Doc): SyncMirror {
  let persistTimer: ReturnType<typeof setTimeout> | null = null
  const schedulePersist = () => {
    if (persistTimer) clearTimeout(persistTimer)
    persistTimer = setTimeout(() => {
      persistYDoc(doc).catch(console.error)
    }, 200)
  }

  const updateObserver = (_update: Uint8Array, origin: unknown) => {
    if (origin === LOCAL_ORIGIN) return
    schedulePersist()
  }

  const linksObserver = (event: Y.YMapEvent<Link>, transaction: Y.Transaction) => {
    if (transaction.origin === LOCAL_ORIGIN) return
    for (const [id, change] of event.changes.keys) {
      if (change.action === 'delete') {
        deleteLink(id).catch(console.error)
      } else {
        const link = yjsLinks.get(id)
        if (link) {
          saveLink(link).catch(console.error)
        }
      }
    }
  }

  const collectionsObserver = (event: Y.YMapEvent<Collection>, transaction: Y.Transaction) => {
    if (transaction.origin === LOCAL_ORIGIN) return
    for (const [id, change] of event.changes.keys) {
      if (change.action === 'delete') {
        // Collections are soft-deleted; no delete equivalent yet
      } else {
        const col = yjsCollections.get(id)
        if (col) {
          createCollection(col.name, col.color).catch(console.error)
        }
      }
    }
  }

  doc.on('update', updateObserver)
  yjsLinks.observe(linksObserver)
  yjsCollections.observe(collectionsObserver)

  return {
    onLocalSave(link: Link): void {
      doc.transact(() => {
        yjsLinks.set(link.id, link)
      }, LOCAL_ORIGIN)
    },

    onLocalUpdate(id: string, changes: Partial<Link>): void {
      const current = yjsLinks.get(id)
      if (!current) return
      doc.transact(() => {
        yjsLinks.set(id, { ...current, ...changes })
      }, LOCAL_ORIGIN)
    },

    onLocalDelete(id: string): void {
      doc.transact(() => {
        yjsLinks.delete(id)
      }, LOCAL_ORIGIN)
    },

    onLocalCollectionCreate(collection: Collection): void {
      doc.transact(() => {
        yjsCollections.set(collection.id, collection)
      }, LOCAL_ORIGIN)
    },

    dispose(): void {
      if (persistTimer) clearTimeout(persistTimer)
      doc.off('update', updateObserver)
      yjsLinks.unobserve(linksObserver)
      yjsCollections.unobserve(collectionsObserver)
    },
  }
}

let _mirror: SyncMirror | null = null

export function getSyncMirror(): SyncMirror {
  if (!_mirror) throw new Error('SyncMirror not initialized')
  return _mirror
}

export function initSyncMirror(doc: Y.Doc): SyncMirror {
  _mirror = createSyncMirror(doc)
  return _mirror
}
