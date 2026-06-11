import AsyncStorage from '@react-native-async-storage/async-storage'
import * as Y from 'yjs'
import { bytesToBase64, base64ToBytes } from './crypto'

export const YDOC_STORAGE_KEY = 'yjs_doc_state_v1'

export async function persistYDoc(doc: Y.Doc): Promise<void> {
  const state = Y.encodeStateAsUpdate(doc)
  await AsyncStorage.setItem(YDOC_STORAGE_KEY, bytesToBase64(state))
}

export async function rehydrateYDoc(doc: Y.Doc): Promise<void> {
  const stored = await AsyncStorage.getItem(YDOC_STORAGE_KEY)
  if (!stored) return
  const state = base64ToBytes(stored)
  Y.applyUpdate(doc, state)
}
