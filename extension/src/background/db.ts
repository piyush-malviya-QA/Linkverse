import { links, collections, waitForReady } from './ydoc'
import type { Link, Collection } from '@app/interfaces/interfaces'

/** Save a link. If url or originalUrl already exists, return the existing record unchanged. */
export async function saveLink(link: Link, tags: string[]): Promise<Link> {
  await waitForReady()

  const existing = await findByUrl(link.url)
    ?? (link.originalUrl ? await findByUrl(link.originalUrl) : null)

  if (existing) return existing

  if (!link.id) throw new Error('saveLink: link.id is required')
  // tags=[] preserves link.tags; passing explicit tags always wins
  const record: Link = { ...link, tags: tags.length ? tags : link.tags }
  links.set(record.id, record)
  return record
}

/** Find a link by exact URL or originalUrl. Returns null if not found. */
export async function findByUrl(url: string): Promise<Link | null> {
  await waitForReady()
  for (const link of links.values()) {
    if (link.url === url || link.originalUrl === url) return link
  }
  return null
}

/** List all collections, sorted by sortOrder then name. */
export async function listCollections(): Promise<Collection[]> {
  await waitForReady()
  return [...collections.values()].sort(
    (a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0) || a.name.localeCompare(b.name)
  )
}

/** Save or update a collection. */
export async function saveCollection(collection: Collection): Promise<void> {
  await waitForReady()
  collections.set(collection.id, collection)
}
