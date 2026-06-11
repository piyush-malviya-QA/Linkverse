import { jest } from '@jest/globals'

const mockSaveLink = jest.fn(async () => true)
const mockUpdateLink = jest.fn(async () => {})
const mockDeleteLink = jest.fn(async () => {})
const mockCreateCollection = jest.fn(async () => ({ id: 'col1', name: 'Test', sortOrder: 0, createdAt: '2024-01-01' }))

jest.mock('../../db', () => ({
  saveLink: mockSaveLink,
  updateLink: mockUpdateLink,
  deleteLink: mockDeleteLink,
  createCollection: mockCreateCollection,
}))

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async () => null),
  setItem: jest.fn(async () => {}),
}))

import * as Y from 'yjs'
import { createSyncMirror, SyncMirror } from '../syncMirror'
import { ydoc, yjsLinks, yjsCollections } from '../ydoc'

let mirror: SyncMirror

beforeEach(() => {
  yjsLinks.clear()
  yjsCollections.clear()
  jest.clearAllMocks()
  mirror = createSyncMirror(ydoc)
})

afterEach(() => {
  mirror.dispose()
})

test('onLocalSave pushes link into Y.Doc', () => {
  const link = { id: 'l1', url: 'https://x.com', title: 'X', status: 'ok' as const, description: '', domain: 'x.com', createdAt: '2024-01-01' }
  mirror.onLocalSave(link)
  expect(yjsLinks.get('l1')).toMatchObject({ id: 'l1', url: 'https://x.com' })
})

test('onLocalDelete removes link from Y.Doc', () => {
  const link = { id: 'l2', url: 'https://y.com', title: 'Y', status: 'ok' as const, description: '', domain: 'y.com', createdAt: '2024-01-01' }
  ydoc.transact(() => { yjsLinks.set('l2', link) }, 'local')
  mirror.onLocalDelete('l2')
  expect(yjsLinks.has('l2')).toBe(false)
})

test('remote Y.Doc update triggers saveLink on SQLite', async () => {
  const remoteLink = { id: 'l3', url: 'https://z.com', title: 'Z', status: 'ok' as const, description: '', domain: 'z.com', createdAt: '2024-01-01' }
  ydoc.transact(() => { yjsLinks.set('l3', remoteLink) })
  await new Promise(r => setTimeout(r, 10))
  expect(mockSaveLink).toHaveBeenCalledWith(expect.objectContaining({ id: 'l3' }))
})

test('local Y.Doc update does NOT trigger saveLink (no echo loop)', async () => {
  const link = { id: 'l4', url: 'https://w.com', title: 'W', status: 'ok' as const, description: '', domain: 'w.com', createdAt: '2024-01-01' }
  mirror.onLocalSave(link)
  await new Promise(r => setTimeout(r, 10))
  expect(mockSaveLink).not.toHaveBeenCalled()
})

test('remote Y.Doc delete triggers deleteLink on SQLite', async () => {
  const link = { id: 'l5', url: 'https://v.com', title: 'V', status: 'ok' as const, description: '', domain: 'v.com', createdAt: '2024-01-01' }
  ydoc.transact(() => { yjsLinks.set('l5', link) }, 'seed')
  ydoc.transact(() => { yjsLinks.delete('l5') })
  await new Promise(r => setTimeout(r, 10))
  expect(mockDeleteLink).toHaveBeenCalledWith('l5')
})

test('remote collection add triggers createCollection on SQLite', async () => {
  const col = { id: 'col_abc', name: 'RemoteCol', sortOrder: 0, createdAt: '2024-06-01' }
  ydoc.transact(() => { yjsCollections.set('col_abc', col) })
  await new Promise(r => setTimeout(r, 10))
  expect(mockCreateCollection).toHaveBeenCalledWith('RemoteCol', undefined)
})
