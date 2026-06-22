import * as Y from 'yjs'
import { ydoc } from './ydoc'
import { persistYDoc } from './persistence'
import { encrypt, decrypt, type SyncEncKey } from './crypto'
import { serializeEnvelope, parseServerMessage, type Envelope, type WelcomeMessage } from './protocol'

const RECONNECT_BASE_MS = 1_000
const RECONNECT_MAX_MS = 60_000
const SYNC_ORIGIN = 'remote-ws'

export type SyncStatus = 'disconnected' | 'connecting' | 'syncing' | 'synced'

export interface WsSyncProvider {
  connect(): void
  disconnect(): void
  status: SyncStatus
  lastSyncAt: number | null
  onStatusChange: ((status: SyncStatus) => void) | null
}

export function createWsSyncProvider(params: {
  wsUrl: string
  roomId: string
  encKey: SyncEncKey
  doc?: Y.Doc
}): WsSyncProvider {
  const doc = params.doc ?? ydoc
  let ws: WebSocket | null = null
  let reconnectTimer: ReturnType<typeof setTimeout> | null = null
  let reconnectDelay = RECONNECT_BASE_MS
  let stopped = false

  const provider = { status: 'disconnected' as SyncStatus, lastSyncAt: null as number | null, onStatusChange: null as ((status: SyncStatus) => void) | null } as WsSyncProvider

  function setStatus(s: SyncStatus) {
    provider.status = s
    provider.onStatusChange?.(s)
  }

  function scheduleReconnect() {
    if (stopped) return
    reconnectTimer = setTimeout(() => connect(), reconnectDelay)
    reconnectDelay = Math.min(reconnectDelay * 2, RECONNECT_MAX_MS)
  }

  async function sendEnvelope(type: Envelope['type'], yUpdate: Uint8Array, seq?: number) {
    if (!ws || ws.readyState !== WebSocket.OPEN) return
    const payload = await encrypt(yUpdate, params.encKey)
    const env: Envelope = { protocolVersion: 1, type, roomId: params.roomId, payload, seq }
    ws.send(serializeEnvelope(env))
  }

  function onDocUpdate(update: Uint8Array, origin: unknown) {
    if (origin === SYNC_ORIGIN) return
    if (ws?.readyState === WebSocket.OPEN) {
      sendEnvelope('update', update).catch(console.error)
    }
  }

  function connect() {
    if (stopped || (ws && ws.readyState === WebSocket.OPEN)) return
    setStatus('connecting')
    ws = new WebSocket(`${params.wsUrl}/sync/${params.roomId}`)

    ws.onopen = () => {
      reconnectDelay = RECONNECT_BASE_MS
      setStatus('syncing')
      const stateVector = Y.encodeStateVector(doc)
      sendEnvelope('sync_step_1', stateVector).catch(console.error)
      doc.on('update', onDocUpdate)
    }

    ws.onmessage = async (event: MessageEvent) => {
      try {
        const msg = parseServerMessage(event.data)

        if (msg.type === 'welcome') {
          const welcome = msg as WelcomeMessage
          if (welcome.needsSnapshot) {
            const snapshot = Y.encodeStateAsUpdate(doc)
            await sendEnvelope('snapshot', snapshot, welcome.seq)
          }
          return
        }

        if (msg.type === 'ack' || msg.type === 'error') return

        const env = msg as Envelope
        if (env.type === 'sync_step_1') {
          const theirVector = await decrypt(env.payload, params.encKey)
          const diff = Y.encodeStateAsUpdate(doc, theirVector)
          await sendEnvelope('sync_step_2', diff)
          return
        }

        if (env.type === 'sync_step_2' || env.type === 'update' || env.type === 'snapshot') {
          const yUpdate = await decrypt(env.payload, params.encKey)
          Y.applyUpdate(doc, yUpdate, SYNC_ORIGIN)
          await persistYDoc(doc)
          provider.lastSyncAt = Date.now()
          setStatus('synced')
        }
      } catch (err) {
        console.warn('[WsSyncProvider] Failed to process message:', err)
      }
    }

    ws.onclose = () => {
      doc.off('update', onDocUpdate)
      if (!stopped) {
        setStatus('disconnected')
        scheduleReconnect()
      }
    }

    ws.onerror = (err) => {
      console.warn('[WsSyncProvider] WebSocket error:', err)
    }
  }

  provider.connect = () => {
    stopped = false
    connect()
  }

  provider.disconnect = () => {
    stopped = true
    if (reconnectTimer) clearTimeout(reconnectTimer)
    doc.off('update', onDocUpdate)
    ws?.close()
    ws = null
    setStatus('disconnected')
  }

  return provider
}

let _provider: WsSyncProvider | null = null

export function getSyncProvider(): WsSyncProvider | null {
  return _provider
}

export function initSyncProvider(params: {
  wsUrl: string
  roomId: string
  encKey: SyncEncKey
}): WsSyncProvider {
  _provider?.disconnect()
  _provider = createWsSyncProvider(params)
  return _provider
}
