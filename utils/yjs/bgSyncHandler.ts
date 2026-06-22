import * as TaskManager from 'expo-task-manager'
import * as Y from 'yjs'
import { ydoc } from './ydoc'
import { rehydrateYDoc, persistYDoc } from './persistence'
import { deriveKeys, encrypt, decrypt, type SyncEncKey } from './crypto'
import { parseServerMessage, serializeEnvelope, type Envelope } from './protocol'
import AsyncStorage from '@react-native-async-storage/async-storage'

export const BG_SYNC_TASK_NAME = 'LINKVERSE_BG_SYNC'
const SYNC_ORIGIN = 'remote-ws-bg'
const BG_TIMEOUT_MS = 20_000

TaskManager.defineTask(BG_SYNC_TASK_NAME, async () => {
  try {
    const secret = await AsyncStorage.getItem('linkverse_library_secret')
    const wsUrl = await AsyncStorage.getItem('linkverse_ws_url')
    if (!secret || !wsUrl) return { type: 'noData' }

    await rehydrateYDoc(ydoc)
    const { encKey, roomId } = await deriveKeys(secret)
    await performOneShot({ wsUrl, roomId, encKey, doc: ydoc })
    return { type: 'success' }
  } catch (err) {
    console.warn('[BgSync] Background sync failed:', err)
    return { type: 'failed' }
  }
})

async function performOneShot(params: {
  wsUrl: string
  roomId: string
  encKey: SyncEncKey
  doc: Y.Doc
}): Promise<void> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`${params.wsUrl}/sync/${params.roomId}`)
    let done = false
    const finish = () => {
      if (done) return
      done = true
      ws.close()
      resolve()
    }

    const timeout = setTimeout(() => {
      finish()
    }, BG_TIMEOUT_MS)

    ws.onopen = () => {
      const stateVector = Y.encodeStateVector(params.doc)
      encrypt(stateVector, params.encKey).then(payload => {
        const env: Envelope = {
          protocolVersion: 1,
          type: 'sync_step_1',
          roomId: params.roomId,
          payload,
        }
        ws.send(serializeEnvelope(env))
      }).catch(reject)
    }

    ws.onmessage = async (event: MessageEvent) => {
      try {
        const msg = parseServerMessage(event.data)
        if (msg.type === 'welcome' || msg.type === 'ack') return

        const env = msg as Envelope
        if (env.type === 'sync_step_2' || env.type === 'update' || env.type === 'snapshot') {
          const update = await decrypt(env.payload, params.encKey)
          Y.applyUpdate(params.doc, update, SYNC_ORIGIN)
          await persistYDoc(params.doc)
        }

        if (env.type === 'sync_step_2') {
          clearTimeout(timeout)
          finish()
        }
      } catch (err) {
        console.warn('[BgSync] Message error:', err)
      }
    }

    ws.onerror = (err) => {
      clearTimeout(timeout)
      reject(err)
    }

    ws.onclose = () => {
      clearTimeout(timeout)
      if (!done) resolve()
    }
  })
}
