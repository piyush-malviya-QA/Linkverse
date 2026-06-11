import { jest } from '@jest/globals'

const store: Record<string, string> = {}
jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async (key: string) => store[key] ?? null),
  setItem: jest.fn(async (key: string, value: string) => { store[key] = value }),
}))

import * as Y from 'yjs'
import { persistYDoc, rehydrateYDoc, YDOC_STORAGE_KEY } from '../persistence'
import AsyncStorage from '@react-native-async-storage/async-storage'

beforeEach(() => { Object.keys(store).forEach(k => delete store[k]) })

test('persistYDoc stores encoded state in AsyncStorage', async () => {
  const doc = new Y.Doc()
  doc.getMap('links').set('link1', { id: 'link1', url: 'https://example.com', title: 'Test' })
  await persistYDoc(doc)
  expect(AsyncStorage.setItem).toHaveBeenCalledWith(
    YDOC_STORAGE_KEY,
    expect.any(String)
  )
})

test('rehydrateYDoc applies stored state to new doc', async () => {
  const docA = new Y.Doc()
  docA.getMap('links').set('link1', { id: 'link1', url: 'https://x.com', title: 'X' })
  await persistYDoc(docA)

  const docB = new Y.Doc()
  await rehydrateYDoc(docB)
  expect(docB.getMap('links').get('link1')).toEqual({ id: 'link1', url: 'https://x.com', title: 'X' })
})

test('rehydrateYDoc does nothing when no stored state', async () => {
  const doc = new Y.Doc()
  await rehydrateYDoc(doc)
  expect(doc.getMap('links').size).toBe(0)
})
